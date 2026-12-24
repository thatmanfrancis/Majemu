import type { Metadata } from "next";
import { ConfirmForm } from "@/components/desk/forms";

export const metadata: Metadata = { title: "Confirm your email | Majemu" };

export default function Page() {
  return <ConfirmForm />;
}
