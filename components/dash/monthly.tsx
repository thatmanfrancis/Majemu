"use client";

import Link from "next/link";
import { useState } from "react";
import { Day } from "@/components/dash/day";
import { Icon } from "@/components/dash/icons";
import { Alert, BigAmount, Choice, Confirm, Drawer, PageHead, Picture, Problem, Text, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import { money, monthName, showDay, today, count } from "@/lib/dash/display";

type Schedule = {
  id: string;
  nextIssueDate: Date;
  paused: boolean;
  endedAt: Date | null;
  sent: number;
  templateId: string;
  currency: string;
  total: string;
  client: string;
  what: string;
};
type Draft = { id: string; number: string; total: string; currency: string; client: string; email: string | null };

/** The same day in later months, or the last day of a shorter month. The server works it out the same way. */
function laterDates(first: string) {
  const start = new Date(first);
  if (Number.isNaN(start.getTime())) return [];
  return [1, 2, 3].map((later) => {
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + later + 1, 0));
    end.setUTCDate(Math.min(start.getUTCDate(), end.getUTCDate()));
    return end;
  });
}

export function Monthly({ schedules, drafts, base, draft }: { schedules: Schedule[]; drafts: Draft[]; base: string; draft?: string }) {
  const { busy, problem, run, setProblem } = useChange();
  const [adding, setAdding] = useState(drafts.some(({ id }) => id === draft));
  const [ending, setEnding] = useState<Schedule>();
  const [chosen, setChosen] = useState(draft ?? drafts[0]?.id ?? "");
  const [first, setFirst] = useState(today);
  const template = drafts.find(({ id }) => id === chosen);

  const change = (schedule: Schedule, action: "PAUSE" | "RESUME" | "SKIP" | "END", done: string) =>
    run(async () => {
      await requestJson(`${base}/recurring-invoices/${schedule.id}`, { method: "PATCH", body: { action } });
      return done;
    });
  const start = async () => {
    const started = await run(async () => {
      if (!template) throw new Problem("Pick a draft to copy.");
      if (!template.email) throw new Problem(`Add an email for ${template.client} first. Monthly invoices go out by email.`);
      await requestJson(`${base}/recurring-invoices`, { method: "POST", body: { templateId: template.id, nextIssueDate: first } });
      return `It’s set. The first one goes out ${showDay(first, true)}.`;
    });
    if (started) setAdding(false);
  };
  const live = schedules.filter(({ paused, endedAt }) => !paused && !endedAt);
  const paused = schedules.filter(({ paused, endedAt }) => paused && !endedAt);
  const next = [...live].sort((one, other) => one.nextIssueDate.getTime() - other.nextIssueDate.getTime());
  const add = () => {
    setProblem("");
    setChosen(drafts[0]?.id ?? "");
    setAdding(true);
  };

  return (
    <>
      <PageHead title="Monthly invoices" lead="Set it once. It goes out by email on the same day each month.">
        {schedules.length > 0 && (
          <button type="button" className="button" onClick={add}>
            <Icon name="plus" />
            Set one up
          </button>
        )}
      </PageHead>
      {!adding && !ending && <Alert>{problem}</Alert>}
      {live.length > 0 && (
        <div className="pair figures">
          <section className="panel black still">
            <div>
              <p>Goes out every month</p>
              <BigAmount>
                {money(
                  live.reduce((sum, { total, currency }) => (currency === live[0].currency ? sum + BigInt(total) : sum), 0n),
                  live[0].currency,
                )}
              </BigAmount>
            </div>
            <p>
              {count(live.length, "invoice")}, sent for you.{paused.length > 0 && ` ${count(paused.length, "is", "are")} paused.`}
            </p>
          </section>
          <section className="panel agreed">
            <h2>Going out next</h2>
            <ul className="rows full">
              {next.slice(0, 3).map(({ id, client, total, currency, nextIssueDate }) => (
                <li key={id}>
                  <span>
                    <b title={client}>{client}</b>
                    <small>{money(total, currency)}</small>
                  </span>
                  <b>{showDay(nextIssueDate)}</b>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      {schedules.length ? (
        <div className="cards">
          {schedules.map((schedule) => (
            <article className="card" key={schedule.id}>
              <div className="apart start">
                <div>
                  <b>{schedule.client}</b>
                  <small>{schedule.what}</small>
                </div>
                {schedule.endedAt ? (
                  <span className="status void">Ended</span>
                ) : schedule.paused ? (
                  <span className="status paused">Paused</span>
                ) : (
                  <span className="status on">On</span>
                )}
              </div>
              <div>
                <small>{schedule.endedAt ? "Sent in all" : schedule.paused ? "Waiting at" : "Next one goes out"}</small>
                <p className="big">{schedule.endedAt ? count(schedule.sent, "invoice") : showDay(schedule.nextIssueDate, true)}</p>
              </div>
              <div className="apart">
                <b className="number">{money(schedule.total, schedule.currency)}</b>
                <small>{schedule.endedAt ? "each month" : `every month, ${schedule.sent} sent`}</small>
              </div>
              {!schedule.endedAt && (
                <div className="row last acts">
                  {schedule.paused ? (
                    <button type="button" className="button little" disabled={busy} onClick={() => change(schedule, "RESUME", "It’s on again.")}>
                      Resume
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="light little"
                        disabled={busy}
                        onClick={() => change(schedule, "PAUSE", "Paused. Nothing goes out until you resume it.")}
                      >
                        Pause
                      </button>
                      <button
                        type="button"
                        className="light little"
                        disabled={busy}
                        onClick={() => change(schedule, "SKIP", `${monthName(schedule.nextIssueDate)} is skipped.`)}
                      >
                        Skip {monthName(schedule.nextIssueDate)}
                      </button>
                    </>
                  )}
                  <Link className="light little" href={`/desk/invoices/${schedule.templateId}`}>
                    Edit
                  </Link>
                  <button type="button" className="link" onClick={() => (setProblem(""), setEnding(schedule))}>
                    End
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <section className="hero empty black">
          <Picture name="paper" />
          <p className="big">Same work every month?</p>
          <div className="stack">
            <p style={{ maxWidth: "38ch" }}>Write the invoice once. Majemu sends a new one each month, with its own number and reminders.</p>
            <button type="button" className="light" onClick={add}>
              Set one up
            </button>
          </div>
        </section>
      )}

      {adding && (
        <Drawer
          title="Set up a monthly invoice"
          onClose={() => setAdding(false)}
          onSubmit={start}
          problem={problem}
          foot={
            drafts.length ? (
              <>
                <button type="button" className="light" onClick={() => setAdding(false)}>
                  Not now
                </button>
                <button className="button" disabled={busy}>
                  Start
                </button>
              </>
            ) : (
              <Link className="button" href="/desk/invoices/new">
                Write a draft
              </Link>
            )
          }
        >
          {drafts.length ? (
            <>
              <Choice
                label="Copy this draft"
                hint="Each new invoice starts from this draft."
                value={chosen}
                onChange={(event) => setChosen(event.target.value)}
              >
                {drafts.map(({ id, client, total, currency }) => (
                  <option key={id} value={id}>
                    {client}, {money(total, currency)}
                  </option>
                ))}
              </Choice>
              <Day label="First one goes out" required min={today()} value={first} onChange={(event) => setFirst(event.target.value)} />
              <div className="card black">
                <p>After that</p>
                <p className="big" style={{ lineHeight: 1.3, fontSize: 28 }}>
                  {laterDates(first).map((date) => (
                    <span key={date.getTime()} style={{ display: "block" }}>
                      {showDay(date, true)}
                    </span>
                  ))}
                </p>
                <small>
                  {template?.email
                    ? `Each goes to ${template.email}, with its own number and reminders.`
                    : `${template?.client ?? "This client"} has no email yet, so add one first.`}
                </small>
              </div>
            </>
          ) : (
            <p>Monthly invoices copy a draft. Write one first, save it, then come back here.</p>
          )}
        </Drawer>
      )}
      {ending && (
        <Confirm
          title="End this one?"
          yes="End it"
          busy={busy}
          problem={problem}
          onClose={() => setEnding(undefined)}
          onYes={async () => (await change(ending, "END", "Ended. No more go out.")) && setEnding(undefined)}
        >
          {ending.client} won’t get any more of these. You can’t start this one again, but you can set up a new one.
        </Confirm>
      )}
    </>
  );
}
