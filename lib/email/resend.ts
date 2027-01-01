import "server-only";

/** We've sent too many emails, in a second or for the plan. Trying again later works. */
export class EmailLimitError extends Error {
  name = "EmailLimitError";
}

export type Extras = {
  idempotencyKey?: string;
  html?: string;
  /** Travels inside the email. The HTML shows it with `cid:` and its name. */
  picture?: { name: string; contentType: string; bytes: Uint8Array } | null;
  headers?: Record<string, string>;
};
type Email = { from: string; to: string; replyTo: string; subject: string; text: string } & Extras;

export async function sendWithResend({ from, to, replyTo, subject, text, html, picture, headers, idempotencyKey }: Email) {
  const { RESEND_API_KEY, AUTH_EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !AUTH_EMAIL_FROM) throw new Error("Resend is not configured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: replyTo,
      subject,
      text,
      html,
      headers,
      ...(picture && { attachments: [{ filename: `${picture.name}.${picture.contentType === "image/png" ? "png" : "jpg"}`, content: Buffer.from(picture.bytes).toString("base64"), content_type: picture.contentType, content_id: picture.name }] }),
    }),
    signal: AbortSignal.timeout(picture ? 20_000 : 8000),
  });

  if (response.status === 429) throw new EmailLimitError("Resend sending limit reached");
  if (!response.ok) throw new Error(`Resend delivery failed (${response.status})`);
}
