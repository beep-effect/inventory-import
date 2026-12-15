---
type: Decision
title: "Wait for organic single-file PRs through ~2026-12-22, falling back to unmerged draft PRs at step 6"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection#4
options:
  - "Wait for organic PRs through ~2026-12-22; if either still hasn't occurred by Step 6, open a throwaway draft PR (closed unmerged) to record a real hosted pull_request run — avoids synthetic CI noise today while preserving live hosted proof before marking either goal done."
  - "Open two throwaway draft PRs today (closed unmerged) to observe real hosted CI runs — closes check-selection Step 4 and check-relevance Box 5 immediately at the cost of two small hosted PR runs."
  - "Accept the 200-PR replays and hosted unit/plan tests as sufficient proof (amending both SPEC boxes via a new decision) — closes Step 4 and Box 5 immediately with zero extra CI runs, following the 2026-12-10 ci-plan precedent."
recommended: "Wait for organic PRs through ~2026-12-22; if either still hasn't occurred by Step 6, open a throwaway draft PR (closed unmerged) to record a real hosted pull_request run — avoids synthetic CI noise today while preserving live hosted proof before marking either goal done."
answer: "Wait for organic PRs through ~2026-12-22; if either still hasn't occurred by Step 6, open a throwaway draft PR (closed unmerged) to record a real hosted pull_request run — avoids synthetic CI noise today while preserving live hosted proof before marking either goal done."
---

# Wait for organic single-file PRs through ~2026-12-22, falling back to unmerged draft PRs at step 6

## Question

Two single-file acceptance boxes remain open solely because no organic pull request has touched those exact files since
their rules landed on `2026-12-15`: [goals/check-selection/SPEC.md](../../../goals/check-selection/SPEC.md) Box 10 (keeping
Step 4 `doing` until a single workspace `package.json`-only PR run is read) and
[goals/check-relevance/SPEC.md](../../../goals/check-relevance/SPEC.md) Box 5 (a `.oxlintrc.json`-only PR run). Both rules
already passed 200-PR `check replay` (`0` unresolved skipped reds) and hosted dry-run/unit tests. On `2026-12-10` for
`ci-plan`, Benjamin accepted hosted tests and recorded runs instead of running a synthetic local preflight. How should we
settle these two boxes?

## Answer

Benjamin chose to wait for organic pull requests through `~2026-12-22`, and if either still has not occurred by Step 6,
open a throwaway draft pull request (closed unmerged) to record a real hosted `pull_request` run; the agent recommended
the same (`dialog`, 2026-12-15).

- Keep [check-selection](../../../goals/check-selection/PLAN.md) Step 4 in `doing` (Box 10 unticked) and
  [check-relevance](../../../goals/check-relevance/SPEC.md) Box 5 unticked during the post-Dec-15 week without emitting
  synthetic runs into the measurement window.
- At Step 6 (`~2026-12-22`), cite any organic single workspace `package.json` or `.oxlintrc.json` PR that merged in the
  interim, or run a draft PR closed unmerged for whichever box still lacks a live `pull_request` run.

## Rationale

Waiting through the active week gives natural PRs a chance to verify both rules with zero synthetic compute while keeping
the literal hosted `pull_request` observation required by both acceptance boxes before `bun run beep goals done`.

- **Rejected — Open two throwaway draft PRs today:** Adds synthetic runs into the Dec 15–22 measurement window to close
  boxes that still wait on Step 6 for goal completion anyway.
- **Rejected — Accept 200-PR replays and unit tests alone:** Would skip the literal live-PR run verification specified in
  both `SPEC.md` acceptance criteria.

## How to reverse

Record a new answered decision either running the draft PRs earlier or amending the two `SPEC.md` acceptance criteria to
accept replay plus unit tests.
