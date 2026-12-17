export async function requestJson<T>(url: string, options?: { method: "POST" | "PUT" | "PATCH"; body?: object }) {
  const response = await fetch(url, {
    method: options?.method,
    headers: options?.body ? { "Content-Type": "application/json" } : undefined,
    body: options?.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const errors = result?.errors?.fieldErrors as Record<string, string[]> | undefined;
    const firstError = errors ? Object.entries(errors).find(([, messages]) => messages.length > 0) : undefined;
    throw new Error(firstError ? `${firstError[0]} — ${firstError[1][0]}` : result?.message ?? "The request failed. Try again.");
  }
  return result as T;
}
