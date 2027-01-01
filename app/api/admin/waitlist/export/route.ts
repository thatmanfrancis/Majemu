import { exportWaitlist } from "@/lib/admin/data";
import { adminOnly } from "@/lib/admin/session";
import { today } from "@/lib/dash/display";

export const runtime = "nodejs";

export async function GET() {
  const refused = await adminOnly();
  if (refused) return refused;
  return new Response(await exportWaitlist(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="majemu-waitlist-${today()}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
