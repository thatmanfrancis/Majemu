"use client";

import { useEffect, useRef, type ReactNode } from "react";

const isField = (element: Element | null) => element instanceof HTMLInputElement;

/**
 * Keeps the whole screen above a phone's keyboard. Keyboards cover the page without telling CSS, so this sets the height
 * to what can still be seen, and marks it with data-typing so that desk.css can fold away what isn't needed.
 */
export function KeyboardRoom({ className, children }: { className: string; children: ReactNode }) {
  const screen = useRef<HTMLElement>(null);

  useEffect(() => {
    const view = window.visualViewport,
      element = screen.current;
    if (!view || !element) return;
    const phone = matchMedia("(max-width: 760px)");

    const fit = () => {
      // Zooming in also shrinks the view, and that must not move anything.
      if (view.scale > 1.01) return;
      // Some browsers shrink the whole window for the keyboard, so there a short window with a field in use counts too.
      const covered = innerHeight - view.height > 120 || (view.height < 450 && isField(document.activeElement));
      const typing = phone.matches && covered;
      element.toggleAttribute("data-typing", typing);
      element.style.height = typing ? `${view.height}px` : "";
      // iPhones slide the page up to show the field, so this follows them.
      element.style.translate = typing && view.offsetTop ? `0 ${view.offsetTop}px` : "";
    };
    // The keyboard closes when a form is sent, so that any problem can be read.
    const close = () => {
      const field = document.activeElement;
      if (element.hasAttribute("data-typing") && field instanceof HTMLInputElement) field.blur();
    };

    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    element.addEventListener("submit", close);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
      element.removeEventListener("submit", close);
    };
  }, []);

  return (
    <main ref={screen} className={className}>
      {children}
    </main>
  );
}
