import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/admin/icons";
import { Cut, Groups, Pages, Top } from "@/components/admin/list-parts";
import { PlanCards } from "@/components/admin/plans";
import { ListSearch } from "@/components/admin/search";
import { countSubscribers, listSubscribers } from "@/lib/admin/data";
import { readQuery } from "@/lib/admin/display";
import { requireAdmin } from "@/lib/admin/session";
import { initials, showMoment } from "@/lib/dash/display";
import { readPlans } from "@/lib/plan-details";
import { naira } from "@/lib/plans";

export const metadata: Metadata = { title: "Plans" };

const path = "/admin/plans";

export default async function PlansPage({ searchParams }: PageProps<"/admin/plans">) {
  await requireAdmin();
  const { search, page: asked, show: wanted } = readQuery(await searchParams);
  const show = wanted === "late" || wanted === "ended" ? wanted : "";
  const [plans, subscribers, list] = await Promise.all([
    readPlans(),
    countSubscribers(),
    listSubscribers({ status: show === "late" ? "PAST_DUE" : show === "ended" ? "CANCELED" : "ACTIVE", search, page: asked }),
  ]);
  const { rows, active, late, ended, page, pages } = list;
  return (
    <>
      <Top trail={[{ name: "Plans" }]} />
      <section className="list">
        <h1 className="unseen">Plans</h1>
        {plans.every(({ price }) => price !== null) && (
          <p className="note">
            Every plan has a price. The pricing page promised the waitlist an email when that happens. <Link href="/admin/campaigns/new">Write it</Link>
          </p>
        )}
        <PlanCards plans={plans.map((plan) => ({ ...plan, subscribers: subscribers[plan.key] ?? 0 }))} />
        <Groups
          path={path}
          show={show}
          search={search}
          groups={[
            { key: "", name: "Subscribed", size: active },
            { key: "late", name: "Payment late", size: late },
            { key: "ended", name: "Ended", size: ended },
          ]}
        />
        <ListSearch label="Business, owner or email" title={show === "ended" ? "Ended" : "Renews soonest first"} />
        {rows.length ? (
          <table className="people">
            <thead>
              <tr>
                <th scope="col">Business</th>
                <th scope="col">Owner</th>
                <th scope="col" className="date">
                  Plan
                </th>
                <th scope="col" className="date mid">
                  A month
                </th>
                <th scope="col" className="date">
                  {show === "ended" ? "Ran until" : "Renews"}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, plan: key, renewsAt, business }) => {
                const plan = plans.find((one) => one.key === key);
                return (
                  <tr key={id}>
                    <th scope="row">
                      <Link className="who" href={`/admin/businesses/${business.id}`}>
                        <span className="av" aria-hidden="true">
                          {initials(business.name)}
                        </span>
                        <span>
                          <b title={business.name}>{business.name}</b>
                          <small className="phone">{renewsAt ? `${show === "ended" ? "Until" : "Renews"} ${showMoment(renewsAt)}` : business.owner.email}</small>
                        </span>
                      </Link>
                    </th>
                    <td>
                      <Cut>{business.owner.name ?? business.owner.email ?? "No name"}</Cut>
                    </td>
                    <td className="keep">
                      <b>{plan?.name ?? key}</b>
                    </td>
                    <td className="mid">{plan?.price ? naira(plan.price) : "Not set"}</td>
                    <td>{renewsAt ? showMoment(renewsAt) : "Not known"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="none">
            <Icon name="card" size={28} />
            <p>{search ? "Nothing found. Check the spelling." : show === "late" ? "Nobody is late." : show === "ended" ? "Nobody has left." : "Nobody is subscribed yet."}</p>
            {!search && !show && <p className="soft">Businesses can’t pay for a plan yet, so everyone uses Majemu free. They show here once paying is built.</p>}
          </div>
        )}
        <Pages path={path} parts={{ show: show || undefined, q: search }} page={page} pages={pages} />
      </section>
    </>
  );
}
