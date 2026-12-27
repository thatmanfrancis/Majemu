"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode, type SyntheticEvent } from "react";
import { Icon, type IconName } from "@/components/dash/icons";
import { Toasts } from "@/components/dash/toast";
import { InstallButton } from "@/components/install";
import { allows, savedAnswers } from "@/lib/cookie-choices";
import { chooseBusiness, leave } from "@/lib/dash/actions";
import { initials } from "@/lib/dash/display";

type Place = { name: string; short?: string; href: string; icon: IconName };
type Business = { id: string; name: string; workspaceType: string | null; role: "OWNER" | "ADMIN" | "STAFF" };

const home: Place = { name: "Home", href: "/desk", icon: "home" };
const invoices: Place = { name: "Invoices", href: "/desk/invoices", icon: "invoice" };
const quotes: Place = { name: "Quotes", href: "/desk/quotes", icon: "quote" };
const monthly: Place = { name: "Monthly invoices", short: "Monthly", href: "/desk/monthly", icon: "repeat" };
const money: Place = { name: "Money", href: "/desk/money", icon: "money" };
const expenses: Place = { name: "Expenses", href: "/desk/expenses", icon: "expense" };
const clients: Place = { name: "Clients", href: "/desk/clients", icon: "person" };
const items: Place = { name: "Items", href: "/desk/items", icon: "item" };
const settings: Place = { name: "Settings", href: "/desk/settings", icon: "settings" };
const newInvoice = "/desk/invoices/new";

const roles = { OWNER: "Owner", ADMIN: "Admin", STAFF: "Staff" };
const cookieYear = 365 * 24 * 60 * 60;

