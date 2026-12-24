import type { ReactElement } from "react";

import { SafeAreaShell } from "@/components/pwa/safe-area-shell";
import { BottomNav } from "@/components/shell/bottom-nav";
import { EnvBadge } from "@/components/shell/env-badge";
import { Toaster } from "@/components/ui/sonner";

export default function AppLayout({ children }: LayoutProps<"/">): ReactElement {
  return (
    <SafeAreaShell>
      <EnvBadge />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-16">{children}</main>
      <BottomNav />
      <Toaster position="top-center" />
    </SafeAreaShell>
  );
}
