import type { ReactNode } from "react";

const signs = {
  home: <><path d="M4 11l8-7 8 7v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.5 20.5V14h5v6.5"/></>,
  people: <><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.4-3.8 3-6 6.5-6s6.1 2.2 6.5 6"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18.2 14.6c1.9.9 3 2.7 3.3 5.4"/></>,
  idea: <><path d="M9 17.5h6M10 21h4"/><path d="M7 13.5a6.5 6.5 0 1 1 10 0c-1 1.1-1.7 2.2-2 4H9c-.3-1.8-1-2.9-2-4z"/></>,
  shop: <><path d="M4 9.5l1.5-5h13l1.5 5a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0A2.7 2.7 0 0 1 4 9.5z"/><path d="M5.5 12.5v8h13v-8"/></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7.5l8.5 6 8.5-6"/></>,
  settings: <><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.7"/><circle cx="8" cy="17" r="2.7"/></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></>,
  leave: <><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 8l4 4-4 4M19 12H9.5"/></>,
  menu: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></>,
  close: <><path d="M6 6l12 12M18 6L6 18"/></>,
  left: <><path d="M14.5 5.5L8 12l6.5 6.5"/></>,
  right: <><path d="M9.5 5.5L16 12l-6.5 6.5"/></>,
  download: <><path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/></>,
  trash: <><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.5h6.4a1.5 1.5 0 0 0 1.5-1.5l.8-12M10 11v5.5M14 11v5.5"/></>,
  again: <><path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4L19.5 9"/><path d="M19.5 4.5V9H15"/></>,
  check: <><path d="M5 12.5l4.5 4.5L19 7.5"/></>,
  pen: <><path d="M4.5 19.5l1-4.2L16 4.8a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L8.7 18.5z"/></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2.3"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></>,
  bag: <><rect x="3.5" y="7.5" width="17" height="12.5" rx="2.3"/><path d="M9 7.5V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5v2M3.5 13h17"/></>,
  globe: <><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/></>,
  clock: <><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.3l3.5 2"/></>,
  down: <><path d="M6 9.5l6 6 6-6"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  card: <><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/></>,
  send: <><path d="M20.5 3.5L10 14M20.5 3.5L14 20.5l-4-6.5-6.5-4z"/></>,
  picture: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.7"/><path d="M4 17l4.5-4 3.5 3 3-2.5 5 4"/></>,
  pause: <><path d="M9 5.5v13M15 5.5v13"/></>,
  play: <><path d="M8 5.5v13l10.5-6.5z"/></>,
  hide: <><path d="M4 4l16 16"/><path d="M9.5 6a9 9 0 0 1 2.5-.4c6 0 9.5 6.4 9.5 6.4a16 16 0 0 1-2.7 3.4M6.3 7.8A15.5 15.5 0 0 0 2.5 12S6 18.4 12 18.4a9 9 0 0 0 4-.9"/></>,
  unlock: <><rect x="5" y="10.5" width="14" height="10" rx="2.3"/><path d="M8 10.5V8a4 4 0 0 1 7.7-1.5"/></>,
} satisfies Record<string, ReactNode>;
export type Sign = keyof typeof signs;

/** The admin's icons. A button that shows only one of these needs an aria-label, which `IconButton` in kit.tsx takes care of. */
export const Icon = ({ name, size = 22 }: { name: Sign; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {signs[name]}
  </svg>
);
