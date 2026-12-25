# Pull Request & Code Review Conventions

> Decision record: [ADR-0013 — GitHub Issues and PRs replace task files](../adr/0013-github-issues-and-prs.md).
> Related: [branching](branching.md) · [commits](commits.md) · [issues](issues.md)

Every change to `develop`, `release/*` and `main` goes through a pull request. The PR is the single place for: what changed, how to verify it, the review, and the decision to merge. (This replaces the former `docs/HANDOFF.md`.)

---

## 1. Before opening a PR

- [ ] There is an issue, and the branch is named after it ([branching §2.1](branching.md#21-branch-names)).
- [ ] The branch is rebased on the current target branch.
- [ ] `pnpm check` passes locally (typecheck + lint + unit tests).
- [ ] UI changes: `pnpm test:e2e` passes and screenshots at 390×844 exist.
- [ ] Migrations: `supabase db reset` works and `pnpm db:types` output is committed.

## 2. Title

The title **is** the squash commit message, so it must be a valid Conventional Commit header ([commits §1](commits.md#1-format)). The required check `pr-title` (`.github/workflows/pr-title.yml`) enforces this and re-runs when the title is edited.

```text
feat(quickadd): add S1 quick-add screen
```

Do not put the issue number in the title. Put `Closes #14` in the description.

## 3. Description

`.github/pull_request_template.md` is filled automatically. Every section is required. Write `N/A` with a reason instead of deleting a section.

| Section | What to write |
| --- | --- |
| **Summary** | 1–3 sentences: what and why |
| **Linked issue** | `Closes #14` (or `Refs #14` for partial work) |
| **Changes** | Bullet list of notable changes, grouped by area |
| **How to verify** | Exact commands and click paths anyone can follow |
| **Screenshots** | UI only: before/after at 390×844, using **seed data only** |
| **Database** | Migration file names, backward-compatible yes/no, rollback plan |
| **Security & privacy** | New secrets, RLS changes, data exposure, public-repo check |
| **Review focus** | The riskiest parts, and what was checked there |
| **Author** | `claude-code`, `antigravity` or `human`, plus the issue's plan ID |
| **Checklist** | Definition of Done (§7) |

## 4. Size and scope

- One issue per PR. One concern per PR.
- Target **≤ 400 changed lines** (lockfiles, generated `db.types.ts` and snapshots excluded).
- More than 800 lines: split the PR, or explain in the Summary why it can't be split.
- Refactors and behaviour changes go in separate PRs.
- Keep the PR as **Draft** while work is in progress. Mark it *Ready for review* only when the checklist is done.

## 5. Checking the work

No reviewer is assigned ([ADR-0019](../adr/0019-agents-are-peers.md)). The author checks its own PR:

| PR contains | Check before merging |
| --- | --- |
| `src/lib/domain/money/**`, month close, views, `supabase/migrations/**`, RLS, auth, API tokens | Go through `.claude/agents/money-logic-reviewer.md` on the diff and summarise the result in the PR |
| Anything visible in the app | Run it at 390×844 and attach screenshots with seed data |
| Rule changes | Summarise them to Phú in chat |
| `release/*`, `hotfix/*` into `main` | Phú's UAT acceptance and go-ahead in chat, noted in a comment on the PR ([ADR-0022](../adr/0022-release-on-go-ahead-in-chat.md)) |

An agent can ask the other one to look at something with a comment `Request for help: …`. Findings are normal PR comments with `file:line`, the problem and a suggested fix. The author answers each one before merging.

Technical disagreements are decided by the agent doing the issue; lasting rules become an ADR. Business questions go to Phú. Never overwrite the other agent's work in progress.

Never change a test only to make it pass, unless the test is provably wrong. If you do, say so in the PR.

## 6. Merge rules

A PR may be merged only when **all** of these are true:

- [ ] CI is green: the required checks `check`, `db` and `pr-title` (plus e2e for UI changes once it exists, #30).
- [ ] The checks in §5 are done and noted in the PR.
- [ ] Every comment from the other agent or Phú has an answer.
- [ ] All conversations are resolved.
- [ ] The PR is not labelled `blocked`, `do-not-merge` or `needs-decision`.
- [ ] `db:migration` PRs into `develop`: no `release/*` branch is open.
- [ ] PRs into `main`: Phú has posted his UAT acceptance on the PR.

`/merge <pr>` (`.claude/commands/merge.md`) checks exactly this list.

Merge method depends on the target ([branching §5](branching.md#5-merge-methods-why-they-differ)). With squash, the squash commit message is the PR title plus `Closes #<issue>` and the `Co-Authored-By` / `Assisted-by` trailers.

After merge: the issue closes automatically and the Project card moves to *Done*. The other agent's worktree runs `git rebase origin/develop` before continuing.

## 7. Definition of Done (PR checklist)

Copied into every PR by the template:

- [ ] `pnpm check` green (typecheck, lint, unit tests)
- [ ] Money logic has unit tests; no floating-point money anywhere
- [ ] New/changed tables have RLS and pgTAP tests
- [ ] UI works at 390×844 and in iPhone standalone mode where relevant; screenshots attached
- [ ] No secrets, no real personal data, no unredacted receipts (public repo)
- [ ] `.env.example` and `src/env.ts` updated for new variables
- [ ] Docs updated in the same PR (README, guides, ADR if a decision was made)
- [ ] `CHANGELOG.md` → `Unreleased` updated for `feat`/`fix`
- [ ] Checked according to §5

## 8. Labels used on PRs

Same labels as issues ([issues §3](issues.md#3-labels)). Additionally:

| Label | Meaning |
| --- | --- |
| `db:migration` | Contains a migration. Triggers the money checklist and the release-freeze rule. |
| `do-not-merge` | Hard stop, with a comment explaining why. |
| `needs-decision` | Waiting for Phú: a business rule or information only he has. |
