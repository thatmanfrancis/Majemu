import type { Metadata } from "next";
import Link from "next/link";
import { AccountList } from "@/components/admin/accounts";
import { Cut, Groups, Pages, Top } from "@/components/admin/list-parts";
import { ListSearch } from "@/components/admin/search";
import { countAccounts, listAccounts, listBusinesses } from "@/lib/admin/data";
import { counted, number, readQuery, showAgo } from "@/lib/admin/display";
import { requireAdmin } from "@/lib/admin/session";
import { initials } from "@/lib/dash/display";

export const metadata: Metadata = { title: "Businesses" };

const path = "/admin/businesses";

export default async function BusinessesPage({ searchParams }: PageProps<"/admin/businesses">) {
  await requireAdmin();
  const { search, page: asked, show: wanted } = readQuery(await searchParams);
  const show = wanted === "without" || wanted === "closed" ? wanted : "";
  const sizes = await countAccounts();
  return (
    <>
      <Top trail={[{ name: "Businesses" }]} />
      <section className="list">
        <h1 className="unseen">Businesses</h1>
        <p className="soft">Who uses Majemu, and how much. Their clients and amounts stay private to them.</p>
        <Groups
          path={path}
          show={show}
          search={search}
          groups={[
            { key: "", name: "Businesses", size: sizes.businesses },
            { key: "without", name: "No business yet", size: sizes.without },
            { key: "closed", name: "Closed", size: sizes.closed },
          ]}
        />
        <ListSearch label={show ? "Name or email" : "Business, owner or email"} title={show === "closed" ? "Deleted soonest first" : "Newest first"} />
        {show ? <Accounts closed={show === "closed"} search={search} asked={asked} /> : <Businesses search={search} asked={asked} />}
      </section>
    </>
  );
}

async function Accounts({ closed, search, asked }: { closed: boolean; search: string; asked: number }) {
  const { rows, page, pages } = await listAccounts({ closed, search, page: asked });
  return (
    <>
      {rows.length ? (
        <AccountList rows={rows} closed={closed} />
      ) : (
        <p className="soft">{search ? "Nobody found. Check the spelling." : closed ? "No closed accounts. They stay here for 30 days, in case you need to open one again." : "Everyone with an account has a business."}</p>
      )}
      <Pages path={path} parts={{ show: closed ? "closed" : "without", q: search }} page={page} pages={pages} />
    </>
  );
}

async function Businesses({ search, asked }: { search: string; asked: number }) {
  const { rows, page, pages } = await listBusinesses({ search, page: asked });
  return (
    <>
      {rows.length ? (
        <table className="people">
          <thead>
            <tr>
              <th scope="col">Business</th>
              <th scope="col">Owner</th>
              <th scope="col" className="date mid">
                Started
              </th>
              <th scope="col" className="date">
                Last shared
              </th>
              <th scope="col" className="size">
                Invoices
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, name, workspaceType, onboardingCompletedAt, owner, shared, lastShared }) => (
              <tr key={id}>
                <th scope="row">
                  <Link className="who" href={`${path}/${id}`}>
                    <span className="av" aria-hidden="true">
                      {initials(name)}
                    </span>
                    <span>
                      <b title={name}>{name}</b>
                      <small>{workspaceType === "ORGANIZATION" ? "Business" : "Freelancer"}</small>
                      <small className="phone">{shared ? `${counted(shared, "invoice")} shared` : "Nothing shared yet"}</small>
                    </span>
                  </Link>
                </th>
                <td>
                  <Cut>{owner.name ?? "No name"}</Cut>
                  <small>
                    <Cut>{owner.email ?? ""}</Cut>
                  </small>
                </td>
                <td className="mid">{onboardingCompletedAt ? showAgo(onboardingCompletedAt) : "Not known"}</td>
                <td>{lastShared ? showAgo(lastShared) : "Never"}</td>
                <td className="size">
                  <span className="num">{number(shared)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="soft">{search ? "Nothing found. Check the spelling." : "No businesses yet. They show here once someone names theirs."}</p>
      )}
      <Pages path={path} parts={{ q: search }} page={page} pages={pages} />
    </>
  );
}
