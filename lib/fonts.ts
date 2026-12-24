import { Public_Sans, Special_Gothic_Expanded_One } from "next/font/google";

// latin-ext carries the naira sign.
const head = Special_Gothic_Expanded_One({ weight: "400", subsets: ["latin", "latin-ext"], variable: "--font-head", adjustFontFallback: false });
const body = Public_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-body" });

/** Sets --font-head and --font-body on the element that has this class. */
export const fontClass = `${head.variable} ${body.variable}`;
