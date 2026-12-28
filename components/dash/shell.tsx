"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition, ViewTransition, type CSSProperties, type ReactNode, type SyntheticEvent } from "react";
import { Glyph, Icon, type GlyphName } from "@/components/dash/icons";
import { moveBetween, placesFor, settings, type Place } from "@/components/dash/places";
import { Toasts } from "@/components/dash/toast";
import { InstallButton } from "@/components/install";
import { allows, savedAnswers } from "@/lib/cookie-choices";
import { chooseBusiness, leave } from "@/lib/dash/actions";
import { initials } from "@/lib/dash/display";

type Business = { id: string; name: string; workspaceType: string | null; role: "OWNER" | "ADMIN" | "STAFF" };

const newInvoice = "/desk/invoices/new";
const makes: { name: string; href: string; icon: GlyphName }[] = [
  { name: "Invoice", href: newInvoice, icon: "invoice" },
  { name: "Quote", href: `${newInvoice}?type=quote`, icon: "quote" },
  { name: "Expense", href: "/desk/expenses?add=1", icon: "expense" },
  { name: "Client", href: "/desk/clients?add=1", icon: "person" },
];

// The heights in dash.css, which the highlight in the sidebar moves by.
const linkHeight = 44;
const labelHeight = 40;

const roles = { OWNER: "Owner", ADMIN: "Admin", STAFF: "Staff" };
const cookieYear = 365 * 24 * 60 * 60;

