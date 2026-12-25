"use client";

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  Loader2,
  Split,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactElement, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { WaitingEntries } from "@/components/offline/waiting-entries";
import { errorMessage } from "@/components/shared/error-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type Account,
  type ActionResult,
  type CreateTransactionInput,
  CreateTransactionSchema,
  type Envelope,
  type EnvelopeState,
  localDayOf,
  type QuickTemplate,
  type SplitBillInput,
  SplitBillSchema,
  type SplitPart,
  type Vnd,
} from "@/lib/domain";
import {
  addEntry,
  isUnanswered,
  payloadAmount,
  payloadId,
  type QueuePayload,
  releaseEntry,
  removeEntry,
} from "@/lib/offline/queue";
import { cn } from "@/lib/utils";

import { AccountPickerDrawer } from "./account-picker-drawer";
import { DatePickerDrawer } from "./date-picker-drawer";
import { EnvelopeChips } from "./envelope-chips";
import { EnvelopePickerDrawer } from "./envelope-picker-drawer";
import { NumericKeypad } from "./numeric-keypad";
import {
  alertText,
  appendDigit,
  appendTripleZero,
  applyTemplate,
  buildOccurredAt,
  buildQuickAddFields,
  digitsFromVnd,
  findDefaultAccountId,
  formatDigitDisplay,
  formatShortDay,
  nextAttempt,
  parseDigitAmount,
  quickAddSuccessMessage,
  type QuickAddType,
  removeLastDigit,
  resolveTransferTarget,
  type SaveAttempt,
  type TemplateFill,
  usableTemplates,
} from "./quick-add-logic";
import { SplitDrawer } from "./split-drawer";
import { TemplateStrip } from "./template-strip";

export type QuickAddPrefill = {
  amount?: Vnd | undefined;
  envelopeId?: string | undefined;
  note?: string | undefined;
};

export type QuickAddScreenProps = {
  userId: string;
  accounts: Account[];
  envelopes: Envelope[];
  suggestedEnvelopeIds: string[];
  templates: QuickTemplate[];
  prefill?: QuickAddPrefill | undefined;
  onSave: (
    input: CreateTransactionInput,
    userId: string,
  ) => Promise<ActionResult<{ id: string; alerts: EnvelopeState[] }>>;
  onSaveSplit: (
    input: SplitBillInput,
    userId: string,
  ) => Promise<ActionResult<{ alerts: EnvelopeState[] }>>;
};

const TYPE_OPTIONS: readonly { value: QuickAddType; label: string }[] = [
  { value: "expense", label: "Chi tiêu" },
  { value: "income", label: "Thu nhập" },
  { value: "transfer", label: "Chuyển khoản" },
];

const SAVE_LABELS: Record<QuickAddType, string> = {
  expense: "Lưu chi tiêu",
  income: "Lưu thu nhập",
  transfer: "Lưu chuyển khoản",
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.closest("input, textarea, select, [contenteditable='true']") !== null
  );
}

/** Longer than a slow save, short enough to put the phone away again. */
const ANSWER_TIMEOUT_MS = 10_000;

