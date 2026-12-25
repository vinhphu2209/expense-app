import { type ReactElement, Suspense } from "react";

import { OfflineSyncLoader } from "@/components/offline/offline-sync-loader";
import { SafeAreaShell } from "@/components/pwa/safe-area-shell";
import { BottomNav } from "@/components/shell/bottom-nav";
import { EnvBadge } from "@/components/shell/env-badge";
import { Toaster } from "@/components/ui/sonner";

export default function AppLayout({ children }: LayoutProps<"/">): ReactElement {
  return (
    <SafeAreaShell>
      <EnvBadge />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-16">{children}</main>
      {/* On pages with an id in the URL, the active tab is only known at request time. */}
      <Suspense fallback={<div className="fixed inset-x-0 bottom-0 h-16 border-t bg-background" />}>
        <BottomNav />
      </Suspense>
      <Suspense fallback={null}>
        <OfflineSyncLoader />
      </Suspense>
      <Toaster position="top-center" />
    </SafeAreaShell>
  );
}
