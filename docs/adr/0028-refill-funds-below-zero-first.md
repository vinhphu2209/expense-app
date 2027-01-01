# ADR-0028: Let a surplus refill funds below zero first

- **Status:** Accepted
- **Date:** 2027-01-01
- **Deciders:** Phú (that the option is built), Claude Code (the details below)
- **Proposed by:** Claude Code
- **Amends:** [ADR-0018](0018-user-chosen-month-close-options.md)
- **Related:** issue #147, [ADR-0025](0025-cover-overspending-before-closing.md), [ADR-0026](0026-combine-ways-to-cover-overspending.md)

## Context

A fund may go below zero, and its next contributions refill it. The month-end surplus is poured by fixed percentages, whatever the balances are. So a fund with a small percentage can stay below zero for months while healthy funds grow. The user can cover it by hand before closing, but the close itself never looks at it.

## Decision

We will add a second choice to a close with a surplus, next to the one for funds that have reached their target. Both choices combine freely.

- `by_percentage` (default): as before.
- `refill_first`: funds below zero are brought to zero, then the rest is poured by the pour percentages. A refilled fund takes part in that as well, and with `redistribute` it is filled up to its target.

Details:

- **A surplus that is too small** goes to the funds below zero only, in proportion to how far each is below zero. The split uses the largest remainder, so the amounts are whole VND and add up to exactly the surplus.
- **The part of a shortfall that a repayment plan pays back**, or has paid back in later months, is not refilled: it would be paid twice. What goes beyond the plan is refilled. This differs from a cover, which waits until the plan has ended.
- **Archived funds** below zero are refilled too. They get no contributions and no share of the surplus.
- The question is asked only when there is a surplus and something to refill. The choice is remembered like the others.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Separate choice (chosen) | Works with both existing options; the default does not change | One more question when a fund is below zero |
| A third value next to `keep_pouring` and `redistribute` | One question | Mixes two questions; cannot be combined with `redistribute` |
| Always refill first | No question | Changes the rule of the budget file without asking |

For a surplus that is too small:

| Option | Pros | Cons |
| --- | --- | --- |
| In proportion to the shortfall (chosen) | Every fund gets the same part of what it needs | No fund may reach zero |
| By pour percentage | Same numbers as the normal pour | A fund with 0% gets nothing |
| Smallest shortfall first | More funds reach zero | The fund with the largest problem waits longest |

## Consequences

- ✅ A fund below zero can recover at the first close with a surplus.
- ✅ The preview and the close use the same calculation (`planMonthClose`). The database still checks that the changes add up and that no fund balance changed.
- ⚠️ The database does not check which option the changes follow, as for the other options; the server action does.
- ⚠️ A fund that is being paid back can stay below zero with `refill_first`. The screen names it next to the option. To refill it at once, stop the plan first.
- ⚠️ A plan that is started in another tab at the very moment of the close is not noticed, so that part can be paid twice. The plan can be stopped by hand.
