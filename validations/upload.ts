export type Format = { extension: string; matches: (bytes: Uint8Array) => boolean };

const startsWith = (...signature: number[]) => (bytes: Uint8Array) => signature.every((value, index) => bytes[index] === value);
export const pdf: Format = { extension: "pdf", matches: startsWith(0x25, 0x50, 0x44, 0x46, 0x2d) };
export const jpeg: Format = { extension: "jpg", matches: startsWith(0xff, 0xd8, 0xff) };
export const png: Format = { extension: "png", matches: startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) };

type Words = { type: string; size: string; empty: string; broken: string; wrong: string };

/** Reads a file sent as the body of a request, and stops as soon as it is too big or isn't what it says it is. */
export async function readUpload(request: Request, formats: Map<string, Format>, maxBytes: number, words: Words) {
  const invalid = (status: number, message: string) => ({ ok: false as const, response: Response.json({ message }, { status }) });
  const contentType = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() ?? "";
  const format = formats.get(contentType);
  if (!format) return invalid(415, words.type);
  if (Number(request.headers.get("Content-Length")) > maxBytes) return invalid(413, words.size);
  if (!request.body) return invalid(422, words.empty);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return invalid(413, words.size);
      }
      chunks.push(value);
    }
  } catch {
    return invalid(422, words.broken);
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(Buffer.concat(chunks, size));
  return format.matches(bytes) ? { ok: true as const, data: { contentType, size, bytes } } : invalid(422, words.wrong);
}
