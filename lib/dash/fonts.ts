import { Bricolage_Grotesque, Inter } from "next/font/google";

// Both draw the naira sign, which is in latin-ext.
const head = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-head" });
const body = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-body" });

/** The dashboard's own --font-head and --font-body. */
export const dashFontClass = `${head.variable} ${body.variable}`;
