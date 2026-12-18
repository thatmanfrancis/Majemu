import { currentFinancialMonth, listFinancialActivity } from "@/lib/financial-overview";
import { requireVerifiedUser, workspaceNotFound } from "@/lib/workspaces";
import { financialActivityCursorSchema, financialActivityQuerySchema } from "@/validations/expenses";

export const runtime = "nodejs";

function parseCursor(encoded: string) {
  try {
    return financialActivityCursorSchema.safeParse(JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")));
  } catch {
    return null;
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ workspaceId: string }> }) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId } = await params;
  const search = new URL(request.url).searchParams;
  const query = financialActivityQuerySchema.safeParse({
    month: search.get("month") ?? currentFinancialMonth(),
    type: search.get("type") ?? undefined,
    currency: search.get("currency") ?? undefined,
    limit: search.get("limit") ?? undefined,
    cursor: search.get("cursor") ?? undefined,
  });
  if (!query.success) return Response.json({ message: "Invalid activity filters." }, { status: 422 });

  const { cursor, ...filters } = query.data;
  const decoded = cursor === undefined ? undefined : parseCursor(cursor);
  if (cursor !== undefined && (!decoded?.success || !decoded.data.date.startsWith(filters.month + "-"))) {
    return Response.json({ message: "Invalid activity cursor." }, { status: 422 });
  }

  const result = await listFinancialActivity(workspaceId, actor.userId, { ...filters, cursor: decoded?.data });
  if (result === null) return workspaceNotFound();
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
