import type { Metadata } from "next";
import { Activity, MonthPicker } from "@/components/dash/activity";
import { BigAmount, PageHead, Picture } from "@/components/dash/kit";
import { Split } from "@/components/dash/split";
import { money, monthName, showMonth } from "@/lib/dash/display";
import { openBusiness } from "@/lib/dash/session";
import { currentFinancialMonth, getFinancialOverview, listFinancialActivity } from "@/lib/financial-overview";
import { financialMonthSchema } from "@/validations/expenses";

export const metadata: Metadata = { title: "Money" };

export default async function MoneyPage({ searchParams }: PageProps<"/desk/money">) {
  const { user, business, base } = await openBusiness("manage");
  const now = currentFinancialMonth();
  const month = financialMonthSchema.catch(now).parse((await searchParams).month);
  const [overview, activity] = await Promise.all([getFinancialOverview(business.id, user.id, month), listFinancialActivity(business.id, user.id, { month })]);
  const totals = overview!.totals.find(({ currency }) => currency === business.currency)!;
  const show = (amount: string) => money(amount, business.currency);
  const parts = [
    ["Came in", totals.moneyIn, null],
    ["Left", totals.netCashFlow, "full"],
    ["Spent", totals.expenses, "half"],
    ["Refunded", totals.refunds, ""],
  ] as const;

  return (
    <>
      <PageHead title="Money">
        <MonthPicker month={month} now={now} />
        <a className="light" href={`${base}/finances/export?month=${month}`} download>
          Download CSV
        </a>
      </PageHead>
      <section className="hero black">
        <Picture name="coins" priority />
        <div>
          <p>
            {totals.netCashFlow.startsWith("-") ? "Spent more than came in, in" : "Left in"} {monthName(`${month}-01`)}
          </p>
          <BigAmount>{show(totals.netCashFlow)}</BigAmount>
        </div>
        <p>
          {totals.outstandingInvoices === "0"
            ? "Nobody owes you anything right now."
            : `${show(totals.outstandingInvoices)} more is owed to you, across every month.`}
        </p>
      </section>
      <section className="card" style={{ gap: 22 }}>
        <h2>Where it went</h2>
        <Split totals={totals} tall />
        <div className="tiles">
          {parts.map(([name, amount, kind]) => (
            <div key={name}>
              <small className={kind === null ? undefined : `key ${kind}`}>{name}</small>
              <p className="big small" style={{ marginTop: 4 }}>
                {show(amount)}
              </p>
            </div>
          ))}
        </div>
      </section>
      <Activity key={month} endpoint={`${base}/finances/activity?month=${month}`} first={activity!} month={showMonth(month)} />
    </>
  );
}
