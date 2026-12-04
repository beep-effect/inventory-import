---
type: Plan
title: "doc-standard, plan"
description: The steps of the doc-standard goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
Status is `todo`, `doing`, `done` or `dropped`. Nothing is built yet.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The thirteen categories placed by hand on catalog-domain; the three weak tests rewritten | nothing | done [step 1](history/2026-12-03-step-1-categories.md) |
| 2 | `docs/standards/documentation.md`, the changed lines of `docs/building.md` and `engineering.md`, the skill | 1 | done [step 2](history/2026-12-03-step-2-standard.md) |
| 3 | The model's schema, and a probe that ts-morph reads this project | nothing | done |
| 4 | The extractor's service contract and `bun run beep docs model`: sections, examples, links | 3 | done |
| 5 | The model's additions: module record, overload records, the merged twin, kind and form, annotation fields | 4 | done |
| 6 | Laws on the block: present on every export, layout, allowed tags, link targets, overload blocks | 5 | done |
| 7 | Laws on the category and the annotation lead, with their two fixers | 5 | done |
| 8 | Laws on comments: provenance, paths, the decision pointer with `governs`, the hazard form | nothing | done |
| 8b | Decision file names unique across the repository: ten files renamed with their links repaired, and the freeze recognises a pure rename | 8 | done |
| 9 | The example runner in the test tier, and the rule for a fence that needs a service | 4 | done |
| 10 | The fixer that removes the refused tags; catalog-domain taken to zero in every ledger | 6, 7, 8, 9 | done [step 10](history/2026-12-03-step-10-catalog-domain.md) |

## Blockers

None. Step 9's question is answered: [a fence that needs a service is type-checked only](../../explorations/documentation/decisions/2026-12-03-a-fence-that-needs-a-service-is-type-checked-only.md).
Step 3's probe stops the goal if ts-morph cannot read the project.
