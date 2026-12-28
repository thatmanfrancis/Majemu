import { jpeg, pdf, png, readUpload } from "@/validations/upload";

const maxBytes = 5 * 1024 * 1024;
const formats = new Map([
  ["application/pdf", pdf],
  ["image/jpeg", jpeg],
  ["image/png", png],
]);

export function receiptExtension(contentType: string) {
  return formats.get(contentType)?.extension ?? "bin";
}

export const readExpenseReceipt = (request: Request) =>
  readUpload(request, formats, maxBytes, {
    type: "Upload a PDF, JPEG, or PNG receipt.",
    size: "Receipt exceeds 5 MiB.",
    empty: "Upload a receipt file.",
    broken: "Unable to read receipt file.",
    wrong: "The file does not match the receipt format.",
  });
