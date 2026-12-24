"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { localDayOf } from "@/lib/domain";

/** An installed app can stay open for days: loads the page again when it is resumed on another day. */
export function useRefreshOnNewDay(today: string): void {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && localDayOf(new Date()) !== today) {
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, today]);
}
