"use client";

import { useState } from "react";
import { Alert, Problem } from "@/components/dash/kit";
import { explain } from "@/lib/client-api";

/** The longest side of a logo. Invoices show it much smaller, and this stays sharp on paper. */
const longest = 640;
const enough = 700 * 1024;

const drawn = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.9));

/** Makes a picture from someone's phone small enough for an invoice. */
async function shrink(file: File) {
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    // A drawing without a size of its own can still be drawn large.
    const by = Math.min(file.type === "image/svg+xml" ? Infinity : 1, longest / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * by));
    canvas.height = Math.max(1, Math.round(height * by));
    const pen = canvas.getContext("2d")!;
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = await drawn(canvas, "image/png");
    if (png && png.size <= enough) return png;
    // A photo is far lighter as a JPEG, which has no see-through parts.
    pen.globalCompositeOperation = "destination-over";
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    const jpeg = await drawn(canvas, "image/jpeg");
    if (jpeg) return jpeg;
  } catch {
    // Falls through to the message below.
  } finally {
    URL.revokeObjectURL(address);
  }
  throw new Problem("We couldn’t read that picture. Try a PNG or a JPEG.");
}

/** Shows the logo and swaps it for another. `onChange` gets the new address, and the page around it saves that. */
export function LogoPick({ base, value, onChange }: { base: string; value: string | null; onChange: (logoUrl: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const add = async (file: File) => {
    setBusy(true);
    setProblem("");
    try {
      const picture = await shrink(file);
      const response = await fetch(`${base}/logo`, { method: "POST", headers: { "Content-Type": picture.type }, body: picture });
      const answer = await response.json().catch(() => null);
      if (!response.ok || !answer) throw new Problem(answer?.message ?? "The logo didn’t go through. Try again.");
      onChange(answer.logoUrl);
    } catch (error) {
      setProblem(error instanceof Problem ? error.message : explain(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="logo-pick wide">
      <legend>Logo (optional)</legend>
      <div className="card line">
        <label className="shown">
          {/* It can sit on any website, so next/image can't resize it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value ? <img src={value} alt="Your logo" referrerPolicy="no-referrer" /> : <small>No logo yet</small>}
          <input
            className="unseen"
            type="file"
            accept="image/*"
            aria-label={value ? "Change the logo" : "Add a logo"}
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Lets the same picture be picked again after something went wrong.
              event.target.value = "";
              if (file) void add(file);
            }}
          />
          <span className="light">{busy ? "Adding it" : value ? "Change" : "Add a logo"}</span>
        </label>
        {value && (
          <button type="button" className="link" disabled={busy} onClick={() => onChange(null)}>
            Remove
          </button>
        )}
      </div>
      <Alert>{problem}</Alert>
    </fieldset>
  );
}
