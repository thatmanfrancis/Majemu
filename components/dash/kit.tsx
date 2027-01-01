"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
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

export type Common = { label: string; hint?: ReactNode; wide?: boolean; hidden?: boolean };
export function Box({ label, hint, wide, hidden, id, children }: Common & { id: string; children: ReactNode }) {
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

type Listed = { value: string; text: string; disabled: boolean };
type Inner = { value?: string; disabled?: boolean; children?: ReactNode };
const words = (nodes: ReactNode): string =>
  Children.toArray(nodes)
    .map((node) => (isValidElement<Inner>(node) ? words(node.props.children) : String(node)))
    .join("");
const listed = (nodes: ReactNode): Listed[] =>
  Children.toArray(nodes).flatMap((node) => {
    if (!isValidElement<Inner>(node)) return [];
    const { value, disabled, children } = node.props;
    return node.type === "option" ? [{ value: String(value ?? words(children)), text: words(children), disabled: Boolean(disabled) }] : listed(children);
  });

/** Puts a menu under its button, or above it when there is more room there. A phone ignores this and shows a sheet. */
export function hang(button: HTMLElement, { style }: HTMLElement, least = 200, tall = 360) {
  const box = button.getBoundingClientRect();
  const below = innerHeight - box.bottom - 16;
  const up = below < Math.min(tall, 240) && box.top > below;
  const width = Math.min(Math.max(box.width, least), innerWidth - 16);
  style.setProperty("--width", `${width}px`);
  style.setProperty("--left", `${Math.max(8, Math.min(box.left, innerWidth - width - 8))}px`);
  style.setProperty("--top", up ? "auto" : `${box.bottom + 6}px`);
  style.setProperty("--bottom", up ? `${innerHeight - box.top + 6}px` : "auto");
  style.setProperty("--height", `${Math.min(tall, up ? box.top - 16 : below)}px`);
}

/** Closes a menu when the page moves under it, because it hangs in place. */
export function useHanging(menu: RefObject<HTMLElement | null>, open: boolean) {
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (event.type === "resize" || !menu.current?.contains(event.target as Node)) menu.current?.hidePopover();
    };
    addEventListener("scroll", away, true);
    addEventListener("resize", away);
    return () => {
      removeEventListener("scroll", away, true);
      removeEventListener("resize", away);
    };
  }, [menu, open]);
}

/**
 * Picks one thing from a list. It takes the same props and <option>s as a <select>, and draws its own list:
 * a menu under the box on a computer, and a sheet from the bottom of a phone.
 * The real <select> stays underneath, so forms, required and onChange work as usual.
 */
