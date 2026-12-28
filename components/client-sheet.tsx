"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "@/components/dash/icons";

/** Comes up from the bottom of a phone, and sits in the middle of a wider screen. */
export function ClientSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sheet = dialog.current!;
    sheet.showModal();
    return () => sheet.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div>
        <button type="button" className="shut" aria-label="Close" onClick={onClose}>
          <Icon name="close" size={22} />
        </button>
        {children}
      </div>
    </dialog>
  );
}

export const Mark = ({ waiting }: { waiting?: boolean }) => (
  <span className={waiting ? "mark waiting" : "mark"}>
    <Icon name={waiting ? "clock" : "check"} size={32} />
  </span>
);
