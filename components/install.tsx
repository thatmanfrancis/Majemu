"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";

/** What Chrome and Edge send when the site can be installed. Other browsers never send it. */
type InstallPrompt = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

let ready: InstallPrompt | undefined;
const listeners = new Set<() => void>();
const setReady = (event?: InstallPrompt) => {
  ready = event;
  listeners.forEach((listener) => listener());
};

// The browser can send this before any button is on the page, so it is caught as soon as the script loads.
if (typeof window !== "undefined") {
  addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    setReady(event as InstallPrompt);
  });
  addEventListener("appinstalled", () => setReady());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The steps for a browser that has no install window of its own to open. */
function stepsHere() {
  const { userAgent, maxTouchPoints } = navigator;
  // An iPad says it is a Mac, but a Mac has no touch screen.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1))
    return ["Tap the Share button in your browser.", "Choose Add to Home Screen.", "Tap Add."];
  if (/Android/.test(userAgent)) return ["Open your browser’s menu.", "Choose Install app or Add to Home screen.", "Tap Install."];
  if (/Chrome\//.test(userAgent))
    return ["Look for Majemu in your apps first, in case it’s already there.", "If it isn’t, open your browser’s menu and look for Install."];
  if (/Macintosh/.test(userAgent) && /Safari\//.test(userAgent)) return ["Open the File menu.", "Choose Add to Dock.", "Click Add."];
  return ["Open this page in Chrome or Edge.", "Press Install Majemu again."];
}

/**
 * Puts Majemu on a phone's home screen or a computer's apps. It opens the browser's own install window where there is one,
 * and shows the steps where there isn't. It is hidden inside the installed app, by `.install` in globals.css.
 * `label` is what screen readers say when the button is a picture. `onlyWhenReady` leaves the button out until the browser says that Majemu can be installed and isn't yet.
 */
export function InstallButton({
  children,
  className = "",
  onlyWhenReady,
  tip,
  label,
}: {
  children: ReactNode;
  className?: string;
  onlyWhenReady?: boolean;
  tip?: string;
  label?: string;
}) {
  const prompt = useSyncExternalStore(
    subscribe,
    () => ready,
    () => undefined,
  );
  const help = useRef<HTMLDialogElement>(null);
  const [steps, setSteps] = useState<string[]>([]);

  const install = async () => {
    if (!prompt) {
      setSteps(stepsHere());
      help.current?.showModal();
      return;
    }
    // The browser lets each one be used once, and sends another if the person says no.
    setReady();
    await prompt.prompt();
  };

  if (onlyWhenReady && !prompt) return null;
  return (
    <>
      <button type="button" className={`install ${className}`} data-tip={tip} aria-label={label} onClick={install}>
        {children}
      </button>
      <dialog
        ref={help}
        className="install-help"
        aria-label="Install Majemu"
        onTouchStart={(event) => event.stopPropagation()}
        onCancel={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          if (event.target === event.currentTarget) help.current?.close();
        }}
      >
        <div>
          <h2>Install Majemu</h2>
          <ol>
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <button type="button" onClick={() => help.current?.close()}>
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}