export function Choice({ label, hint, wide, hidden, children, ...input }: Common & Omit<SelectHTMLAttributes<HTMLSelectElement>, "hidden">) {
  const id = useId();
  const select = useRef<HTMLSelectElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const options = listed(children);
  const [own, setOwn] = useState(String(input.defaultValue ?? options[0]?.value ?? ""));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const value = input.value === undefined ? own : String(input.value);
  const at = options.findIndex((option) => option.value === value);

  const pick = ({ value: next, disabled }: Listed) => {
    if (disabled) return;
    list.current?.hidePopover();
    if (next === value) return;
    // React hears this as if the person had used the <select>.
    select.current!.value = next;
    select.current!.dispatchEvent(new Event("change", { bubbles: true }));
  };

  /** The next option that can be picked, going down or up from a place in the list. */
  const step = (from: number, by: 1 | -1) => {
    let next = from + by;
    while (options[next]?.disabled) next += by;
    return options[next] ? next : from;
  };

  const press = (event: KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event;
    // A space is part of a name only while someone is typing one.
    const typing = open && Date.now() - typed.current.at < 700;
    const letter = key.length === 1 && (key !== " " || typing) && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (!open) {
      if (key !== "ArrowDown" && key !== "ArrowUp" && !letter) return;
      event.preventDefault();
      list.current?.showPopover();
      if (!letter) return;
    }
    if (letter) {
      event.preventDefault();
      const now = Date.now();
      typed.current = { text: (typing ? typed.current.text : "") + key.toLowerCase(), at: now };
      const found = options.findIndex(({ text, disabled }) => !disabled && text.toLowerCase().startsWith(typed.current.text));
      if (found >= 0) setActive(found);
      return;
    }
    if (key === "Tab") return list.current?.hidePopover();
    const moves: Record<string, () => number> = {
      ArrowDown: () => step(active, 1),
      ArrowUp: () => step(active, -1),
      Home: () => step(-1, 1),
      End: () => step(options.length, -1),
    };
    if (moves[key]) {
      event.preventDefault();
      setActive(moves[key]());
    } else if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (options[active]) pick(options[active]);
    }
  };

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [open, active]);
  useHanging(list, open);

  return (
    <Box {...{ label, hint, wide, hidden, id }}>
      <div className="select">
        <select
          {...input}
          ref={select}
          tabIndex={-1}
          aria-hidden="true"
          // The browser focuses this when something required is missing.
          onFocus={() => button.current?.focus()}
          onChange={(event) => {
            setOwn(event.target.value);
            input.onChange?.(event);
          }}
        >
          {children}
        </select>
        <button
          ref={button}
          id={id}
          type="button"
          className="pick"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={open ? `${id}-${active}` : undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          aria-busy={input["aria-busy"]}
          disabled={input.disabled}
          popoverTarget={`${id}-list`}
          onKeyDown={press}
        >
          <span>{options[at]?.text}</span>
          <Icon name="down" size={18} />
        </button>
        <div
          ref={list}
          id={`${id}-list`}
          className="options"
          popover="auto"
          onBeforeToggle={(event) => {
            if (event.newState !== "open") return;
            hang(button.current!, list.current!);
            setActive(Math.max(at, 0));
          }}
          onToggle={(event) => {
            setOpen(event.newState === "open");
            // Safari doesn't focus a button when it's clicked, and the keys are read there.
            if (event.newState === "open") button.current?.focus({ preventScroll: true });
          }}
        >
          <p aria-hidden="true">{label}</p>
          <ul role="listbox" aria-label={label}>
            {options.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === at}
                aria-disabled={option.disabled || undefined}
                data-active={index === active || undefined}
                onPointerMove={() => !option.disabled && setActive(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => pick(option)}
              >
                <span>{option.text}</span>
                {index === at && <Icon name="check" size={18} />}
              </li>
            ))}
          </ul>
        </div>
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

export function useDialog(onClose: () => void) {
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
  no = "Keep it",
  busy,
  problem,
  onYes,
  onClose,
}: {
  title: string;
  children: ReactNode;
  yes: string;
  no?: string;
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
          {no}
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

const states: Record<string, string> = { DRAFT: "Draft", SENT: "Sent", ACCEPTED: "Said yes", ENDED: "Ended", INVOICED: "Invoiced", PART_PAID: "Part paid", PAID: "Paid", VOID: "Cancelled" };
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

/**
 * The top of a page. A page inside another one passes `back`: a computer shows the way there as breadcrumbs,
 * and a phone shows a back button that stays at the top in place of the logo.
 */
export function PageHead({
  title,
  lead,
  back,
  here = title,
  mark,
  children,
}: {
  title: string;
  lead?: ReactNode;
  back?: { name: string; href: string };
  /** What the breadcrumbs call this page, when it isn't the title. */
  here?: string;
  mark?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      {back && (
        <nav className="trail" aria-label="Breadcrumbs">
          <ol>
            <li>
              <Link href={back.href}>
                <Icon name="back" size={22} />
                {back.name}
              </Link>
            </li>
            <li aria-current="page">{here}</li>
          </ol>
        </nav>
      )}
      <header className="head">
        <div>
          {mark ? (
            <div className="named">
              <h1>{title}</h1>
              {mark}
            </div>
          ) : (
            <h1>{title}</h1>
          )}
          {lead && <p>{lead}</p>}
        </div>
        {children && <div className="row">{children}</div>}
      </header>
    </>
  );
}

/** The main button of a page, at the bottom of a phone's screen where a thumb can reach it. A computer has it in the page instead. */
export const ActBar = ({ children }: { children: ReactNode }) => <div className="act-bar">{children}</div>;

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
