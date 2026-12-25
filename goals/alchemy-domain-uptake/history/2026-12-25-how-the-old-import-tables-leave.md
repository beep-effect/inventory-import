---
type: History
title: How the old import tables leave
description: The settled steps that close host-16 and tests-15, their order, and which decision each one builds.
---

# How the old import tables leave

An import is written twice today: by the catalog's model, and by `ImportStore` into the older D1 tables. These steps
leave the model as the only writer, then drop the old tables. They were settled on 2026-12-25 by reading the code at
`045e1708`. Nothing was run, so each step checks its claims in the code before it builds on them.

| Step | What it does |
| --- | --- |
| 1 | Drops the list names `Sets` and `Clears` and the second reader of an import's changes. 1b, with it, removes `ItemStore`. |
| 2 | Orders what the screens read by the import's own `change` number, so an older answer never replaces a newer one. |
| 3 | The download of rows not imported reads the model's rows, and is refused until the import is fully written. |
| 4 | The Result step reads from the model which items can still be taken back and what became of the others. |
| 5 | The Result step reads the created rows and the fixed counts from the model, and the times of press and finish from the import's Activity lines. |
| 6 | The list of past imports and the changed values come from the model. |
| 7 | Retires imports the model has no record of ([decision](../../../decisions/2026-12-25-imports-the-model-has-no-record-of-are-retired.md)). |
| 8a | Before 8: reads each stored item's values and version in one statement, and refuses a file naming a SKU that another import is still writing. |
| 8 | Confirm and Take back answer from the model, and the second write to D1 stops. Builds [finished late](../../../decisions/2026-12-25-finished-late-means-over-a-minute-after-the-press.md) and [the take-back's message](../../../decisions/2026-12-25-a-take-back-says-it-started-then-gives-its-numbers.md). |
| 9 | Deletes `commit`, `takeBack` and what only they need. This closes tests-15. |
| 10 | The last migration drops the old tables and `importDraft.revision`. Before it, the counts of past take-backs on which D1 and the model disagree are copied. This closes host-16. |

**Order.** 1 with 1b, 2 and 6 can be built side by side. Then 3 (after 2), 4 (after 1), 5 (after 4) and 8a. Then 7, 8, 9
and 10, one after the other.

**On 2026-12-25** two pull requests were open and not merged:
[#2430](https://github.com/beep-effect/inventory-import/pull/2430) for steps 1 and 1b, and
[#2431](https://github.com/beep-effect/inventory-import/pull/2431) for step 2. The other steps had no pull request.
