"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { CountryPicker } from "@/components/country-picker";
import { requestJson } from "@/lib/client-api";
import { throwConfetti } from "@/lib/confetti";
import { emailPattern } from "@/lib/email-pattern";

// Paths are drawn on a 24 by 24 grid.
const roles = [
  { value: "FREELANCER", label: "Freelancer", icon: "M5 5.5h14v10H5zM2.5 19h19" },
  {
    value: "AGENCY",
    label: "Agency",
    icon: "M9 11.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5zM2.8 19c.5-3 3-4.7 6.2-4.7s5.7 1.7 6.2 4.7M15.8 5.3a3.25 3.25 0 0 1 0 5.9M18 14.8c1.8.7 3 2.2 3.3 4.2",
  },
  { value: "BUSINESS", label: "Business", icon: "M4.5 10.5V19.5h15v-9M3 8.5L5 4.5h14l2 4a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 19.5v-5h4v5" },
  { value: "OTHER", label: "Other", icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12h.01M12 12h.01M16 12h.01" },
];

/** What is wrong with each typed answer, or an empty string. The API makes the same checks. */
const checks: Record<string, (value: string) => string> = {
  name: (value) => (value ? "" : "Enter your name."),
  email: (value) => (emailPattern.test(value) ? "" : value ? "Enter a full email address, like ada@example.com." : "Enter your email address."),
  useCase: (value) => (value.length >= 3 ? "" : "Tell us in a few words."),
};

/** A labelled input that shows what is wrong once you leave it, and clears as soon as it is right. */
function Field({ label, name, error, onCheck, ...input }: { label: string; name: string; error?: string; onCheck: (name: string, value: string) => void } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        {...input}
        id={id}
        name={name}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onBlur={(event) => event.target.value.trim() && onCheck(name, event.target.value)}
        onChange={(event) => error && onCheck(name, event.target.value)}
      />
      {error && (
        <p id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

type Place = { name: string; email: string; position: number; already: boolean; emailed: boolean };

export function WaitlistForm({ about, onClose }: { about?: string; onClose: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [joined, setJoined] = useState<Place>();
  const [role, setRole] = useState("");
  const [roleOther, setRoleOther] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const stepTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (step === 2) stepTitle.current?.focus();
    // On a phone this would throw the keyboard over the form straight away.
    else if (matchMedia("(pointer:fine)").matches) form.current?.querySelector<HTMLInputElement>("[name=name]")?.focus();
  }, [step]);

  const check = (name: string, value: string) => setProblems((current) => ({ ...current, [name]: checks[name](value.trim()) }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const typed = [...form.querySelectorAll<HTMLInputElement>(`[data-step="${step}"] input`)].filter((input) => input.name in checks);
    typed.forEach((input) => check(input.name, input.value));
    const wrong = typed.find((input) => checks[input.name](input.value.trim()));
    if (wrong) return wrong.focus();
    if (step === 1) return setStep(2);

    const data = Object.fromEntries(new FormData(form));
    setPending(true);
    setError("");
    try {
      const place = await requestJson<Omit<Place, "name" | "email">>("/api/waitlist", { method: "POST", body: data });
      setJoined({ ...place, name: String(data.name).trim().split(/\s+/)[0], email: String(data.email).trim() });
    } catch (error) {
      setError(error instanceof Error ? error.message : "We couldn’t add you to the waitlist. Try again.");
    } finally {
      setPending(false);
    }
  }

  const roleReady = role !== "" && (role !== "OTHER" || roleOther.trim() !== "");

  const closeButton = (
    <button type="button" className="x" aria-label="Close" onClick={onClose}>
      <svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
        <path d="M3 3l12 12M15 3L3 15" />
      </svg>
    </button>
  );

  if (joined) return <Joined {...joined} closeButton={closeButton} onClose={onClose} />;

  return (
    <div className="card">
      {closeButton}
      <form ref={form} onSubmit={submit} noValidate className={step === 2 ? "two-of" : undefined}>
        <div className="prog" aria-hidden="true">
          <i />
          <i />
        </div>
        <div className="pane" data-step="1" hidden={step !== 1}>
          <h2>Join the waitlist</h2>
          <Field label="Name" name="name" placeholder="Ada Okafor" autoComplete="name" maxLength={120} error={problems.name} onCheck={check} />
          <Field
            label="Email"
            name="email"
            type="email"
            placeholder="ada@example.com"
            autoComplete="email"
            maxLength={254}
            error={problems.email}
            onCheck={check}
          />
          <CountryPicker name="country" />
          {step === 1 && <button className="btn dark">Continue</button>}
        </div>
        <div className="pane" data-step="2" hidden={step !== 2}>
          <h2 ref={stepTitle} tabIndex={-1}>
            How do you invoice?
          </h2>
          <fieldset>
            <legend>I invoice as</legend>
            <div className="chips">
              {roles.map(({ value, label, icon }) => (
                <label key={value}>
                  <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d={icon} />
                  </svg>
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          {role === "OTHER" && (
            <label className="extra">
              What do you do?
              <input
                name="roleOther"
                value={roleOther}
                onChange={(event) => setRoleOther(event.target.value)}
                placeholder="Event planner, tutor, church admin"
                autoFocus
                required
                maxLength={80}
              />
            </label>
          )}
          <Field
            label="What would you use Majemu for?"
            name="useCase"
            placeholder="Collecting deposits"
            defaultValue={about}
            maxLength={500}
            error={problems.useCase}
            onCheck={check}
          />
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {step === 2 && (
            <div className="acts">
              <button type="button" className="btn line" onClick={() => setStep(1)}>
                Back
              </button>
              <button className="btn dark" disabled={pending || !roleReady}>
                {pending ? "Joining…" : "Join the waitlist"}
              </button>
            </div>
          )}
          <p className="note">
            We’ll email you about the waitlist and news from Majemu. You can unsubscribe at any time. <a href="/privacy" target="_blank">Privacy policy</a>
          </p>
        </div>
      </form>
    </div>
  );
}

function Joined({ name, email, position, already, emailed, closeButton, onClose }: Place & { closeButton: ReactNode; onClose: () => void }) {
  const [shown, setShown] = useState(position);
  const title = useRef<HTMLHeadingElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    title.current?.focus();
    if (already || matchMedia("(prefers-reduced-motion:reduce)").matches || !canvas.current) return;
    const stopConfetti = throwConfetti(canvas.current);
    const start = performance.now();
    let frame = requestAnimationFrame(function count(now) {
      const progress = Math.min(1, Math.max(0, (now - start) / 1300));
      setShown(Math.max(1, Math.round(position * (1 - (1 - progress) ** 4))));
      if (progress < 1) frame = requestAnimationFrame(count);
    });
    return () => {
      stopConfetti();
      cancelAnimationFrame(frame);
    };
  }, [position, already]);

  const number = position.toLocaleString("en-NG");
  return (
    <>
      <div className="card won">
        {closeButton}
        <div className="done">
          <h2 ref={title} tabIndex={-1}>
            {already ? "You’re already in," : "Congratulations,"}
            {/* The type shrinks as the name gets longer, so that it stays on one line. */}
            <span className="name" style={{ "--letters": name.length + 1 } as CSSProperties}>
              {name}
              {already ? "." : "!"}
            </span>
          </h2>
          <p>{already ? "You’re still number" : "You’re number"}</p>
          <p className="place" style={{ "--letters": number.length } as CSSProperties}>
            <span aria-hidden="true">{shown.toLocaleString("en-NG")}</span>
            <span className="sr">{number}</span>
          </p>
          {already ? (
            <p>
              This email joined earlier, so your place is safe. There’s nothing else to do. We’ll write to <b>{email}</b> when we start rolling out.
            </p>
          ) : (
            <>
              <p className="line">Your days of asking “please, have you sent the balance?” are numbered too.</p>
              <p>
                {emailed ? "We’ve sent a confirmation to" : "We’ll send updates to"} <b>{email}</b>
                {emailed ? ". Updates will come there too." : " when we start rolling out."}
              </p>
            </>
          )}
          <button type="button" className="btn" onClick={onClose}>
            {already ? "Got it" : "Done"}
          </button>
        </div>
      </div>
      <canvas ref={canvas} className="confetti" aria-hidden="true" />
    </>
  );
}
