# ADR-0019: Claude Code and Antigravity work as peers

- **Status:** Accepted (amended by [ADR-0022](0022-release-on-go-ahead-in-chat.md))
- **Date:** 2026-12-24
- **Deciders:** Phú
- **Supersedes:** [ADR-0015](0015-two-agents-with-ownership.md), [ADR-0016](0016-claude-code-maintains-definition-files.md), [ADR-0017](0017-claude-code-as-tech-lead.md)
- **Related:** [ai-workflow.md](../ai-workflow.md)

## Context

Work was split by path: Claude Code led, owned the backend, approved plans and merged; Antigravity owned the UI. Each reviewed the other. When one agent was busy, its half of the project stopped. Phú wants a finished product first and wants the two agents to share the work by availability.

## Decision

**Both agents have the same role.** Either one can take any issue, in any part of the code.

| Topic | Rule |
| --- | --- |
| Taking work | Take the next ready issue that nobody has claimed. Claim it with a comment `Claimed by: <agent>` and set the matching `agent:` label. |
| When one is busy | The other takes the next issue, including one labelled for the busy agent, as long as it is unclaimed. |
| Handing over | Push the branch and comment `Handover: <done / left / how to run>` on the issue. The other agent claims it and continues on the same branch. |
| Plans | Post a `## Plan` comment and start. Nobody approves it. |
| Reviews | No assigned reviewer. An agent can ask the other for help with `Request for help: …`. |
| Merging | The agent that did the work merges its own PR when the [merge rules](../conventions/pull-requests.md#6-merge-rules) are met. |
| Rules and docs | Either agent edits them, through a PR. |
| Technical choices | Decided by the agent doing the issue. Lasting ones become an ADR. |

### What still needs Phú

| Needs Phú | How to ask |
| --- | --- |
| Business rules that cannot be offered as an option in the app | Issue comment, label `needs-decision` |
| Information only Phú has (real balances, receipts, device facts) | `needs-decision` |
| Accounts, billing, secrets | Checklist in the issue, and tell Phú in chat |
| UAT acceptance on the real iPhone before a release | Release PR and chat |
| Approving the production deployment | GitHub deployment review request |
| Destructive changes to existing real data | `needs-decision` |
| Starting a session of the other agent | Exact prompt to paste, in chat |

## Consequences

- ✅ Work continues when one agent is busy.
- ✅ A feature that needs database, server and UI can be one agent's work from start to end.
- ⚠️ No second pair of eyes by default. CI (`check`, `db`, `pr-title`) stays required, money logic is written test-first, and the author runs the money checklist on its own diff.
- ⚠️ Two agents can collide on the same files. Claiming an issue before starting prevents most of it.
- 🔁 Revisit if bugs reach UAT that a review would have caught.
