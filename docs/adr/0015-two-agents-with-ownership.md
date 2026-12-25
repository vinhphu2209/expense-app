# ADR-0015: Split work between two AI agents by ownership boundaries

- **Status:** Superseded by [ADR-0019](0019-agents-are-peers.md)
- **Date:** 2026-11-15
- **Deciders:** Phú
- **Amended by:** [ADR-0016](0016-claude-code-maintains-definition-files.md) (definition files are maintained by Claude Code); [ADR-0017](0017-claude-code-as-tech-lead.md) (plan approval and merging)
- **Related:** [ai-workflow.md](../ai-workflow.md), [files & folders §1.1](../conventions/files-and-folders.md)

## Context

Development uses Claude Code (in VS Code) and Antigravity. Money logic must be exactly right and consistently tested. UI work benefits from fast iteration with a built-in browser. When two agents edit the same files, they create conflicts and contradictory designs.

## Decision

We will split work by area:

- **Claude Code** owns architecture, the database, domain/money logic, server code, security and code review.
- **Antigravity** owns UI, the PWA and browser verification.

Ownership is defined by path. Work is contract-first: domain types and Zod schemas are merged before the UI that uses them. Each agent reviews the other's PRs. Phú approves plans and merges.

## Consequences

- ✅ Clear accountability; the money logic has one owner end to end.
- ✅ Cross-review catches issues each agent alone would miss.
- ⚠️ Features that span both sides take two PRs (logic first, then UI).
- 🔁 Roles can be swapped through a new ADR.
