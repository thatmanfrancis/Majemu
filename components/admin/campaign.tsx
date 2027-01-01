"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/admin/icons";
import { Alert, AreaField, Ask, Field, IconButton } from "@/components/admin/kit";
import { picturePath, PicturePick } from "@/components/admin/write";
import { Problem, useChange } from "@/components/dash/kit";
import { toast } from "@/components/dash/toast";
import type { CampaignDetail } from "@/lib/admin/data";
import { audienceNames, campaignStates, counted, number } from "@/lib/admin/display";
import { explain, requestJson } from "@/lib/client-api";
import { showTime } from "@/lib/dash/display";
import { fillName, writeLetter } from "@/lib/email/letter";
import { audiences, bodyLength, missing, subjectLength, type CampaignDraft } from "@/validations/admin";

const path = "/api/admin/campaigns";
/** How long to wait after the last letter before saving. */
const pause = 1000;
const notes = {
  WAITLIST: "People who joined on the website.",
  ACCOUNTS: "Everyone whose account is open and who confirmed their email.",
  EVERYONE: "The waitlist and people with an account. Someone who is in both gets one email.",
};

/** The email as an inbox shows it. It is the same HTML that goes out. */
function Preview({ subject, body, pictureId, audience, address }: Omit<CampaignDraft, "aboutLaunch"> & { address: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { html } = writeLetter({
    body: body || "Your message shows here.",
    name: "Ada Obi",
    picture: pictureId && picturePath(pictureId),
    footer: { why: audience === "ACCOUNTS" ? "You get this because you have a Majemu account." : "You get this because you joined the Majemu waitlist.", unsubscribe: "#" },
    address,
  });
  useEffect(() => {
    const element = frame.current!;
    const page = element.contentDocument!;
    page.open();
    page.write(html);
    page.close();
    const fit = () => (element.style.height = `${page.documentElement.scrollHeight}px`);
    element.style.height = "0";
    fit();
    page.querySelector("img")?.addEventListener("load", fit);
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [html]);
  return (
    <section className="letter" aria-label="Preview">
      <h2>{fillName(subject, "Ada Obi") || "No subject yet"}</h2>
      {/* Without scripts, so nothing that somebody pastes in can run. */}
      <iframe ref={frame} title="The email" sandbox="allow-same-origin" tabIndex={-1} />
    </section>
  );
}

type Sizes = Record<CampaignDraft["audience"], number>;

/** Writes a campaign. Every change saves itself. */
export function Composer({ campaign, sizes: counts, aDay, address, email }: { campaign: ({ id: string } & CampaignDraft) | null; sizes: { launch: Sizes; news: Sizes }; aDay: number; address: string; email: string }) {
  const router = useRouter();
  const { busy, problem, run, setProblem } = useChange();
  const [draft, setDraft] = useState<CampaignDraft>({ subject: campaign?.subject ?? "", body: campaign?.body ?? "", pictureId: campaign?.pictureId ?? null, audience: campaign?.audience ?? "WAITLIST", aboutLaunch: campaign?.aboutLaunch ?? true });
  const sizes = draft.aboutLaunch ? counts.launch : counts.news;
  const [state, setState] = useState<"saved" | "saving" | "unsaved" | "new">(campaign ? "saved" : "new");
  const [asking, setAsking] = useState<"send" | "delete">();
  const id = useRef(campaign?.id);
  const latest = useRef(draft);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** One save at a time, so that an old one can't land on top of a newer one or start a second draft. */
  const save = () => {
    clearTimeout(timer.current);
    const turn = line.current.then(async () => {
      const now = latest.current;
      setState("saving");
      try {
        const answer = await requestJson<{ id: string }>(id.current ? `${path}/${id.current}` : path, { method: id.current ? "PUT" : "POST", body: now });
        if (!id.current) {
          id.current = answer.id;
          // Only the address changes, so that nobody loses their place while typing.
          history.replaceState(null, "", `/admin/campaigns/${answer.id}`);
        }
        if (latest.current === now) setState("saved");
      } catch (error) {
        setState("unsaved");
        throw error;
      }
    });
    line.current = turn.catch(() => undefined);
    return turn;
  };
  const change = (part: Partial<CampaignDraft>) => {
    latest.current = { ...latest.current, ...part };
    setDraft(latest.current);
    setState("saving");
    setProblem("");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save().catch((error) => setProblem(explain(error))), pause);
  };
  const act = (action: "test" | "send") => async () => {
    const problem = missing(latest.current);
    if (problem) throw new Problem(problem);
    await save();
    return (await requestJson<{ message: string }>(`${path}/${id.current}`, { method: "POST", body: { action } })).message;
  };
  const addName = () => {
    const box = message.current!.querySelector("textarea")!;
    const { selectionStart: from, selectionEnd: to, value } = box;
    change({ body: `${value.slice(0, from)}{name}${value.slice(to)}` });
    box.focus();
    requestAnimationFrame(() => box.setSelectionRange(from + 6, from + 6));
  };

  const people = sizes[draft.audience];
  const days = Math.ceil(people / aDay);
  return (
    <div className="compose">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const problem = missing(draft);
          setProblem(problem);
          if (!problem) setAsking("send");
        }}
      >
        <header className="bar-line">
          <h1 className="unseen">{campaign ? "Your draft" : "New campaign"}</h1>
          <h2>Who gets it</h2>
          <small role="status">{{ saved: "Saved", saving: "Saving…", unsaved: "Not saved", new: "" }[state]}</small>
          {state !== "new" && id.current && <IconButton name="trash" label="Delete this draft" onClick={() => setAsking("delete")} />}
        </header>
        <fieldset className="who-gets">
          <legend className="unseen">Who gets it</legend>
          {audiences.map((one) => (
            <label key={one}>
              <input type="radio" name="audience" className="unseen" checked={draft.audience === one} onChange={() => change({ audience: one })} />
              <b>{number(sizes[one])}</b>
              <span>{audienceNames[one]}</span>
            </label>
          ))}
          <p className="hint">{notes[draft.audience]} People who unsubscribed are left out.</p>
        </fieldset>
        {draft.audience !== "ACCOUNTS" && (
          <label className="tick">
            <input type="checkbox" className="unseen" checked={draft.aboutLaunch} onChange={({ target }) => change({ aboutLaunch: target.checked })} />
            <i>
              <Icon name="check" size={18} />
            </i>
            <span>
              <b>This is about the launch</b>
              <small>Untick it for any other news. Then it skips people who joined the waitlist before the form said we send news.</small>
            </span>
          </label>
        )}
        <Field label="Subject" maxLength={subjectLength} value={draft.subject} onChange={({ target }) => change({ subject: target.value })} />
        <div ref={message}>
          <AreaField label="Message" rows={10} maxLength={bodyLength} value={draft.body} onChange={({ target }) => change({ body: target.value })} />
          <button type="button" className="chip" onClick={addName}>
            <Icon name="plus" size={18} />
            Their first name
          </button>
        </div>
        <PicturePick id={draft.pictureId} onChange={(pictureId) => change({ pictureId })} />
        <Alert>{!asking && problem}</Alert>
        <div className="two">
          <button type="button" className="btn" disabled={busy} onClick={() => run(act("test"))}>
            <Icon name="eye" size={20} />
            Test on me
          </button>
          <button className="btn go" disabled={busy || !people}>
            <Icon name="send" size={20} />
            Send
          </button>
        </div>
        <p className="hint">The test goes to {email}.</p>
      </form>
      <Preview {...draft} address={address} />
      {asking === "send" && (
        <Ask
          title={`Send to ${counted(people, "person", "people")}?`}
          yes="Send it"
          icon="send"
          busy={busy}
          problem={problem}
          onYes={async () => {
            if (await run(act("send"))) router.replace(`/admin/campaigns/${id.current}`);
          }}
          onClose={() => (setProblem(""), setAsking(undefined))}
        >
          {days > 1 ? `It goes to ${number(aDay)} people a day, so it takes about ${days} days. ` : "It starts within a few minutes. "}
          You can pause it, but what has gone out can’t be taken back.
        </Ask>
      )}
      {asking === "delete" && (
        <Ask
          title="Delete this draft?"
          yes="Delete"
          icon="trash"
          no="Keep"
          risky
          busy={busy}
          problem={problem}
          onYes={async () => {
            clearTimeout(timer.current);
            try {
              await line.current;
              await requestJson(`${path}/${id.current}`, { method: "DELETE" });
              toast("Draft deleted.");
              router.replace("/admin/campaigns");
              router.refresh();
            } catch (error) {
              setProblem(explain(error));
            }
          }}
          onClose={() => (setProblem(""), setAsking(undefined))}
        >
          This can’t be undone.
        </Ask>
      )}
    </div>
  );
}

