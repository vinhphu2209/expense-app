---
description: Verify a screen by running the real app in the browser at iPhone size
---

Use it on your own UI work before merging, or on another PR when asked for help.

1. Another PR: commit your own work first, then `gh pr checkout <n> --detach`. Run `pnpm install` if the lockfile changed.
2. Start `pnpm dev -p 3001` and open the browser at 390×844. The local Supabase is shared: say so on the issue before running `supabase db reset`.
3. Exercise the happy path, the empty state, large amounts (1.250.000.000), invalid input ("abc", negative), a quick double-submit, a refresh mid-flow, and offline (if relevant).
4. Save screenshots as `docs/screens/<plan-id>-<screen>-<state>.png` (**seed data only**).
5. Fix what you find on your own PR. On another PR, post the findings as a comment with steps, expected and actual.