export function QuickAddScreen({
  userId,
  accounts,
  envelopes,
  suggestedEnvelopeIds,
  templates,
  prefill,
  onSave,
  onSaveSplit,
}: QuickAddScreenProps): ReactElement {
  const router = useRouter();
  const noteId = useId();
  const initialAccountId = findDefaultAccountId(accounts);
  const initialEnvelopeId =
    prefill?.envelopeId && envelopes.some((envelope) => envelope.id === prefill.envelopeId)
      ? prefill.envelopeId
      : null;

  const [txnType, setTxnType] = useState<QuickAddType>("expense");
  const [digits, setDigits] = useState<string>(() => digitsFromVnd(prefill?.amount));
  const [templateFill, setTemplateFill] = useState<TemplateFill | null>(null);
  const [accountId, setAccountId] = useState<string | null>(initialAccountId);
  const [toAccountId, setToAccountId] = useState<string | null>(() =>
    resolveTransferTarget(accounts, initialAccountId, null),
  );
  const [envelopeId, setEnvelopeId] = useState<string | null>(initialEnvelopeId);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [todayDay, setTodayDay] = useState<string>("");
  const [note, setNote] = useState<string>(() => (prefill?.note ?? "").slice(0, 200));
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [envelopeDrawerOpen, setEnvelopeDrawerOpen] = useState<boolean>(false);
  const [accountDrawerMode, setAccountDrawerMode] = useState<"from" | "to" | null>(null);
  const [dateDrawerOpen, setDateDrawerOpen] = useState<boolean>(false);
  const [splitDrawerOpen, setSplitDrawerOpen] = useState<boolean>(false);
  // Kept while the drawer closes: saving clears the amount.
  const [splitTotal, setSplitTotal] = useState<Vnd | null>(null);

  // Kept until the server confirms the entry, so that a retry is recognised as the same one.
  const attemptRef = useRef<SaveAttempt | null>(null);
  const savingRef = useRef<boolean>(false);

  const anyDrawerOpen =
    envelopeDrawerOpen || accountDrawerMode !== null || dateDrawerOpen || splitDrawerOpen;

  useEffect(() => {
    if (anyDrawerOpen || isSaving) return;

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target)) return;

      if (event.key >= "0" && event.key <= "9") {
        event.preventDefault();
        setDigits((prev) => appendDigit(prev, event.key));
        return;
      }
      if (event.key === "Backspace") {
        event.preventDefault();
        setDigits((prev) => removeLastDigit(prev));
        return;
      }
      if (event.key === "k" || event.key === "K") {
        event.preventDefault();
        setDigits((prev) => appendTripleZero(prev));
        return;
      }
      if (event.key === "Delete" || event.key === "Escape") {
        setDigits("");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [anyDrawerOpen, isSaving]);

  const effectiveAccountId =
    accountId !== null && accounts.some((account) => account.id === accountId)
      ? accountId
      : findDefaultAccountId(accounts);
  const effectiveToAccountId = resolveTransferTarget(accounts, effectiveAccountId, toAccountId);
  const effectiveEnvelopeId =
    envelopeId !== null && envelopes.some((envelope) => envelope.id === envelopeId)
      ? envelopeId
      : null;

  const shownTemplates = usableTemplates(templates, envelopes, accounts);
  const selectedAccount = accounts.find((account) => account.id === effectiveAccountId) ?? null;
  const selectedToAccount = accounts.find((account) => account.id === effectiveToAccountId) ?? null;
  const parsedAmount = parseDigitAmount(digits);
  const draft = {
    type: txnType,
    digits,
    accountId: effectiveAccountId,
    toAccountId: effectiveToAccountId,
    envelopeId: effectiveEnvelopeId,
    selectedDate,
    note,
  };

  const canSave =
    parsedAmount !== null &&
    effectiveAccountId !== null &&
    (txnType === "income" ||
      (txnType === "expense" && effectiveEnvelopeId !== null) ||
      (txnType === "transfer" &&
        effectiveToAccountId !== null &&
        effectiveToAccountId !== effectiveAccountId));

  function handleSelectFromAccount(nextAccountId: string): void {
    const previousAccountId = effectiveAccountId;
    setAccountId(nextAccountId);
    // Chosen by hand after a template: it stays for the next entry too.
    setTemplateFill((fill) => fill && { ...fill, accountBefore: nextAccountId });
    if (nextAccountId === effectiveToAccountId) {
      setToAccountId(resolveTransferTarget(accounts, nextAccountId, previousAccountId));
    }
  }

  /** Only fills in the entry: the user still checks it and presses Save. */
  function handleSelectTemplate(template: QuickTemplate): void {
    const next = applyTemplate({ digits, note, accountId }, templateFill, template);
    setDigits(next.digits);
    setNote(next.note);
    setAccountId(next.accountId);
    setEnvelopeId(template.envelopeId);
    setTemplateFill(next.fill);
  }

  function handleOpenDateDrawer(): void {
    setTodayDay(localDayOf(new Date()));
    setDateDrawerOpen(true);
  }

  async function handleSave(): Promise<void> {
    const attempt = startAttempt();
    if (attempt === null) return;
    const fields = buildQuickAddFields({ ...draft, now: attempt.now });
    if (fields === null) return;
    const input: CreateTransactionInput = {
      clientId: attempt.clientId,
      source: "quickadd",
      fields,
    };
    const parsed = CreateTransactionSchema.safeParse(input);
    if (!parsed.success) {
      toast.error(errorMessage("invalid_input"));
      return;
    }
    await send(attempt, { kind: "single", input: parsed.data });
  }

  async function handleSaveSplit(parts: SplitPart[]): Promise<void> {
    const attempt = startAttempt(parts);
    if (attempt === null || parsedAmount === null || effectiveAccountId === null) return;
    const input: SplitBillInput = {
      splitId: attempt.clientId,
      accountId: effectiveAccountId,
      occurredAt: buildOccurredAt(selectedDate, attempt.now),
      note,
      parts,
    };
    const parsed = SplitBillSchema.safeParse(input);
    if (!parsed.success) {
      toast.error(errorMessage("invalid_input"));
      return;
    }
    await send(attempt, { kind: "split", input: parsed.data });
  }

  /** Null while another entry is being saved. */
  function startAttempt(parts?: SplitPart[]): SaveAttempt | null {
    if (savingRef.current) return null;
    const nextDraft = parts ? { ...draft, parts } : draft;
    return nextAttempt(attemptRef.current, nextDraft, new Date(), crypto.randomUUID());
  }

  /** Written to the phone first: nothing is lost when the app closes or the answer never comes. */
  async function send(attempt: SaveAttempt, payload: QueuePayload): Promise<void> {
    const id = payloadId(payload);
    attemptRef.current = attempt;
    savingRef.current = true;
    setIsSaving(true);
    let isStored = false;
    try {
      addEntry(userId, payload, attempt.now);
      isStored = true;
    } catch {
      // The storage is full or not available: the entry stays on screen until it is saved.
    }
    try {
      const result = await answerTo(payload);
      if (result.ok) {
        removeEntry(userId, id);
        showSaved(payloadAmount(payload), result.data.alerts);
        startNextEntry();
      } else if (result.error.code === "unauthenticated" && isStored) {
        keepForLater(id, "Bạn đăng nhập lại để gửi nhé.");
      } else if (isUnanswered(result.error.code) && isStored) {
        keepForLater(id, "App sẽ tự gửi lại.");
      } else {
        removeEntry(userId, id);
        // The next save is a new entry: the message says that the earlier one exists.
        if (result.error.code === "already_saved") attemptRef.current = null;
        toast.error(errorMessage(result.error.code));
      }
    } catch {
      if (isStored) keepForLater(id, "App sẽ tự gửi khi có mạng.");
      else toast.error(errorMessage("unexpected"));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  /** Rejects when there is no connection, or no answer in time. */
  async function answerTo(
    payload: QueuePayload,
  ): Promise<ActionResult<{ alerts: EnvelopeState[] }>> {
    if (!navigator.onLine) throw new Error("offline");
    const answer =
      payload.kind === "single"
        ? onSave(payload.input, userId)
        : onSaveSplit(payload.input, userId);
    return Promise.race([
      answer,
      new Promise<never>((_, reject) => {
        window.setTimeout(() => {
          reject(new Error("timeout"));
          // An answer that comes later still settles the entry.
          answer.then(
            (late) => {
              if (late.ok) removeEntry(userId, payloadId(payload));
            },
            () => undefined,
          );
        }, ANSWER_TIMEOUT_MS);
      }),
    ]);
  }

  function keepForLater(id: string, description: string): void {
    releaseEntry(id);
    toast.info("Đã giữ trên máy, chưa gửi", { description });
    startNextEntry();
  }

  function startNextEntry(): void {
    attemptRef.current = null;
    setSplitDrawerOpen(false);
    setDigits("");
    setNote("");
    // The account of a template is for that entry only.
    if (templateFill) setAccountId(templateFill.accountBefore);
    setTemplateFill(null);
    // The next entry is for today again, unless the user picks another day.
    setSelectedDate(null);
  }

  function showSaved(amount: Vnd, alerts: readonly EnvelopeState[]): void {
    const message = quickAddSuccessMessage(txnType, amount);
    const lines = alerts.flatMap(({ envelopeId: id, alert }) => {
      const envelope = envelopes.find((item) => item.id === id);
      return envelope ? [alertText(envelope.name, alert)] : [];
    });
    if (lines.length === 0) {
      toast.success(message);
      return;
    }
    toast.warning(message, {
      description: lines.join(". "),
      duration: 8000,
      ...(alerts.some(({ alert }) => alert.kind === "over") && {
        action: {
          label: "Bù",
          onClick: () => {
            router.push("/cover");
          },
        },
      }),
    });
  }

  const amountDisplay = formatDigitDisplay(digits);
  const dateLabel = selectedDate === null ? "Hôm nay" : formatShortDay(selectedDate);

  return (
    // The attribute tells public/sw.js that this is the page to keep.
    <div data-quick-add className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-3">
      <div
        role="radiogroup"
        aria-label="Loại giao dịch"
        className="grid grid-cols-3 rounded-xl bg-muted p-1"
      >
        {TYPE_OPTIONS.map((option) => {
          const isSelected = txnType === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={isSaving}
              onClick={() => setTxnType(option.value)}
              className={cn(
                "min-h-11 touch-manipulation rounded-lg px-2 text-sm transition-all outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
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

      <div className="relative flex flex-col items-center justify-center rounded-2xl bg-muted/40 px-4 py-4">
        <WaitingEntries
          userId={userId}
          envelopes={envelopes}
          onSave={onSave}
          onSaveSplit={onSaveSplit}
        />
        <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {txnType === "expense" && <ArrowUpRight className="size-3.5" aria-hidden />}
          {txnType === "income" && (
            <ArrowDownLeft className="size-3.5 text-emerald-700" aria-hidden />
          )}
          {txnType === "transfer" && <ArrowLeftRight className="size-3.5" aria-hidden />}
          <span>
            {txnType === "expense" && "Khoản chi"}
            {txnType === "income" && "Khoản thu"}
            {txnType === "transfer" && "Chuyển giữa tài khoản"}
          </span>
        </div>
        <output
          aria-live="polite"
          aria-label="Số tiền"
          className={cn(
            "max-w-full truncate text-4xl font-semibold tracking-tight tabular-nums",
            digits === ""
              ? "text-muted-foreground/50"
              : txnType === "income"
                ? "text-emerald-700"
                : "text-foreground",
          )}
        >
          {digits !== "" && txnType === "income" ? `+${amountDisplay}` : amountDisplay}
        </output>
      </div>

      {txnType === "transfer" ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSaving || accounts.length === 0}
              onClick={() => setAccountDrawerMode("from")}
              className="flex min-h-11 min-w-0 flex-1 touch-manipulation items-center justify-between gap-1.5 rounded-xl border border-border bg-card px-3 text-sm text-foreground transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            >
              <span className="sr-only">Từ tài khoản: </span>
              <span className="truncate font-medium">
                {selectedAccount ? selectedAccount.name : "Tài khoản nguồn"}
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
            <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <button
              type="button"
              disabled={isSaving || accounts.length < 2}
              onClick={() => setAccountDrawerMode("to")}
              className="flex min-h-11 min-w-0 flex-1 touch-manipulation items-center justify-between gap-1.5 rounded-xl border border-border bg-card px-3 text-sm text-foreground transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            >
              <span className="sr-only">Đến tài khoản: </span>
              <span className="truncate font-medium">
                {selectedToAccount ? selectedToAccount.name : "Tài khoản đích"}
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </div>
          {accounts.length < 2 && (
            <p className="text-xs text-muted-foreground">
              Cần ít nhất 2 tài khoản để thực hiện chuyển khoản.
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleOpenDateDrawer}
              className="inline-flex min-h-11 touch-manipulation items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-sm text-foreground transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            >
              <Calendar className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="sr-only">Ngày giao dịch: </span>
              <span>{dateLabel}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isSaving || accounts.length === 0}
            onClick={() => setAccountDrawerMode("from")}
            className="flex min-h-11 min-w-0 flex-1 touch-manipulation items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm text-foreground transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
          >
            <Wallet className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="sr-only">Tài khoản: </span>
            <span className="min-w-0 flex-1 truncate text-left font-medium">
              {selectedAccount ? selectedAccount.name : "Chưa có tài khoản"}
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleOpenDateDrawer}
            className="inline-flex min-h-11 shrink-0 touch-manipulation items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-sm text-foreground transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
          >
            <Calendar className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="sr-only">Ngày giao dịch: </span>
            <span>{dateLabel}</span>
          </button>
        </div>
      )}

      {txnType === "expense" && shownTemplates.length > 0 && (
        <TemplateStrip
          templates={shownTemplates}
          disabled={isSaving}
          onSelect={handleSelectTemplate}
        />
      )}

      {txnType === "expense" && (
        <EnvelopeChips
          // One row less, so that the Save button stays on screen below the templates.
          limit={shownTemplates.length > 0 ? 4 : 6}
          envelopes={envelopes}
          suggestedEnvelopeIds={suggestedEnvelopeIds}
          selectedId={effectiveEnvelopeId}
          disabled={isSaving}
          onSelect={setEnvelopeId}
          onOpenAll={() => setEnvelopeDrawerOpen(true)}
        />
      )}

      {txnType === "income" && (
        <p className="rounded-xl bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground">
          Khoản thu nhập không gắn với danh mục chi tiêu.
        </p>
      )}

      <div className="flex gap-2">
        <Label htmlFor={noteId} className="sr-only">
          Ghi chú
        </Label>
        <Input
          id={noteId}
          type="text"
          value={note}
          maxLength={200}
          disabled={isSaving}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Ghi chú (không bắt buộc)"
          className="h-11 min-w-0 flex-1 rounded-xl text-base md:text-base"
        />
        {txnType === "expense" && envelopes.length > 1 && (
          <Button
            type="button"
            variant="outline"
            disabled={isSaving || parsedAmount === null || effectiveAccountId === null}
            onClick={() => {
              setSplitTotal(parsedAmount);
              setSplitDrawerOpen(true);
            }}
            className="h-11 rounded-xl px-3"
          >
            <Split aria-hidden />
            Tách
          </Button>
        )}
      </div>

      <NumericKeypad
        disabled={isSaving}
        onDigit={(digit) => setDigits((prev) => appendDigit(prev, digit))}
        onTripleZero={() => setDigits((prev) => appendTripleZero(prev))}
        onBackspace={() => setDigits((prev) => removeLastDigit(prev))}
      />

      <Button
        type="button"
        disabled={!canSave || isSaving}
        onClick={handleSave}
        className="h-12 w-full rounded-xl text-base font-medium"
      >
        {isSaving ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden />
            <span>Đang lưu...</span>
          </>
        ) : (
          SAVE_LABELS[txnType]
        )}
      </Button>

      <EnvelopePickerDrawer
        open={envelopeDrawerOpen}
        envelopes={envelopes}
        selectedId={effectiveEnvelopeId}
        onOpenChange={setEnvelopeDrawerOpen}
        onSelect={setEnvelopeId}
      />

      <AccountPickerDrawer
        open={accountDrawerMode === "from"}
        title={txnType === "transfer" ? "Chọn tài khoản nguồn" : "Chọn tài khoản"}
        accounts={accounts}
        selectedId={effectiveAccountId}
        onOpenChange={(open) => {
          if (!open) setAccountDrawerMode(null);
        }}
        onSelect={handleSelectFromAccount}
      />

      <AccountPickerDrawer
        open={accountDrawerMode === "to"}
        title="Chọn tài khoản đích"
        accounts={accounts}
        selectedId={effectiveToAccountId}
        excludeAccountId={effectiveAccountId}
        onOpenChange={(open) => {
          if (!open) setAccountDrawerMode(null);
        }}
        onSelect={setToAccountId}
      />

      {splitTotal !== null && (
        <SplitDrawer
          open={splitDrawerOpen}
          total={splitTotal}
          envelopes={envelopes}
          firstEnvelopeId={effectiveEnvelopeId}
          isSaving={isSaving}
          onOpenChange={setSplitDrawerOpen}
          onSave={handleSaveSplit}
        />
      )}

      {todayDay !== "" && (
        <DatePickerDrawer
          open={dateDrawerOpen}
          todayDay={todayDay}
          selectedDate={selectedDate}
          onOpenChange={setDateDrawerOpen}
          onSelect={setSelectedDate}
        />
      )}
    </div>
  );
}