/** More dots than this are too small to see on a phone. */
const mostDots = 400;

/** A campaign that has started, with a dot for each person that lights up as their email goes. */
export function Progress({ campaign, aDay, address, late }: { campaign: CampaignDetail; aDay: number; address: string; late: boolean }) {
  const router = useRouter();
  const { busy, problem, run } = useChange();
  const { id, subject, body, pictureId, audience, status, people, sent, waiting, failed, skipped, startedAt, finishedAt } = campaign;
  const sending = status === "SENDING";
  useEffect(() => {
    if (!sending) return;
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), 20_000);
    return () => clearInterval(timer);
  }, [sending, router]);
  const aDot = Math.max(1, Math.ceil(people / mostDots));
  const dots = Math.ceil(people / aDot);
  const lit = Math.round((sent / Math.max(1, people)) * dots);
  const bad = Math.min(dots - lit, Math.ceil((failed / Math.max(1, people)) * dots));
  const days = Math.ceil(waiting / aDay);
  const act = (action: "pause" | "resume") => run(async () => (await requestJson<{ message: string }>(`${path}/${id}`, { method: "POST", body: { action } })).message);
  return (
    <>
      <section className="hero going">
        <div>
          <div>
            <h1 className="unseen">{subject}</h1>
            <p className="lead">{campaignStates[status]}</p>
            <p>{audienceNames[audience]}</p>
          </div>
          <p className="tally">
            <b>{number(sent)}</b> of {number(people)} sent
          </p>
          {(sending || status === "PAUSED") && (
            <IconButton name={sending ? "pause" : "play"} label={sending ? "Pause" : "Carry on sending"} className="turn" disabled={busy} onClick={() => act(sending ? "pause" : "resume")} />
          )}
        </div>
        <div className="lights" aria-hidden="true">
          {Array.from({ length: dots }, (_, index) => (
            <i key={index} className={index < lit ? "lit" : index < lit + bad ? "bad" : undefined} />
          ))}
        </div>
      </section>
      <div className="cols">
        <section>
          <h2>How it’s going</h2>
          <Alert>{problem}</Alert>
          {late && sending && <Alert>Nothing is going out, because the server’s timer hasn’t run in the last hour. Ask whoever looks after the server to check it.</Alert>}
          <dl className="facts">
            {[
              ["Started", startedAt ? showTime(startedAt) : "Not yet"],
              finishedAt ? ["Finished", showTime(finishedAt)] : ["Finishes", status === "PAUSED" ? "Once you carry on" : days > 1 ? `In about ${days} days` : "Within a day"],
              ["Didn’t go", number(failed)],
              ["Left or unsubscribed since", number(skipped)],
            ].map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <Preview subject={subject} body={body} pictureId={pictureId} audience={audience} address={address} />
      </div>
    </>
  );
}
