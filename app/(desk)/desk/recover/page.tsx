import type { Metadata } from "next";
import { RecoverForm } from "@/components/desk/forms";

export const metadata: Metadata = { title: "Forgot password | Majemu" };

export default function Page() {
  return <RecoverForm />;
}
