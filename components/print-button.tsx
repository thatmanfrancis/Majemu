"use client";

export function PrintButton() {
  return <button className="no-print" onClick={() => window.print()}>Print or save as PDF</button>;
}
