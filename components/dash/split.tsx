import { money } from "@/lib/dash/display";

type Totals = { currency: string; moneyIn: string; expenses: string; refunds: string; netCashFlow: string };

/** What came in, cut into what is left, what was spent and what went back. */
export function Split({ totals, listed, tall }: { totals: Totals; listed?: boolean; tall?: boolean }) {
  const show = (amount: string) => money(amount, totals.currency);
  const left = BigInt(totals.netCashFlow) > 0n ? totals.netCashFlow : "0";
  const parts = [
    { name: "Left", kind: "full", amount: left, shown: totals.netCashFlow },
    { name: "Spent", kind: "half", amount: totals.expenses, shown: totals.expenses },
    { name: "Refunded", kind: "", amount: totals.refunds, shown: totals.refunds },
  ];
  const any = parts.some(({ amount }) => amount !== "0");
  return (
    <>
      <div
        className={tall ? "meter tall" : "meter"}
        style={{ height: tall ? 56 : 34 }}
        role="img"
        aria-label={parts.map(({ name, shown }) => `${name} ${show(shown)}`).join(", ")}
      >
        {any ? (
          parts.filter(({ amount }) => amount !== "0").map(({ name, kind, amount }) => <i key={name} className={kind} style={{ flex: Number(amount) }} />)
        ) : (
          <i style={{ flex: 1 }} />
        )}
      </div>
      {listed && (
        <ul className="list tight">
          {parts.map(({ name, kind, shown }) => (
            <li key={name}>
              <span className={`key ${kind}`}>{name}</span>
              <span className="number">{show(shown)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
