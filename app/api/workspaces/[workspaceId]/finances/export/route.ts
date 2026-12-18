import { currentFinancialMonth, exportFinancialMonth } from "@/lib/financial-overview";
import { requireVerifiedUser, workspaceNotFound } from "@/lib/workspaces";
import { financialMonthSchema } from "@/validations/expenses";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ workspaceId: string }> }) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId } = await params;
  const month = financialMonthSchema.safeParse(new URL(request.url).searchParams.get("month") ?? currentFinancialMonth());
  if (!month.success) return Response.json({ message: "Use a month in YYYY-MM format." }, { status: 422 });

  const report = await exportFinancialMonth(workspaceId, actor.userId, month.data);
  if (report === null) return workspaceNotFound();
  return new Response(report, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="majemu-finances-${month.data}.csv"`,
    "Cache-Control": "private, no-store",
  } });
}
