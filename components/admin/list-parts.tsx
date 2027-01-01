import Link from "next/link";
import { Icon } from "@/components/admin/icons";
import { SearchButton } from "@/components/admin/shell";
import { pageNumbers } from "@/lib/admin/crowd";
import { listPath, number } from "@/lib/admin/display";

/** Where you are, with the way back. Every page starts with it. */
export function Top({ trail = [] }: { trail?: { name: string; href?: string }[] }) {
  return (
    <header className="head">
      <nav className="crumbs" aria-label="You are here">
        <ol>
          <li>
            {trail.length ? (
              <Link href="/admin" aria-label="Home">
                <Icon name="home" size={20} />
              </Link>
            ) : (
              <span aria-current="page">
                <Icon name="home" size={20} /> Home
              </span>
            )}
          </li>
          {trail.map(({ name, href }, index) => (
            <li key={name}>
              <Icon name="right" size={16} />
              {href && index < trail.length - 1 ? (
                <Link href={href}>{name}</Link>
              ) : (
                <span aria-current="page">{name}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <SearchButton />
    </header>
  );
}

/** A value in a table, on one line. What doesn't fit ends in dots, and shows in full when someone points at it. */
export const Cut = ({ children }: { children: string }) => (
  <span className="cut" title={children}>
    {children}
  </span>
);

/** The groups a list can show. Each is an address, so going back and sharing a view both work. */
export function Groups({ path, show, search, groups }: { path: string; show: string; search?: string; groups: { key: string; name: string; size: number }[] }) {
  return (
    <nav className="groups" aria-label="Show">
      {groups.map(({ key, name, size }) => (
        <Link key={key} href={listPath(path, { show: key, q: search })} aria-current={key === show ? "page" : undefined}>
          {name} <span>{number(size)}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Numbered pages. `parts` is the rest of the address, which every page keeps. */
export function Pages({ path, parts, page, pages }: { path: string; parts: Record<string, string | undefined>; page: number; pages: number }) {
  if (pages < 2) return null;
  const to = (next: number) => listPath(path, { ...parts, page: next > 1 ? next : undefined });
  const step = (next: number, label: string, icon: "left" | "right") =>
    next < 1 || next > pages ? (
      <span className="ic off" aria-hidden="true">
        <Icon name={icon} />
      </span>
    ) : (
      <Link className="ic" href={to(next)} aria-label={label} data-tip={label}>
        <Icon name={icon} />
      </Link>
    );
  return (
    <nav className="pages" aria-label="Pages">
      {step(page - 1, "Page before", "left")}
      {pageNumbers(page, pages).map((one, index) =>
        one ? (
          <Link key={one} className="n" href={to(one)} aria-label={`Page ${one}`} aria-current={one === page ? "page" : undefined}>
            {number(one)}
          </Link>
        ) : (
          <span key={`gap${index}`} className="gap" aria-hidden="true">
            …
          </span>
        ),
      )}
      {step(page + 1, "Next page", "right")}
    </nav>
  );
}
