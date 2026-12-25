"use client";

import { useEffect } from "react";

/** Installs `public/sw.js`, which lets the app open without a connection (ADR-0024). */
export function ServiceWorker({ userId }: { userId: string }): null {
  useEffect(() => {
    // The development server changes its files all the time.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    async function install(): Promise<void> {
      await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      const { active } = await navigator.serviceWorker.ready;
      active?.postMessage({ type: "keep-home", userId });
    }
    // Without it the app still works, only not offline.
    install().catch(() => undefined);
  }, [userId]);
  return null;
}
