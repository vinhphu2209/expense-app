"use client";

import { type ReactElement, useActionState, useState } from "react";

import { errorMessage } from "@/components/shared/error-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/domain";

export type LoginFormProps = {
  action: (previous: ActionResult | null, formData: FormData) => Promise<ActionResult>;
};

export function LoginForm({ action }: LoginFormProps): ReactElement {
  const [result, formAction, isPending] = useActionState(action, null);
  // Controlled: React clears uncontrolled fields after a failed sign-in.
  const [email, setEmail] = useState("");
  return (
    <form action={formAction} className="flex w-full max-w-sm flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          required
          className="h-12 text-base"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Mật khẩu</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="h-12 text-base"
        />
      </div>
      <p role="alert" className="min-h-5 text-sm text-destructive">
        {result?.ok === false && !isPending ? errorMessage(result.error.code) : null}
      </p>
      <Button type="submit" disabled={isPending} className="h-12 text-base">
        {isPending ? "Đang đăng nhập…" : "Đăng nhập"}
      </Button>
    </form>
  );
}
