"use client";

import { useState, type FormEvent } from "react";
import { Drawer, Text, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";

export function YourName({ name }: { name: string }) {
  const { busy, problem, run, setProblem } = useChange();
  const [open, setOpen] = useState(false);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    const typed = String(new FormData(event.currentTarget).get("name")).trim();
    const saved = await run(async () => {
      await requestJson("/api/account", { method: "PATCH", body: { name: typed } });
      return "Your name is changed.";
    });
    if (saved) setOpen(false);
  };
  return (
    <>
      <button type="button" className="light" onClick={() => (setProblem(""), setOpen(true))}>
        Change name
      </button>
      {open && (
        <Drawer
          title="Your name"
          onClose={() => setOpen(false)}
          onSubmit={save}
          problem={problem}
          foot={
            <>
              <button type="button" className="light" onClick={() => setOpen(false)}>
                Not now
              </button>
              <button className="button" disabled={busy}>
                Save name
              </button>
            </>
          }
        >
          <Text label="Name" name="name" required maxLength={100} autoComplete="name" defaultValue={name} hint="Your team sees this. Clients see your business name." />
        </Drawer>
      )}
    </>
  );
}
