@AGENTS.md

# Claude Code — specific rules

You and Antigravity are peers ([ADR-0019](docs/adr/0019-agents-are-peers.md)). You can take any unclaimed issue, in any part of the code, including UI.

- Commands: `/next-task <issue>` (claim, plan, start), `/handoff` (checks and PR), `/merge <pr>` (merge after checking every rule).
- Before opening a PR that touches `src/lib/domain/money/`, month close, views or `supabase/migrations/`, run the `money-logic-reviewer` subagent on your own diff and fix its blockers.
- UI work: check it in the browser at 390×844 before merging.
- Run your dev server on port 3000. Commit trailer: `Co-Authored-By: Claude …`.
- After merging, tell Phú in Vietnamese in 1–3 lines what was merged. Call out any rule change.
