"use client";

import { useState } from "react";
import { Icon } from "@/components/admin/icons";
import { Alert, AreaField, Ask, IconButton, Modal } from "@/components/admin/kit";
import { useChange } from "@/components/dash/kit";
import type { IdeaRow } from "@/lib/admin/data";
import { counted, number, showAgo } from "@/lib/admin/display";
import { requestJson } from "@/lib/client-api";
import { ideaLength } from "@/validations/community";

const patch = (id: string, body: { title?: string; published?: boolean }) => requestJson(`/api/admin/ideas/${id}`, { method: "PATCH", body });

export function AddIdea() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton name="plus" label="Add an idea" onClick={() => setOpen(true)} />
      {open && <IdeaForm onClose={() => setOpen(false)} />}
    </>
  );
}

export const IdeaList = ({ rows }: { rows: IdeaRow[] }) => (
  <table className="people ideas">
    <thead>
      <tr>
        <th scope="col">Idea</th>
        <th scope="col" className="date">
          {rows[0].publishedAt ? "Coins" : "From"}
        </th>
        <th scope="col" className="date mid">
          {rows[0].publishedAt ? "On the page" : "Added"}
        </th>
        <th scope="col" className="acts-3">
          <span className="unseen">Actions</span>
        </th>
      </tr>
    </thead>
    <tbody>
      {rows.map((idea) => (
        <IdeaLine key={idea.id} idea={idea} />
      ))}
    </tbody>
  </table>
);

function IdeaLine({ idea }: { idea: IdeaRow }) {
  const { busy, problem, run, setProblem } = useChange();
  const [open, setOpen] = useState<"words" | "away">();
  const { id, title, publishedAt, suggested, createdAt, coins } = idea;
  const close = () => (setOpen(undefined), setProblem(""));
  const putOn = () =>
    run(async () => {
      await patch(id, { published: true });
      return "It’s on the community page.";
    });
  const takeAway = async () => {
    const done = await run(async () => {
      if (publishedAt) await patch(id, { published: false });
      else await requestJson(`/api/admin/ideas/${id}`, { method: "DELETE" });
      return publishedAt ? "It’s off the community page." : "Idea deleted.";
    });
    if (done) close();
  };
  return (
    <tr>
      <th scope="row">
        <div className="who">
          <span className="sq">
            <Icon name="idea" />
          </span>
          <span>
            <b title={title}>{title}</b>
            <small className="phone">{publishedAt ? counted(coins, "coin") : `${suggested ? "Suggested" : "Added by us"} ${showAgo(createdAt, true)}`}</small>
          </span>
        </div>
        {!open && <Alert>{problem}</Alert>}
      </th>
      <td>{publishedAt ? number(coins) : suggested ? "A visitor" : "Us"}</td>
      <td className="mid">{showAgo(publishedAt ?? createdAt)}</td>
      <td className="keep">
      <div className="end">
        <IconButton name="pen" size={20} label={`Reword ${title}`} data-tip="Reword" onClick={() => setOpen("words")} />
        {!publishedAt && <IconButton name="check" size={20} label={`Put ${title} on the page`} data-tip="Put it on the page" disabled={busy} onClick={putOn} />}
        <IconButton name={publishedAt ? "hide" : "trash"} size={20} label={`${publishedAt ? "Take off" : "Delete"} ${title}`} data-tip={publishedAt ? "Take it off the page" : "Delete"} onClick={() => setOpen("away")} />
      </div>
      {open === "words" && <IdeaForm idea={idea} onClose={close} />}
      {open === "away" && (
        <Ask
          title={publishedAt ? "Take it off the page?" : "Delete this idea?"}
          yes={publishedAt ? "Take it off" : "Delete"}
          icon={publishedAt ? "hide" : "trash"}
          no="Keep"
          risky={!publishedAt}
          busy={busy}
          problem={problem}
          onYes={takeAway}
          onClose={close}
        >
          {publishedAt ? "People get their coins back to use on other ideas. You can put it on again later." : "This can’t be undone."}
        </Ask>
      )}
      </td>
    </tr>
  );
}

/** Words for an idea. A new one goes straight onto the page. */
function IdeaForm({ idea, onClose }: { idea?: IdeaRow; onClose: () => void }) {
  const { busy, problem, run } = useChange();
  const name = idea ? "Reword this idea" : "Add an idea";
  const save = async (form: HTMLFormElement) => {
    const title = String(new FormData(form).get("title")).replace(/\s+/g, " ").trim();
    const saved = await run(async () => {
      if (idea) await patch(idea.id, { title });
      else await requestJson("/api/admin/ideas", { method: "POST", body: { title } });
      return idea ? "Idea saved." : "It’s on the community page.";
    });
    if (saved) onClose();
  };
  return (
    <Modal kind="ask" label={name} onClose={onClose}>
      <h2>{name}</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save(event.currentTarget);
        }}
      >
        <AreaField label="The idea" name="title" required data-first minLength={ideaLength.min} maxLength={ideaLength.max} hint="Keep it short. Everyone on the community page sees these words." defaultValue={idea?.title} />
        <Alert>{problem}</Alert>
        <div className="two">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn go" disabled={busy}>
            <Icon name="check" size={20} />
            {idea ? "Save" : "Add"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
