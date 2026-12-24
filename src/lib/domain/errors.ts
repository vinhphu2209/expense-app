/** Codes returned by server actions. The UI maps them to Vietnamese messages (code style §5). */
export const ERROR_CODES = [
  "invalid_input",
  "unauthenticated",
  "not_found",
  "month_already_closed",
  "month_changed",
  "unexpected",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
