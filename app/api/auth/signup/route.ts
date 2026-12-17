import { hash } from "bcryptjs";
import { after } from "next/server";
import { z } from "zod";
import { sendVerificationCode } from "@/lib/auth/email-verification";
import { prisma } from "@/lib/prisma";
import { signupSchema } from "@/validations/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => undefined);
  if (body === undefined) {
    return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  }

  const result = signupSchema.safeParse(body);
  if (!result.success) {
    return Response.json(
      { message: "Check your request details.", errors: z.flattenError(result.error) },
      { status: 422 },
    );
  }

  const { name, email, password } = result.data;

  try {
    const passwordHash = await hash(password, 12);
    // A repeated signup can resend verification, but must never change an existing password.
    await prisma.user.createMany({
      data: { name, email, passwordHash },
      skipDuplicates: true,
    });
    after(() => sendVerificationCode(email));
  } catch {
    return Response.json({ message: "Signup is unavailable. Try again later." }, { status: 500 });
  }

  return Response.json({ message: "Signup request received." });
}
