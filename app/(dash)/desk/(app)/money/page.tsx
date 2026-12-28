import type { Metadata } from "next";
import { Activity, MonthPicker } from "@/components/dash/activity";
import { Ranks } from "@/components/dash/ages";
import { Columns } from "@/components/dash/columns";
import { BigAmount, PageHead, Picture } from "@/components/dash/kit";
import { Split } from "@/components/dash/split";
import { categoryPath, money, monthName, showMonth } from "@/lib/dash/display";
import { openBusiness } from "@/lib/dash/session";
import { currentFinancialMonth, getFinancialOverview, getMonthlyFlow, getSpending, listFinancialActivity } from "@/lib/financial-overview";
import { financialMonthSchema } from "@/validations/expenses";

export const metadata: Metadata = { title: "Money" };

export default async function MoneyPage({ searchParams }: PageProps<"/desk/money">) {
  const { user, business, base } = await openBusiness("manage");
  const now = currentFinancialMonth();
  const month = financialMonthSchema.catch(now).parse((await searchParams).month);
  const [year, at] = month.split("-").map(Number);
  // The chosen month and the five before it.
  const first = new Date(Date.UTC(year, at - 6, 1)).toISOString().slice(0, 7);
  const [overview, activity, flow, spending] = await Promise.all([
    getFinancialOverview(business.id, user.id, month),
    listFinancialActivity(business.id, user.id, { month }),
    getMonthlyFlow(business.id, user.id, first, month, business.currency),
    getSpending(business.id, user.id, month, business.currency),
  ]);
  const moved = flow!.some(({ moneyIn, moneyOut }) => moneyIn !== "0" || moneyOut !== "0");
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
      <PageHead title="Money" lead="What came in and what went out">
        <MonthPicker month={month} now={now} />
        <a className="light" href={`${base}/finances/export?month=${month}`} download>
          Download CSV
        </a>
      </PageHead>
      <section className={moved ? "hero black cash" : "hero black"}>
        {!moved && <Picture name="coins" priority />}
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
        {moved && <Columns months={flow!} currency={business.currency} />}
      </section>
      <div className="pair month-parts">
        <section className="panel went">
          <h2>Where it went</h2>
          <Split totals={totals} tall />
          <div className="tiles parts">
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
        <section className="panel">
          <h2>Biggest costs</h2>
          {spending!.length ? (
            <Ranks rows={spending!.map(({ category, amount }) => ({ name: category, amount, href: categoryPath(category) }))} currency={business.currency} />
          ) : (
            <p className="soft">Nothing spent in {monthName(`${month}-01`)}.</p>
          )}
        </section>
      </div>
      <Activity key={month} endpoint={`${base}/finances/activity?month=${month}`} first={activity!} month={showMonth(month)} />
    </>
  );
}
