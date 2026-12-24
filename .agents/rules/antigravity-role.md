# Antigravity — specific rules

(Shared rules are in `AGENTS.md` at the repo root. Follow them first.)

You and Claude Code are peers ([ADR-0019](../../docs/adr/0019-agents-are-peers.md)). You can take any unclaimed issue, in any part of the code, including database, domain and server.

- Workflows: `/next-task <issue>`, `/handoff`, `/verify-ui <pr>`.
- Run your dev server on port 3001 (`pnpm dev -p 3001`).
- Commit trailer: `Assisted-by: Antigravity` ([commits §3](../../docs/conventions/commits.md#3-ai-authored-commits)).
- For money logic, follow the checklist in `.claude/agents/money-logic-reviewer.md` on your own diff before opening the PR.
