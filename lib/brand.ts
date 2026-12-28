import type { CSSProperties } from "react";

const black = "#050505";
const light = (hex: string) => {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

/** The colour a business chose, and black or white for the words on it, whichever is easier to read. */
export function brandColours(chosen: string) {
  const brand = /^#[0-9a-f]{6}$/i.test(chosen) ? chosen : black;
  const onWhite = 1.05 / (light(brand) + 0.05);
  const onBlack = (light(brand) + 0.05) / (light(black) + 0.05);
  const ink = onWhite >= onBlack ? "#ffffff" : black;
  // Quieter words need room to spare.
  const soft = Math.max(onWhite, onBlack) > 9 ? `color-mix(in srgb, ${ink} 78%, ${brand})` : ink;
  return { "--brand": brand, "--ink": ink, "--soft-ink": soft } as CSSProperties;
}
