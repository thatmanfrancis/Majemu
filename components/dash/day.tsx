"use client";

import { useEffect, useId, useRef, useState, type ChangeEventHandler, type KeyboardEvent } from "react";
import { Icon } from "@/components/dash/icons";
import { Box, hang, useHanging, type Common } from "@/components/dash/kit";
import { dayAfter, showDay, showMonth, today } from "@/lib/dash/display";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** The first day of the month that is `by` months away. */
const monthFrom = (month: string, by: number) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1)).toISOString().slice(0, 10);

/**
 * A date box with its own calendar: a menu on a computer and a sheet on a phone. The value looks like 2026-12-30, or is empty.
 * A real input stays underneath, so forms, required and onChange work as usual.
 */
export function Day({
  label,
  hint,
  wide,
  hidden,
  value: given,
  defaultValue = "",
  min = "",
  max = "9999",
  required,
  name,
  onChange,
}: Common & {
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  required?: boolean;
  name?: string;
  onChange?: ChangeEventHandler<HTMLInputElement>;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  /** The day the arrow keys are on. Its month is the one that shows. */
  const [active, setActive] = useState("");
  const value = given ?? own;
  const first = `${(active || today()).slice(0, 7)}-01`;
  const blanks = (new Date(first).getUTCDay() + 6) % 7;
  const length = new Date(Date.parse(monthFrom(first, 1)) - 1).getUTCDate();
  const fits = (day: string) => day >= min && day <= max;

  useHanging(box, open);
  useEffect(() => {
    if (open) box.current?.querySelector<HTMLElement>("[data-active]")?.focus();
  }, [open, active]);

  const pick = (day: string) => {
    box.current?.hidePopover();
    button.current?.focus();
    if (day === value) return;
    // React only hears a change that goes around its own setter.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input.current, day);
    input.current!.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const turn = (by: number) => {
    const month = monthFrom(first, by);
    const last = dayAfter(monthFrom(month, 1), -1);
    const same = dayAfter(month, Number(active.slice(8)) - 1);
    setActive(same > last ? last : same);
  };
  const press = (event: KeyboardEvent) => {
    const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    const months = { PageUp: -1, PageDown: 1 }[event.key];
    if (!days && !months) return;
    event.preventDefault();
    if (days) setActive(dayAfter(active, days));
    else turn(months!);
  };

  return (
    <Box {...{ label, hint, wide, hidden, id }}>
      <div className="select">
        <input
          ref={input}
          name={name}
          required={required}
          value={value}
          tabIndex={-1}
          aria-hidden="true"
          // The browser focuses this when something required is missing.
          onFocus={() => button.current?.focus()}
          onChange={(event) => {
            setOwn(event.target.value);
            onChange?.(event);
          }}
        />
        <button
          ref={button}
          id={id}
          type="button"
          className="pick"
          aria-haspopup="dialog"
          aria-describedby={hint ? `${id}-hint` : undefined}
          popoverTarget={`${id}-days`}
        >
          <span>{value ? showDay(value, true) : "No date"}</span>
          <Icon name="day" size={19} />
        </button>
        <div
          ref={box}
          id={`${id}-days`}
          className="options calendar"
          popover="auto"
          role="dialog"
          aria-label={label}
          onKeyDown={press}
          onBeforeToggle={(event) => {
            if (event.newState !== "open") return;
            hang(button.current!, box.current!, 320, 400);
            const start = value || today();
            setActive(start < min ? min : start > max ? max : start);
          }}
          onToggle={(event) => setOpen(event.newState === "open")}
        >
          <p aria-hidden="true">{label}</p>
          <header>
            <button type="button" aria-label="Month before" disabled={first <= min} onClick={() => turn(-1)}>
              <Icon name="back" />
            </button>
            <b aria-live="polite">{showMonth(first)}</b>
            <button type="button" aria-label="Month after" disabled={monthFrom(first, 1) > max} onClick={() => turn(1)}>
              <Icon name="next" />
            </button>
          </header>
          <div className="grid">
            {weekdays.map((day) => (
              <span key={day} aria-hidden="true">
                {day}
              </span>
            ))}
            {Array.from({ length }, (_, index) => {
              const day = dayAfter(first, index);
              return (
                <button
                  key={day}
                  type="button"
                  className={day === today() ? "now" : undefined}
                  style={index ? undefined : { gridColumnStart: blanks + 1 }}
                  aria-label={showDay(day, true)}
                  aria-pressed={day === value}
                  data-active={day === active || undefined}
                  tabIndex={day === active ? 0 : -1}
                  aria-disabled={!fits(day) || undefined}
                  onClick={() => fits(day) && pick(day)}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
          <footer>
            {fits(today()) && (
              <button type="button" onClick={() => pick(today())}>
                Today
              </button>
            )}
            {!required && (
              <button type="button" onClick={() => pick("")}>
                No date
              </button>
            )}
          </footer>
        </div>
      </div>
    </Box>
  );
}
