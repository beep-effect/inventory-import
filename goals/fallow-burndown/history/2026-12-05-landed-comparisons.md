---
type: History
title: Review and CLI coverage comparisons
description: Compare complexity and duplication on the same behavior tests across the review and documentation parser changes.
---

# Review and CLI coverage comparisons

Three hosted comparisons ran the same tests on both sides. The complexity scores below use Fallow
with the Istanbul coverage map from that revision. Each comparison names its commits so later
changes to the same functions can be measured separately.

| Change and revisions | Tests on each side | Result |
| --- | ---: | --- |
| Review import and history controls, `29d0a4dd8` to `c73dda325` | 369 | `RegionBody` went from 22 to 4 cyclomatic, 44 to 27 cognitive, and 22.0 to 4.0 measured CRAP. Coverage was 100% on both sides. Its cognitive score remains above 10. |
| JSDoc tags, `814b6fc53` to `5d440173d` | 38 | The 53-token duplicate between the two tag readers disappeared. The previous `tagsOf` measured 9 cyclomatic and 13 cognitive. The unified `blockTags` measured 8 and 8, with 8.0 CRAP at 94.44% coverage. The subsequent merge with the immutable parser changed the implementation again. |
| Saved review decisions, `9d0349078` to `a7d1198da` | 124 | Both duplicate groups within `DecisionFlags.value.ts` disappeared. The paired scan counted 64 and 72 tokens. Both replacement field constructors measured 1 cyclomatic, 0 cognitive and 1.0 CRAP at 100% coverage. |

The review extraction also measured the new import confirmation, undo and redo, panels, search,
import wait and action availability helpers. All six had 100% coverage, at most 6 cyclomatic and
at most 7 cognitive. [Review before](https://github.com/beep-effect/inventory-import/actions/runs/47520004420/artifacts/15932902213) · [Review after](https://github.com/beep-effect/inventory-import/actions/runs/47520004420/artifacts/15933201522)

The documentation comparison exercises nested and fenced tags, retained Markdown and the offsets used
by the source repair. [Tags before](https://github.com/beep-effect/inventory-import/actions/runs/47520192137/artifacts/15933491262) · [Tags after](https://github.com/beep-effect/inventory-import/actions/runs/47520192137/artifacts/15933116401)

The saved-decision comparison exercises constructor defaults, sparse decoding and encoding, and
explicit false, empty and populated values. [Decisions before](https://github.com/beep-effect/inventory-import/actions/runs/47520396967/artifacts/15933241862) · [Decisions after](https://github.com/beep-effect/inventory-import/actions/runs/47520396967/artifacts/15933551252)

The next review change gives the page mode one place to supply its import progress and closing
label. The tabs, work list and search keep their existing filter changes together. The same
review suite measures the remaining complexity of `RegionBody` after those changes.

The matched review suite passed 378 tests in 28 files on both `742e49ecc` and `4f7c98aaa`. The page-mode
and filter-action helpers each measured 1 cyclomatic, 0 cognitive and 1.0 CRAP with 100% coverage.
`RegionBody` measured 4 cyclomatic, 27 cognitive and 4.0 CRAP with 100% coverage on both revisions.
Moving the filter actions and mode settings did not lower its cognitive score. It remains in the burndown.
[Base report](https://github.com/beep-effect/inventory-import/actions/runs/47521769979/artifacts/15935546573) · [Changed report](https://github.com/beep-effect/inventory-import/actions/runs/47521769979/artifacts/15935029662)

Fallow's per-line breakdown on `e6b44f08a` attributes 24 of the 27 cognitive points in
`RegionBody` to React hook density. Three conditional expressions account for one point each.
The expressions select the keyboard binding for read-only mode, the import action, and the phone
or table frame. The score includes the component's subscriptions to region, grid and table state.
[Per-line complexity report](https://github.com/beep-effect/inventory-import/actions/runs/47528307260/artifacts/15936971140).
