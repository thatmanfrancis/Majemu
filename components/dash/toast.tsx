"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/dash/icons";

const name = "majemu:toast";

/** A short note at the bottom of the screen, for something that worked. */
export const toast = (message: string) => dispatchEvent(new CustomEvent(name, { detail: message }));

export function Toasts() {
  const [message, setMessage] = useState<{ text: string; id: number }>();
  useEffect(() => {
    const show = (event: Event) => setMessage({ text: (event as CustomEvent<string>).detail, id: Date.now() });
    addEventListener(name, show);
    return () => removeEventListener(name, show);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(undefined), 4000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div className="toast" role="status">
      {message && (
        <p key={message.id}>
          <Icon name="check" size={18} />
          {message.text}
        </p>
      )}
    </div>
  );
}
