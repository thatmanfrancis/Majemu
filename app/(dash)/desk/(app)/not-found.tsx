import Link from "next/link";
import { PageHead } from "@/components/dash/kit";

export default function NotFound() {
  return (
    <>
      <PageHead title="We can’t find that one." lead="It may belong to another business, or the link is wrong." />
      <Link className="button" style={{ alignSelf: "flex-start" }} href="/desk/invoices">
        See your invoices
      </Link>
    </>
  );
}
