import type { FocusEvent } from "react";

/** Selects the current value so that typing replaces it instead of adding digits to it. */
export function selectAllOnFocus(event: FocusEvent<HTMLInputElement>): void {
  const input = event.target;
  // The browser places the caret after the focus event; select once that is done.
  requestAnimationFrame(() => {
    if (document.activeElement === input) input.setSelectionRange(0, input.value.length);
  });
}

/** @example digitsAfterCaret("1500.000", 1) // 6 */
export function digitsAfterCaret(text: string, caret: number): number {
  return text.slice(caret).replace(/\D/g, "").length;
}

/**
 * Where the caret goes so that the same number of digits stays behind it.
 *
 * @example caretPosition("1.500.000", 6) // 2 (after "1.")
 */
export function caretPosition(text: string, digitsAfter: number): number {
  let position = text.length;
  for (let left = digitsAfter; position > 0 && left > 0; position -= 1) {
    if (/\d/.test(text.charAt(position - 1))) left -= 1;
  }
  return position;
}
