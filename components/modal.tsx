"use client";

import { useCallback, useRef, type DialogHTMLAttributes, type RefObject } from "react";

type Modal = { open: () => boolean; close: () => void; dialog: DialogHTMLAttributes<HTMLDialogElement> & { ref: RefObject<HTMLDialogElement | null> } };

/**
 * A dialog over the whole page. Spread `dialog` on a <dialog>. Escape and a tap outside close it, and the page behind doesn't scroll.
 * `onClosed` runs however it was closed.
 */
export function useModal(onClosed?: () => void): Modal {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);

  /** False if it was open already. */
  const open = useCallback(() => {
    if (!ref.current || ref.current.open) return false;
    document.documentElement.style.overflow = "hidden";
    ref.current.showModal();
    return true;
  }, []);

  const close = useCallback(() => {
    const element = ref.current;
    if (!element?.open) return;
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return element.close();
    element.classList.add("out");
    setTimeout(() => {
      element.classList.remove("out");
      element.close();
    }, 190);
  }, []);

  return {
    open,
    close,
    dialog: {
      ref,
      onCancel: (event) => {
        event.preventDefault();
        close();
      },
      onClose: () => {
        document.documentElement.style.overflow = "";
        onClosed?.();
      },
      onPointerDown: (event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      },
      onClick: (event) => {
        if (event.target === event.currentTarget && pressedBackdrop.current) close();
      },
    },
  };
}
