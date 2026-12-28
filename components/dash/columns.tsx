import type { CSSProperties } from "react";
import { money, monthName, nearMonth } from "@/lib/dash/display";

type Month = { month: string; moneyIn: string; moneyOut: string };

/** Money in and out for a few months, on a black panel. White is money in and gray is money out. */
export function Columns({ months, currency }: { months: Month[]; currency: string }) {
  const most = Math.max(...months.flatMap(({ moneyIn, moneyOut }) => [Number(moneyIn), Number(moneyOut)]), 1);
  const tall = (amount: string) => ({ height: `${(Number(amount) / most) * 100}%` });
  return (
    <figure className="columns">
      <figcaption>
        <span className="key in">Came in</span>
        <span className="key out">Went out</span>
      </figcaption>
      <ol>
        {months.map(({ month, moneyIn, moneyOut }, index) => (
          <li key={month} style={{ "--turn": index } as CSSProperties}>
            <span aria-hidden="true">
              <i style={tall(moneyIn)} />
              <i style={tall(moneyOut)} />
            </span>
            <small aria-hidden="true">{monthName(`${month}-01`).slice(0, 3)}</small>
            <span className="unseen">
              {nearMonth(month)}: {money(moneyIn, currency)} came in, {money(moneyOut, currency)} went out
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
