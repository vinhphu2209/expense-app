# ADR-0018: Let the user choose how a month is closed

- **Status:** Accepted (amended by [0025](0025-cover-overspending-before-closing.md), [0028](0028-refill-funds-below-zero-first.md))
- **Date:** 2026-12-24
- **Deciders:** Phú
- **Proposed by:** Claude Code
- **Supersedes:** the fixed month-close rule in plan §3.5 (Emergency first, then 50-30-20) and the computed Emergency target (#3)
- **Related:** [ADR-0003](0003-envelope-budgeting-model.md), #32, #33

## Context

The plan had one hard-coded month-close rule. The updated budget file works differently: overspent and underspent regular envelopes offset each other, and the surplus is poured into every fund by its own percentage.

The file does not say what happens when regular envelopes overspend as a whole. It pours nothing, so fund balances then add up to more than the money that is really left. Phú does not want a fixed rule for this, such as always deducting from Emergency. He wants to choose in the app.

## Decision

We will make month close a set of **options the user picks in the wizard**, with a preview of the resulting fund balances before confirming.

- Overspending: leave it, take it from one chosen fund, split it across funds, or carry it into next month.
- Funds that have reached their target: keep pouring, or redistribute to the other funds.

No overspending option is preselected the first time. Afterwards the wizard preselects the last choice, and it can be changed at every close. The engine is a pure function that receives the chosen options.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| User picks per close (chosen) | Fits real life; new options are easy to add | More cases to test |
| Always deduct from Emergency | Simple; balances match real money | Phú does not want this as the rule |
| Do nothing, as in the file | Simplest | Fund balances silently exceed real money |

## Consequences

- ✅ The rule can change every month without a code change.
- ✅ The preview shows any gap between fund balances and real money.
- ⚠️ Each option needs its own tests.
- 🔁 Schema additions (pour percentage per fund, carried overspend, last-used options) land with #32.
