import type { ReactNode } from "react";

const shapes = {
  plus: "M12 5v14M5 12h14",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  down: "M7 10l5 5 5-5",
  close: "M6 6l12 12M18 6 6 18",
  open: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  clip: "M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.4 3.4 0 0 1 5 5l-8.500 8.500a1.700 1.700 0 0 1-2.500-2.500L15 7",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5",
  install: "M12 3v12M7 10.5l5 5 5-5M4 20h16",
  mail: "M3.5 6h17v12.5h-17zM4 6.5l8 6.5 8-6.5",
  chat: "M4 5h16v11.5h-8.5L7 20v-3.5H4zM8 9.5h8M8 12.5h5",
  send: "M20.5 3.5 10 14M20.5 3.5 14 20.5l-4-6.5-6.5-4z",
  day: "M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7",
  clock: "M12 7.5V12l3 2M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z",
  sidebar: "M3 5h18v14H3zM9 5v14",
};
export type IconName = keyof typeof shapes;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden="true">
      <path d={shapes[name]} />
    </svg>
  );
}

/** The icons for places in the app: a lightly shaded shape, and the lines on top of it. The shape turns solid where the person is. */
const glyphs = {
  home: {
    body: <><path d="M4 10.9c0-.9.4-1.7 1.1-2.2l5.2-4.1a2.8 2.8 0 0 1 3.4 0l5.2 4.1c.7.5 1.1 1.3 1.1 2.2v6.6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/></>,
    detail: <path d="M9.2 15.6c1.7 1.3 3.9 1.3 5.6 0"/>,
  },
  invoice: {
    body: <><path d="M5 6.2a3 3 0 0 1 3-3h5.8c.8 0 1.6.3 2.1.9l2.2 2.2c.6.5.9 1.3.9 2.1v9.4a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/></>,
    detail: <path d="M8.9 9h3.2M8.9 12.7h6.2M8.9 16.3h6.2"/>,
  },
  money: {
    body: <><path d="M3.2 8.5a3 3 0 0 1 3-3h11.6a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6.2a3 3 0 0 1-3-3z"/></>,
    detail: <path d="M20.5 10.4h-3.9a2.1 2.1 0 0 0 0 4.2h3.9M7 9.2h4"/>,
  },
  more: {
    body: <><rect x="3.7" y="3.7" width="7" height="7" rx="2.4"/><rect x="13.3" y="3.7" width="7" height="7" rx="2.4"/><rect x="3.7" y="13.3" width="7" height="7" rx="2.4"/><circle cx="16.8" cy="16.8" r="3.5"/></>,
  },
  quote: {
    body: <><path d="M3.5 8a3.5 3.5 0 0 1 3.5-3.5h10A3.5 3.5 0 0 1 20.5 8v5.4a3.5 3.5 0 0 1-3.5 3.5h-4.2l-4 3.2c-.7.5-1.6.1-1.6-.8v-2.4H7a3.5 3.5 0 0 1-3.5-3.5z"/></>,
    detail: <path d="M8.3 9.1h7.4M8.3 12.5h4.2"/>,
  },
  repeat: {
    body: <><path d="M3.7 8.5a3 3 0 0 1 3-3h10.6a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H6.7a3 3 0 0 1-3-3z"/></>,
    detail: <path d="M8 3.4v3.8M16 3.4v3.8M9 14l2.2 2.1 3.9-4"/>,
  },
  expense: {
    body: <><path d="M5.3 10.3A2.5 2.5 0 0 1 7.8 8h8.4a2.5 2.5 0 0 1 2.5 2.3l.7 7.3a2.7 2.7 0 0 1-2.7 2.9H7.3a2.7 2.7 0 0 1-2.7-2.9z"/></>,
    detail: <path d="M8.7 11.3V7a3.3 3.3 0 0 1 6.6 0v4.3"/>,
  },
  person: {
    body: <><circle cx="12" cy="8" r="4.2"/><path d="M4.3 18.6c.7-2.9 3.6-4.4 7.7-4.4s7 1.5 7.7 4.4c.3 1.1-.6 1.9-1.7 1.9H6c-1.1 0-2-.8-1.7-1.9z"/></>,
  },
  item: {
    body: <><path d="M10.6 3.7a2.8 2.8 0 0 1 2.8 0l5 2.9c.9.5 1.4 1.4 1.4 2.4v6c0 1-.5 1.9-1.4 2.4l-5 2.9a2.8 2.8 0 0 1-2.8 0l-5-2.9A2.8 2.8 0 0 1 4.2 15V9c0-1 .5-1.9 1.4-2.4z"/></>,
    detail: <path d="M5 7.8l7 4.2 7-4.2M12 12v8.2"/>,
  },
  settings: {
    body: <><circle cx="15.5" cy="7.5" r="3"/><circle cx="8.5" cy="16.5" r="3"/></>,
    detail: <path className="edge" d="M3.8 7.5h8.5M18.7 7.5h1.5M3.8 16.5h1.5M11.7 16.5h8.5"/>,
  },
  mail: {
    body: <><path d="M3.2 8.2a3 3 0 0 1 3-3h11.6a3 3 0 0 1 3 3v7.6a3 3 0 0 1-3 3H6.2a3 3 0 0 1-3-3z"/></>,
    detail: <path d="M7 9.3l3.7 2.8c.8.6 1.8.6 2.6 0L17 9.3"/>,
  },
  shop: {
    body: <><path d="M4.8 10.5h14.400v7.2a2.8 2.8 0 0 1-2.8 2.8H7.6a2.8 2.8 0 0 1-2.8-2.8z"/><path d="M6.3 3.7h11.400c.7 0 1.3.4 1.6 1l1.400 3.2c.5 1.3-.4 2.6-1.8 2.6H5.100c-1.400 0-2.3-1.3-1.8-2.6l1.400-3.2c.3-.6.900-1 1.6-1z"/></>,
    detail: <path d="M9.8 20.3v-3.6a2.2 2.2 0 0 1 4.400 0v3.6"/>,
  },
} satisfies Record<string, { body: ReactNode; detail?: ReactNode }>;
export type GlyphName = keyof typeof glyphs;

export function Glyph({ name, size = 23 }: { name: GlyphName; size?: number }) {
  const { body, detail }: { body: ReactNode; detail?: ReactNode } = glyphs[name];
  return (
    <svg className="glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <g className="body">{body}</g>
      <g className="detail">{detail}</g>
    </svg>
  );
}

/** A glyph on a small tile, in front of a row. dash.css shows it on a phone only, except in a menu. */
export const Token = ({ name, dark }: { name: GlyphName; dark?: boolean }) => (
  <span className={dark ? "token dark" : "token"}>
    <Glyph name={name} />
  </span>
);
