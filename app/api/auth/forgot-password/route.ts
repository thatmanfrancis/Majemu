import { after } from "next/server";
import { z } from "zod";
import { sendPasswordResetEmail } from "@/lib/auth/password-reset";
import { forgotPasswordSchema } from "@/validations/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => undefined);
  if (body === undefined) {
    return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  }

  const result = forgotPasswordSchema.safeParse(body);
  if (!result.success) {
    return Response.json(
      { message: "Check your request details.", errors: z.flattenError(result.error) },
      { status: 422 },
    );
  }

  // Do email lookup and delivery after responding so the public response reveals neither.
  after(() => sendPasswordResetEmail(result.data.email));
  return Response.json({ message: "If the account is eligible, a reset link will be sent." });
}
