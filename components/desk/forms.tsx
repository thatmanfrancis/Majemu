"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CodeField, Field, PasswordField, Problem, SubmitButton } from "@/components/desk/fields";
import { Screen } from "@/components/desk/screen";
import { explain, RequestError, requestJson } from "@/lib/client-api";
import { pendingAccount } from "@/lib/pending-account";

const post = (path: string, body: object) => requestJson<{ message: string }>(`/api/auth/${path}`, { method: "POST", body });
const text = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? "");
const emptyCode = () => Array<string>(6).fill("");
const resendAfter = 60;

function useRequest() {
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  /** Runs the request. A handler that returns true keeps the button busy, for when the page is about to change. */
  const run = async (request: () => Promise<boolean | void>, onError = explain) => {
    setPending(true);
    setProblem("");
    try {
      if (await request()) return;
    } catch (error) {
      const message = onError(error);
      if (!message) return;
      setProblem(message);
    }
    setPending(false);
  };
  return { pending, problem, run, setProblem };
}

const emailBox = { label: "Email", name: "email", type: "email", example: "you@example.com", autoComplete: "email", maxLength: 254 };

export function EnterForm({ children, problem: arrived = "" }: { children: ReactNode; problem?: string }) {
  const router = useRouter();
  const { pending, problem, run } = useRequest();
  const [mismatch, setMismatch] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = text(event.currentTarget, "email"),
      password = text(event.currentTarget, "password");
    setMismatch(false);
    void run(
      async () => {
        await post("login", { email, password });
        router.replace("/desk");
        router.refresh();
        return true;
      },
      (error) => {
        const body = (error instanceof RequestError ? error.body : null) as { state?: string; errors?: object } | null;
        if (body?.state === "unverified") {
          // The account exists, so signing up again only sends a new code. It can't change the name or the password.
          pendingAccount.set({ name: email, email, password });
          void post("signup", { name: email.slice(0, 100), email, password }).catch(() => {});
          router.push("/desk/confirm");
          return "";
        }
        // A password too short to be anyone's is simply a wrong one here.
        if (body?.state !== "invalid" && !body?.errors) return explain(error);
        setMismatch(true);
        return "That email and password don’t match. Check both and try again.";
      },
    );
  };

  return (
    <Screen
      object="key"
      title="Welcome back."
      more={
        <>
          {children}
          <p className="also">
            New to Majemu? <Link href="/desk/begin">Create an account</Link>
          </p>
        </>
      }
    >
      <form onSubmit={submit}>
        <Problem>{problem || (pending ? "" : arrived)}</Problem>
        <Field {...emailBox} wrong={mismatch} />
        <PasswordField wrong={mismatch} />
        <Link className="forgot" href="/desk/recover">
          Forgot your password?
        </Link>
        <SubmitButton pending={pending} busy="Signing in">
          Sign in
        </SubmitButton>
      </form>
    </Screen>
  );
}

export function BeginForm({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { pending, problem, run } = useRequest();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const account = { name: text(event.currentTarget, "name"), email: text(event.currentTarget, "email"), password: text(event.currentTarget, "password") };
    void run(async () => {
      await post("signup", account);
      pendingAccount.set(account);
      router.push("/desk/confirm");
      return true;
    });
  };

  return (
    <Screen
      object="pen"
      title="Put your name on it."
      more={
        <>
          {children}
          <p className="also">
            Already have an account? <Link href="/desk/enter">Sign in</Link>
          </p>
        </>
      }
    >
      <form onSubmit={submit}>
        <Problem>{problem}</Problem>
        <Field label="Your name" name="name" example="Ada Okafor" autoComplete="name" maxLength={100} />
        <Field {...emailBox} />
        <PasswordField fresh />
        <SubmitButton pending={pending} busy="Creating your account">
          Create account
        </SubmitButton>
      </form>
    </Screen>
  );
}

