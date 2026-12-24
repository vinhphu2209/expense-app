/** Codes returned by server actions. The UI maps them to Vietnamese messages (code style §5). */
export const ERROR_CODES = [
  "invalid_input",
  "unauthenticated",
  "invalid_credentials",
  "not_found",
  "already_saved",
  "bill_already_paid",
  "month_already_closed",
  "month_changed",
  "previous_month_open",
  "next_month_closed",
  "pending_transactions",
  "unexpected",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
