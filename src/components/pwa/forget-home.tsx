"use client";

import { useEffect } from "react";

/** Nobody is signed in: the page kept for offline use shows names of envelopes and accounts. */
export function ForgetHome(): null {
  useEffect(() => {
    // Same name as HOME_CACHE in public/sw.js. `caches` is missing on pages without https.
    if ("caches" in window) caches.delete("home-v1").catch(() => undefined);
    // The worker may be about to keep the page again.
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.controller?.postMessage({ type: "forget-home" });
    }
  }, []);
  return null;
}
