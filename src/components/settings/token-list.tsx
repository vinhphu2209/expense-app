"use client";

import { Plus } from "lucide-react";
import { type ReactElement, useState } from "react";

import {
  formatVietnameseDay,
  transactionDayOf,
} from "@/components/transactions/transactions-logic";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useAction } from "@/hooks/use-action";
import type { ActionResult, ApiToken } from "@/lib/domain";

import { TokenForm, type TokenFormProps } from "./token-form";

export type TokenListProps = Pick<TokenFormProps, "onCreate"> & {
  tokens: readonly ApiToken[];
  onRevoke: (id: string) => Promise<ActionResult>;
};

const dayOf = (time: string): string => formatVietnameseDay(transactionDayOf(time));

export function TokenList({ tokens, onCreate, onRevoke }: TokenListProps): ReactElement {
  const { isPending, run } = useAction();
  const [revoking, setRevoking] = useState<ApiToken | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // A new key per opening: a token must not be shown again.
  const [openCount, setOpenCount] = useState(0);

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted-foreground">Ghi chi từ Phím tắt iPhone</h2>
      {tokens.length === 0 ? (
        <p className="rounded-xl border p-4 text-sm text-muted-foreground">
          Tạo mã kết nối rồi dán vào ứng dụng Phím tắt để ghi khoản chi mà không cần mở app.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {tokens.map((token) => (
            <li key={token.id} className="flex min-h-14 items-center justify-between gap-3 p-3">
              <span className="min-w-0">
                <span className="block truncate font-medium">{token.label}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {token.lastUsedAt === null
                    ? `Tạo ${dayOf(token.createdAt)}, chưa dùng`
                    : `Dùng gần nhất ${dayOf(token.lastUsedAt)}`}
                </span>
              </span>
              <Button
                variant="outline"
                className="h-11 text-destructive"
                aria-label={`Thu hồi mã ${token.label}`}
                onClick={() => {
                  setRevoking(token);
                }}
              >
                Thu hồi
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="outline"
        className="h-12 text-base"
        onClick={() => {
          setOpenCount((count) => count + 1);
          setIsOpen(true);
        }}
      >
        <Plus aria-hidden />
        Tạo mã kết nối
      </Button>

      <Drawer open={isOpen} onOpenChange={setIsOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Mã kết nối</DrawerTitle>
            <DrawerDescription>Mỗi thiết bị nên dùng một mã riêng.</DrawerDescription>
          </DrawerHeader>
          <TokenForm
            key={openCount}
            onCreate={onCreate}
            onDone={() => {
              setIsOpen(false);
            }}
          />
        </DrawerContent>
      </Drawer>

      <AlertDialog
        open={revoking !== null}
        onOpenChange={(open) => {
          if (!open && !isPending) setRevoking(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Thu hồi mã {revoking?.label}?</AlertDialogTitle>
            <AlertDialogDescription>
              Phím tắt đang dùng mã này sẽ không ghi được nữa. Các khoản đã ghi vẫn giữ nguyên.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending} className="h-11">
              Hủy
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isPending}
              className="h-11"
              onClick={() => {
                if (revoking === null) return;
                run(
                  () => onRevoke(revoking.id),
                  "Đã thu hồi mã",
                  () => {
                    setRevoking(null);
                  },
                );
              }}
            >
              Thu hồi
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
