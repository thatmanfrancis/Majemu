import { z } from "zod";
import { jpeg, png, readUpload } from "@/validations/upload";

const logos = "/api/public/logos/";
export const logoPath = (id: string) => `${logos}${id}`;

/** A logo that was uploaded here, or a link to one somewhere else. */
export const logoUrlSchema = z.union([z.string().regex(/^\/api\/public\/logos\/[a-z0-9]{20,40}$/), z.url({ protocol: /^https$/ }).max(2048)], {
  error: "Upload a logo, or use a link that starts with https://",
});

const formats = new Map([
  ["image/jpeg", jpeg],
  ["image/png", png],
]);

/** The browser makes a picture smaller before it sends it, so anything over this didn't come from the app. */
export const readLogo = (request: Request) =>
  readUpload(request, formats, 1024 * 1024, {
    type: "The logo has to be a PNG or a JPEG.",
    size: "That logo is too big. Try a smaller picture.",
    empty: "Choose a picture for your logo.",
    broken: "The logo didn’t go through. Try again.",
    wrong: "We couldn’t read that picture. Try another one.",
  });
