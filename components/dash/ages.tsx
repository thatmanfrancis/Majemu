import Link from "next/link";
import { money } from "@/lib/dash/display";

/** What is still owed, cut up by when it's due: a bar, and the amounts under it. */
export function Ages({ late, soon, later, currency }: { late: bigint; soon: bigint; later: bigint; currency: string }) {
  const ages = [
    { name: "late", title: "Late", amount: late },
    { name: "soon", title: "Next 7 days", amount: soon },
    { name: "later", title: "Later", amount: later },
  ];
  return (
    <div>
      <div className="ages" aria-hidden="true">
        {ages.map(({ name, amount }) => amount > 0n && <i key={name} className={name} style={{ flex: Number(amount) }} />)}
      </div>
      <dl>
        {ages.map(({ name, title, amount }) => (
          <div key={name}>
            <dt className={`key ${name}`}>{title}</dt>
            <dd>{money(amount, currency)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** How an amount compares with the biggest one in its list. The dark part is late. */
export const Bar = ({ amount, dark = 0n, most }: { amount: bigint; dark?: bigint; most: bigint }) => (
  <span className="rank" aria-hidden="true">
    {dark > 0n && <i className="full" style={{ width: `${(Number(dark) / Number(most)) * 100}%` }} />}
    {amount > dark && <i className="half" style={{ width: `${(Number(amount - dark) / Number(most)) * 100}%` }} />}
  </span>
);

/** Amounts by name, biggest first, each with a bar. Past `most` lines, the rest are added up in the last one. */
export function Ranks({ rows, currency, most: lines = 4, rest = "Everything else" }: { rows: { name: string; amount: string | bigint; href?: string }[]; currency: string; most?: number; rest?: string }) {
  const named = rows.length > lines ? rows.slice(0, lines - 1) : rows;
  const others = rows.slice(named.length);
  const shown = [...named, ...(others.length ? [{ name: rest, amount: others.reduce((sum, { amount }) => sum + BigInt(amount), 0n), href: undefined }] : [])];
  const most = shown.reduce((top, { amount }) => (BigInt(amount) > top ? BigInt(amount) : top), 1n);
  return (
    <ul className="ranks">
      {shown.map(({ name, amount, href }) => (
        <li key={name}>
          <b title={name}>{href ? <Link href={href}>{name}</Link> : name}</b>
          <b className="number">{money(amount, currency)}</b>
          <Bar amount={BigInt(amount)} most={most} />
        </li>
      ))}
    </ul>
  );
}
