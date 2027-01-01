import Link from "next/link";
import type { CSSProperties } from "react";
import { Icon, type Sign } from "@/components/admin/icons";
import { Top } from "@/components/admin/list-parts";
import { countWaiting, getOverview } from "@/lib/admin/data";
import { counted, listPath, number } from "@/lib/admin/display";
import { requireAdmin } from "@/lib/admin/session";
import { showDay } from "@/lib/dash/display";

export default async function AdminHome() {
  await requireAdmin();
  const [waiting, seen] = await Promise.all([countWaiting(), getOverview()]);
  const week = seen.days.slice(-7).reduce((sum, { people }) => sum + people, 0);
  const most = Math.max(1, ...seen.days.map(({ people }) => people));
  const best = seen.days.findLastIndex(({ people }) => people === most);
  const needs: { key: string; icon: Sign; title: string; text: string; href: string; label: string }[] = [];
  if (waiting.ideas) needs.push({ key: "ideas", icon: "idea", title: counted(waiting.ideas, "new idea"), text: "Not on the community page yet", href: "/admin/ideas", label: "Read the ideas" });
  if (waiting.emails) needs.push({ key: "emails", icon: "mail", title: `${counted(waiting.emails, "email")} didn’t go`, text: "Tried several times each", href: "/admin/emails", label: "See the emails" });
  return (
    <>
      <Top />
      <section className="hero">
        <div>
          <div>
            <h1>On the waitlist</h1>
            <p>{week ? `${number(week)} joined in the last 7 days` : "Nobody new in the last 7 days"}</p>
          </div>
          <Link className="big" href="/admin/waitlist" aria-label={`${number(seen.waitlist)} people, open the waitlist`}>
            {number(seen.waitlist)}
          </Link>
        </div>
        <ol className="bars" aria-label="People who joined on each of the last 14 days">
          {seen.days.map(({ date, people }, index) => (
            <li key={date} className={people && index === best ? "hot" : undefined}>
              <span>{number(people)}</span>
              <i style={{ "--share": people / most } as CSSProperties} />
              <span>
                <span aria-hidden="true">{"SMTWTFS"[new Date(date).getUTCDay()]}</span>
                <span className="unseen">{showDay(date, true)}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <div className="cols">
        <section>
          <h2>Needs you</h2>
          {needs.length ? (
            <ul>
              {needs.map(({ key, icon, title, text, href, label }) => (
                <li key={key} className="line">
                  <span className="sq">
                    <Icon name={icon} />
                  </span>
                  <span>
                    <b>{title}</b>
                    <small>{text}</small>
                  </span>
                  <Link className="ic solid" href={href} aria-label={label} data-tip={label}>
                    <Icon name="right" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="soft">Nothing right now.</p>
          )}
        </section>
        <section>
          <h2>In the app</h2>
          <ul>
            <li className="line">
              <span className="sq">
                <Icon name="people" />
              </span>
              <span>
                <b>Accounts</b>
                <small>{seen.unconfirmed ? `${number(seen.unconfirmed)} never confirmed their email` : "Everyone confirmed their email"}</small>
              </span>
              <span className="num">{number(seen.accounts)}</span>
            </li>
            <li className="line">
              <span className="sq">
                <Icon name="shop" />
              </span>
              <span>
                <b>Businesses</b>
                <small>{seen.sharing ? `${number(seen.sharing)} ${seen.sharing === 1 ? "has" : "have"} shared an invoice` : "None has shared an invoice yet"}</small>
              </span>
              <span className="num">{number(seen.businesses)}</span>
            </li>
          </ul>
        </section>
      </div>
      {seen.latest.length > 0 && (
        <section className="need">
          <h2>What new people need</h2>
          <ul>
            {seen.latest.map(({ id, name, useCase }) => (
              <li key={id}>
                <Link href={listPath("/admin/waitlist", { person: id })}>
                  <span>“{useCase}”</span>
                  <b>{name}</b>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
