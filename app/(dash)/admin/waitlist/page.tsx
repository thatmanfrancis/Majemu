import type { Metadata } from "next";
import { Top } from "@/components/admin/list-parts";
import { WaitlistPage } from "@/components/admin/waitlist";
import { groupings } from "@/lib/admin/crowd";
import { getWaitlistEntry, readWaitlist } from "@/lib/admin/data";
import { listPath, readQuery } from "@/lib/admin/display";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Waitlist" };

export default async function Page({ searchParams }: PageProps<"/admin/waitlist">) {
  await requireAdmin();
  const query = readQuery(await searchParams);
  const by = groupings.find((one) => one === query.by) ?? "role";
  const [list, person] = await Promise.all([readWaitlist({ search: query.search, by, pick: query.show, page: query.page }), getWaitlistEntry(query.person)]);
  const group = list.groups[by].find(({ key }) => key === list.pick);
  return (
    <>
      <Top trail={[{ name: "Waitlist", href: listPath("/admin/waitlist", { by: by === "role" ? undefined : by }) }, ...(group ? [{ name: group.name }] : [])]} />
      {list.everyone ? (
        <WaitlistPage list={list} by={by} search={query.search} person={person} />
      ) : (
        <section className="list">
          <h1>Nobody is waiting yet</h1>
          <p className="soft">People who sign up on the home page show here.</p>
        </section>
      )}
    </>
  );
}
