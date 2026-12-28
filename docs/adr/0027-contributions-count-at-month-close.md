# ADR-0027: Count a fund contribution only when its month is closed

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Phú
- **Proposed by:** Claude Code
- **Amends:** [ADR-0003](0003-envelope-budgeting-model.md)
- **Related:** issue #128, [ADR-0025](0025-cover-overspending-before-closing.md)

## Context

A fund balance included the planned contribution from the first day of the month, and the app called it "Góp" (contributed). Nothing had been set aside yet. When the month is overspent, the money for the funds may be gone, so the balances promised money that did not exist. Phú asked what tells the app that a contribution was made; the answer was: nothing.

The app has no savings accounts. A fund is a share of the money in MoMo and cash, so there is no payment that proves a contribution.

## Decision

We will count a contribution when its month is closed.

- The balance of a fund leaves out the contributions of every month that is not closed. They are shown next to it as "Dự tính góp".
- Spending from a fund uses its balance first, then the planned contributions. The fund is below zero only when both are used up.
- Setting a balance by hand sets the balance that is shown, without the planned contributions. Above zero, the whole plan comes on top, also when a part of it was used; the form says so. At zero, a used plan stays used.
- The calculation of the month close does not change. Covers and alerts keep counting the planned contributions as money that a fund can use.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| At month close (chosen) | What is left is known then; no extra step | Balances do not grow during the month |
| From the first day, as before | Money for the funds comes first | Balances are wrong as soon as the month is overspent |
| When the user taps "Đã góp" on a fund | Fits money that is really moved elsewhere | One tap per fund every month; a forgotten tap makes the balance wrong |

## Consequences

- ✅ Fund balances do not promise money that may still be spent.
- ⚠️ Balances of open months look lower than before, although nothing was lost. A balance that was set by hand in an open month included the planned contribution then, so it has to be checked once.
- ⚠️ A fund that was closed below zero shows 0 as soon as the next contribution is planned, because the plan refills it first.
- 🔁 If Phú starts to keep fund money in another account, "Đã góp" can be added later.
