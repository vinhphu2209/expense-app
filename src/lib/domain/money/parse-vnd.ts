import { toVnd, type Vnd } from "./vnd";

const UNITS: Record<string, number> = {
  k: 1_000,
  ng: 1_000,
  nghìn: 1_000,
  ngàn: 1_000,
  tr: 1_000_000,
  triệu: 1_000_000,
  m: 1_000_000,
  tỷ: 1_000_000_000,
  tỉ: 1_000_000_000,
};

const PLAIN = /^\d+$/;
const GROUPED = /^\d{1,3}(?:\.\d{3})+$|^\d{1,3}(?:,\d{3})+$/;
const WITH_UNIT = /^(\d+)(?:[.,](\d{1,2}))?(nghìn|ngàn|triệu|ng|tr|tỷ|tỉ|k|m)(\d{1,3})?$/;

function positive(value: number): Vnd | null {
  return Number.isSafeInteger(value) && value > 0 ? toVnd(value) : null;
}

/**
 * Reads an amount the way people type it in Vietnam. Returns null when it is invalid or ambiguous.
 *
 * @example parseVnd("45k") // 45000
 * @example parseVnd("1tr2") // 1200000
 * @example parseVnd("1.250.000đ") // 1250000
 */
export function parseVnd(input: string): Vnd | null {
  const text = input
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/(?:vnđ|vnd|đ|₫)$/, "");
  if (PLAIN.test(text)) return positive(Number(text));
  if (GROUPED.test(text)) return positive(Number(text.replace(/[.,]/g, "")));

  const match = WITH_UNIT.exec(text);
  if (!match) return null;
  const [, whole = "", decimals, unitName = "", tail] = match;
  const unit = UNITS[unitName];
  if (unit === undefined || (decimals !== undefined && tail !== undefined)) return null;
  // "1,5tr" and "1tr5" both mean 1.5 units; reading the digits as thousandths keeps this exact.
  const thousandths = Number((decimals ?? tail ?? "").padEnd(3, "0"));
  return positive(Number(whole) * unit + thousandths * (unit / 1000));
}
