# ADR-0026: Combine several ways to cover overspending

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Phú (which ways, and that they can be combined), Claude Code (how they are stored)
- **Proposed by:** Phú
- **Supersedes:** —
- **Related:** issue #113, [ADR-0018](0018-user-chosen-month-close-options.md), [ADR-0025](0025-cover-overspending-before-closing.md), [ADR-0003](0003-envelope-budgeting-model.md)

## Context

A month closes only when its overspending is covered (ADR-0025), with one option for the whole amount. A large amount often does not fit in one: a single fund has too little, and carrying all of it makes next month impossible. Phú wants to borrow from a fund and pay it back in installments, lower next month's budget, and mix these.

## Decision

We will let the user divide the overspending over any number of parts that add up to it exactly:

- **From a fund**, for good.
- **Borrowed from a fund**: the fund pays at once, and the budget of a chosen regular envelope pays it back every month, starting next month.
- **From next month's budget** of a chosen regular envelope.
- **Into next month**, subtracted from its result.

The earlier options stay as quick choices that fill in the parts. A quick choice is preselected at the next close; a combination is not, because its amounts belong to one month.

A loan is a row in `repayments` with `closed_month` set. A budget cut is an `envelope_movements` row in next month with the reason `budget_cut`, from the envelope to nowhere.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| The fund pays now and is paid back (chosen) | Fund balances match the real money during the installments | The fund is lower for some months |
| Keep the debt aside and lower the funds month by month | The fund looks untouched | The app promises money that is already spent |
| Cut the budget by editing its lines (instead of a movement) | No new reason | Saving the budget again loses the cut, and reopening cannot tell it from an edit |

## Consequences

- ✅ Reopening the month undoes everything exactly: cuts are reversed, loans are stopped and all their installments taken back.
- ✅ Loans use the installments that already exist, and show on the cover screen.
- ⚠️ A loan is not the debt of a fund below zero, so `fn_open_debt` leaves it out.
- ⚠️ A cut cannot be more than the budget of next month after installments. An installment can be, as with other plans; the preview shows the budget below zero.
- 🔁 `fn_close_month` stays for a surplus, and does the checks and the funds for `fn_close_month_with_parts`.
