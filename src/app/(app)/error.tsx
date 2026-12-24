"use client";

import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";

export type ErrorScreenProps = { error: unknown; retry: () => void };

export default function ErrorScreen({ retry }: ErrorScreenProps): ReactElement {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-lg font-semibold">Không tải được dữ liệu</h1>
      <p className="text-sm text-muted-foreground">Bạn kiểm tra mạng rồi thử lại nhé.</p>
      <Button className="h-12 px-6 text-base" onClick={() => retry()}>
        Thử lại
      </Button>
    </div>
  );
}
