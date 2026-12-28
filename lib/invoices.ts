import "server-only";
import { calculateInvoiceAmounts, calculateLineTotal, splitInvoiceTotal } from "@/lib/invoice-calculations";
import { nextDocumentNumber } from "@/lib/invoice-number";
import { issuedInvoiceSchema } from "@/validations/issued-invoices";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { workspaceAccess } from "@/lib/workspaces";
import { invoiceStyleSchema, type InvoiceDraft } from "@/validations/invoices";

export const invoiceDetails = {
  id: true,
  issuedSnapshot: true,
  businessId: true,
  clientId: true,
  number: true,
  type: true,
  status: true,
  issueDate: true,
  dueDate: true,
  currency: true,
  subtotal: true,
  vatAmount: true,
  whtAmount: true,
  discount: true,
  total: true,
  amountPaid: true,
  balance: true,
  message: true,
  terms: true,
  notes: true,
  createdAt: true,
  style: true,
  receiptChannels: true,
  notifyOnFirstView: true,
  reminderDaysBefore: true,
  items: {
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: {
      id: true,
      itemId: true,
      position: true,
      description: true,
      qty: true,
      unitPrice: true,
      taxPct: true,
      lineTotal: true,
    },
  },
  installments: {
    orderBy: { position: "asc" },
    select: {
      id: true,
      position: true,
      title: true,
      amount: true,
      dueDate: true,
      requiresRelease: true,
    },
  },
  business: { select: { invoiceStyle: true, logoUrl: true } },
} satisfies Prisma.InvoiceSelect;

type InvoiceDetails = Prisma.InvoiceGetPayload<{
  select: typeof invoiceDetails;
}>;

export function resolveInvoiceStyle(
  logoUrl: string | null,
  defaults: Prisma.JsonValue,
  override: Prisma.JsonValue = null,
) {
  return {
    layout: "CLASSIC" as const,
    brandColor: "#050505",
    logoUrl,
    ...invoiceStyleSchema.safeParse(defaults).data,
    ...invoiceStyleSchema.safeParse(override).data,
  };
}

export function serializeInvoice(invoice: InvoiceDetails) {
  const { business, issuedSnapshot, ...fields } = invoice;
  const issued = issuedInvoiceSchema.safeParse(issuedSnapshot);
  return {
    ...fields,
    subtotal: invoice.subtotal.toString(),
    vatAmount: invoice.vatAmount.toString(),
    whtAmount: invoice.whtAmount.toString(),
    discount: invoice.discount.toString(),
    total: invoice.total.toString(),
    amountPaid: invoice.amountPaid.toString(),
    balance: invoice.balance.toString(),
    items: invoice.items.map((item) => ({
      ...item,
      qty: item.qty.toString(),
      taxPct: item.taxPct.toString(),
      unitPrice: item.unitPrice.toString(),
      lineTotal: item.lineTotal.toString(),
    })),
    installments: invoice.installments.map((installment) => ({
      ...installment,
      amount: installment.amount.toString(),
    })),
    effectiveStyle: issued.data?.style ?? resolveInvoiceStyle(
      business.logoUrl,
      business.invoiceStyle,
      invoice.style,
    ),
  };
}

class DraftInputError extends Error {}

