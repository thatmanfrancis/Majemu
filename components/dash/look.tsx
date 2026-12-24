"use client";

import { useState } from "react";
import { Alert, PageHead, Text, useChange } from "@/components/dash/kit";
import { Paper, sampleInvoice, type PaperStyle } from "@/components/dash/paper";
import { requestJson } from "@/lib/client-api";

const line = (width: string, height?: number, background?: string, margin?: string) => (
  <i key={`${width}${height}${margin}`} style={{ width, height, background, margin }} />
);
const layouts = [
  { value: "CLASSIC", name: "Classic", drawing: [line("30%", 14, "#050505"), line("100%", 2, "#050505"), line("80%"), line("100%", 6), line("60%")] },
  { value: "MODERN", name: "Modern", drawing: [line("calc(100% + 20px)", 34, "#050505", "-10px -10px 4px"), line("80%"), line("100%"), line("60%")] },
  { value: "MINIMAL", name: "Minimal", drawing: [line("50%", 10, "#050505"), line("0", 6), line("80%", 4), line("100%", 4), line("60%", 4)] },
] as const;

export function Look({ endpoint, seller, look }: { endpoint: string; seller: { name: string; address: string | null }; look: Required<PaperStyle> }) {
  const { busy, problem, run } = useChange();
  const [layout, setLayout] = useState(look.layout);
  const [brandColor, setBrandColor] = useState(look.brandColor);
  const [logoUrl, setLogoUrl] = useState(look.logoUrl ?? "");
  const logo = logoUrl.trim() || null;

  const save = () =>
    run(async () => {
      // An unchanged logo keeps following the one in the business details.
      await requestJson(endpoint, { method: "PUT", body: { layout, brandColor, ...(logo !== look.logoUrl && { logoUrl: logo }) } });
      return "Saved. New invoices look like this.";
    });

  return (
    <>
      <PageHead title="Invoice look" lead="Try it. The invoice changes as you go." back={{ name: "Settings", href: "/desk/settings" }} />
      <div className="beside even">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="stack" style={{ gap: 28 }}>
            <fieldset>
              <legend>Layout</legend>
              <div className="tiles three" style={{ gap: 10 }}>
                {layouts.map(({ value, name, drawing }) => (
                  <button key={value} type="button" className="tile layout" aria-pressed={layout === value} onClick={() => setLayout(value)}>
                    <span aria-hidden="true">{drawing}</span>
                    {name}
                  </button>
                ))}
              </div>
            </fieldset>
            <Text label="Colour" type="color" value={brandColor} onChange={(event) => setBrandColor(event.target.value)} />
            <Text
              label="Logo link (optional)"
              type="url"
              pattern="https://.+"
              title="A link that starts with https://"
              maxLength={2048}
              placeholder="https://"
              value={logoUrl}
              onChange={(event) => setLogoUrl(event.target.value)}
            />
            <Alert>{problem}</Alert>
            <div className="row">
              <button className="button" disabled={busy}>
                Save look
              </button>
              <button type="button" className="light" onClick={() => (setLayout("CLASSIC"), setBrandColor("#050505"))}>
                Start over
              </button>
            </div>
          </div>
        </form>
        <div className="card">
          <Paper invoice={sampleInvoice(seller)} style={{ layout, brandColor, logoUrl: logo && /^https:\/\/[^/]+\../.test(logo) ? logo : null }} payable />
        </div>
      </div>
    </>
  );
}
