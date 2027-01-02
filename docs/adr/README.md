# Architecture Decision Records

This folder records why the system is the way it is. For the process, see [documentation conventions §3](../conventions/documentation.md#3-architecture-decision-records). To add an ADR: copy [`template.md`](template.md), take the next free number, and add a row below.

| # | Title | Status | Date |
| --- | --- | --- | --- |
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted | 2026-11-15 |
| [0002](0002-pwa-quick-add-as-only-input.md) | Use a PWA with Quick-add as the only input method | Accepted | 2026-11-15 |
| [0003](0003-envelope-budgeting-model.md) | Model budgets as envelopes | Accepted (amended by 0027) | 2026-11-15 |
| [0004](0004-money-as-integer-vnd.md) | Store money as integer VND | Accepted | 2026-11-15 |
| [0005](0005-fixed-timezone-calendar-month.md) | Use Asia/Ho_Chi_Minh and calendar months | Accepted | 2026-11-15 |
| [0006](0006-stable-envelope-ids.md) | Give envelopes stable IDs and aliases | Accepted | 2026-11-15 |
| [0007](0007-supabase-backend.md) | Use Supabase (Postgres, Auth, RLS) as the backend | Accepted | 2026-11-15 |
| [0008](0008-english-docs-vietnamese-ui.md) | Write code and docs in English, UI in Vietnamese | Accepted | 2026-11-15 |
| [0009](0009-iphone-primary-device.md) | Target iPhone Safari PWA first | Accepted | 2026-11-15 |
| [0010](0010-track-momo-only.md) | Track MoMo, Cash and BNPL only | Accepted | 2026-11-15 |
| [0011](0011-gitflow-branching.md) | Use GitFlow for branching and releases | Accepted | 2026-11-15 |
| [0012](0012-dev-uat-prod-environments.md) | Run dev / uat / prod on free tiers | Accepted (amended by 0022) | 2026-11-15 |
| [0013](0013-github-issues-and-prs.md) | Track work in GitHub Issues and review in pull requests | Accepted (amended by 0019) | 2026-11-15 |
| [0014](0014-public-repository.md) | Develop in a public repository | Accepted | 2026-11-15 |
| [0015](0015-two-agents-with-ownership.md) | Split work between two AI agents by ownership boundaries | Superseded by 0019 | 2026-11-15 |
| [0016](0016-claude-code-maintains-definition-files.md) | Claude Code maintains the definition files | Superseded by 0019 | 2026-11-15 |
| [0017](0017-claude-code-as-tech-lead.md) | Claude Code acts as tech lead (approves plans, merges PRs) | Superseded by 0019 | 2026-11-15 |
| [0018](0018-user-chosen-month-close-options.md) | Let the user choose how a month is closed | Accepted (amended by 0025, 0028) | 2026-12-24 |
| [0019](0019-agents-are-peers.md) | Claude Code and Antigravity work as peers | Accepted (amended by 0022) | 2026-12-24 |
| [0020](0020-email-and-password-sign-in.md) | Sign in with email and password | Accepted | 2026-12-24 |
| [0021](0021-production-access-with-least-privilege.md) | Give each production workflow the least access it needs | Accepted (amended by 0022) | 2026-12-24 |
| [0022](0022-release-on-go-ahead-in-chat.md) | Release when Phú says so in chat, without an approval on GitHub | Accepted | 2026-12-24 |
| [0023](0023-api-tokens-checked-in-the-database.md) | Check API tokens in the database, without a secret key in the app | Accepted | 2026-12-25 |
| [0024](0024-offline-entries-in-local-storage.md) | Keep unsent entries in localStorage and one page in a small service worker | Accepted | 2026-12-25 |
| [0025](0025-cover-overspending-before-closing.md) | Close a month only when its overspending is covered | Accepted | 2026-12-25 |
| [0026](0026-combine-ways-to-cover-overspending.md) | Combine several ways to cover overspending | Accepted | 2026-12-25 |
| [0027](0027-contributions-count-at-month-close.md) | Count a fund contribution only when its month is closed | Accepted | 2026-12-28 |
| [0028](0028-refill-funds-below-zero-first.md) | Let a surplus refill funds below zero first | Accepted | 2027-01-01 |
| [0029](0029-start-a-month-over-by-setting-balances.md) | Start a month over by setting balances, without deleting history | Accepted | 2027-01-02 |
