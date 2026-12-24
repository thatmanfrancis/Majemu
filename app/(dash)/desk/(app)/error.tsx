"use client";

import { PageHead } from "@/components/dash/kit";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <>
      <PageHead title="That didn’t load." lead="Nothing you saved is lost. Check your connection and try again." />
      <button type="button" className="button" style={{ alignSelf: "flex-start" }} onClick={reset}>
        Try again
      </button>
    </>
  );
}
