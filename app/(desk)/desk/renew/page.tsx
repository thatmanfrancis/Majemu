import type { Metadata } from "next";
import { RenewForm } from "@/components/desk/forms";

export const metadata: Metadata = { title: "New password | Majemu" };

export default function Page() {
  return <RenewForm />;
}
