import "server-only";
import { sendWithResend } from "@/lib/email/resend";

export async function sendEmail(to: string, subject: string, text: string, idempotencyKey?: string) {
  const provider = process.env.EMAIL_PROVIDER || "resend";
  switch (provider) {
    case "resend":
      return sendWithResend(to, subject, text, idempotencyKey);
    default:
      throw new Error("Unsupported email provider");
  }
}
