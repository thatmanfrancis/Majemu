"use client";

import { useState } from "react";
import { Choice } from "@/components/dash/kit";
import { money, monthName, nearMonth, shortMoney } from "@/lib/dash/display";

type Month = { month: string; moneyIn: string; moneyOut: string };

const naira = (minor: string) => Number(minor) / 100;

/** A round number for the top of the chart, with two round numbers under it. */
function roundTop(most: number) {
  const least = Math.max(most, 3) / 3;
  const ten = 10 ** Math.floor(Math.log10(least));
  return 3 * ten * [1, 2, 2.5, 5, 10].find((size) => size * ten >= least)!;
}

const add = (months: Month[], key: "moneyIn" | "moneyOut") => months.reduce((sum, month) => sum + BigInt(month[key]), 0n);

/** Money in and out by month. Pointing at a month or tapping it shows its amounts. */
export function Flow({ months, currency }: { months: Month[]; currency: string }) {
  const [range, setRange] = useState("6");
  const [picked, setPicked] = useState("");
  const now = months[months.length - 1].month;
  const year = now.slice(0, 4);
  const shown =
    range === "this" ? months.filter(({ month }) => month.startsWith(year)) : range === "last" ? months.filter(({ month }) => !month.startsWith(year)) : months.slice(-Number(range));
  const at = shown.find(({ month }) => month === picked) ?? shown[shown.length - 1];
  const show = (amount: string | bigint) => money(amount, currency);
  const name = (month: string) => `${nearMonth(month)}${month === now ? " so far" : ""}`;
  const left = ({ moneyIn, moneyOut }: Month) => BigInt(moneyIn) - BigInt(moneyOut);
  const top = roundTop(Math.max(...shown.flatMap(({ moneyIn, moneyOut }) => [naira(moneyIn), naira(moneyOut)])));
  const lines = [0, 1, 2, 3];

  return (
    <section className="panel">
      <div className="apart">
        <h2>Money in and out</h2>
        <div className="range">
          <Choice
            label="Show"
            hidden
            value={range}
            onChange={(event) => {
              setRange(event.target.value);
              setPicked("");
            }}
          >
            <option value="6">Last 6 months</option>
            <option value="12">Last 12 months</option>
            <option value="this">This year</option>
            <option value="last">Last year</option>
          </Choice>
        </div>
      </div>
      <div className="reading" aria-live="polite">
        <small>{name(at.month)}</small>
        <dl>
          <div>
            <dt className="key full">Came in</dt>
            <dd>{show(at.moneyIn)}</dd>
          </div>
          <div>
            <dt className="key half">Went out</dt>
            <dd>{show(at.moneyOut)}</dd>
          </div>
          <div>
            <dt>Left</dt>
            <dd>{show(left(at))}</dd>
          </div>
        </dl>
      </div>
      <div className={shown.length > 6 ? "chart many" : "chart"}>
        <div className="scale" aria-hidden="true">
          {lines.map((line) => (
            <span key={line} style={{ bottom: `${(line / 3) * 100}%` }}>
              {line ? shortMoney((top * line) / 3, currency) : "0"}
            </span>
          ))}
        </div>
        <div className="months" style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
          {lines.map((line) => (
            <hr key={line} style={{ top: `calc((1 - ${line} / 3) * var(--tall))` }} />
          ))}
          {shown.map((month) => (
            <button
              key={month.month}
              type="button"
              className="month"
              aria-pressed={month === at}
              aria-label={`${name(month.month)}: ${show(month.moneyIn)} came in, ${show(month.moneyOut)} went out, ${show(left(month))} left`}
              onClick={() => setPicked(month.month)}
              onPointerEnter={(event) => event.pointerType === "mouse" && setPicked(month.month)}
              onFocus={() => setPicked(month.month)}
            >
              <span className="bars">
                <i className="full" style={{ height: `${(naira(month.moneyIn) / top) * 100}%` }} />
                <i className="half" style={{ height: `${(naira(month.moneyOut) / top) * 100}%` }} />
              </span>
              <span className="name">
                {monthName(`${month.month}-01`)[0]}
                <span>{monthName(`${month.month}-01`).slice(1, 3)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {shown.length > 1 && (
        <small>
          In these {shown.length} months, {show(add(shown, "moneyIn"))} came in and {show(add(shown, "moneyOut"))} went out.
        </small>
      )}
    </section>
  );
}
