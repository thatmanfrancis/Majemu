import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CloseAccount, ReopenAccount } from "@/components/admin/accounts";
import { Icon } from "@/components/admin/icons";
import { Top } from "@/components/admin/list-parts";
import { WriteButton } from "@/components/admin/write";
import { getBusiness } from "@/lib/admin/data";
import { counted, listPath, number } from "@/lib/admin/display";
import { requireAdmin } from "@/lib/admin/session";
import { readPlans } from "@/lib/plan-details";
import { showMoment } from "@/lib/dash/display";

export const metadata: Metadata = { title: "Business" };

const banks = { checked: "Added, with payments checked", added: "Added", none: "Not added yet" };

export default async function BusinessPage({ params }: PageProps<"/admin/businesses/[businessId]">) {
  await requireAdmin();
  const business = await getBusiness((await params).businessId);
  if (!business) notFound();
  const { name, owner, counts, bank, lastShared, failedEmails, subscription } = business;
  const plan = subscription && (await readPlans()).find(({ key }) => key === subscription.plan);
  const used = [
    { name: "Invoices shared", amount: counts.invoices, text: counts.invoices ? `${number(counts.paid)} paid in full` : undefined },
    { name: "Quotes shared", amount: counts.quotes },
    { name: "Drafts", amount: counts.drafts },
    { name: "Clients", amount: counts.clients },
    { name: "Items", amount: counts.items },
    { name: "Expenses", amount: counts.expenses },
  ];
  const facts = [
    { name: "Owner", value: owner.name ?? "No name" },
    { name: "Email", value: `${owner.email ?? "None"}${owner.emailVerified ? "" : " (not confirmed)"}` },
    { name: "Signs in with", value: owner.signsInWith.join(" and ") || "Nothing yet" },
    { name: "Account made", value: showMoment(owner.createdAt, true) },
    { name: "Team", value: counts.members ? `The owner and ${counted(counts.members, "other")}` : "Only the owner" },
    { name: "Bank account", value: banks[bank] },
    { name: "Plan", value: plan && subscription ? `${plan.name}${subscription.status === "ACTIVE" ? "" : subscription.status === "PAST_DUE" ? ", payment late" : ", ended"}` : "None yet" },
  ];
  const person = owner.name ?? owner.email ?? "this person";
  return (
    <>
      <Top trail={[{ name: "Businesses", href: "/admin/businesses" }, { name }]} />
      <section className="hero shop">
        <div>
          <h1 className="unseen">{name}</h1>
          <p className="lead">
            {business.workspaceType === "ORGANIZATION" ? "Business" : "Freelancer"}. {lastShared ? `Last shared something on ${showMoment(lastShared, true)}.` : "Hasn’t shared an invoice or quote yet."}
          </p>
        </div>
        <ul>
          {used.map(({ name, amount, text }) => (
            <li key={name}>
              <b>{number(amount)}</b>
              <span>{name}</span>
              {text && <small>{text}</small>}
            </li>
          ))}
        </ul>
      </section>
      <div className="cols">
        <section>
          <h2>About them</h2>
          <dl className="facts">
            {facts.map(({ name, value }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2>What you can do</h2>
          <ul>
            {failedEmails > 0 && (
              <li className="line">
                <span className="sq">
                  <Icon name="again" />
                </span>
                <span>
                  <b>{counted(failedEmails, "email")} didn’t go out</b>
                  <small>They may not know.</small>
                </span>
                <Link className="ic solid" href={listPath("/admin/emails", { q: name.slice(0, 100) })} aria-label="See the emails" data-tip="See the emails">
                  <Icon name="right" />
                </Link>
              </li>
            )}
            {owner.email && (
              <li className="line">
                <span className="sq">
                  <Icon name="mail" />
                </span>
                <span>
                  <b>Write to the owner</b>
                  <small>{owner.email}</small>
                </span>
                <div className="end">
                  <WriteButton icon="right" person={{ kind: "account", id: owner.id, name: person, email: owner.email }} />
                </div>
              </li>
            )}
            <li className="line">
              <span className="sq">
                <Icon name={owner.deletedFrom ? "unlock" : "lock"} />
              </span>
              <span>
                <b>{owner.deletedFrom ? "This account is closed" : "Close the owner’s account"}</b>
                <small>
                  {owner.deletedFrom
                    ? `Private records are deleted on ${showMoment(owner.deletedFrom, true)}. Until then, you can open it again.`
                    : "Locks it now, and deletes what is private after 30 days."}
                </small>
              </span>
              <div className="end">
                {owner.deletedFrom ? <ReopenAccount id={owner.id} name={person} /> : <CloseAccount id={owner.id} name={person} businesses={owner.ownedBusinesses.map(({ name }) => name)} />}
              </div>
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