export function ConfirmForm() {
  const router = useRouter();
  const { pending, problem, run, setProblem } = useRequest();
  // null until the browser has checked for a sign-up in progress
  const [account, setAccount] = useState<ReturnType<typeof pendingAccount.get> | "none" | null>(null);
  const [code, setCode] = useState(emptyCode);
  const [wait, setWait] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const known = account && account !== "none" ? account : null;

  useEffect(() => {
    const found = pendingAccount.get();
    setAccount(found ?? "none");
    if (found) setWait(Math.max(0, resendAfter - Math.floor((Date.now() - found.sentAt) / 1000)));
  }, []);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = known?.email ?? text(event.currentTarget, "email"),
      password = known?.password ?? text(event.currentTarget, "password");
    void run(
      async () => {
        await post("verify-email", { email, code: code.join(""), password });
        pendingAccount.set({ name: "", email, password });
        setAccount(pendingAccount.get());
        setConfirmed(true);
      },
      (error) => {
        const wrong = error instanceof RequestError && !(error.body as { errors?: object } | null)?.errors && error.message.startsWith("This code");
        if (!wrong) return explain(error);
        setCode(emptyCode());
        return known ? "That code isn’t right, or it has run out. Check it, or send a new one." : "That code or password isn’t right, or the code has run out.";
      },
    );
  };

  const resend = () => {
    if (!known) return;
    setProblem("");
    setWait(resendAfter);
    const { name, email, password } = known;
    post("signup", { name, email, password }).catch((error: unknown) => {
      setWait(0);
      setProblem(explain(error));
    });
  };

  const start = () =>
    run(async () => {
      if (!known) return;
      await post("login", { email: known.email, password: known.password });
      pendingAccount.clear();
      router.replace("/desk");
      router.refresh();
      return true;
    });

  if (confirmed) {
    return (
      <Screen object="mail" title="You’re in.">
        <p className="lead" role="status">
          Your email is confirmed. Next, set up your business.
        </p>
        <Problem>{problem}</Problem>
        <button className="go" type="button" disabled={pending} onClick={() => void start()}>
          {pending ? "Opening Majemu" : "Continue"}
        </button>
      </Screen>
    );
  }

  return (
    <Screen
      object="mail"
      title="Check your email."
      more={
        known ? (
          <>
            <p>
              Nothing yet? Check spam.{" "}
              {wait ? (
                `New code in ${wait}s.`
              ) : (
                <button type="button" className="inline" onClick={resend}>
                  Send a new code
                </button>
              )}
            </p>
            <p>
              Wrong address? <Link href="/desk/begin">Change it</Link>
            </p>
          </>
        ) : (
          account && (
            <p>
              Need a new code? <Link href="/desk/enter">Sign in</Link> and we’ll send one.
            </p>
          )
        )
      }
    >
      {account && (
        <>
          <p className="lead">
            {known ? (
              <>
                We sent a code to <strong>{known.email}</strong>. It works for 10 minutes.
              </>
            ) : (
              "Enter the code we emailed you, with the email and password you signed up with."
            )}
          </p>
          <form onSubmit={submit}>
            <Problem>{problem}</Problem>
            {!known && (
              <>
                <Field {...emailBox} />
                <PasswordField />
              </>
            )}
            <CodeField code={code} onChange={setCode} wrong={Boolean(problem)} />
            <SubmitButton pending={pending} busy="Checking">
              Confirm email
            </SubmitButton>
          </form>
        </>
      )}
    </Screen>
  );
}

export function RecoverForm() {
  const { pending, problem, run } = useRequest();
  const [sentTo, setSentTo] = useState("");

  if (sentTo) {
    return (
      <Screen
        object="ring"
        title="Help is on the way."
        more={
          <p className="also">
            Used another email?{" "}
            <button type="button" className="inline" onClick={() => setSentTo("")}>
              Try again
            </button>
          </p>
        }
      >
        <p className="lead" role="status">
          If <strong>{sentTo}</strong> has an account, an email is on its way there. The link in it works for 30 minutes.
        </p>
        <Link className="go" href="/desk/enter">
          Back to sign in
        </Link>
      </Screen>
    );
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = text(event.currentTarget, "email");
    void run(async () => {
      await post("forgot-password", { email });
      setSentTo(email);
    });
  };

  return (
    <Screen
      object="ring"
      title="Let’s get you back in."
      more={
        <p className="also">
          Remembered it? <Link href="/desk/enter">Sign in</Link>
        </p>
      }
    >
      <p className="lead">Tell us your email and we’ll send a link to set a new password.</p>
      <form onSubmit={submit}>
        <Problem>{problem}</Problem>
        <Field {...emailBox} />
        <SubmitButton pending={pending} busy="Sending">
          Send the link
        </SubmitButton>
      </form>
    </Screen>
  );
}

export function RenewForm() {
  const { pending, problem, run } = useRequest();
  // null until the browser has read the token from the end of the address, which never reaches the server
  const [token, setToken] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const found = new URLSearchParams(location.hash.slice(1)).get("token");
    if (found) history.replaceState(history.state, "", location.pathname + location.search);
    // Effects run twice in development, and the second time the token is already gone from the address.
    setToken((current) => found ?? current ?? "");
  }, []);

  if (saved) {
    return (
      <Screen object="padlock" title="All locked up.">
        <p className="lead" role="status">
          Your new password is saved. Use it the next time you sign in.
        </p>
        <Link className="go" href="/desk/enter">
          Sign in
        </Link>
      </Screen>
    );
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = text(event.currentTarget, "password");
    void run(async () => {
      await post("reset-password", { token, password });
      setSaved(true);
    });
  };

  return (
    <Screen
      object="padlock"
      title="Lock it with a new password."
      more={
        token && (
          <p>
            This signs you out everywhere else. Link not working? <Link href="/desk/recover">Send a new one</Link>
          </p>
        )
      }
    >
      {token === "" && (
        <>
          <p className="lead">Open this page from the link in your email. If the link has run out, ask for a new one.</p>
          <Link className="go" href="/desk/recover">
            Send a new link
          </Link>
        </>
      )}
      {token && (
        <form onSubmit={submit}>
          <Problem>{problem}</Problem>
          <PasswordField label="New password" fresh />
          <SubmitButton pending={pending} busy="Saving">
            Save password
          </SubmitButton>
        </form>
      )}
    </Screen>
  );
}
