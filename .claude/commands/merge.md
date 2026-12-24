---
description: Merge a pull request after checking every merge rule (ADR-0019)
argument-hint: <pr-number>
---

Merge your own PR `$ARGUMENTS` only if **every** rule below passes. If one fails, say which one and stop. This list mirrors docs/conventions/pull-requests.md §6 exactly; if they ever differ, §6 wins and this file must be fixed.

1. Read the PR: `gh pr view $ARGUMENTS --json title,state,isDraft,mergeable,baseRefName,headRefName,labels,closingIssuesReferences --comments` and `gh pr checks $ARGUMENTS`.
2. Classify it. It is a **back-merge** if the head is `main` or `chore/back-merge-*` and the base is `develop` or `release/*`. Check this first, because back-merge branches would otherwise look like short-lived branches.
3. Check the rules of §6:
   - [ ] Open, not draft, `mergeable` is `MERGEABLE`.
   - [ ] CI is green: the required checks `check`, `db` and `pr-title` pass (`gh pr checks $ARGUMENTS`).
   - [ ] The checks in §5 are done and noted in the PR.
   - [ ] Every comment from the other agent or Phú has an answer.
   - [ ] All conversations are resolved. Check with GraphQL. Every `isResolved` must be `true` (an empty list is fine):
     `gh api graphql -f query='query{repository(owner:"vinhphu2209",name:"expense-app"){pullRequest(number:$ARGUMENTS){reviewThreads(first:100){nodes{isResolved}}}}}' --jq '[.data.repository.pullRequest.reviewThreads.nodes[].isResolved] | all'`
   - [ ] No label `blocked`, `do-not-merge` or `needs-decision`.
   - [ ] `db:migration` into `develop`: no open `release/*` branch (`git ls-remote --heads origin "release/*"`).
   - [ ] Base `main`: Phú has posted his UAT acceptance on the PR.
4. Merge with the method from docs/conventions/branching.md §5:
   - **Back-merge**, or `release/*` / `hotfix/*` into `main` → **merge commit**: `gh pr merge $ARGUMENTS --merge`
   - Any other short-lived branch into `develop`, `release/*` or `hotfix/*` → **squash**. Write the body to a temp file (`Closes #<n>` lines, a blank line, then every `Co-Authored-By` / `Assisted-by` trailer from the branch commits), then run:
     `gh pr merge $ARGUMENTS --squash --subject "<PR title> (#$ARGUMENTS)" --body-file <tmp-body.txt>`
5. Afterwards: `git fetch --prune`, switch to `develop`, `git pull --ff-only`, delete the local branch. Check that the linked issue closed and its card is in *Done*.
6. Tell Phú in Vietnamese in 1–3 lines what was merged. Call out any change to rules or definition files.
