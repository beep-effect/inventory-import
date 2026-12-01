---
type: History
title: "Part 28, the catalog contract's answers, on 2026-12-01"
description: The five pull requests that built part 28, one an answer, and what each showed failing on main and on screen.
from: goals/quality-shortlist-build
---

# Part 28 on 2026-12-01

Part 28 is five of Benjamin's answers in `@inventory/catalog-contract`, one pull request each, all merged through the
gate. A status in [PLAN.md](../PLAN.md) holds one link, so the five are listed here.

| Answer | Pull request | The check, and what was seen |
| --- | --- | --- |
| 10, counts are natural numbers that add up ([decision](../../../decisions/2026-12-01-import-counts-are-natural-numbers-that-add-up.md)) | [#629](https://github.com/kriegcloud/inventory-import/pull/629), merged as `3469ccef` | `CountsAddUp.test.ts`: 15 of 17 fail on `main`. No screen: the stores never wrote such counts |
| 11, an item's name, tags and preferred vendor on writes ([decision](../../../decisions/2026-12-01-item-name-preferred-vendor-and-tags-enforced-on-writes.md)) | [#630](https://github.com/kriegcloud/inventory-import/pull/630), merged as `d2c8ec65` | `ItemFieldsOnWrites.test.ts`: 6 fail on `main`. On screen: "  Bolt " typed as UUQ-5318's name reads "Bolt"; tags `["Fragile","Fragile",""]` read "fragile" on Items, seen on a row edited by hand |
| 12, `AiUnavailable`'s description says a bad answer may be retried | [#620](https://github.com/kriegcloud/inventory-import/pull/620), merged as `14f6c949` | `AiUnavailable.test.ts` (new) and the OpenAPI document's description in `Security.test.ts`. No screen |
| 19, a column offers only what its type allows, each column once | [#622](https://github.com/kriegcloud/inventory-import/pull/622), merged as `ba65410d` | `ColumnCatalog.test.ts` (new). No screen |
| 17, the API document's catalog findings | [#621](https://github.com/kriegcloud/inventory-import/pull/621), merged as `45b98875` | The per-key OpenAPI document tests, now run as effects (they had passed without running). No screen |
