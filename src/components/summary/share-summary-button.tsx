"use client";

import { Share } from "lucide-react";
import { type ReactElement, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { drawSummary, type SummaryImageInput } from "./draw-summary";

export type ShareSummaryButtonProps = SummaryImageInput;

/** Sends the summary as an image through the share sheet, where it can also be saved. */
export function ShareSummaryButton(props: ShareSummaryButtonProps): ReactElement {
  const [isPending, setIsPending] = useState(false);

  async function share(): Promise<void> {
    setIsPending(true);
    try {
      await shareImage(await makeImage(props));
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast.error("Chưa tạo được ảnh. Bạn thử lại nhé.");
      }
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button
      className="h-12 text-base"
      disabled={isPending}
      onClick={() => {
        void share();
      }}
    >
      <Share aria-hidden />
      Gửi hoặc lưu ảnh
    </Button>
  );
}

async function makeImage(input: SummaryImageInput): Promise<File> {
  const canvas = drawSummary(input, getComputedStyle(document.body).fontFamily);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/png");
  });
  if (blob === null) throw new Error("The image is empty");
  return new File([blob], `tong-ket-${input.month.slice(0, 7)}.png`, { type: blob.type });
}

async function shareImage(file: File): Promise<void> {
  const data: ShareData = { files: [file] };
  // Missing in browsers without a share sheet, whatever the types say.
  const canShare = "canShare" in navigator && navigator.canShare(data);
  if (canShare) {
    await navigator.share(data);
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  // The browser has read the file by then.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}
