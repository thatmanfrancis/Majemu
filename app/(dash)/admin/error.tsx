"use client";

import { Icon } from "@/components/admin/icons";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="list lost">
      <h1>That didn’t load.</h1>
      <p className="soft">Nothing you saved is lost. Check your connection and try again.</p>
      <button type="button" className="btn go" onClick={reset}>
        <Icon name="again" size={20} />
        Try again
      </button>
    </section>
  );
}
