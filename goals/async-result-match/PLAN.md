---
type: Plan
title: AsyncResult.match migration plan
description: The trait lands first, then an audit of every guard site, the migration by package and the check.
---

# AsyncResult.match migration plan

The [goal](SPEC.md) defines acceptance. The base for the audit is `origin/main` at `182f7353f`: 70 guard calls in 30
owned non-test files.

| # | Step | Status |
| --- | --- | --- |
| 1 | Save the trait, register it in TR-3 and the Effect-first skill, and record Benjamin's approval. | done |
| 2 | Audit every guard site in owned non-test source and classify it as a chain or a single-state check. | done |
| 3 | Migrate the chains in `packages/access/web`. | done |
| 4 | Migrate the chains in `packages/catalog/web`, `packages/client` and `apps/inventory`. | done |
| 5 | Check the changed files against the trait, push, read hosted CI and look at the touched screens. | done [closeout](history/2026-12-09-closeout.md) |
| 6 | Merge through the gate and close the goal. | done |

## Closing note

PR #1529 merged into `main` at `224a2acc83` after hosted CI passed all 37 checks on `95e836bb44` (run `48436607225`).
The `match-async-results` trait is in `.agents/traits/match-async-results.md`, registered in `docs/standards/traits.md`
(TR-3) and `.agents/skills/effect-first-development/SKILL.md`, with Benjamin's approval recorded in
`explorations/traits/decisions/2026-12-09-match-async-results-approved.md`.

Guard calls (`AsyncResult.isInitial` / `isFailure` / `isSuccess`) in owned non-test source fell from 70 in 30 files to
38 in 25 files across 17 migrated chains in 11 files, matching [AUDIT.md](AUDIT.md) on re-run at `224a2acc83`. Five
repeated Initial/Failure form matches in `Authenticator.component.tsx` and `RecoveryHistory.component.tsx` now share
`matchAttempt` (`packages/access/web/src/Session/Attempt.rules.ts`) after Fallow flagged the repetition. The touched
screens were not seen on screen; the preview was removed when #1529 merged through the queue.
