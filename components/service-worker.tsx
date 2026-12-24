"use client";

import { useEffect } from "react";

/** Lets phones and computers install Majemu, and shows public/offline.html when there's no connection. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => undefined);
  }, []);
  return null;
}
