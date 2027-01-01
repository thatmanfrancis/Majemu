"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/admin/icons";
import { Alert, AreaField, Field, IconButton, Modal } from "@/components/admin/kit";
import { Problem, useChange } from "@/components/dash/kit";
import { explain, requestJson } from "@/lib/client-api";
import { initials } from "@/lib/dash/display";
import { bodyLength, missing, subjectLength, type Message } from "@/validations/admin";

/** Emails are 560 wide, and twice that stays sharp. */
const widest = 1120;
const tallest = 1600;
/** It travels inside every copy, so it has to be light. */
const enough = 600 * 1024;

const drawn = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));

/** Makes a picture light enough to email. */
async function shrink(file: File) {
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    const by = Math.min(1, widest / image.naturalWidth, tallest / image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * by));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * by));
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.75, 0.6, 0.45]) {
      const jpeg = await drawn(canvas, quality);
      if (jpeg && jpeg.size <= enough) return jpeg;
    }
  } catch {
    // Falls through to the message below.
  } finally {
    URL.revokeObjectURL(address);
  }
  throw new Problem("We couldn’t use that picture. Try a PNG or a JPEG.");
}

export const picturePath = (id: string) => `/api/admin/pictures/${id}`;

/** Adds one picture to the top of an email, and shows it. */
export function PicturePick({ id, onChange }: { id: string | null; onChange: (id: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const add = async (file: File) => {
    setBusy(true);
    setProblem("");
    try {
      const picture = await shrink(file);
      const response = await fetch("/api/admin/pictures", { method: "POST", headers: { "Content-Type": picture.type }, body: picture });
      const answer = await response.json().catch(() => null);
      if (!response.ok || !answer) throw new Problem(answer?.message ?? "The picture didn’t go through. Try again.");
      onChange(answer.id);
    } catch (error) {
      setProblem(error instanceof Problem ? error.message : explain(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <div className={id ? "pick has" : "pick"}>
        <label>
          {/* Only admins can open it, so next/image can't fetch it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {id ? <img src={picturePath(id)} alt="The picture in this email" /> : <Icon name="picture" />}
          <span>{busy ? "Adding it…" : id ? "Change picture" : "Add a picture"}</span>
          <input
            type="file"
            accept="image/*"
            className="unseen"
            disabled={busy}
            onChange={({ target }) => {
              const file = target.files?.[0];
              // Lets the same picture be picked again after something went wrong.
              target.value = "";
              if (file) void add(file);
            }}
          />
        </label>
        {id && <IconButton name="trash" size={20} label="Remove the picture" onClick={() => onChange(null)} />}
      </div>
      <Alert>{problem}</Alert>
    </div>
  );
}

export type Person = { kind: Message["to"]["kind"]; id: string; name: string; email: string };

/** Writes to one person. It goes out through Majemu's own email, and their answer comes to the contact address. */
export function WriteTo({ person, onClose }: { person: Person; onClose: () => void }) {
  const { busy, problem, run, setProblem } = useChange();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [pictureId, setPictureId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  // The same for every try at this message, so that a second tap can't send it twice.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const written = Boolean(subject.trim() || body.trim() || pictureId);
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setProblem("");
    setRequestId(crypto.randomUUID());
  };
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (leaving) keep.current?.focus();
  }, [leaving]);
  const close = () => (busy ? undefined : written && !leaving ? setLeaving(true) : onClose());
  const send = async () => {
    const sent = await run(async () => {
      const problem = missing({ subject, body });
      if (problem) throw new Problem(problem);
      const message: Message = { to: { kind: person.kind, id: person.id }, requestId, subject, body, pictureId };
      return (await requestJson<{ message: string }>("/api/admin/messages", { method: "POST", body: message })).message;
    });
    if (sent) onClose();
  };
  return (
    <Modal kind="ask" wide label={`Write to ${person.name}`} onClose={close}>
      <div className="whose">
        <span className="av" aria-hidden="true">
          {initials(person.name)}
        </span>
        <span>
          <b>{person.name}</b>
          <small>{person.email}</small>
        </span>
        <IconButton name="close" label="Close" onClick={close} />
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <Field label="Subject" data-first maxLength={subjectLength} value={subject} onChange={({ target }) => change(setSubject)(target.value)} />
        <AreaField label="Message" rows={7} maxLength={bodyLength} value={body} onChange={({ target }) => change(setBody)(target.value)} />
        <PicturePick id={pictureId} onChange={change(setPictureId)} />
        <Alert>{problem}</Alert>
        {leaving ? (
          <div className="two" role="group" aria-label="Throw this message away?">
            <button type="button" className="btn" ref={keep} onClick={() => setLeaving(false)}>
              Keep writing
            </button>
            <button type="button" className="btn red" onClick={onClose}>
              <Icon name="trash" size={20} />
              Throw away
            </button>
          </div>
        ) : (
          <button className="btn go" disabled={busy}>
            <Icon name="send" size={20} />
            {busy ? "Sending…" : "Send"}
          </button>
        )}
      </form>
    </Modal>
  );
}

/** The envelope beside a person. */
export function WriteButton({ person, icon = "mail" }: { person: Person; icon?: "mail" | "right" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton name={icon} size={20} label={`Write to ${person.name}`} data-tip="Write" onClick={() => setOpen(true)} />
      {open && <WriteTo person={person} onClose={() => setOpen(false)} />}
    </>
  );
}
