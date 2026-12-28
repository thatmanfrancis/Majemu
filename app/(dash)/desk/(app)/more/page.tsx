import { redirect } from "next/navigation";

/** More was a page for a short time. It is a drawer now, so an old link opens Home. */
export default function MorePage() {
  redirect("/desk");
}
