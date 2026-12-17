import "server-only";

export async function sendWithResend(to: string, subject: string, text: string, idempotencyKey?: string) {
  const { RESEND_API_KEY, AUTH_EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !AUTH_EMAIL_FROM) throw new Error("Resend is not configured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify({ from: AUTH_EMAIL_FROM, to: [to], subject, text }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) throw new Error(`Resend delivery failed (${response.status})`);
}
