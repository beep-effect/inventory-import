---
type: Decision
title: "Junie is dropped from standing-authority step 2; close once Codex passes"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
decides: goals/standing-authority#2
options:
  - "Drop Junie from Step 2 and close standing-authority once Codex passes"
  - "Keep waiting for Junie's JetBrains AI credits to reset"
  - "Close Step 2 now on the harnesses already proven (OpenCode, Claude Code, Antigravity)"
recommended: "Drop Junie from Step 2 and close standing-authority once Codex passes"
answer: "Drop Junie from Step 2 and close standing-authority once Codex passes"
supersedes:
  - "explorations/agent-autonomy/decisions/2026-12-06-the-remaining-harness-retests-run-when-able#Junie in T3"
---

# Junie is dropped from standing-authority step 2; close once Codex passes

## Question

`goals/standing-authority` sits at 4 of 5 steps done, with only [Step 2](../../../goals/standing-authority/PLAN.md) remaining `doing`. OpenCode, Claude Code, and Antigravity have passed runtime proof, Muse was dropped ([decision](./2026-12-05-muse-is-dropped-for-claude-opus.md)), and Kimi is unconfigured ([decision](./2026-12-05-kimi-is-unconfigured-for-this-repository.md)). Under [the remaining harness retests decision](./2026-12-06-the-remaining-harness-retests-run-when-able.md), only Codex in T3 (whose quota is back so agents can run its dry-run retest now) and Junie in T3 (still blocked on JetBrains AI credit reset) remain. How should Junie be handled for Step 2?

## Answer

Drop Junie from Step 2 and close standing-authority once Codex passes. Benjamin chose; the agent recommended the same. Junie is marked out of scope as a publishing harness for this goal, agents run Codex's dry-run retest now, and `goals/standing-authority` closes once Codex passes.

## Rationale

Codex is actively used across T3 lanes and its quota has returned, so proving Codex's allowlist and pre-push/hook behavior closes the real harness risk without letting inactive JetBrains credits hold an otherwise complete goal open.

- **Rejected — Keep waiting for Junie's JetBrains AI credits to reset:** Leaves `standing-authority` stalled on an external billing reset for an unused publishing harness.
- **Rejected — Close Step 2 now without Codex:** Skips proving Codex's push guardrails in T3 even though Codex quota is available now.

## How to reverse

Record a new decision re-admitting Junie into publishing harnesses and running the Step 2 dry-run protocol once JetBrains AI credits are available.
