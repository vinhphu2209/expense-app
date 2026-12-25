import { z } from "zod";

import { VndAmountSchema } from "../money";

/** Fields that every kind of transaction has. */
export const transactionBase = {
  amount: VndAmountSchema,
  accountId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  note: z
    .string()
    .trim()
    .max(200)
    .nullable()
    .transform((note) => note || null),
};

/** What the user can enter or edit. Transfers never have an envelope (ADR-0003). */
export const TransactionFieldsSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("expense"), ...transactionBase, envelopeId: z.uuid() }),
    z.object({ type: z.literal("income"), ...transactionBase }),
    z.object({ type: z.literal("transfer"), ...transactionBase, toAccountId: z.uuid() }),
  ])
  .refine((value) => value.type !== "transfer" || value.toAccountId !== value.accountId, {
    message: "A transfer needs two different accounts",
    path: ["toAccountId"],
  });
export type TransactionFields = z.input<typeof TransactionFieldsSchema>;

/** `clientId` is the idempotency key: the same id sent twice creates one row. */
export const CreateTransactionSchema = z.object({
  clientId: z.uuid(),
  source: z.enum(["quickadd", "manual"]),
  fields: TransactionFieldsSchema,
});
export type CreateTransactionInput = z.input<typeof CreateTransactionSchema>;

export const UpdateTransactionSchema = z.object({ id: z.uuid(), fields: TransactionFieldsSchema });
export type UpdateTransactionInput = z.input<typeof UpdateTransactionSchema>;
