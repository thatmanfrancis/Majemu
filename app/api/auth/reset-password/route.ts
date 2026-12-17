import { z } from "zod";
import { resetPassword } from "@/lib/auth/password-reset";
import { resetPasswordSchema } from "@/validations/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => undefined);
  if (body === undefined) {
    return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  }

  const result = resetPasswordSchema.safeParse(body);
  if (!result.success) {
    return Response.json(
      { message: "Check your request details.", errors: z.flattenError(result.error) },
      { status: 422 },
    );
  }

  try {
    const completed = await resetPassword(result.data.token, result.data.password);
    if (!completed) {
      return Response.json({ message: "This link is invalid or has expired." }, { status: 400 });
    }
  } catch {
    return Response.json({ message: "The request could not be completed. Try again later." }, { status: 500 });
  }

  return Response.json({ message: "Password reset." });
}
