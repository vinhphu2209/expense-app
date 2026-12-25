# ADR-0025: Close a month only when its overspending is covered

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Phú (no "leave" option), Claude Code (no partly covered close)
- **Proposed by:** Phú
- **Supersedes:** the `leave` option of [ADR-0018](0018-user-chosen-month-close-options.md); the rest of it stays
- **Related:** issue #111, [ADR-0003](0003-envelope-budgeting-model.md)

## Context

When the regular envelopes overspend as a whole, the money is gone, but `leave` took it from nowhere. If 5,000,000 is really left and the funds add up to 6,000,000, the app promises 1,000,000 that does not exist, and no later month corrects it. Phú wants exact numbers and does not want this option.

The same gap appeared when the chosen funds had too little: the rest was only reported.

## Decision

We will close a month with overspending only when all of it is taken from funds or carried into next month.

- `leave` is no longer offered, and the database refuses it.
- A close with an uncovered part is refused too. The user picks another option. An envelope below zero can also be covered by hand before closing.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Refuse a partly covered close (chosen) | Nothing happens that the user did not choose | One more step when a fund has too little |
| Carry the rest into next month by itself | No extra step | A second rule that the user did not pick; still open as a later option |
| Keep `leave` with a stronger warning | No change | Phú does not want it |

## Consequences

- ✅ After a close, fund balances never exceed the money really left because of overspending.
- ✅ Closing is always possible, because carrying into next month needs no fund.
- ⚠️ The enum value `leave` stays in the database for months closed earlier. They keep their result and can be reopened.
- 🔁 More ways to cover overspending can be added to the options later.