async function prepareDraft(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  draft: InvoiceDraft,
  defaultVatPct: string,
) {
  const client = await tx.client.findUnique({
    where: { businessId_id: { businessId: workspaceId, id: draft.clientId } },
    select: { id: true },
  });
  if (!client)
    throw new DraftInputError("Select a client from this workspace.");

  const itemIds = draft.items.flatMap((line) =>
    line.itemId ? [line.itemId] : [],
  );
  const catalog = await tx.item.findMany({
    where: { businessId: workspaceId, id: { in: itemIds } },
  });
  const catalogById = new Map(catalog.map((item) => [item.id, item]));

  const lines = draft.items.map((line, index) => {
    const saved = line.itemId ? catalogById.get(line.itemId) : undefined;
    if (line.itemId && !saved)
      throw new DraftInputError("Select saved items from this workspace.");

    const price = line.unitPrice ?? saved?.unitPrice;
    const description = line.description ?? saved?.description ?? saved?.name;
    if (price === undefined || !description) throw new DraftInputError("Enter a description and unit price for each line.");

    const unitPrice = BigInt(price);
    const taxPct = line.taxPct ?? saved?.taxPct.toString() ?? defaultVatPct;
    return {
      position: index + 1,
      itemId: saved?.id,
      description,
      qty: line.qty,
      unitPrice,
      taxPct,
      lineTotal: calculateLineTotal(unitPrice, line.qty),
    };
  });

  let amounts: ReturnType<typeof calculateInvoiceAmounts>;
  try {
    amounts = calculateInvoiceAmounts(lines, BigInt(draft.discount), draft.discountBasisPoints);
  } catch (error) {
    if (error instanceof RangeError) throw new DraftInputError(error.message);
    throw error;
  }
  const { subtotal, discount, vatAmount, total } = amounts;
  const bigintLimit = 9_223_372_036_854_775_807n;
  if (subtotal > bigintLimit || total > bigintLimit)
    throw new DraftInputError("Invoice amounts exceed the supported maximum.");

  const installmentAmounts = splitInvoiceTotal(total, draft.installments.map(({ basisPoints }) => basisPoints));
  const installments = draft.installments.map((installment, index) => {
    const amount = installmentAmounts[index];
    if (amount <= 0n)
      throw new DraftInputError(
        "Each installment must be at least one minor unit.",
      );
    return {
      position: index + 1,
      title: installment.title,
      amount,
      dueDate: installment.dueDate ? new Date(installment.dueDate) : null,
      requiresRelease: installment.requiresRelease,
    };
  });

  return {
    fields: {
      clientId: draft.clientId,
      type: draft.type,
      issueDate: new Date(draft.issueDate),
      dueDate: draft.dueDate ? new Date(draft.dueDate) : null,
      notes: draft.notes ?? null,
      terms: draft.terms ?? null,
      message: draft.message ?? null,
      style: draft.style ?? Prisma.DbNull,
      receiptChannels: draft.receiptChannels,
      notifyOnFirstView: draft.notifyOnFirstView,
      reminderDaysBefore: draft.reminderDaysBefore,
      subtotal,
      discount,
      vatAmount,
      whtAmount: 0n,
      total,
      balance: total,
    },
    lines,
    installments,
  };
}

export async function saveInvoiceDraft(
  workspaceId: string,
  userId: string,
  draft: InvoiceDraft,
  invoiceId?: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const workspace = await tx.business.findFirst({
        where: { id: workspaceId, ...workspaceAccess(userId, "manage") },
        select: { currency: true, defaultVatPct: true },
      });
      if (!workspace)
        return { status: 404, message: "Workspace not found." } as const;

      if (invoiceId) {
        // Lock the draft before replacing its children so publish and edit operations can serialize.
        const [current] = await tx.$queryRaw<{ status: string; type: string }[]>`
          SELECT status::text, type::text FROM "Invoice" WHERE id = ${invoiceId} AND "businessId" = ${workspaceId} FOR UPDATE
        `;
        if (!current)
          return { status: 404, message: "Invoice not found." } as const;
        if (current.type !== draft.type) return { status: 409, message: "The document type cannot be changed." } as const;
        if (current.status !== "DRAFT")
          return {
            status: 409,
            message: "Only drafts can be replaced.",
          } as const;
      }

      const { fields, lines, installments } = await prepareDraft(
        tx,
        workspaceId,
        draft,
        workspace.defaultVatPct.toString(),
      );
      if (invoiceId) {
        await tx.invoiceItem.deleteMany({
          where: { businessId: workspaceId, invoiceId },
        });
        await tx.invoiceInstallment.deleteMany({ where: { invoiceId } });
      }

      const children = {
        items: { createMany: { data: lines } },
        installments: { createMany: { data: installments } },
      };
      const quote = !invoiceId && draft.type === "INVOICE" && draft.quoteId
        ? await tx.invoice.findFirst({ where: { id: draft.quoteId, businessId: workspaceId, type: "QUOTE" }, select: { id: true } })
        : null;
      const invoice = invoiceId
        ? await tx.invoice.update({
            where: { id: invoiceId },
            data: { ...fields, ...children },
            select: invoiceDetails,
          })
        : await tx.invoice.create({
            data: {
              ...fields,
              ...children,
              businessId: workspaceId,
              number: await nextDocumentNumber(tx, draft.type),
              currency: workspace.currency,
              events: { create: { type: "CREATED", metaJson: quote ? { quoteId: quote.id } : undefined } },
            },
            select: invoiceDetails,
          });

      return {
        status: invoiceId ? 200 : 201,
        invoice: serializeInvoice(invoice),
      } as const;
    });
  } catch (error) {
    if (error instanceof DraftInputError)
      return { status: 422, message: error.message } as const;
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002")
        return {
          status: 409,
          message: "That document number is already in use.",
        } as const;
      if (error.code === "P2003")
        return {
          status: 409,
          message: "A referenced record changed. Reload and retry.",
        } as const;
    }
    throw error;
  }
}
