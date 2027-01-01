"use client";

import { useRouter } from "next/navigation";
import { startTransition, useMemo, useOptimistic, useState, type CSSProperties } from "react";
import { Icon, type Sign } from "@/components/admin/icons";
import { Ask, IconButton, Modal } from "@/components/admin/kit";
import { Cut, Pages } from "@/components/admin/list-parts";
import { ListSearch } from "@/components/admin/search";
import { WriteButton, WriteTo } from "@/components/admin/write";
import { useChange } from "@/components/dash/kit";
import { packCrowd, type Dot, type Grouping } from "@/lib/admin/crowd";
import type { Waitlist, WaitlistPerson } from "@/lib/admin/data";
import { counted, listPath, number, showAgo, whatTheyDo } from "@/lib/admin/display";
import { requestJson } from "@/lib/client-api";
import { initials, showTime } from "@/lib/dash/display";

const path = "/admin/waitlist";
const ways: { by: Grouping; name: string; label: string; icon: Sign }[] = [
  { by: "role", name: "Work", label: "Group by what they do", icon: "bag" },
  { by: "country", name: "Country", label: "Group by country", icon: "globe" },
  { by: "joined", name: "Joined", label: "Group by when they joined", icon: "clock" },
];

type Props = { list: Waitlist; by: Grouping; search: string; person: WaitlistPerson | null };