/** The frame around every page: a sidebar that folds away on a computer, and a bar at the bottom on a phone. */
export function Shell({
  user,
  businesses,
  business,
  addsExpenses,
  needs,
  folded: startsFolded,
  cookieName,
  children,
}: {
  user: { name: string; email: string };
  businesses: Business[];
  business: Business;
  addsExpenses: boolean;
  /** How many things are waiting for this person on Home. */
  needs: number;
  folded: boolean;
  cookieName: string;
  children: ReactNode;
}) {
  const path = usePathname();
  const [folded, setFolded] = useState(startsFolded);
  const [making, setMaking] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [tip, setTip] = useState<{ text: string; top: number }>();
  const staff = business.role === "STAFF";
  const { groups, tabs, rest } = placesFor({ staff, addsExpenses });
  const start = staff ? "/desk/invoices" : "/desk";
  const isHere = ({ href }: Place) => (href === "/desk" ? path === href : path === href || path.startsWith(`${href}/`));

  const inside = [...groups.flatMap(({ places }) => places), settings];
  const here = inside.find(isHere);
  const tab = tabs.findIndex(isHere);
  // The + sits in the middle, so the tabs after it are one place further along.
  const middle = staff ? -1 : 2;
  const slot = (index: number) => (middle >= 0 && index >= middle ? index + 1 : index);
  const slots = tabs.length + (staff ? 1 : 2);
  const at = slot(tab < 0 || sheet ? tabs.length : tab);

  let height = 0;
  const heights = new Map<string, number>();
  for (const { name, places } of groups) {
    if (name) height += labelHeight;
    for (const { href } of places) {
      heights.set(href, height);
      height += linkHeight;
    }
  }
  const lit = here && heights.get(here.href);

  // Tells dash.css which way the pages slide. It runs before the browser starts to move them.
  const last = useRef(path);
  useLayoutEffect(() => {
    if (last.current === path) return;
    const order = [...tabs, ...rest].map(({ href }) => href);
    document.documentElement.dataset.move = moveBetween(last.current, path, order);
    last.current = path;
  });

  useEffect(() => {
    const look = () => setScrolled(scrollY > 40);
    look();
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, [path]);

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
      <header className="top" data-scrolled={scrolled || undefined} inert={making}>
        <Switcher user={user} businesses={businesses} business={business} />
        <span aria-hidden="true">{here?.name ?? "Your account"}</span>
        <Link className="initials" href="/desk/account" aria-label="Your account">
          {initials(user.name)}
        </Link>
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
            <Link href={start} aria-label="Majemu">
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
            <div>
              <span className="lit" style={{ translate: `0 ${lit ?? 0}px`, opacity: lit === undefined ? 0 : 1 }} aria-hidden="true" />
              {groups.map(({ name, places }) => (
                <div key={name}>
                  {name && (
                    <p>
                      <span>{name}</span>
                    </p>
                  )}
                  <ul aria-label={name || undefined}>
                    {places.map((place) => (
                      <li key={place.href}>
                        <SideLink place={place} here={isHere(place)} badge={place.href === "/desk" ? needs : 0} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {!staff && <SideLink place={settings} here={isHere(settings)} />}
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

      {/* A new key per page, so that the old one can move out while the next one moves in. */}
      <ViewTransition key={path} enter="page-new" exit="page-old" default="none">
        <main inert={making}>{children}</main>
      </ViewTransition>

      {!staff && <MakeSheet open={making} onClose={() => setMaking(false)} />}
      <nav className="bar" aria-label="Main, at the bottom" style={{ "--slots": slots, "--at": at } as CSSProperties}>
        <span className="lit" aria-hidden="true" />
        {tabs.map((place, index) => (
          <TabLink
            key={place.href}
            place={place}
            here={index === tab && !sheet}
            slot={slot(index)}
            badge={place.href === "/desk" ? needs : 0}
            onClick={() => setMaking(false)}
          />
        ))}
        {!staff && (
          <button
            type="button"
            className="add"
            style={{ gridColumn: middle + 1 }}
            aria-expanded={making}
            aria-controls="make"
            aria-label={making ? "Close" : "Make something new"}
            onClick={() => setMaking(!making)}
          >
            <Icon name="plus" size={26} />
          </button>
        )}
        <button
          type="button"
          className="rest"
          style={{ gridColumn: slot(tabs.length) + 1 }}
          aria-haspopup="dialog"
          aria-expanded={sheet}
          data-here={tab < 0 || sheet || undefined}
          onClick={() => {
            setMaking(false);
            setSheet(true);
          }}
        >
          <Glyph name="more" size={24} />
          More
        </button>
      </nav>
      {sheet && (
        <MoreSheet onClose={() => setSheet(false)}>
          <ul>
            {rest.map((place) => (
              <li key={place.href}>
                <Link href={place.href} aria-current={isHere(place) ? "page" : undefined}>
                  <Glyph name={place.icon} size={26} />
                  {place.short ?? place.name}
                </Link>
              </li>
            ))}
          </ul>
          <Link className="me" href="/desk/account" aria-current={path === "/desk/account" ? "page" : undefined}>
            <span className="initials">{initials(user.name)}</span>
            <span>
              <b>{user.name}</b>
              <small>{user.email}</small>
            </span>
            <Icon name="next" size={18} />
          </Link>
          <div className="ends">
            <InstallButton className="light">Install Majemu</InstallButton>
            <form action={leave}>
              <button className="light">Sign out</button>
            </form>
          </div>
        </MoreSheet>
      )}
      <Toasts />
    </div>
  );
}

const Badge = ({ size }: { size: number }) =>
  size > 0 && (
    <em>
      {size > 99 ? "99+" : size}
      <span className="unseen"> waiting for you</span>
    </em>
  );

function SideLink({ place: { name, href, icon }, here, badge = 0 }: { place: Place; here: boolean; badge?: number }) {
  return (
    <Link href={href} aria-current={here ? "page" : undefined} data-tip={name}>
      <Glyph name={icon} />
      <span>{name}</span>
      <Badge size={badge} />
    </Link>
  );
}

function TabLink({ place: { name, short, href, icon }, here, slot, badge = 0, onClick }: { place: Place; here: boolean; slot: number; badge?: number; onClick: () => void }) {
  return (
    <Link href={href} style={{ gridColumn: slot + 1 }} aria-current={here ? "page" : undefined} onClick={onClick}>
      <Glyph name={icon} size={24} />
      {short ?? name}
      <Badge size={badge} />
    </Link>
  );
}

/** What the + opens on a phone. A tap outside, the + again or Escape closes it. */
function MakeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector("a")?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      onClose();
      before?.focus();
    };
    // On a wider screen the sheet isn't there, so it can't be left open behind the page.
    const wide = matchMedia("(min-width: 761px)");
    addEventListener("keydown", key);
    wide.addEventListener("change", onClose);
    return () => {
      removeEventListener("keydown", key);
      wide.removeEventListener("change", onClose);
    };
  }, [open]);
  return (
    <>
      <div className="dim" data-open={open || undefined} onClick={onClose} />
      <section ref={box} id="make" className="make" data-open={open || undefined} inert={!open} aria-label="Make something new">
        <h2>What do you want to make?</h2>
        <ul>
          {makes.map(({ name, href, icon }, index) => (
            <li key={href} style={{ "--turn": index } as CSSProperties}>
              <Link href={href} onClick={onClose}>
                <Glyph name={icon} size={28} />
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/** Slides up from the bottom of a phone. A tap outside, Escape, a swipe down or picking a place closes it. */
function MoreSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const close = () => setClosing(true);

  useEffect(() => {
    const sheet = dialog.current!;
    const box = sheet.firstElementChild!;
    sheet.showModal();

    let from: { y: number; time: number } | undefined;
    let pull = 0;
    const start = ({ touches, target }: TouchEvent) => {
      // The install steps open inside this one, and a second finger isn't a swipe.
      const mine = touches.length === 1 && (target as Element).closest("dialog") === sheet;
      from = mine && box.scrollTop <= 0 ? { y: touches[0].clientY, time: Date.now() } : undefined;
    };
    const move = (event: TouchEvent) => {
      if (!from) return;
      pull = event.touches[0].clientY - from.y;
      // Going up scrolls what is inside, as usual.
      if (pull <= 0 && !sheet.style.translate) return;
      event.preventDefault();
      sheet.style.transition = "none";
      sheet.style.translate = `0 ${Math.max(0, pull)}px`;
    };
    const end = () => {
      if (!from) return;
      const quick = pull > 24 && pull / (Date.now() - from.time) > 0.3;
      sheet.style.transition = sheet.style.translate = "";
      if (pull > 90 || quick) close();
      from = undefined;
      pull = 0;
    };
    // On a wider screen there is no More button, so the sheet can't be left open there.
    const wide = matchMedia("(min-width: 761px)");
    sheet.addEventListener("touchstart", start, { passive: true });
    sheet.addEventListener("touchmove", move, { passive: false });
    sheet.addEventListener("touchend", end);
    sheet.addEventListener("touchcancel", end);
    wide.addEventListener("change", onClose);
    return () => {
      wide.removeEventListener("change", onClose);
      sheet.close();
    };
  }, []);

  useEffect(() => {
    if (!closing) return;
    // As long as the slide in dash.css. Closing it first gives the focus back to the More button.
    const gone = setTimeout(() => {
      dialog.current?.close();
      onClose();
    }, 280);
    return () => clearTimeout(gone);
  }, [closing]);

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label="More"
      data-closing={closing || undefined}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => (event.target === event.currentTarget || (event.target as Element).closest("a")) && close()}
    >
      <div>
        <button type="button" className="grip" aria-label="Close" onClick={close} />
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
