const maxBytes = 5 * 1024 * 1024;
const formats = new Map([
  ["application/pdf", { extension: "pdf", signature: [0x25, 0x50, 0x44, 0x46, 0x2d] }],
  ["image/jpeg", { extension: "jpg", signature: [0xff, 0xd8, 0xff] }],
  ["image/png", { extension: "png", signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }],
]);

export function receiptExtension(contentType: string) {
  return formats.get(contentType)?.extension ?? "bin";
}

function invalidReceipt(status: number, message: string) {
  return { ok: false as const, response: Response.json({ message }, { status }) };
}

export async function readExpenseReceipt(request: Request) {
  const contentType = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() ?? "";
  const format = formats.get(contentType);
  if (!format) return invalidReceipt(415, "Upload a PDF, JPEG, or PNG receipt.");
  if (Number(request.headers.get("Content-Length")) > maxBytes) return invalidReceipt(413, "Receipt exceeds 5 MiB.");
  if (!request.body) return invalidReceipt(422, "Upload a receipt file.");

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
        return invalidReceipt(413, "Receipt exceeds 5 MiB.");
      }
      chunks.push(value);
    }
  } catch {
    return invalidReceipt(422, "Unable to read receipt file.");
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(Buffer.concat(chunks, size));
  if (!format.signature.every((value, index) => bytes[index] === value)) {
    return invalidReceipt(422, "The file does not match the receipt format.");
  }
  return { ok: true as const, data: { contentType, size, bytes } };
}
