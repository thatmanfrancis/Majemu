"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icon, type Sign } from "@/components/admin/icons";
import { Alert, Field, IconButton, Modal } from "@/components/admin/kit";
import type { Found } from "@/lib/admin/data";
import { explain, requestJson } from "@/lib/client-api";

/** How long to wait after the last letter before looking. */
const pause = 300;

const places: { name: string; text: string; href: string; icon: Sign }[] = [
  { name: "Home", text: "How Majemu is doing", href: "/admin", icon: "home" },
  { name: "Waitlist", text: "Everyone who is waiting", href: "/admin/waitlist", icon: "people" },
  { name: "Ideas", text: "What people want built next", href: "/admin/ideas", icon: "idea" },
  { name: "Businesses", text: "Who uses Majemu, and accounts", href: "/admin/businesses", icon: "shop" },
  { name: "Plans", text: "Prices, and who is subscribed", href: "/admin/plans", icon: "card" },
  { name: "Campaigns", text: "One email to many people", href: "/admin/campaigns", icon: "send" },
  { name: "Emails", text: "What didn’t go out", href: "/admin/emails", icon: "mail" },
  { name: "Settings", text: "Email, daily limits, business details, connections", href: "/admin/settings", icon: "settings" },
];

/** Looks for a word in everything at once. */
export function SearchEverything({ onClose }: { onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<{ groups: Found; problem?: string }>();
  const words = typed.trim();
  const looking = words.length >= 2 && !found;

  useEffect(() => {
    if (words.length < 2) return;
    // An answer that comes after someone typed on is about older words.
    let late = false;
    const timer = setTimeout(async () => {
      const answer = await requestJson<{ groups: Found }>("/api/admin/search", { method: "POST", body: { search: words } }).catch((error) => ({ groups: [], problem: explain(error) }));
      if (!late) setFound(answer);
    }, pause);
    return () => {
      late = true;
      clearTimeout(timer);
    };
  }, [words]);

  const near = places.filter(({ name }) => name.toLowerCase().startsWith(words.toLowerCase()));
  const groups = [...(near.length ? [{ name: "Go to", hits: near.map(({ name, ...place }) => ({ ...place, id: name, title: name })) }] : []), ...(words.length >= 2 ? (found?.groups ?? []) : []).map(({ hits, icon, ...group }) => ({ ...group, hits: hits.map((hit) => ({ ...hit, icon: icon as Sign })) }))];
  return (
    <Modal kind="find" label="Search everything" onClose={onClose}>
      <div className="bar-line">
        <div className="looking" data-busy={looking || undefined}>
          <Field
            label="Search everything"
            icon="search"
            type="search"
            autoComplete="off"
            maxLength={100}
            data-first
            value={typed}
            // Left alone, the browser empties the box first and only closes on a second press.
            onKeyDown={(event) => event.key === "Escape" && (event.preventDefault(), onClose())}
            onChange={(event) => {
              setTyped(event.target.value);
              if (event.target.value.trim() !== words) setFound(undefined);
            }}
          />
        </div>
        <IconButton name="close" label="Close search" onClick={onClose} />
      </div>
      <div className="found" aria-live="polite">
        {groups.map(({ name, hits }) => (
          <section key={name}>
            <h3>{name}</h3>
            <ul>
              {hits.map(({ id, title, text, href, icon }) => (
                <li key={id}>
                  <Link className="hit" href={href} onClick={onClose}>
                    <span className="sq">
                      <Icon name={icon} />
                    </span>
                    <span>
                      <b>{title}</b>
                      <small>{text}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <Alert>{words.length >= 2 && found?.problem}</Alert>
        {!groups.length && found && !found.problem && <p className="soft">Nothing matches that. Try a name, an email or a business.</p>}
        {!groups.length && words.length === 1 && <p className="soft">Type one more letter.</p>}
      </div>
    </Modal>
  );
}

/** Searches the list on this page. An icon until it's needed, then a box. The words live in the address, so a search can be shared and gone back to. */
export function ListSearch({ label, title, children }: { label: string; title: string; children?: React.ReactNode }) {
  const path = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const asked = params.get("q") ?? "";
  const [typed, setTyped] = useState(asked);
  const [open, setOpen] = useState(Boolean(asked));
  const [pending, startTransition] = useTransition();
  const sent = useRef(asked);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A link or the back button can change the words too.
  useEffect(() => {
    if (asked === sent.current) return;
    sent.current = asked;
    setTyped(asked);
    setOpen(Boolean(asked));
  }, [asked]);

  const look = (words: string) => {
    clearTimeout(timer.current);
    if (words === sent.current) return;
    sent.current = words;
    const next = new URLSearchParams(location.search);
    next.delete("page");
    next.delete("person");
    if (words) next.set("q", words);
    else next.delete("q");
    startTransition(() => router.replace(next.size ? `${path}?${next}` : path, { scroll: false }));
  };

  const stop = () => {
    setTyped("");
    setOpen(false);
    look("");
  };

  if (!open)
    return (
      <div className="tools">
        <h2>{title}</h2>
        <div className="end">
          <IconButton name="search" label={label} onClick={() => setOpen(true)} />
          {children}
        </div>
      </div>
    );
  return (
    <form
      className="tools"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        look(typed.trim());
      }}
    >
      <div className="looking" data-busy={pending || undefined}>
        <Field
          label={label}
          icon="search"
          type="search"
          autoComplete="off"
          autoFocus={!asked}
          maxLength={100}
          value={typed}
          onKeyDown={(event) => event.key === "Escape" && stop()}
          onChange={({ target }) => {
            setTyped(target.value);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => look(target.value.trim()), pause);
          }}
        />
      </div>
      <IconButton name="close" label="Stop searching" onClick={stop} />
    </form>
  );
}