/** The frame around every page: a sidebar that folds away on a computer, and a bar at the bottom on a phone. */
export function Shell({
  user,
  businesses,
  business,
  addsExpenses,
  folded: startsFolded,
  cookieName,
  children,
}: {
  user: { name: string; email: string };
  businesses: Business[];
  business: Business;
  addsExpenses: boolean;
  folded: boolean;
  cookieName: string;
  children: ReactNode;
}) {
  const path = usePathname();
  const [folded, setFolded] = useState(startsFolded);
  const [sheet, setSheet] = useState(false);
  const [tip, setTip] = useState<{ text: string; top: number }>();
  const staff = business.role === "STAFF";
  const expensesFor = addsExpenses ? [expenses] : [];
  const groups = staff
    ? [
        [invoices, quotes],
        [...expensesFor, clients, items],
      ]
    : [[home, invoices, quotes, monthly], [money, expenses], [clients, items], [settings]];
  const bar = staff ? [invoices, clients, ...(addsExpenses ? expensesFor : [items])] : [home, invoices, money];
  const rest = groups.flat().filter((place) => !bar.includes(place));
  const isHere = ({ href }: Place) => (href === "/desk" ? path === href : path === href || path.startsWith(`${href}/`));

  const fold = (next: boolean) => {
    setFolded(next);
    // The server reads this, so the sidebar is already the right size when a page opens. Without a yes, it opens again on the next visit.
    if (allows(savedAnswers(), "settings")) document.cookie = `${cookieName}=${next ? "folded" : "open"}; path=/desk; max-age=${cookieYear}; samesite=lax`;
  };

  // The names of the icons, while the sidebar is folded away.
  const showTip = (event: SyntheticEvent) => {
    const place = folded && (event.target as Element).closest<HTMLElement>("[data-tip]");
    if (!place) return setTip(undefined);
    const { top, height } = place.getBoundingClientRect();
    setTip({ text: place.dataset.tip!, top: top + height / 2 });
  };

  // Someone who has since said no gets the cookie removed.
  useEffect(() => {
    if (!allows(savedAnswers(), "settings")) document.cookie = `${cookieName}=; path=/desk; max-age=0; samesite=lax`;
  }, [cookieName, path]);

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "b" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      fold(!folded);
    };
    addEventListener("keydown", toggle);
    return () => removeEventListener("keydown", toggle);
  });

  return (
    <div className="frame" data-folded={folded || undefined}>
      <header className="top">
        <Link href={staff ? invoices.href : home.href}>
          <Image src="/majemu_black.png" alt="Majemu" width={104} height={33} priority />
        </Link>
        <Switcher user={user} businesses={businesses} business={business} />
      </header>

      <aside
        className="sidebar"
        id="sidebar"
        onPointerOver={showTip}
        onPointerLeave={() => setTip(undefined)}
        onFocus={showTip}
        onBlur={() => setTip(undefined)}
        onClick={() => setTip(undefined)}
      >
        <div>
          <div className="brand">
            <Link href={staff ? invoices.href : home.href} aria-label="Majemu">
              <Image className="logo" src="/majemu_white.png" alt="" width={112} height={36} priority />
              <Image className="mark" src="/majemu_mark.png" alt="" width={31} height={38} />
            </Link>
            <button
              type="button"
              className="fold"
              aria-expanded={!folded}
              aria-controls="sidebar"
              data-tip={folded ? "Open the sidebar" : undefined}
              aria-label={folded ? "Open the sidebar" : "Fold the sidebar"}
              title={folded ? undefined : "Fold the sidebar (Ctrl B)"}
              onClick={() => fold(!folded)}
            >
              <Icon name="sidebar" />
            </button>
          </div>
          <Switcher user={user} businesses={businesses} business={business} />
          {!staff && (
            <Link className="new" href={newInvoice} data-tip="New invoice">
              <Icon name="plus" />
              <span>New invoice</span>
            </Link>
          )}
          <nav aria-label="Main">
            {groups.map((group, index) => (
              <ul key={index}>
                {group.map((place) => (
                  <li key={place.href}>
                    <Link href={place.href} aria-current={isHere(place) ? "page" : undefined} data-tip={place.name}>
                      <Icon name={place.icon} />
                      <span>{place.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </nav>
          <InstallButton className="get" tip="Install Majemu" onlyWhenReady>
            <Icon name="install" />
            <span>Install Majemu</span>
          </InstallButton>
          <Link className="me" href="/desk/account" aria-current={path === "/desk/account" ? "page" : undefined} data-tip="Your account">
            <span className="initials">{initials(user.name)}</span>
            <span>
              <b>{user.name}</b>
              <small>{roles[business.role]}</small>
            </span>
          </Link>
        </div>
        {tip && (
          <span className="tip" style={{ top: tip.top }} aria-hidden="true">
            {tip.text}
          </span>
        )}
      </aside>

      <main>{children}</main>

      <nav className="bar" aria-label="Main, at the bottom">
        {bar.slice(0, 2).map((place) => (
          <BarLink key={place.href} place={place} here={isHere(place) && !sheet} />
        ))}
        {!staff && (
          <Link className="add" href={newInvoice} aria-label="New invoice">
            <Icon name="plus" size={24} />
          </Link>
        )}
        {bar.slice(2).map((place) => (
          <BarLink key={place.href} place={place} here={isHere(place) && !sheet} />
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={sheet}
          data-here={sheet || rest.some(isHere) || path === "/desk/account" || undefined}
          onClick={() => setSheet(true)}
        >
          <Icon name="more" size={23} />
          More
        </button>
      </nav>

      {sheet && (
        <MoreSheet onClose={() => setSheet(false)}>
          <ul className="places">
            {rest.map((place) => (
              <li key={place.href}>
                <Link href={place.href} aria-current={isHere(place) ? "page" : undefined}>
                  <Icon name={place.icon} size={24} />
                  {place.short ?? place.name}
                </Link>
              </li>
            ))}
          </ul>
          <Link className="me" href="/desk/account">
            <span className="initials">{initials(user.name)}</span>
            <span>
              <b>{user.name}</b>
              <small>{user.email}</small>
            </span>
          </Link>
          <InstallButton className="quiet">Install Majemu</InstallButton>
          <form action={leave}>
            <button className="quiet">Sign out</button>
          </form>
        </MoreSheet>
      )}
      <Toasts />
    </div>
  );
}

function BarLink({ place, here }: { place: Place; here: boolean }) {
  return (
    <Link href={place.href} aria-current={here ? "page" : undefined}>
      <Icon name={place.icon} size={23} />
      {place.short ?? place.name}
    </Link>
  );
}

/** Slides up from the bottom of a phone. A tap outside, Escape or a swipe down closes it. */
function MoreSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);
  const [pull, setPull] = useState(0);
  useEffect(() => {
    const sheet = dialog.current;
    sheet?.showModal();
    return () => sheet?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label="More"
      onCancel={onClose}
      onClick={(event) => (event.target === event.currentTarget || (event.target as Element).closest("a")) && onClose()}
      onTouchStart={(event) => (start.current = event.touches[0].clientY)}
      onTouchMove={(event) => start.current !== null && setPull(Math.max(0, event.touches[0].clientY - start.current))}
      onTouchEnd={() => {
        if (pull > 80) onClose();
        else setPull(0);
        start.current = null;
      }}
      style={pull ? { translate: `0 ${pull}px`, transition: "none" } : undefined}
    >
      <div>
        <button type="button" className="grip" aria-label="Close" onClick={onClose} />
        {children}
      </div>
    </dialog>
  );
}

function Switcher({ user, businesses, business }: { user: { name: string }; businesses: Business[]; business: Business }) {
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const kind = business.workspaceType === "ORGANIZATION" ? "Business" : "Freelancer";

  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.current?.contains(event.target as Node)) setOpen(false);
    };
    addEventListener("pointerdown", away);
    addEventListener("keydown", away);
    return () => {
      removeEventListener("pointerdown", away);
      removeEventListener("keydown", away);
    };
  }, [open]);

  return (
    <div className="switcher" ref={box}>
      <button type="button" aria-expanded={open} aria-label={`${business.name}. Switch business`} data-tip={business.name} onClick={() => setOpen(!open)}>
        <span className="initials">{initials(business.name)}</span>
        <span>
          <b>{business.name}</b>
          <small>{kind}</small>
        </span>
        <Icon name="down" size={18} />
      </button>
      {open && (
        <div className="choices">
          <p>{user.name.split(" ")[0]}’s businesses</p>
          {businesses.map(({ id, name, role }) => (
            <button
              key={id}
              type="button"
              disabled={busy}
              aria-current={id === business.id || undefined}
              onClick={() => (id === business.id ? setOpen(false) : start(() => chooseBusiness(id).then(() => setOpen(false))))}
            >
              <span className="initials">{initials(name)}</span>
              <span>
                <b>{name}</b>
                <small>{{ OWNER: "You own this", ADMIN: "You’re an admin", STAFF: "You’re staff" }[role]}</small>
              </span>
              {id === business.id && <Icon name="check" />}
            </button>
          ))}
          <Link href="/desk/start" onClick={() => setOpen(false)}>
            <Icon name="plus" />
            Add a business
          </Link>
        </div>
      )}
    </div>
  );
}
