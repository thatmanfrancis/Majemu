"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, useTransition, type ReactNode } from "react";
import { Icon, type Sign } from "@/components/admin/icons";
import { Ask, IconButton, Modal } from "@/components/admin/kit";
import { SearchEverything } from "@/components/admin/search";
import { Toasts } from "@/components/dash/toast";
import { leave } from "@/lib/dash/actions";
import { initials } from "@/lib/dash/display";

type Waiting = { ideas: number; emails: number };
const places: { name: string; href: string; icon: Sign; waiting?: keyof Waiting }[] = [
  { name: "Home", href: "/admin", icon: "home" },
  { name: "Waitlist", href: "/admin/waitlist", icon: "people" },
  { name: "Ideas", href: "/admin/ideas", icon: "idea", waiting: "ideas" },
  { name: "Businesses", href: "/admin/businesses", icon: "shop" },
  { name: "Plans", href: "/admin/plans", icon: "card" },
  { name: "Campaigns", href: "/admin/campaigns", icon: "send" },
  { name: "Emails", href: "/admin/emails", icon: "mail", waiting: "emails" },
  { name: "Settings", href: "/admin/settings", icon: "settings" },
];
/** A phone shows these two beside Search and Menu. The rest are in the menu. */
const onThePhone = 2;

const OpenSearch = createContext(() => {});
export const SearchButton = () => <IconButton name="search" label="Search everything" className="desk" onClick={useContext(OpenSearch)} />;

const Badge = ({ amount }: { amount: number }) =>
  amount > 0 ? (
    <em>
      {amount > 99 ? "99+" : amount}
      <span className="unseen"> waiting for you</span>
    </em>
  ) : null;

/** The frame around the pages for running Majemu itself. It looks nothing like the app's, so that nobody mixes them up. */
export function AdminShell({ admin, waiting, children }: { admin: { name: string; email: string }; waiting: Waiting; children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState<"search" | "menu" | "leave">();
  const [leaving, startLeaving] = useTransition();
  const at = places.findIndex(({ href }) => (href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`)));
  const close = () => setOpen(undefined);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setOpen("search");
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  const count = (kind?: keyof Waiting) => (kind ? waiting[kind] : 0);
  return (
    <OpenSearch value={() => setOpen("search")}>
      <nav className="rail" aria-label="Main">
        <Link href="/admin" aria-label="Majemu admin" className="brand">
          <Image src="/majemu_mark.png" alt="" width={28} height={34} priority />
        </Link>
        <ul>
          {places.map(({ name, href, icon, waiting: kind }, index) => (
            <li key={href}>
              <Link className="ic" href={href} aria-label={count(kind) ? `${name}, ${count(kind)} waiting for you` : name} data-tip={name} aria-current={index === at ? "page" : undefined}>
                <Icon name={icon} />
                <Badge amount={count(kind)} />
              </Link>
            </li>
          ))}
        </ul>
        <div className="foot">
          <Link className="ic" href="/desk" aria-label="Back to the app" data-tip="Back to the app">
            <Icon name="left" />
          </Link>
          <IconButton name="leave" label="Sign out" onClick={() => setOpen("leave")} />
        </div>
      </nav>

      <main>{children}</main>

      <nav className="dock" aria-label="Main, at the bottom">
        {places.slice(0, onThePhone).map(({ name, href, icon }, index) => (
          <Link key={href} className="ic" href={href} aria-label={name} aria-current={index === at ? "page" : undefined}>
            <Icon name={icon} size={24} />
          </Link>
        ))}
        <button type="button" className="ic" aria-label="Search everything" onClick={() => setOpen("search")}>
          <Icon name="search" size={24} />
        </button>
        <button type="button" className={at >= onThePhone ? "ic on" : "ic"} aria-label="Menu" onClick={() => setOpen("menu")}>
          <Icon name="menu" size={24} />
          <Badge amount={waiting.ideas + waiting.emails} />
        </button>
      </nav>

      {open === "search" && <SearchEverything onClose={close} />}
      {open === "menu" && (
        <Modal kind="low" label="Menu" onClose={close}>
          <div className="whose">
            <span className="av ink">{initials(admin.name)}</span>
            <span>
              <b>{admin.name}</b>
              <small>{admin.email}</small>
            </span>
            <IconButton name="close" label="Close" onClick={close} />
          </div>
          <div className="menu">
            {places.slice(onThePhone).map(({ name, href, icon, waiting: kind }, index) => (
              <Link key={href} href={href} onClick={close} aria-current={index + onThePhone === at ? "page" : undefined}>
                <Icon name={icon} size={26} />
                {name}
                <Badge amount={count(kind)} />
              </Link>
            ))}
            <Link href="/desk">
              <Icon name="left" size={26} />
              The app
            </Link>
            <button type="button" onClick={() => setOpen("leave")}>
              <Icon name="leave" size={26} />
              Sign out
            </button>
          </div>
        </Modal>
      )}
      {open === "leave" && (
        <Ask title="Sign out of the admin?" yes="Sign out" icon="leave" no="Stay" busy={leaving} onYes={() => startLeaving(() => leave())} onClose={close}>
          You’re signed in as {admin.email}. This signs you out of the app too.
        </Ask>
      )}
      <Toasts />
    </OpenSearch>
  );
}
