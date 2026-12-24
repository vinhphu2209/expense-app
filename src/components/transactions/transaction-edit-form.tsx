"use client";

import { ArrowLeftRight, Check, ChevronDown, Loader2, Lock, Trash } from "lucide-react";
import { type ReactElement, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { EnvelopeIcon } from "@/components/shared/envelope-icon";
import { errorMessage } from "@/components/shared/error-message";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type Account,
  type ActionResult,
  type Envelope,
  formatVnd,
  parseVnd,
  type TransactionView,
  type UpdateTransactionInput,
  UpdateTransactionSchema,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

import {
  buildUpdateFields,
  formatVietnameseDay,
  groupEnvelopesForPicker,
  resolveEditTransferTarget,
  transactionDayOf,
} from "./transactions-logic";

export type TransactionEditFormProps = {
  transaction: TransactionView;
  accounts: readonly Account[];
  envelopes: readonly Envelope[];
  onUpdate: (input: UpdateTransactionInput) => Promise<ActionResult>;
  onDelete: (id: string) => Promise<ActionResult>;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
};

const TYPE_OPTIONS: readonly { value: TransactionView["type"]; label: string }[] = [
  { value: "expense", label: "Chi tiêu" },
  { value: "income", label: "Thu nhập" },
  { value: "transfer", label: "Chuyển khoản" },
];

const TYPE_LABELS: Record<TransactionView["type"], string> = {
  expense: "Chi tiêu",
  income: "Thu nhập",
  transfer: "Chuyển khoản",
};

export function TransactionEditForm({
  transaction,
  accounts,
  envelopes,
  onUpdate,
  onDelete,
  onClose,
  onBusyChange,
}: TransactionEditFormProps): ReactElement {
  const amountId = useId();
  const dateId = useId();
  const noteId = useId();

  const [type, setType] = useState<TransactionView["type"]>(transaction.type);
  const [amountText, setAmountText] = useState<string>(String(transaction.amount));
  const [accountId, setAccountId] = useState<string>(transaction.accountId);
  const [toAccountId, setToAccountId] = useState<string | null>(transaction.toAccountId);
  const [envelopeId, setEnvelopeId] = useState<string | null>(transaction.envelopeId);
  const [dateDay, setDateDay] = useState<string>(() => transactionDayOf(transaction.occurredAt));
  const [note, setNote] = useState<string>(transaction.note ?? "");
  const [envelopeListOpen, setEnvelopeListOpen] = useState<boolean>(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const busyRef = useRef<boolean>(false);

  const accountById = new Map<string, Account>();
  for (const account of accounts) {
    accountById.set(account.id, account);
  }
  const envelopeById = new Map<string, Envelope>();
  for (const envelope of envelopes) {
    envelopeById.set(envelope.id, envelope);
  }

  if (transaction.isLocked) {
    const account = accountById.get(transaction.accountId);
    const toAccount = transaction.toAccountId ? accountById.get(transaction.toAccountId) : null;
    const envelope = transaction.envelopeId ? envelopeById.get(transaction.envelopeId) : null;
    const txDay = transactionDayOf(transaction.occurredAt);

    return (
      <>
        <DrawerHeader>
          <DrawerTitle>Chi tiết giao dịch</DrawerTitle>
          <DrawerDescription>Giao dịch thuộc tháng đã đóng</DrawerDescription>
        </DrawerHeader>

        <div className="flex flex-col gap-4 overflow-y-auto px-4 pt-4 pb-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/60 p-3 text-sm text-muted-foreground">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>Tháng này đã đóng nên giao dịch chỉ có thể xem, không thể chỉnh sửa hay xóa.</p>
          </div>

          <dl className="flex flex-col divide-y divide-border/70 rounded-xl border border-border bg-card text-sm">
            <div className="flex items-center justify-between gap-3 px-3.5 py-3">
              <dt className="text-muted-foreground">Loại</dt>
              <dd className="font-medium text-foreground">{TYPE_LABELS[transaction.type]}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3.5 py-3">
              <dt className="text-muted-foreground">Số tiền</dt>
              <dd className="font-semibold text-foreground tabular-nums">
                {transaction.type === "expense" && `-${formatVnd(transaction.amount)}`}
                {transaction.type === "income" && `+${formatVnd(transaction.amount)}`}
                {transaction.type === "transfer" && (
                  <span className="inline-flex items-center gap-1">
                    <ArrowLeftRight className="size-3.5" aria-hidden />
                    <span>{formatVnd(transaction.amount)}</span>
                  </span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3.5 py-3">
              <dt className="text-muted-foreground">
                {transaction.type === "transfer" ? "Từ tài khoản" : "Tài khoản"}
              </dt>
              <dd className="font-medium text-foreground">{account?.name ?? "Tài khoản khác"}</dd>
            </div>
            {transaction.type === "transfer" && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                <dt className="text-muted-foreground">Đến tài khoản</dt>
                <dd className="font-medium text-foreground">
                  {toAccount?.name ?? "Tài khoản khác"}
                </dd>
              </div>
            )}
            {transaction.type === "expense" && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                <dt className="text-muted-foreground">Danh mục</dt>
                <dd className="flex items-center gap-1.5 font-medium text-foreground">
                  <EnvelopeIcon name={envelope?.icon ?? null} className="size-4 shrink-0" />
                  <span>{envelope?.name ?? "Không rõ danh mục"}</span>
                  {envelope?.isArchived && <Badge variant="secondary">Đã lưu trữ</Badge>}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 px-3.5 py-3">
              <dt className="text-muted-foreground">Ngày</dt>
              <dd className="font-medium text-foreground">{formatVietnameseDay(txDay)}</dd>
            </div>
            <div className="flex items-start justify-between gap-3 px-3.5 py-3">
              <dt className="shrink-0 text-muted-foreground">Ghi chú</dt>
              <dd className="text-right text-foreground">{transaction.note ?? "Không có"}</dd>
            </div>
          </dl>
        </div>

        <DrawerFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-11 w-full rounded-xl"
          >
            Đóng
          </Button>
        </DrawerFooter>
      </>
    );
  }

  const parsedAmount = parseVnd(amountText);
  const effectiveToAccountId =
    type === "transfer" ? resolveEditTransferTarget(accounts, accountId, toAccountId) : null;
  const selectedEnvelope = envelopeId ? (envelopeById.get(envelopeId) ?? null) : null;
  const envelopeGroups = groupEnvelopesForPicker(envelopes, transaction.envelopeId, false);
  const destinationAccounts = accounts.filter((account) => account.id !== accountId);

  const isBusy = isSaving || isDeleting;
  const canSave =
    parsedAmount !== null &&
    accountId !== "" &&
    dateDay !== "" &&
    (type === "income" ||
      (type === "expense" && envelopeId !== null && envelopeId !== "") ||
      (type === "transfer" && effectiveToAccountId !== null && effectiveToAccountId !== accountId));

  function handleTypeChange(nextType: TransactionView["type"]): void {
    setType(nextType);
    if (nextType === "transfer") {
      setToAccountId(resolveEditTransferTarget(accounts, accountId, toAccountId));
    }
    setEnvelopeListOpen(false);
  }

  function handleSelectFromAccount(nextAccountId: string): void {
    const previousAccountId = accountId;
    setAccountId(nextAccountId);
    if (type === "transfer" && nextAccountId === effectiveToAccountId) {
      setToAccountId(resolveEditTransferTarget(accounts, nextAccountId, previousAccountId));
    }
  }

  async function handleSave(): Promise<void> {
    if (busyRef.current) return;

    const fields = buildUpdateFields({
      type,
      amountText,
      accountId,
      toAccountId: effectiveToAccountId,
      envelopeId,
      dateDay,
      originalOccurredAt: transaction.occurredAt,
      note,
    });
    if (fields === null) {
      toast.error(errorMessage("invalid_input"));
      return;
    }

    const input: UpdateTransactionInput = { id: transaction.id, fields };
    const parsed = UpdateTransactionSchema.safeParse(input);
    if (!parsed.success) {
      toast.error(errorMessage("invalid_input"));
      return;
    }

    busyRef.current = true;
    setIsSaving(true);
    onBusyChange(true);
    try {
      const result = await onUpdate(input);
      if (result.ok) {
        toast.success("Đã cập nhật giao dịch");
        onClose();
      } else {
        toast.error(errorMessage(result.error.code));
      }
    } catch {
      toast.error(errorMessage("unexpected"));
    } finally {
      busyRef.current = false;
      setIsSaving(false);
      onBusyChange(false);
    }
  }

  async function handleConfirmDelete(): Promise<void> {
    if (busyRef.current) return;

    busyRef.current = true;
    setIsDeleting(true);
    onBusyChange(true);
    try {
      const result = await onDelete(transaction.id);
      if (result.ok) {
        toast.success("Đã xóa giao dịch");
        setConfirmDeleteOpen(false);
        onClose();
      } else {
        toast.error(errorMessage(result.error.code));
        setConfirmDeleteOpen(false);
      }
    } catch {
      toast.error(errorMessage("unexpected"));
      setConfirmDeleteOpen(false);
    } finally {
      busyRef.current = false;
      setIsDeleting(false);
      onBusyChange(false);
    }
  }

  return (
    <>
      <DrawerHeader>
        <DrawerTitle>Chỉnh sửa giao dịch</DrawerTitle>
        <DrawerDescription>Cập nhật thông tin hoặc xóa giao dịch này</DrawerDescription>
      </DrawerHeader>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex flex-col gap-4 overflow-y-auto px-4 pt-4 pb-5">
          <div
            role="radiogroup"
            aria-label="Loại giao dịch"
            className="grid grid-cols-3 rounded-xl bg-muted p-1"
          >
            {TYPE_OPTIONS.map((option) => {
              const isSelected = type === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={isBusy}
                  onClick={() => handleTypeChange(option.value)}
                  className={cn(
                    "min-h-11 touch-manipulation rounded-lg px-2 text-sm transition-all outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                    isSelected
                      ? "bg-background font-medium text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={amountId}>Số tiền</Label>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {parsedAmount !== null ? formatVnd(parsedAmount) : "Nhập số tiền lớn hơn 0"}
              </span>
            </div>
            <Input
              id={amountId}
              type="text"
              inputMode="numeric"
              value={amountText}
              disabled={isBusy}
              aria-invalid={parsedAmount === null}
              onChange={(event) => setAmountText(event.target.value)}
              placeholder="0"
              className="h-11 rounded-xl text-base font-medium tabular-nums md:text-base"
            />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium text-foreground">
              {type === "transfer" ? "Từ tài khoản" : "Tài khoản"}
            </legend>
            <div className="flex flex-wrap gap-2">
              {accounts.map((account) => {
                const isSelected = account.id === accountId;
                return (
                  <button
                    key={account.id}
                    type="button"
                    disabled={isBusy}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectFromAccount(account.id)}
                    className={cn(
                      "inline-flex min-h-11 touch-manipulation items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                      isSelected
                        ? "border-primary bg-primary font-medium text-primary-foreground"
                        : "border-border bg-card text-foreground hover:bg-muted/60",
                    )}
                  >
                    <span>{account.name}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {type === "transfer" && (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium text-foreground">Đến tài khoản</legend>
              {destinationAccounts.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Cần ít nhất 2 tài khoản để chuyển khoản.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {destinationAccounts.map((account) => {
                    const isSelected = account.id === effectiveToAccountId;
                    return (
                      <button
                        key={account.id}
                        type="button"
                        disabled={isBusy}
                        aria-pressed={isSelected}
                        onClick={() => setToAccountId(account.id)}
                        className={cn(
                          "inline-flex min-h-11 touch-manipulation items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                          isSelected
                            ? "border-primary bg-primary font-medium text-primary-foreground"
                            : "border-border bg-card text-foreground hover:bg-muted/60",
                        )}
                      >
                        <span>{account.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>
          )}

          {type === "expense" && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground">Danh mục</span>
              <button
                type="button"
                disabled={isBusy}
                aria-expanded={envelopeListOpen}
                onClick={() => setEnvelopeListOpen((open) => !open)}
                className="flex min-h-11 w-full touch-manipulation items-center justify-between gap-2 rounded-xl border border-input bg-card px-3 text-sm text-foreground transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {selectedEnvelope && (
                    <EnvelopeIcon name={selectedEnvelope.icon} className="size-4 shrink-0" />
                  )}
                  <span className="truncate">
                    {selectedEnvelope ? selectedEnvelope.name : "Chọn danh mục"}
                  </span>
                  {selectedEnvelope?.isArchived && <Badge variant="secondary">Đã lưu trữ</Badge>}
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform",
                    envelopeListOpen && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>

              {envelopeListOpen && (
                <div className="flex max-h-56 flex-col gap-3 overflow-y-auto rounded-xl border border-border bg-muted/25 p-2">
                  {envelopeGroups.map((group) => (
                    <section key={group.groupName} className="flex flex-col gap-1">
                      <h4 className="px-2 pt-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {group.groupName}
                      </h4>
                      {group.envelopes.map((envelope) => {
                        const isSelected = envelope.id === envelopeId;
                        return (
                          <button
                            key={envelope.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => {
                              setEnvelopeId(envelope.id);
                              setEnvelopeListOpen(false);
                            }}
                            className={cn(
                              "flex min-h-11 w-full touch-manipulation items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                              isSelected
                                ? "bg-primary/10 font-medium text-foreground"
                                : "text-foreground hover:bg-muted/70",
                            )}
                          >
                            <EnvelopeIcon name={envelope.icon} className="size-4 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">{envelope.name}</span>
                            {envelope.isArchived && <Badge variant="secondary">Đã lưu trữ</Badge>}
                            {isSelected && (
                              <Check className="size-4 shrink-0 text-primary" aria-hidden />
                            )}
                          </button>
                        );
                      })}
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={dateId}>Ngày</Label>
            <Input
              id={dateId}
              type="date"
              value={dateDay}
              disabled={isBusy}
              onChange={(event) => setDateDay(event.target.value)}
              className="h-11 rounded-xl text-base md:text-base"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={noteId}>Ghi chú</Label>
            <Input
              id={noteId}
              type="text"
              value={note}
              maxLength={200}
              disabled={isBusy}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Ghi chú (không bắt buộc)"
              className="h-11 rounded-xl text-base md:text-base"
            />
          </div>
        </div>

        <DrawerFooter>
          <Button
            type="submit"
            disabled={!canSave || isBusy}
            className="h-11 w-full rounded-xl text-base font-medium"
          >
            {isSaving ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                <span>Đang lưu...</span>
              </>
            ) : (
              "Lưu thay đổi"
            )}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isBusy}
            onClick={() => setConfirmDeleteOpen(true)}
            className="h-11 w-full rounded-xl"
          >
            <Trash className="size-4" aria-hidden />
            <span>Xóa giao dịch</span>
          </Button>
        </DrawerFooter>
      </form>

      <AlertDialog
        open={confirmDeleteOpen}
        onOpenChange={(open) => {
          if (!isDeleting) setConfirmDeleteOpen(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa giao dịch này?</AlertDialogTitle>
            <AlertDialogDescription>
              Giao dịch {formatVnd(transaction.amount)} sẽ bị xóa khỏi danh sách tháng này.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting} className="h-11">
              Hủy
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="h-11"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  <span>Đang xóa...</span>
                </>
              ) : (
                "Xóa"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
