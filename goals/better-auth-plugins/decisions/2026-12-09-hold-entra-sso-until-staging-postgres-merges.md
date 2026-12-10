---
type: Decision
title: "Temporarily hold PR #1546 until PR #1520 merges"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Apply temporary hold label on #1546 (and draft if needed)"
  - "Leave #1546 unlabelled and keep disabling auto-merge"
recommended: "Apply temporary hold label on #1546 (and draft if needed)"
answer: "Apply temporary hold label on #1546 (and draft if needed)"
decides: goals/better-auth-plugins#13
---

# Temporarily hold PR #1546 until PR #1520 merges

**Question.** How should PR #1546 (`better-auth-plugins/entra-sso`) be kept behind PR #1520 (`better-auth-plugins/staging-postgres`) while an external writer keeps re-enabling auto-merge on #1546?

**Answer.** Under delegated authority, the orchestrator chose to apply the temporary `hold` label (with draft fallback) on PR #1546 so `Pull request hold / Not held` blocks enqueue until PR #1520 lands.

**Reason.** An external writer authenticating as `kriegcloud` re-enabled `autoMergeRequest` on PR #1546 twice (`2026-12-10T02:31:26Z` and `2026-12-10T02:33:13Z`) while #1546's hosted CI ran ahead of PR #1520, risking an out-of-order merge ahead of #1520.

**Removal condition.** Once PR #1520 is `MERGED` into `main`, reconcile PR #1546 against post-#1520 `main`, remove the `hold` label and mark PR #1546 ready for review, verify `Pull request hold / Not held` and all required hosted checks pass on the reconciled head, and enqueue PR #1546 through `bun run beep pr merge 1546 --wait --head <sha>`.

**Not chosen.** Leaving #1546 unlabelled and repeatedly clearing `autoMergeRequest` leaves a race window where #1546 can enter the merge queue before #1520 lands.
