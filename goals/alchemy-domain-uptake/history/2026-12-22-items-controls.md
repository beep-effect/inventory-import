---
type: History
title: Which Items tests caught each change to EditItem
description: Eight edits to the command, an omitted validator and the second confirmation of the same import.
---

# Which Items tests caught each change to EditItem

On December 22 I used a temporary copy of main at `54686c0454` on dankserver.
The [editor](../../../packages/catalog/web/test/Items/ItemEditor.test.ts) and
[Items arrival](https://github.com/beep-effect/inventory-import/blob/0c3df6cb64a1e18c8bc4b9afba1f645697cc238a/packages/catalog/web/test/Items/ItemsArrival.test.ts) suites passed 22 tests.
Seven catalog domain suites passed 68 tests before the mutations.

For tests-28 I applied each [recorded mutation](../../../packages/catalog/domain/mutants/mutants.json)
to [EditItem](../../../packages/catalog/domain/src/Item/commands/EditItem.command.ts) in isolation.
I ran the [stories](../../../packages/catalog/domain/test/Item.story.test.ts),
[edit properties](../../../packages/catalog/domain/test/EditItem.property.test.ts) and
[query tests](../../../packages/catalog/domain/test/ItemQueries.api.test.ts) on each change.
I also ran the editor on the version change. I restored the file after each run.

| Mutation | A test that failed |
| --- | --- |
| `item-edit-version` | The editor's independent stale press succeeded while the table read was held. This was the only failure among 14 editor tests. The stale-version story failed too. |
| `item-edit-no-op` | The identical retry in the query property recorded a change. |
| `item-edit-unwritable` | The story about a legacy item with two preferred vendors lost the intact record. |
| `item-edit-itemedited-fields` | The edit story expected the new fields. |
| `item-edit-itemedited-aisle` | The Items page read at the edit receipt expected the new aisle. |
| `item-edit-itemedited-by` | The edit story checked who made the change. |
| `item-edit-itemedited-audit` | The edit story checked the audit recorded with the change. |
| `item-edit-keeps-predecessor` | The version story expected a fresh version. |

## Handler and refresh controls on the branch

For host-24 the [handler test](../../../packages/catalog/domain/test/CatalogHandlers.api.test.ts)
now builds every real handler and omits only the ImportStatus validator. With its expected
type error exposed, the type check failed with TS2684. Restoring the validator made the
expected runtime failure disappear and the test failed. With the intended omission the
two handler tests and the [ports test](../../../packages/catalog/domain/test/Ports.test.ts)
passed, as did the package type check.

For web-32 the Items page follows a second confirmation after a completed take-back.
Ignoring subsequent follows of that import broke just the new test. All nine tests passed
without the mutation. The registry covers the tab doing the work. A second tab remains
unverified. These tests were not seen on screen.
