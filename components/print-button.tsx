"use client";

import { Icon } from "@/components/dash/icons";

export function PrintButton() {
  return (
    <button type="button" className="save" aria-label="Save as PDF" onClick={() => window.print()}>
      <Icon name="install" />
      <span>Save as PDF</span>
    </button>
  );
}
