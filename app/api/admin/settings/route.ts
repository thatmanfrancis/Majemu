import { revalidatePath } from "next/cache";
import { adminOnly } from "@/lib/admin/session";
import { saveSettings } from "@/lib/settings";
import { settingsSchema } from "@/validations/admin";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = settingsSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: result.error.issues[0].message }, { status: 422 });
  await saveSettings(result.data);
  // The public pages are built ahead and show the contact address.
  revalidatePath("/", "layout");
  revalidatePath("/llms.txt");
  return Response.json({ message: "Settings saved." });
}
