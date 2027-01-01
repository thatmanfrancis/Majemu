import { Hanken_Grotesk } from "next/font/google";

// The free font closest to Aptos, which Outlook writes emails in. Vietnamese carries the marks that Yoruba names need.
const font = Hanken_Grotesk({ subsets: ["latin", "latin-ext", "vietnamese"], variable: "--font-admin" });

export const adminFontClass = font.variable;
