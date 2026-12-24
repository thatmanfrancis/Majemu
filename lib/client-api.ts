export class RequestError extends Error {
  constructor(message: string, readonly body: unknown) {
    super(message);
  }
}

export async function requestJson<T>(url: string, options?: {
  method: "POST" | "PUT" | "PATCH" | "DELETE"; body?: object | null; headers?: Record<string, string>;
}) {
  const response = await fetch(url, {
    method: options?.method,
    headers: options?.body !== undefined ? { "Content-Type": "application/json", ...options.headers } : options?.headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const errors = result?.errors?.fieldErrors as Record<string, string[]> | undefined;
    const firstError = errors ? Object.entries(errors).find(([, messages]) => messages.length > 0) : undefined;
    throw new RequestError(firstError ? `${firstError[0]} — ${firstError[1][0]}` : result?.message ?? "The request failed. Try again.", result);
  }
  return result as T;
}

/** What went wrong, without the name of the field that requestJson puts in front. */
export function explain(error: unknown) {
  if (!(error instanceof RequestError)) return "We couldn’t reach Majemu. Check your connection and try again.";
  const { errors } = (error.body ?? {}) as { errors?: { fieldErrors?: Record<string, string[]>; formErrors?: string[] } };
  return Object.values(errors?.fieldErrors ?? {}).flat()[0] ?? errors?.formErrors?.[0] ?? error.message;
}
