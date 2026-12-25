import type { Metadata } from "next";
import type { ReactElement } from "react";

import { LoginForm } from "@/components/auth/login-form";
import { ForgetHome } from "@/components/pwa/forget-home";
import { SafeAreaShell } from "@/components/pwa/safe-area-shell";
import { signIn } from "@/server/actions/auth";

export const metadata: Metadata = { title: "Đăng nhập" };

export default function LoginPage(): ReactElement {
  return (
    <SafeAreaShell>
      <main className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-10">
        <div className="text-center">
          <h1 className="text-2xl font-semibold">Chi tiêu</h1>
          <p className="mt-1 text-sm text-muted-foreground">Đăng nhập để tiếp tục</p>
        </div>
        <LoginForm action={signIn} />
        <ForgetHome />
      </main>
    </SafeAreaShell>
  );
}
