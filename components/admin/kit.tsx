"use client";

import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Icon, type Sign } from "@/components/admin/icons";

/** A button that is only an icon. Its name is read out, and shows when someone points at it. */
export function IconButton({ name, label, size, solid, className = "", ...button }: { name: Sign; label: string; size?: number; solid?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`ic ${solid ? "solid" : ""} ${className}`} aria-label={label} data-tip={label} {...button}>
      <Icon name={name} size={size} />
    </button>
  );
}

export const Alert = ({ children }: { children?: ReactNode }) =>
  children ? (
    <p role="alert" className="wrong">
      {children}
    </p>
  ) : null;

type Labelled = { label: string; hint?: ReactNode };
const described = (id: string, hint: ReactNode) => (hint ? `${id}-hint` : undefined);
const Hint = ({ id, children }: { id: string; children: ReactNode }) =>
  children ? (
    <p className="hint" id={`${id}-hint`}>
      {children}
    </p>
  ) : null;

/** A box whose label rests inside it, then moves up onto its top line. The CSS needs the label after the box, and a placeholder that isn't empty. */
export function Field({ label, hint, icon, ...input }: Labelled & { icon?: Sign } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div>
      <div className={icon ? "fl sr" : "fl"}>
        {icon && <Icon name={icon} />}
        <input id={id} placeholder=" " aria-describedby={described(id, hint)} {...input} />
        <label htmlFor={id}>{label}</label>
      </div>
      <Hint id={id}>{hint}</Hint>
    </div>
  );
}

export function AreaField({ label, hint, ...input }: Labelled & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div>
      <div className="fl">
        <textarea id={id} rows={3} placeholder=" " aria-describedby={described(id, hint)} {...input} />
        <label htmlFor={id}>{label}</label>
      </div>
      <Hint id={id}>{hint}</Hint>
    </div>
  );
}

export function SelectField({ label, hint, ...input }: Labelled & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div>
      <div className="fl">
        <select id={id} aria-describedby={described(id, hint)} {...input} />
        <label htmlFor={id}>{label}</label>
        <span className="chev">
          <Icon name="down" size={20} />
        </span>
      </div>
      <Hint id={id}>{hint}</Hint>
    </div>
  );
}

/** A window over the page. `ask` is a small question, `side` a person, `find` the search, and `low` the phone's menu. */
export function Modal({ kind, wide, label, onClose, children }: { kind: "ask" | "side" | "find" | "low"; wide?: boolean; label: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    element.querySelector<HTMLElement>("[data-first]")?.focus();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`over ${kind}${wide ? " wide" : ""}`}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The dialog itself is only hit outside its box.
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="box">{children}</div>
    </dialog>
  );
}

/** Asks before something that can't be taken back at once. */
export function Ask({
  title,
  yes,
  icon,
  no = "Cancel",
  risky,
  busy,
  problem,
  onYes,
  onClose,
  children,
}: {
  title: string;
  yes: string;
  icon: Sign;
  no?: string;
  risky?: boolean;
  busy?: boolean;
  problem?: string;
  onYes: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal kind="ask" label={title} onClose={onClose}>
      <h2>{title}</h2>
      <p className="why">{children}</p>
      <Alert>{problem}</Alert>
      <div className="two">
        <button type="button" className="btn" data-first onClick={onClose}>
          {no}
        </button>
        <button type="button" className={risky ? "btn red" : "btn go"} disabled={busy} onClick={onYes}>
          <Icon name={icon} size={20} />
          {yes}
        </button>
      </div>
    </Modal>
  );
}
