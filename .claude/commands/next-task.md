---
description: Take the next unclaimed issue (or a given issue number), post a plan and start implementing
argument-hint: [issue-number]
---

1. Find the issue:
   - If `$ARGUMENTS` is given, use that issue number.
   - Otherwise list open issues in the current phase (`gh issue list --state open --json number,title,labels,milestone,comments`). Prefer your own `agent:` label, then any other. Pick the first one that is unclaimed, has no `blocked`/`needs-decision` label, and whose `Blocked by #n` dependencies are closed.
2. If it has a `Claimed by:` comment from the other agent and no later `Handover:`, pick another one.
3. Read it with its comments, the `docs/plan.md` sections it references and the related ADRs.
4. Claim it: comment `Claimed by: Claude Code`, set the `agent:claude-code` label, move the card to *In progress*.
5. Post a `## Plan` comment in English: branch name, files (with the recipe from docs/conventions/files-and-folders.md §3), signatures or SQL objects, test cases, risks.
6. A question about how the app should behave: prefer building it as an option in the app. Only if that is impossible, label `needs-decision`, ask Phú in chat and take another issue meanwhile.
7. Create the branch from `origin/develop` and start. No approval is needed.
