"use client";

import { Check, Copy } from "lucide-react";
import { type ReactElement, useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { errorMessage } from "@/components/shared/error-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type ActionResult, TokenLabelSchema } from "@/lib/domain";

export type TokenFormProps = {
  onCreate: (label: string) => Promise<ActionResult<{ token: string }>>;
  onDone: () => void;
};

/** Creates a token, then shows it: it cannot be shown again later. */
export function TokenForm({ onCreate, onDone }: TokenFormProps): ReactElement {
  const labelId = useId();
  const [isPending, startTransition] = useTransition();
  const [label, setLabel] = useState("iPhone");
  const [token, setToken] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  function create(): void {
    startTransition(async () => {
      try {
        const result = await onCreate(label);
        if (result.ok) setToken(result.data.token);
        else toast.error(errorMessage(result.error.code));
      } catch {
        toast.error(errorMessage("unexpected"));
      }
    });
  }

  async function copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
    } catch {
      toast.error("Không sao chép được, bạn giữ vào mã để chọn và chép nhé.");
    }
  }

  if (token !== null) {
    return (
      <div className="flex flex-col gap-4 p-4 pb-8">
        <p className="text-sm text-muted-foreground">
          Mã chỉ hiện một lần này. Chép rồi dán vào phím tắt, đừng gửi cho ai: ai có mã đều ghi được
          khoản chi vào app của bạn.
        </p>
        <output
          aria-label="Mã kết nối"
          className="rounded-xl border bg-muted/60 p-3 font-mono text-sm break-all select-all"
        >
          {token}
        </output>
        <Button className="h-12 text-base" onClick={() => void copy(token)}>
          {isCopied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {isCopied ? "Đã chép" : "Chép mã"}
        </Button>
        <Button variant="outline" className="h-12 text-base" onClick={onDone}>
          Xong
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4 p-4 pb-8"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={labelId}>Tên để nhận ra mã này</Label>
        <Input
          id={labelId}
          className="h-11 text-base"
          maxLength={30}
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
          }}
        />
      </div>
      <Button
        type="submit"
        className="h-12 text-base"
        disabled={isPending || !TokenLabelSchema.safeParse(label).success}
      >
        {isPending ? "Đang tạo…" : "Tạo mã"}
      </Button>
    </form>
  );
}
