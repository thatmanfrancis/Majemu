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
