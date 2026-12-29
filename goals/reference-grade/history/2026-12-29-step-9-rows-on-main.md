---
type: History
title: "Step 9 rows 6 to 11 and 13, read again after the Alchemy adoption"
description: "Which test on main holds each of the seven rows now that alchemy-domain-uptake is done, and the twelve-replacement test that was removed on the way."
---

# Step 9 rows 6 to 11 and 13, read again after the Alchemy adoption

[alchemy-domain-uptake](../../alchemy-domain-uptake/PLAN.md) owned these seven rows of
[step 9](../PLAN.md#step-9-known-wrong-or-missing). It finished on December 29
([moves 3 to 5 and 8 to 10](../../alchemy-domain-uptake/history/2026-12-29-the-finished-moves-proved.md),
[move 6](../../alchemy-domain-uptake/history/2026-12-29-move-6-proved.md)). This page fills SLOT 2 of the
[December 24 page](2026-12-24-step-15-review-inputs.md#slots-to-fill-before-the-review-starts).

I read the tests at `681825b0c2` and ran the ones named here, nine cases in all. They passed.

## Row 6: the twelve-replacement test is gone

The [December 20 page](2026-12-20-step-9-restore-depth.md) proved the repair with twelve replacements of one item, in
D1 and in memory. Commit `89c389c33e` removed that test on December 26, together with the D1 take-back it exercised.
`TakeBack.slow.test.ts` now holds one case, about a failed press on Activity.

The rule itself is held elsewhere:

- [The take-back saga](../../../packages/catalog/domain/src/Item/TakeBackItems.saga.ts) walks every item the import
  wrote, in pieces of 64. By reading, it has no limit of ten.
- [TakeBackItems.test.ts](../../../packages/catalog/domain/test/TakeBackItems.test.ts) has "one take-back puts back an
  item two confirms of the import replaced, the latest replace first". Commit `06d5dc95ac` added it on December 26.
- [StoredValuesSaid.test.ts](../../../packages/catalog/domain/test/StoredValuesSaid.test.ts) still has "holds both rows
  when two replacements target the same stored SKU", the second half of the finding.

**No test on `main` replaces one item more than twice before taking it back.** The original finding was a failure past
ten. That the saga has no such limit rests on reading its code.

## Rows 7 to 11 and 13

Each is held by a test in [DraftModel.test.ts](../../../packages/catalog/web/test/Draft/DraftModel.test.ts), under the title it had on December 20.

| Row | Test |
| --- | --- |
| 7 | "settles a waiting row after a colleague's %s without blaming another decision or blocking Import", for a rematch and for a put-back |
| 8 | "Save again keeps a row included when a colleague put it back after the leave-out reply was lost" |
| 9 | "a fresh untick and retick survive a colleague's rematch while the first accept is awaiting its reply" |
| 10 | "a refused choice in this tab leaves the closed tab's alternative available on the Review screen" |
| 11 | "a save first delivered after a reload is held when the new page already changed the same row" |
| 13 | "a save refused before the reopened read arrives stays in storage and can be chosen on Review" |

## What was not checked

The [two-reviewer check in a browser](2026-12-20-step-9-two-reviewers.md) was not repeated. Since then the handling of a
refused save changed, and "Save again" is offered only where it can save (`8ad2a07898` to `d90b454110`, December 24
to 28). The buttons that page describes for row 10 may differ now. The walk at the pinned commit is the place to look.
