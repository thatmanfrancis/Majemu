"use client";

import { useId, useState, type ClipboardEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";

const enough = 12;

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "placeholder"> & {
  label: string;
  /** An example, shown in grey once the label has moved up. */
  example?: string;
  wrong?: boolean;
  /** What follows the label when there is no room for the counter under the box. */
  count?: string;
  children?: ReactNode;
};

/** A box whose label rests inside it like a placeholder, then floats up onto the top line once the box is in use. */
export function Field({ label, example, wrong, count, children, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      {/* desk.css tells an empty box by its placeholder, so there must always be one. */}
      <input id={id} required aria-invalid={wrong || undefined} placeholder={example ?? " "} {...input} />
      <label htmlFor={id}>
        {label}
        {count && <span aria-hidden="true">, {count}</span>}
      </label>
      {children}
    </div>
  );
}

/** A password box with a Show button. `fresh` is for choosing a password, and counts up to the length it needs. */
export function PasswordField({ label = "Password", wrong, fresh }: { label?: string; wrong?: boolean; fresh?: boolean }) {
  const hint = useId();
  const [shown, setShown] = useState(false);
  const [length, setLength] = useState(0);
  const count = length === 0 ? `${enough} characters or more` : length < enough ? `${enough - length} more to go` : "long enough";
  return (
    <>
      <Field
        label={label}
        count={fresh ? count : undefined}
        name="password"
        type={shown ? "text" : "password"}
        autoComplete={fresh ? "new-password" : "current-password"}
        autoCapitalize="none"
        spellCheck={false}
        minLength={fresh ? enough : undefined}
        wrong={wrong}
        aria-describedby={fresh ? hint : undefined}
        onChange={(event) => setLength(event.target.value.length)}
      >
        {/* Pressing it must not take the cursor out of the box, which would close a phone's keyboard. */}
        <button
          type="button"
          aria-label={shown ? "Hide password" : "Show password"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setShown(!shown)}
        >
          {shown ? "Hide" : "Show"}
        </button>
      </Field>
      {fresh && (
        <div className="meter">
          <div aria-hidden="true">
            {Array.from({ length: enough }, (_, index) => (
              <i key={index} className={index < length ? "on" : undefined} />
            ))}
          </div>
          <p id={hint}>{count[0].toUpperCase() + count.slice(1)}</p>
        </div>
      )}
    </>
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
      <legend className="unseen">Six-digit code</legend>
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

export const Problem = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="problem">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="9" />
        <path d="M10 5.5v5.5M10 13.6v.6" />
      </svg>
      <span>{children}</span>
    </p>
  ) : null;
