# AI Workflow — Claude Code × Antigravity × Phú

> Goal: two AI agents and one human work on one repo **without stepping on each other**, through the same GitFlow + PR process a real team would use.
> Decision records: [ADR-0011](adr/0011-gitflow-branching.md), [ADR-0013](adr/0013-github-issues-and-prs.md), [ADR-0019](adr/0019-agents-are-peers.md).

---

## 1. Core principles

1. **One source of truth for rules:** `AGENTS.md` (shared) → links to [conventions](README.md#conventions). Claude Code reads `CLAUDE.md` (imports `AGENTS.md`); Antigravity reads `AGENTS.md` + `.agents/rules/*.md`.
2. **One source of truth for work:** `docs/plan.md` defines *what*; GitHub Issues + the Project board define *who / status*.
3. **Agents communicate through GitHub, not memory:** plans are issue comments, handovers are issue comments, results are PR descriptions.
4. **One branch per agent at a time**, one git worktree per agent.
5. **Contract-first:** types, Zod schemas and server actions (`src/lib/domain/`) are merged before the UI that uses them, unless one agent builds both in one PR.
6. **The agents are peers** ([ADR-0019](adr/0019-agents-are-peers.md)): same role, any issue, no lead and no assigned reviewer. **Phú** answers business questions, provides accounts/secrets, accepts releases on his iPhone and says when to release ([ADR-0022](adr/0022-release-on-go-ahead-in-chat.md)).
7. **All written artifacts are in English.** Agents talk to Phú in Vietnamese in chat.

## 2. Sharing the work

1. **Take** the next unclaimed ready issue. The `agent:` label is a suggestion until someone claims it.
2. **Claim** it: comment `Claimed by: <agent>`, set the label, move the card.
3. **Busy or stuck?** Push the branch and comment `Handover: <done / left / how to run>`. The other agent claims it and continues on the same branch.
4. **Need a hand?** Comment `Request for help: …` with the exact question.
5. **Done?** The author checks its own work ([pull requests §5](conventions/pull-requests.md#5-checking-the-work)) and merges.

Phú can assign an issue to either agent at any time.

## 3. One-time setup

### 3.1 Repo, remote and worktrees

```bash
# Main repo — VS Code + Claude Code
cd expense-app
git init -b main && git add . && git commit -m "chore: bootstrap docs, conventions and agent rules"
git switch -c develop
gh repo create <owner>/expense-app --public --source . --push   # pushes current branch
git push -u origin main develop

# Worktree for Antigravity — open this folder in Antigravity
git worktree add ../expense-app-ag develop --detach
```

- `expense-app/` → Claude Code. `expense-app-ag/` → Antigravity. Both share one `.git`.
- Each agent creates its own `feature/<issue>-<slug>` branch from `origin/develop` inside its worktree.
- Each worktree needs its own `pnpm install` and `.env.local`. Dev ports: CC 3000, AG 3001.
- Run **one** local Supabase instance, started from the main repo; both worktrees point to it.
- Then apply the GitHub settings in [branching §7](conventions/branching.md#7-repository-settings-that-enforce-this) and create labels, milestones and the Project board ([issues](conventions/issues.md)).

### 3.2 Testing on the iPhone

iOS PWA features (Add to Home Screen, standalone, Web Push) need HTTPS:

- Quick checks: `http://<laptop-LAN-IP>:3000` in Safari on the same Wi-Fi.
- Real PWA checks: the Vercel preview URL of the PR or the UAT URL (`develop`).
- Playwright runs WebKit with an iPhone profile in CI. Phú still checks on the real device during UAT.

### 3.3 Claude Code

- Commands: `/next-task <issue>`, `/handoff`, `/merge <pr>`.
- Subagent `money-logic-reviewer`: self-check before `/handoff` on money/DB changes.
- `/clear` after each task.

### 3.4 Antigravity

- Workflows: `/next-task <issue>`, `/handoff`, `/verify-ui <pr>`.
- If your Antigravity version does not pick up `.agents/`, rename the folder to `.agent/` (legacy name).
- Allow it to open the browser at `http://localhost:3001` (viewport 390×844).

## 4. Loop per task

```mermaid
sequenceDiagram
  autonumber
  actor P as Phú
  participant A as Any free agent
  participant GH as GitHub
  A->>GH: /next-task → claim issue + "## Plan" comment
  A-->>P: needs-decision? only if it can't be an option in the app
  A->>A: feature/<n>-<slug> from develop, tests + code
  A->>GH: /handoff → self-check, PR (template filled)
  GH->>GH: CI (check, db, pr-title)
  A->>GH: /merge (squash) into develop when the merge rules are met
  GH->>GH: Issue closed, deploy to UAT
```

### Safe parallel work

Parallel is fine when two issues **touch no common files**. Good pairs:

- P1-02 (server actions) ‖ P0-06b (login screen and app shell)
- P2-02 (month-close engine) ‖ P2-04 (Funds UI on existing views)
- P3-03 (ingest API) ‖ P3-01 (offline queue)

### Releases

Either agent cuts a release ([branching §4.2](conventions/branching.md#42-release)); Phú accepts it on his iPhone and tells the agent in chat to release it. Agents may be asked to fix bugs on `release/*` via `bugfix/` PRs targeting the release branch.

## 5. Prompt templates

| Goal | Prompt |
| --- | --- |
| Start a task (either agent) | `/next-task 23`, or `/next-task` for the next free one |
| Continue the other agent's work | `/next-task 23 — continue from the Handover comment` |
| Finish and merge | `/handoff` |
| Check a screen in the browser (Antigravity) | `/verify-ui 40` |

## 6. Quality tips

- **Context hygiene:** one issue per session. Read the issue + plan comment, not the whole history.
- **Tests are the fence:** money logic gets tests **before** any UI uses it. A "fix" that edits a test to pass is rejected.
- **Screenshots are evidence:** UI PRs include 390×844 screenshots with seed data.
- **Real data never enters the repo:** receipts are redacted ([files & folders §3.12](conventions/files-and-folders.md#312-sensitive-fixtures-momo-receipts)).
- **When stuck:** if one agent fails the same issue twice, hand it (with logs, in the issue) to the other agent.
