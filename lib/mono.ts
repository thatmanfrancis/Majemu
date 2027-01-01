import "server-only";
import { monoAccountIdSchema, monoBankAccountSchema, monoTransactionsSchema, parseMonoCredit } from "@/validations/mono";

async function monoRequest(path: string, code?: string) {
  const secret = process.env.MONO_SECRET_KEY;
  if (!secret) throw new Error("Mono Connect is not configured");

  const response = await fetch(`https://api.withmono.com/v2/accounts/${path}`, {
    method: code ? "POST" : "GET",
    headers: { "mono-sec-key": secret, Accept: "application/json", "Content-Type": "application/json" },
    body: code ? JSON.stringify({ code }) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Mono returned HTTP ${response.status}`);

  const result = await response.json();
  if (code && result.status === undefined && typeof result.id === "string") return result;
  if (result.status !== "successful") throw new Error("Mono did not confirm the request");
  return result.data;
}

export async function linkMonoAccount(code: string) {
  const exchanged = await monoRequest("auth", code);
  return monoAccountIdSchema.parse(exchanged?.id);
}

export async function readMonoAccount(accountId: string) {
  return monoBankAccountSchema.parse(await monoRequest(encodeURIComponent(accountId))).account;
}

export async function readMonoCredits(accountId: string) {
  const response = monoTransactionsSchema.parse(await monoRequest(`${encodeURIComponent(accountId)}/transactions?type=credit`));
  return response.flatMap((entry) => {
    const credit = parseMonoCredit(entry);
    return credit ? [credit] : [];
  });
}

/** Ends Majemu's access to a bank account for good. One that is already gone counts as done. */
export async function unlinkMonoAccount(accountId: string) {
  const secret = process.env.MONO_SECRET_KEY;
  if (!secret) throw new Error("Mono Connect is not configured");
  const response = await fetch(`https://api.withmono.com/v2/accounts/${encodeURIComponent(accountId)}/unlink`, {
    method: "POST",
    headers: { "mono-sec-key": secret, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok && response.status !== 404) throw new Error(`Mono returned HTTP ${response.status}`);
}
