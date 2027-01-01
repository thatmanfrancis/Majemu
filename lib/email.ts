import "server-only";
import { sendWithResend, type Extras } from "@/lib/email/resend";
import { getSettings, sender } from "@/lib/settings";

export { EmailLimitError } from "@/lib/email/resend";

/** Replies go to Majemu, unless `replyTo` names somebody else. */
export async function sendEmail(to: string, subject: string, text: string, { replyTo, ...extras }: { replyTo?: string | null } & Extras = {}) {
  const { contactEmail, senderName } = await getSettings();
  const provider = process.env.EMAIL_PROVIDER || "resend";
  switch (provider) {
    case "resend":
      return sendWithResend({ from: `${senderName} <${sender().address}>`, to, replyTo: replyTo || contactEmail, subject, text, ...extras });
    default:
      throw new Error("Unsupported email provider");
  }
}
