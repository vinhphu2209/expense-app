"use client";

import Link from "next/link";
import type { ReactElement } from "react";

import { useOfflineEntries } from "@/hooks/use-offline-entries";

export type UnsentWarningProps = {
  userId: string;
  /** What to do about it, as a sentence. */
  advice: string;
};

/** Shown before steps that go wrong while entries are still only on the phone. */
export function UnsentWarning({ userId, advice }: UnsentWarningProps): ReactElement | null {
  const { entries, unreadable } = useOfflineEntries(userId);
  const count = entries.length + unreadable;
  if (count === 0) return null;
  return (
    <Link
      href="/"
      className="block rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
    >
      Còn {count} khoản trên máy chưa gửi. {advice} Chạm để xem.
    </Link>
  );
}
