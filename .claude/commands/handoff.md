---
description: Finish the current task — run checks, open or update the PR from the template, then merge when the rules are met
---

1. Run `pnpm check` (and `supabase db reset` + `supabase test db` if migrations changed; `pnpm test:e2e` for UI once it exists). Don't hand off red.
2. If the diff touches `src/lib/domain/money/`, month close, views or `supabase/migrations/`, run the money checklist (`.claude/agents/money-logic-reviewer.md`) on `git diff origin/develop...HEAD` and fix its blockers. Summarise the result in the PR.
3. Rebase on `origin/develop` and push.
4. Open or update the PR into `develop`: the title is a Conventional Commit header, the body fills every section of `.github/pull_request_template.md`, the labels come from the issue (plus `db:migration` if relevant).
   `gh pr create --draft --base develop --title "<title>" --body-file <tmp-body.md>`, then `gh pr ready <n>`.
5. Add a `CHANGELOG.md` line under `Unreleased` for `feat`/`fix`.
6. When the merge rules are met, run `/merge <pr>`.

**Stopping before it's done?** Push the branch and comment `Handover: <done / left / how to run>` on the issue, so the other agent can continue.
