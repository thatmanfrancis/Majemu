"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { countries, findCountries, nigeria, type Country } from "@/lib/countries";

function Flag({ index }: { index: number }) {
  return <i className="flag" aria-hidden="true" style={{ backgroundPosition: `${-(index % 16) * 24}px ${-Math.floor(index / 16) * 18}px` }} />;
}

/** A country field. Its list covers the whole card, so there is room to search and nothing gets cut off. */
export function CountryPicker({ name }: { name: string }) {
  const id = useId();
  const [country, setCountry] = useState(nigeria);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  // The chosen country leads the full list.
  const matches = search.trim() ? findCountries(search) : [country, ...countries.filter((other) => other !== country)];

  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function close() {
    setOpen(false);
    setSearch("");
    setActive(0);
    button.current?.focus();
  }
  function choose(choice: Country) {
    setCountry(choice);
    close();
  }
  function onKeyDown(event: KeyboardEvent) {
    const last = matches.length - 1;
    if (event.key === "ArrowDown") setActive(Math.min(last, active + 1));
    else if (event.key === "ArrowUp") setActive(Math.max(0, active - 1));
    else if (event.key === "Enter") {
      if (matches[active]) choose(matches[active]);
    }
    // Closes the list and leaves the waitlist dialog open.
    else if (event.key === "Escape") close();
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div className="field">
      <span id={`${id}-label`}>Country</span>
      <input type="hidden" name={name} value={country.name} />
      <button
        ref={button}
        type="button"
        className="country"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={() => setOpen(true)}
      >
        <Flag index={country.flag} />
        <span id={`${id}-value`}>{country.name}</span>
        <small>+{country.dial}</small>
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2.5 5L7 9.5 11.5 5" />
        </svg>
      </button>
      {open && (
        <div className="picker" onKeyDown={onKeyDown}>
          <div className="picker-top">
            <input
              ref={field}
              role="combobox"
              aria-label="Search countries"
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={matches[active] && `${id}-${matches[active].code}`}
              autoComplete="off"
              placeholder="Search by country or code"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setActive(0);
                list.current?.scrollTo(0, 0);
              }}
            />
            <button type="button" className="btn line" onClick={close}>
              Cancel
            </button>
          </div>
          <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Countries">
            {matches.map((match, index) => (
              <li
                key={match.code}
                id={`${id}-${match.code}`}
                role="option"
                aria-selected={match === country}
                className={index === active ? "active" : undefined}
                onPointerMove={() => index !== active && setActive(index)}
                onClick={() => choose(match)}
              >
                <Flag index={match.flag} />
                <span>{match.name}</span>
                <small>+{match.dial}</small>
              </li>
            ))}
          </ul>
          {matches.length === 0 && <p>No country matches “{search.trim()}”. Check the spelling.</p>}
        </div>
      )}
    </div>
  );
}
