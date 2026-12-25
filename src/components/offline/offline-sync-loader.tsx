import { connection } from "next/server";
import type { ReactElement } from "react";

import { ServiceWorker } from "@/components/pwa/service-worker";
import { createSplit, createTransaction } from "@/server/actions/transactions";
import { getSession } from "@/server/session";

import { OfflineSync } from "./offline-sync";

/** Finds out for whom the app works offline. Pages redirect visitors without a session themselves. */
export async function OfflineSyncLoader(): Promise<ReactElement | null> {
  await connection();
  const session = await getSession();
  if (session === null) return null;
  return (
    <>
      <OfflineSync userId={session.userId} onSave={createTransaction} onSaveSplit={createSplit} />
      <ServiceWorker userId={session.userId} />
    </>
  );
}
