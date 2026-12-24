import type { Vnd } from "./vnd";

/** @example formatVnd(toVnd(1250000)) // "1.250.000đ" */
export function formatVnd(amount: Vnd): string {
  const digits = String(Math.abs(amount)).replace(/\B(?=(\d{3})+$)/g, ".");
  return `${amount < 0 ? "-" : ""}${digits}đ`;
}
