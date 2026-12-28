"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/dash/icons";
import { Box, hang, useHanging } from "@/components/dash/kit";
import { banks, findBanks, popularBanks, type Bank } from "@/lib/banks";

/** Picks a Nigerian bank from a list you can search. `onPick` hears nothing back when the bank isn't there. */
export function BankPick({ name, onPick }: { name: string; onPick: (bank?: Bank) => void }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(0);
  const found = findBanks(typed);
  const rows = [...found, undefined];

  useHanging(box, open);
  useEffect(() => {
    if (open) box.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const pick = (bank?: Bank) => {
    box.current?.hidePopover();
    button.current?.focus();
    onPick(bank);
  };
  const press = (event: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (by) {
      event.preventDefault();
      setActive(Math.max(0, Math.min(rows.length - 1, active + by)));
    } else if (event.key === "Enter") {
      // Without this the form around it would be sent.
      event.preventDefault();
      pick(rows[active]);
    } else if (event.key === "Tab") box.current?.hidePopover();
  };

  return (
    <Box label="Bank" wide id={id}>
      <div className="select">
        <input
          required
          value={name}
          tabIndex={-1}
          aria-hidden="true"
          // The browser focuses this when no bank is picked.
          onFocus={() => button.current?.focus()}
          onChange={() => undefined}
        />
        <button ref={button} id={id} type="button" className={name ? "pick" : "pick empty"} aria-haspopup="dialog" aria-expanded={open} popoverTarget={`${id}-list`}>
          <span>{name || "Pick your bank"}</span>
          <Icon name="down" size={18} />
        </button>
        <div
          ref={box}
          id={`${id}-list`}
          className="options finder"
          popover="auto"
          role="dialog"
          aria-label="Pick your bank"
          onBeforeToggle={(event) => {
            if (event.newState !== "open") return;
            hang(button.current!, box.current!, 300, 380);
            setTyped("");
            setActive(Math.max(0, banks.findIndex((bank) => bank.name === name)));
          }}
          onToggle={(event) => {
            setOpen(event.newState === "open");
            if (event.newState === "open") search.current?.focus({ preventScroll: true });
          }}
        >
          <p aria-hidden="true">Bank</p>
          <div className="look">
            <Icon name="search" size={18} />
            <input
              ref={search}
              type="text"
              role="combobox"
              aria-label="Search banks"
              aria-expanded="true"
              aria-controls={`${id}-rows`}
              aria-activedescendant={`${id}-${active}`}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Search banks"
              value={typed}
              onChange={(event) => (setTyped(event.target.value), setActive(0))}
              onKeyDown={press}
            />
          </div>
          <ul id={`${id}-rows`} role="listbox" aria-label="Banks">
            {rows.map((bank, index) => (
              <li
                key={bank?.name ?? "other"}
                id={`${id}-${index}`}
                role="option"
                className={!bank || (!typed && index === popularBanks) ? "apart-above" : undefined}
                aria-selected={bank !== undefined && bank.name === name}
                data-active={index === active || undefined}
                onPointerMove={() => setActive(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => pick(bank)}
              >
                <span>{bank?.name ?? (found.length ? "My bank isn’t here" : "Not here. Type it in")}</span>
                {bank !== undefined && bank.name === name && <Icon name="check" size={18} />}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Box>
  );
}
