"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Icon } from "@/components/dash/icons";
import { toast } from "@/components/dash/toast";
import { explain } from "@/lib/client-api";
import { readAmount, typedAmount } from "@/lib/dash/display";

/** Runs a change, shows what went wrong, and loads the page's data again after it works. */
export function useChange() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const run = async (change: () => Promise<string | void>) => {
    setBusy(true);
    setProblem("");
    try {
      const done = await change();
      if (done) toast(done);
      router.refresh();
      return true;
    } catch (error) {
      setProblem(error instanceof Problem ? error.message : explain(error));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, run, setProblem };
}

/** Something the person can fix before anything is sent. */
export class Problem extends Error {}

export const Alert = ({ children }: { children?: ReactNode }) =>
  children ? (
    <p role="alert" className="alert">
      {children}
    </p>
  ) : null;

type Common = { label: string; hint?: ReactNode; wide?: boolean; hidden?: boolean };
function Box({ label, hint, wide, hidden, id, children }: Common & { id: string; children: ReactNode }) {
  return (
    <div className={wide ? "field wide" : "field"}>
      <label htmlFor={id} className={hidden ? "unseen" : undefined}>
        {label}
      </label>
      {children}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

export function Text({ label, hint, wide, hidden, before, ...input }: Common & { before?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "hidden">) {
  const id = useId();
  const box = <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />;
  return (
    <Box {...{ label, hint, wide, hidden, id }}>
      {before ? (
        <div className="before">
          <span>{before}</span>
          {box}
        </div>
      ) : (
        box
      )}
    </Box>
  );
}

/** An amount of money. It puts in the commas when you leave the box. */
export function Amount({
  value,
  onValue,
  ...rest
}: Common & {
  value: string;
  onValue: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  name?: string;
  before?: ReactNode;
}) {
  return (
    <Text
      before="₦"
      inputMode="decimal"
      autoComplete="off"
      {...rest}
      value={value}
      onChange={(event) => onValue(event.target.value)}
      onBlur={() => {
        const amount = readAmount(value);
        if (amount !== null && value) onValue(typedAmount(amount));
      }}
    />
  );
}

export function Area({ label, hint, wide, hidden, ...input }: Common & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "hidden">) {
  const id = useId();
  return (
    <Box {...{ label, hint, wide, hidden, id }}>
      <textarea id={id} rows={3} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
    </Box>
  );
}

export function Choice({ label, hint, wide, hidden, children, ...input }: Common & Omit<SelectHTMLAttributes<HTMLSelectElement>, "hidden">) {
  const id = useId();
  return (
    <Box {...{ label, hint, wide, hidden, id }}>
      <div className="select">
        <select id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input}>
          {children}
        </select>
        <Icon name="down" size={18} />
      </div>
    </Box>
  );
}

export function Toggle({ label, hint, ...input }: { label: string; hint?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="toggle">
      <span>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" {...input} />
    </label>
  );
}

function useDialog(onClose: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const open = dialog.current;
    open?.showModal();
    return () => open?.close();
  }, []);
  return {
    ref: dialog,
    onCancel: (event: { target: unknown; currentTarget: unknown; preventDefault: () => void }) => {
      // A file box inside the dialog sends the same event.
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      onClose();
    },
  };
}

/** A form that slides in beside the page, or fills a phone. */
export function Drawer({
  title,
  onClose,
  onSubmit,
  children,
  foot,
  problem,
}: {
  title: string;
  onClose: () => void;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  foot?: ReactNode;
  problem?: string;
}) {
  const body = (
    <>
      <header>
        <h2>{title}</h2>
        <button type="button" className="square" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <div className="inside">
        {children}
        <Alert>{problem}</Alert>
      </div>
      {foot && <footer>{foot}</footer>}
    </>
  );
  return (
    <dialog {...useDialog(onClose)} className="drawer" aria-label={title}>
      {onSubmit ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            // Forms in a drawer sit inside the page's own form at times.
            event.stopPropagation();
            onSubmit(event);
          }}
        >
          {body}
        </form>
      ) : (
        <div>{body}</div>
      )}
    </dialog>
  );
}

/** Asks before something that can't be taken back. */
export function Confirm({
  title,
  children,
  yes,
  busy,
  problem,
  onYes,
  onClose,
}: {
  title: string;
  children: ReactNode;
  yes: string;
  busy: boolean;
  problem?: string;
  onYes: () => void;
  onClose: () => void;
}) {
  return (
    <dialog {...useDialog(onClose)} className="confirm" aria-label={title}>
      <h2>{title}</h2>
      <p>{children}</p>
      <Alert>{problem}</Alert>
      <div className="row">
        <button type="button" className="light" onClick={onClose}>
          Keep it
        </button>
        <button type="button" disabled={busy} onClick={onYes}>
          {yes}
        </button>
      </div>
    </dialog>
  );
}

const objects = { coin: [488, 528], coins: [1394, 709], mail: [863, 654], paper: [607, 1327], pen: [792, 820] } as const;
export function Picture({ name, priority }: { name: keyof typeof objects; priority?: boolean }) {
  return (
    <Image
      className={`object ${name}-picture`}
      src={`/objects/${name}.webp`}
      alt=""
      width={objects[name][0]}
      height={objects[name][1]}
      sizes="(max-width: 760px) 320px, 480px"
      priority={priority}
    />
  );
}

/** The full-screen moment after an invoice is ready or money comes in. */
export function Moment({
  picture,
  small,
  title,
  children,
  onClose,
}: {
  picture: "mail" | "coin";
  small: string;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <dialog {...useDialog(onClose)} className="moment" aria-label={title}>
      <button type="button" className="square" aria-label="Close" onClick={onClose}>
        <Icon name="close" />
      </button>
      <Picture name={picture} />
      <div>
        <p>{small}</p>
        <h2>{title}</h2>
      </div>
      <div className="then">{children}</div>
    </dialog>
  );
}

const states: Record<string, string> = { DRAFT: "Draft", SENT: "Sent", PART_PAID: "Part paid", PAID: "Paid", VOID: "Cancelled" };
export const Status = ({ status, late }: { status: string; late?: boolean }) => (
  <span className={`status ${late ? "late" : status.toLowerCase()}`}>{late ? "Late" : states[status]}</span>
);

export function CopyLink({ path, className, children = "Copy link" }: { path: string; className?: string; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await navigator.clipboard.writeText(new URL(path, location.origin).href).then(
          () => setCopied(true),
          () => toast("Your browser blocked copying. Select the link and copy it."),
        );
        setTimeout(() => setCopied(false), 2500);
      }}
    >
      <Icon name={copied ? "check" : "copy"} />
      {copied ? "Copied" : children}
    </button>
  );
}

export function PageHead({ title, lead, back, children }: { title: string; lead?: ReactNode; back?: { name: string; href: string }; children?: ReactNode }) {
  return (
    <>
      {back && (
        <Link className="back" href={back.href}>
          <Icon name="back" size={18} />
          {back.name}
        </Link>
      )}
      <header className="head">
        <div>
          <h1>{title}</h1>
          {lead && <p>{lead}</p>}
        </div>
        {children && <div className="row">{children}</div>}
      </header>
    </>
  );
}

/** The one big amount on a page. */
export const BigAmount = ({ children }: { children: string }) => (
  <p className="big amount" style={{ "--letters": children.length } as CSSProperties}>
    {children}
  </p>
);

const nothing = () => () => undefined;
/** The full address of a page on this site. The server leaves the first part out. */
export const useAddress = (path: string) =>
  useSyncExternalStore(
    nothing,
    () => location.origin,
    () => "",
  ) + path;
