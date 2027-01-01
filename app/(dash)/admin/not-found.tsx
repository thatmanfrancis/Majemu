import Link from "next/link";
import { Icon } from "@/components/admin/icons";
import { Top } from "@/components/admin/list-parts";

export default function NotFound() {
  return (
    <>
      <Top trail={[{ name: "Not found" }]} />
      <section className="list lost">
        <h1>We can’t find that one.</h1>
        <p className="soft">It may have been deleted, or the link is wrong.</p>
        <Link className="btn go" href="/admin">
          <Icon name="home" size={20} />
          Go home
        </Link>
      </section>
    </>
  );
}
