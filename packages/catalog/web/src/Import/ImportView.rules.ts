/**
 * An import's view with some of its parts replaced. The rule this file protects: the copy is of the same class and is
 * not decoded again, since a view can hold thousands of stored items.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"

/**
 * A view with some of its parts replaced: a copy of the same class, not decoded again. The view was decoded when it
 * arrived and the parts come typed from another answer; a view can hold thousands of stored items.
 *
 * @category combinators
 */
export const viewWith: {
  /**
   * Data-last. Preserving the view class when its filename changes.
   *
   * **Example** (Preserving the view class when its filename changes)
   *
   * ```ts
   * import * as S from "effect/Schema"
   * import { viewWith } from "@inventory/catalog-web/Import/ImportView.rules"
   * import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const importId = ImportId.make("00000000-0000-4000-8000-000000000001")
   * const held = ImportView.make({
   *     id: importId,
   *     fileName: "items.csv",
   *     status: "Open",
   *     decisions: {},
   *     suggestions: [],
   *     choices: [],
   *     startedBy: "Dana Whitfield",
   *     createdAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
   *     rowCount: 0,
   *     storedItems: [],
   *     mapping: [],
   *     unusedColumns: [],
   *     createdRows: [],
   *     createdIds: [],
   *     progress: { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 0, fixedRows: 0, fixedCells: 0, rows: 0 },
   *     result: O.none(),
   *     takeBack: { confirms: [], removable: 0, restorable: 0, changed: [], changedCount: 0, kept: [], keptCount: 0 },
   *     history: [],
   *     takenBack: [],
   *     revision: 1
   * })
   *
   * const next = viewWith({ fileName: "new.csv" })(held)
   * S.is(ImportView)(next) // => true
   * held.fileName // => "items.csv"
   * ```
   */
  (parts: Partial<ImportView>): (held: ImportView) => ImportView
  /**
   * Data-first. Replacing the revision on an import view.
   *
   * **Example** (Replacing the revision on an import view)
   *
   * ```ts
   * import { viewWith } from "@inventory/catalog-web/Import/ImportView.rules"
   * import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const importId = ImportId.make("00000000-0000-4000-8000-000000000001")
   * const held = ImportView.make({
   *     id: importId,
   *     fileName: "items.csv",
   *     status: "Open",
   *     decisions: {},
   *     suggestions: [],
   *     choices: [],
   *     startedBy: "Dana Whitfield",
   *     createdAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
   *     rowCount: 0,
   *     storedItems: [],
   *     mapping: [],
   *     unusedColumns: [],
   *     createdRows: [],
   *     createdIds: [],
   *     progress: { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 0, fixedRows: 0, fixedCells: 0, rows: 0 },
   *     result: O.none(),
   *     takeBack: { confirms: [], removable: 0, restorable: 0, changed: [], changedCount: 0, kept: [], keptCount: 0 },
   *     history: [],
   *     takenBack: [],
   *     revision: 1
   * })
   *
   * viewWith(held, { revision: 2 }).revision // => 2
   * ```
   */
  (held: ImportView, parts: Partial<ImportView>): ImportView
} = dual(2, (held: ImportView, parts: Partial<ImportView>): ImportView => {
  const copy: ImportView = Object.create(Object.getPrototypeOf(held))
  return Object.assign(copy, held, parts)
})
