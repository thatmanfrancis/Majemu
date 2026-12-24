"use client";

import { useId, useState, type ClipboardEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";

const enough = 12;

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; beside?: ReactNode; wrong?: boolean };

export function Field({ label, beside, wrong, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <div>
        <label htmlFor={id}>{label}</label>
        {beside}
      </div>
      <input id={id} required aria-invalid={wrong || undefined} {...input} />
    </div>
  );
}

/** A password box with a Show button. `fresh` is for choosing a password, and counts up to the length it needs. */
export function PasswordField({ label = "Password", beside, wrong, fresh }: { label?: string; beside?: ReactNode; wrong?: boolean; fresh?: boolean }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const [length, setLength] = useState(0);
  return (
    <div className="field">
      <div>
        <label htmlFor={id}>{label}</label>
        {beside}
      </div>
      <div className="secret">
        <input
          id={id}
          name="password"
          type={shown ? "text" : "password"}
          placeholder={fresh ? "Pick a password" : "Your password"}
          autoComplete={fresh ? "new-password" : "current-password"}
          autoCapitalize="none"
          spellCheck={false}
          minLength={fresh ? enough : undefined}
          required
          aria-invalid={wrong || undefined}
          aria-describedby={fresh ? `${id}-length` : undefined}
          onChange={(event) => setLength(event.target.value.length)}
        />
        <button type="button" aria-label={shown ? "Hide password" : "Show password"} onClick={() => setShown(!shown)}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {fresh && (
        <>
          <div className="meter" aria-hidden="true">
            {Array.from({ length: enough }, (_, index) => (
              <i key={index} className={index < length ? "on" : undefined} />
            ))}
          </div>
          <p id={`${id}-length`} className="hint">
            {length === 0 ? `Use ${enough} characters or more.` : length < enough ? `${enough - length} more to go.` : "That’s long enough."}
          </p>
        </>
      )}
    </div>
  );
}

const slots = [0, 1, 2, 3, 4, 5];

/** Six boxes for the emailed code. Typing moves along, and pasting or autofill fills them all. */
export function CodeField({ code, onChange, wrong }: { code: string[]; onChange: (code: string[]) => void; wrong?: boolean }) {
  const boxes = (event: { currentTarget: HTMLElement }) => [...event.currentTarget.closest("fieldset")!.querySelectorAll("input")];

  const fill = (from: number, digits: string, inputs: HTMLInputElement[]) => {
    const next = [...code];
    [...digits].slice(0, slots.length - from).forEach((digit, index) => (next[from + index] = digit));
    onChange(next);
    inputs[Math.min(from + digits.length, slots.length - 1)].focus();
  };

  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const digits = event.clipboardData.getData("text").replace(/\D/g, "");
    if (digits) fill(0, digits, boxes(event));
  };

  const move = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    const inputs = boxes(event);
    if (event.key === "ArrowLeft") inputs[index - 1]?.focus();
    if (event.key === "ArrowRight") inputs[index + 1]?.focus();
    if (event.key === "Backspace" && !code[index] && index) {
      event.preventDefault();
      onChange(code.map((digit, at) => (at === index - 1 ? "" : digit)));
      inputs[index - 1].focus();
    }
  };

  return (
    <fieldset>
      <legend>Six-digit code</legend>
      <div className="code">
        {slots.map((index) => (
          <input
            key={index}
            aria-label={`Digit ${index + 1}`}
            aria-invalid={wrong || undefined}
            inputMode="numeric"
            autoComplete={index ? "off" : "one-time-code"}
            required
            value={code[index]}
            onFocus={(event) => event.target.select()}
            onPaste={paste}
            onKeyDown={(event) => move(event, index)}
            onChange={(event) => {
              const typed = event.target.value.replace(/\D/g, "");
              if (!typed) onChange(code.map((digit, at) => (at === index ? "" : digit)));
              // Typing over a digit gives both, and autofill gives the whole code.
              else fill(index, typed.length === 2 && code[index] ? typed.replace(code[index], "") : typed, boxes(event));
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

export function SubmitButton({ pending, children, busy }: { pending: boolean; children: ReactNode; busy: string }) {
  return (
    <button className="go" disabled={pending}>
      {pending ? busy : children}
    </button>
  );
}

export const Problem = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="problem">{children}</p> : null);
