# ADR-0029: Start a month over by setting balances, without deleting history

- **Status:** Accepted
- **Date:** 2027-01-02
- **Deciders:** Phú (that a month can be started over), Claude Code (the details below)
- **Proposed by:** Phú
- **Supersedes:** —
- **Related:** issue #149, [ADR-0003](0003-envelope-budgeting-model.md), [ADR-0010](0010-track-momo-only.md), [ADR-0027](0027-contributions-count-at-month-close.md)

## Context

After a few months of corrections, covers and funds below zero, the numbers in the app can be far from what the user feels they have. Phú wants to begin January 2027 again: type in the money he has and what he owes, then divide the month.

The parts existed (setting an account, setting a fund, editing the budget), but on separate screens. Nothing said how much money is left to divide, so it was easy to divide money that is already in a fund or owed.

## Decision

We will add one screen, `/start-over`, that sets the accounts, the fund balances and the income of the active month together. The user then divides that income on the budget page.

```text
income to divide = money in accounts + income still to come this month
                 − debt paid this month − fund balances + already used this month
```

- **Nothing is deleted.** Accounts change through their opening balance, funds through one manual movement in the active month. Transactions and closed months stay.
- **Debt:** the user chooses how much is paid from this month's money. All of it is the default. Paying a debt is a transfer and never touches an envelope, so that money must stay out of the budget. The rest has to come out of the budget of later months.
- **Already used** is what regular envelopes spent or gave away this month, plus overspending carried in. The accounts no longer hold it, but the budget is for the whole month and the close counts it.
- **A planned contribution counts in full again**, also when it had refilled a fund below zero. This differs from setting one fund by hand ([ADR-0027](0027-contributions-count-at-month-close.md)).
- **Earlier months must be closed first**, and no expense may be without an envelope. Both would change the numbers afterwards.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Set balances in one screen (chosen) | Reversible by typing again; history and audit trail stay | Old months still show their old numbers |
| Delete everything and begin empty | Looks clean | Loses real data; against the rule to never hard-delete transactions |
| Explain the steps in a guide only | No code | Easy to divide money twice; a used plan cannot be given back |

## Consequences

- ✅ Once the income is divided, fund balances and budgets add up to the real money, minus debt that is left for later months.
- ✅ `fn_start_over` saves everything or nothing, and only when every balance is still the one on the screen. Sending it twice cannot count anything twice.
- ⚠️ Reopening the month before afterwards changes the fund balances again. It also takes back overspending carried in and budget cuts, which the new income already covers. Start over again after that.
- ⚠️ Spending from funds earlier in the same month stays in that month's numbers. So the budget page can still say that funds spent more than they get, and the month summary shows less kept, although the fund balances are right.
- ⚠️ Repayment plans between envelopes keep running until they are stopped on the cover screen. The screen says so.
