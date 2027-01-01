import type { Metadata } from "next";
import Link from "next/link";
import { AddIdea, IdeaList } from "@/components/admin/ideas";
import { Groups, Pages, Top } from "@/components/admin/list-parts";
import { ListSearch } from "@/components/admin/search";
import { listIdeas } from "@/lib/admin/data";
import { readQuery } from "@/lib/admin/display";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Ideas" };

const path = "/admin/ideas";

export default async function IdeasPage({ searchParams }: PageProps<"/admin/ideas">) {
  await requireAdmin();
  const { search, page: asked, show } = readQuery(await searchParams);
  const shown = show === "live";
  const { rows, waiting, published, page, pages } = await listIdeas({ shown, search, page: asked });
  return (
    <>
      <Top trail={[{ name: "Ideas" }]} />
      <section className="list">
        <h1 className="unseen">Ideas</h1>
        <p className="soft">
          What people want built next. The ones you approve go on the <Link href="/community">community page</Link>.
        </p>
        <Groups
          path={path}
          show={shown ? "live" : ""}
          search={search}
          groups={[
            { key: "", name: "Not on the page", size: waiting },
            { key: "live", name: "On the page", size: published },
          ]}
        />
        <ListSearch label="Search ideas" title={shown ? "Most coins first" : "Newest first"}>
          <AddIdea />
        </ListSearch>
        {rows.length ? <IdeaList rows={rows} /> : <p className="soft">{search ? "Nothing found. Try another word." : shown ? "The community page has no ideas yet." : "You’ve read them all. New suggestions show here."}</p>}
        <Pages path={path} parts={{ show: shown ? "live" : undefined, q: search }} page={page} pages={pages} />
      </section>
    </>
  );
}
