import { z } from "zod";

import { VndAmountSchema } from "../money";
import { MonthKeySchema } from "../time";

const fields = {
  id: z.uuid(),
  name: z.string().trim().min(1).max(60),
  /** Usual account the payment comes from. */
  accountId: z.uuid(),
  /** Set for a bill: paying it is an expense of this envelope. */
  envelopeId: z.uuid().nullable(),
  /** Set for a debt: paying it is a transfer to this account, not spending (ADR-0003). */
  toAccountId: z.uuid().nullable(),
  /** Null when the amount is different every month. */
  expectedAmount: VndAmountSchema.nullable(),
  /** 1–31; a day that a month does not have means its last day. */
  dueDay: z.number().int().min(1).max(31),
  firstMonth: MonthKeySchema,
  /** Null when the bill has no end. */
  lastMonth: MonthKeySchema.nullable(),
};

/** Used for saving too: the id is made by the client, so sending a new bill twice creates one. */
export const BillSchema = z
  .object(fields)
  .refine((bill) => (bill.envelopeId === null) !== (bill.toAccountId === null), {
    message: "A bill needs an envelope or a debt account, not both",
    path: ["envelopeId"],
  })
  .refine((bill) => bill.toAccountId !== bill.accountId, {
    message: "A debt cannot be paid from its own account",
    path: ["accountId"],
  })
  .refine((bill) => bill.lastMonth === null || bill.lastMonth >= bill.firstMonth, {
    message: "The last month is before the first one",
    path: ["lastMonth"],
  });
export type Bill = z.output<typeof BillSchema>;
export type SaveBillInput = z.input<typeof BillSchema>;

export const PayBillSchema = z.object({
  billId: z.uuid(),
  /** The month that is paid for, which can be earlier than the day of the payment. */
  month: MonthKeySchema,
  amount: VndAmountSchema,
  accountId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
});
export type PayBillInput = z.input<typeof PayBillSchema>;

/** The transaction that paid a bill for a month. */
export const BillPaymentSchema = z.object({
  transactionId: z.uuid(),
  billId: z.uuid(),
  month: MonthKeySchema,
  amount: VndAmountSchema,
  occurredAt: z.string(),
});
export type BillPayment = z.output<typeof BillPaymentSchema>;
