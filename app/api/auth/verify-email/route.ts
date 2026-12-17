import { z } from "zod";
import { verifyEmailCode } from "@/lib/auth/email-verification";
import { verifyEmailSchema } from "@/validations/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => undefined);
  if (body === undefined) {
    return Response.json(
      { message: "Send a valid JSON body." },
      { status: 400 },
    );
  }

  const result = verifyEmailSchema.safeParse(body);
  if (!result.success) {
    return Response.json(
      {
        message: "Check your request details.",
        errors: z.flattenError(result.error),
      },
      { status: 422 },
    );
  }

  try {
    const completed = await verifyEmailCode(
      result.data.email,
      result.data.code,
      result.data.password,
    );
    if (!completed) {
      return Response.json(
        {
          message: "This code or password is invalid, or the code has expired.",
        },
        { status: 400 },
      );
    }
  } catch {
    return Response.json(
      { message: "The request could not be completed. Try again later." },
      { status: 500 },
    );
  }

  return Response.json({ message: "Email verified." });
}
