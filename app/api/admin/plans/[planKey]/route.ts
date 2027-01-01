import { revalidatePath } from "next/cache";
import { adminOnly } from "@/lib/admin/session";
import { savePlan } from "@/lib/plan-details";
import { planKeys } from "@/lib/plans";
import { planSchema } from "@/validations/admin";

export const runtime = "nodejs";

export async function PUT(request: Request, { params }: { params: Promise<{ planKey: string }> }) {
  const refused = await adminOnly();
  if (refused) return refused;
  const { planKey } = await params;
  const key = planKeys.find((one) => one === planKey);
  if (!key) return Response.json({ message: "That plan doesn’t exist." }, { status: 404 });
  const result = planSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: result.error.issues[0].message }, { status: 422 });
  await savePlan(key, result.data);
  // These are built ahead and show the plans.
  revalidatePath("/pricing");
  revalidatePath("/llms.txt");
  return Response.json({ message: `${result.data.name} saved.` });
}
