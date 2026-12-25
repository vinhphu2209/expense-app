import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/lib/db.types";
import { type ErrorCode, formatVnd, IngestExpenseSchema, toVnd } from "@/lib/domain";

import { clientIdToUuid } from "../api-token";
import { toErrorCode } from "../errors";

import "server-only";

type AnonClient = SupabaseClient<Database>;

/** HTTP answer. The Shortcut shows `message`, so messages are Vietnamese. */
export type IngestAnswer = { status: number; body: Record<string, unknown> };

const ERRORS: Partial<Record<ErrorCode, { status: number; message: string }>> = {
  unauthenticated: {
    status: 401,
    message: "Mã kết nối không đúng hoặc đã bị thu hồi. Tạo mã mới trong Cài đặt nhé.",
  },
  // The input is checked before, so the database only refuses the name of the account.
  invalid_input: { status: 422, message: "Không tìm thấy tài khoản này." },
  already_saved: {
    status: 409,
    message: "Khoản này đã được lưu trước đó với thông tin khác. Xem trong Giao dịch nhé.",
  },
  month_already_closed: { status: 409, message: "Tháng này đã đóng nên không ghi thêm được." },
};

/** `message` is there twice: a Shortcut reads the same key as in a successful answer. */
function refuse(status: number, code: ErrorCode, message: string): IngestAnswer {
  return { status, body: { error: { code, message }, message } };
}

function failure(code: ErrorCode): IngestAnswer {
  const { status, message } = ERRORS[code] ?? {
    status: 500,
    message: "Có lỗi xảy ra, chưa chắc đã lưu. Xem trong Giao dịch rồi thử lại nhé.",
  };
  return refuse(status, code, message);
}

/** Token of an `Authorization: Bearer …` header. */
export function readBearer(header: string | null): string | null {
  return /^Bearer +(\S{1,200})$/i.exec(header?.trim() ?? "")?.[1] ?? null;
}

const OptionsSchema = z.object({ envelopes: z.array(z.string()), accounts: z.array(z.string()) });

/** Names of the envelopes and accounts, for the lists in a Shortcut. */
export async function getIngestOptions(
  supabase: AnonClient,
  token: string | null,
): Promise<IngestAnswer> {
  if (token === null) return failure("unauthenticated");
  const { data, error } = await supabase.rpc("fn_ingest_options", { p_token: token });
  if (error) return failure(toErrorCode(error));
  return { status: 200, body: OptionsSchema.parse(data) };
}

/** Saves one expense for the owner of the token. `body` is what the request holds, unchecked. */
export async function ingestExpense(
  supabase: AnonClient,
  token: string | null,
  body: unknown,
): Promise<IngestAnswer> {
  if (token === null) return failure("unauthenticated");
  const parsed = IngestExpenseSchema.safeParse(body);
  if (!parsed.success) {
    const isAmount = parsed.error.issues.some((issue) => issue.path[0] === "amount");
    const message = isAmount
      ? "Số tiền chưa đúng. Gõ 45k hoặc 45000 nhé."
      : "Thông tin gửi lên chưa đúng, kiểm tra lại phím tắt nhé.";
    return refuse(400, "invalid_input", message);
  }
  const { clientId, amount, envelope, account, note, occurredAt } = parsed.data;
  const { data, error } = await supabase
    .rpc("fn_ingest_expense", {
      p_token: token,
      p_client_id: clientIdToUuid(clientId),
      p_amount: amount,
      ...(occurredAt !== null && { p_occurred_at: occurredAt }),
      ...(envelope !== null && { p_envelope: envelope }),
      ...(account !== null && { p_account: account }),
      ...(note !== null && { p_note: note }),
    })
    .single();
  if (error) return failure(toErrorCode(error));

  // The generated types do not know that the envelope can be null.
  const saved = data as { amount: number; envelope: string | null; account: string };
  const text = formatVnd(toVnd(saved.amount));
  return {
    status: 200,
    body: {
      status: saved.envelope === null ? "pending" : "saved",
      amount: saved.amount,
      envelope: saved.envelope,
      account: saved.account,
      message:
        saved.envelope === null
          ? `Đã lưu ${text}, chưa có danh mục. Mở app để chọn nhé.`
          : `Đã lưu ${text} vào ${saved.envelope}`,
    },
  };
}
