import type { Metadata } from "next";
import { EmailList } from "@/components/admin/emails";
import { Groups, Pages, Top } from "@/components/admin/list-parts";
import { ListSearch } from "@/components/admin/search";
import { listEmails } from "@/lib/admin/data";
import { readQuery } from "@/lib/admin/display";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Emails" };

const path = "/admin/emails";

export default async function EmailsPage({ searchParams }: PageProps<"/admin/emails">) {
  await requireAdmin();
  const { search, page: asked, show } = readQuery(await searchParams);
  const queued = show === "waiting";
  const { rows, failed, waiting, page, pages } = await listEmails({ waiting: queued, search, page: asked });
  return (
    <>
      <Top trail={[{ name: "Emails" }]} />
      <section className="list">
        <h1 className="unseen">Emails</h1>
        <p className="soft">Invoices, receipts, reminders and invites. Sign-in codes, password links and waitlist emails aren’t listed.</p>
        <Groups
          path={path}
          show={queued ? "waiting" : ""}
          search={search}
          groups={[
            { key: "", name: "Didn’t go", size: failed },
            { key: "waiting", name: "On the way", size: waiting },
          ]}
        />
        <ListSearch label="Email or business" title={queued ? "Next to go first" : "Newest first"} />
        {rows.length ? <EmailList rows={rows} waiting={queued} /> : <p className="soft">{search ? "Nothing found. Try another word." : queued ? "Nothing in the queue." : "Every email went out."}</p>}
        <Pages path={path} parts={{ show: queued ? "waiting" : undefined, q: search }} page={page} pages={pages} />
      </section>
    </>
  );
}