/** The whole waitlist page. What it shows is in the address, and the screen moves first while the server catches up. */
export function WaitlistPage({ list, by: savedBy, search, person: savedPerson }: Props) {
  const router = useRouter();
  const [view, show] = useOptimistic({ by: savedBy, pick: list.pick, person: savedPerson });
  const [removing, setRemoving] = useState<{ id: string; name: string }>();
  const [writing, setWriting] = useState(false);
  const { by, pick, person } = view;
  const settled = by === savedBy && pick === list.pick;
  const address = (parts: { by?: Grouping; show?: string; page?: number; person?: string }) =>
    listPath(path, { q: search, by: by === "role" ? undefined : by, show: pick, page: list.page > 1 ? list.page : undefined, ...parts });

  const regroup = (next: { by: Grouping; pick: string }) =>
    startTransition(() => {
      show({ ...next, person: null });
      router.push(address({ by: next.by === "role" ? undefined : next.by, show: next.pick, page: undefined }), { scroll: false });
    });
  const open = (id: string) => startTransition(() => router.push(address({ person: id }), { scroll: false }));
  const close = () =>
    startTransition(() => {
      show({ ...view, person: null });
      router.push(address({}), { scroll: false });
    });

  const groups = list.groups[by];
  const group = groups.find(({ key }) => key === pick);
  const colour = (key: string) => `var(--dot-${groups.findIndex((one) => one.key === key)})`;
  return (
    <>
      <section className="stage" aria-label="Everyone on the waitlist">
        <div className="words">
          <h1>{group ? `${counted(search ? group.size : group.people, "person", "people")}${search ? " found" : ""}` : `${counted(list.everyone, "person", "people")} waiting`}</h1>
          <p>
            {group
              ? search
                ? `Out of ${number(group.people)}.`
                : `${Math.round((group.people / list.everyone) * 100)}% of the waitlist.`
              : `${number(list.week)} joined in the last 7 days.`}
            {list.peopleADot > 1 && ` One dot for every ${list.peopleADot} people.`}
          </p>
        </div>
        <div className="by" role="group" aria-label="Group people">
          {ways.map((way) => (
            <button key={way.by} type="button" aria-label={way.label} data-tip={way.label} aria-pressed={way.by === by} onClick={() => regroup({ by: way.by, pick: "" })}>
              <Icon name={way.icon} size={20} />
              {way.by === by && <span>{way.name}</span>}
            </button>
          ))}
        </div>
        <Crowd list={list} by={by} pick={pick} colour={colour} onPick={(key) => regroup({ by, pick: key })} onOpen={open} />
        {group && (
          <button type="button" className="ic back" aria-label="Show everyone" data-tip="Show everyone" onClick={() => regroup({ by, pick: "" })}>
            <Icon name="left" />
          </button>
        )}
      </section>

      <section className="wrap" aria-busy={!settled}>
        <ListSearch label="Name, email or country" title="Newest first">
          <a className="ic" href="/api/admin/waitlist/export" download aria-label="Download the whole list" data-tip="Download the whole list">
            <Icon name="download" />
          </a>
        </ListSearch>
        {list.rows.length ? (
          <table className="people">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Work</th>
                <th scope="col" className="mid">
                  Country
                </th>
                <th scope="col" className="date">
                  Joined
                </th>
                <th scope="col" className="acts-2">
                  <span className="unseen">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((entry) => (
                <tr key={entry.id}>
                  <th scope="row">
                    <button type="button" className="who" onClick={() => open(entry.id)}>
                      <span className="av" aria-hidden="true">
                        {initials(entry.name)}
                      </span>
                      <span>
                        <b title={entry.name}>{entry.name}</b>
                        <small title={entry.email}>{entry.email}</small>
                      </span>
                    </button>
                  </th>
                  <td>
                    <Cut>{whatTheyDo(entry)}</Cut>
                  </td>
                  <td className="mid">
                    <Cut>{entry.country}</Cut>
                  </td>
                  <td>{showAgo(entry.createdAt)}</td>
                  <td className="keep">
                    <div className="end">
                      <WriteButton person={{ kind: "waitlist", ...entry }} />
                      <IconButton name="trash" size={20} label={`Remove ${entry.name}`} data-tip="Remove" onClick={() => setRemoving(entry)} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="soft">Nobody here. Try another word or group.</p>
        )}
        <Pages path={path} parts={{ q: search, by: savedBy === "role" ? undefined : savedBy, show: list.pick }} page={list.page} pages={list.pages} />
      </section>

      {person && !removing && !writing && <Person person={person} onClose={close} onWrite={() => setWriting(true)} onRemove={() => setRemoving(person)} />}
      {person && writing && <WriteTo person={{ kind: "waitlist", ...person }} onClose={() => setWriting(false)} />}
      {removing && (
        <Remove
          {...removing}
          onClose={() => setRemoving(undefined)}
          onGone={() => {
            setRemoving(undefined);
            if (person) close();
          }}
        />
      )}
    </>
  );
}

function Crowd({ list, by, pick, colour, onPick, onOpen }: { list: Waitlist; by: Grouping; pick: string; colour: (key: string) => string; onPick: (key: string) => void; onOpen: (id: string) => void }) {
  const { dots, matches } = list;
  const groups = list.groups[by];
  const { shown, spots, places, dot, phoneDot } = useMemo(() => packCrowd(dots, groups, by, pick), [dots, groups, by, pick]);
  const bright = useMemo(() => matches && new Set(matches), [matches]);
  return (
    <div className="crowd" style={{ "--wide-dot": dot, "--phone-dot": phoneDot } as CSSProperties}>
      {dots.map((one: Dot, index) => {
        const spot = spots[index];
        const place = places.get(one.in[by]);
        return (
          // The list below has everyone too, so the keyboard skips the dots.
          <button
            key={one.id}
            type="button"
            className="dot"
            tabIndex={-1}
            aria-hidden="true"
            title={one.name}
            data-away={spot ? undefined : ""}
            data-faint={spot && bright && !bright.has(one.id) ? "" : undefined}
            onClick={() => onOpen(one.id)}
            style={{ "--x": place?.x ?? "50%", "--phone-x": place?.phoneX ?? "50%", "--phone-y": place?.phoneY ?? "250px", "--dx": spot?.x ?? 0, "--dy": spot?.y ?? 0, background: colour(one.in[by]) } as CSSProperties}
          />
        );
      })}
      {!pick &&
        shown.map(({ key, name, size }) => {
          const place = places.get(key)!;
          return (
            <button key={key} type="button" className="tag" aria-label={`Only ${name}, ${size}`} onClick={() => onPick(key)} style={{ "--x": place.x, "--phone-x": place.phoneX, "--phone-y": place.phoneLabel } as CSSProperties}>
              <b>{number(size)}</b>
              <span>{name}</span>
            </button>
          );
        })}
    </div>
  );
}

function Person({ person, onClose, onWrite, onRemove }: { person: WaitlistPerson; onClose: () => void; onWrite: () => void; onRemove: () => void }) {
  return (
    <Modal kind="side" label={person.name} onClose={onClose}>
      <div className="whose">
        <span className="av large" aria-hidden="true">
          {initials(person.name)}
        </span>
        <IconButton name="close" label="Close" onClick={onClose} />
      </div>
      <div>
        <h2>{person.name}</h2>
        <p className="soft">{person.email}</p>
      </div>
      <p className="quote">“{person.useCase}”</p>
      <dl className="facts">
        {[
          ["Work", whatTheyDo(person)],
          ["Country", person.country],
          ["Joined", showTime(person.createdAt)],
          ["Place in line", number(person.place)],
        ].map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="acts">
        <button type="button" className="btn go" onClick={onWrite}>
          <Icon name="mail" />
          Write
        </button>
        <button type="button" className="btn" aria-label={`Remove ${person.name}`} data-tip="Remove" onClick={onRemove}>
          <Icon name="trash" />
        </button>
      </div>
    </Modal>
  );
}

function Remove({ id, name, onClose, onGone }: { id: string; name: string; onClose: () => void; onGone: () => void }) {
  const { busy, problem, run } = useChange();
  const remove = async () => {
    const gone = await run(async () => {
      await requestJson(`/api/admin/waitlist/${id}`, { method: "DELETE" });
      return `${name} is off the waitlist.`;
    });
    if (gone) onGone();
  };
  return (
    <Ask title={`Remove ${name}?`} yes="Remove" icon="trash" no="Keep" risky busy={busy} problem={problem} onYes={remove} onClose={onClose}>
      This deletes what they sent and can’t be undone. They can join again, at the end of the line.
    </Ask>
  );
}
