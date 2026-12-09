/**
 * One event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import * as ImportState from "../Import.state.ts"
import { Columns } from "../values/Columns.value.ts"
import { ConfirmPlanHistory } from "../values/ConfirmPlanHistory.value.ts"
import { StagedFileName } from "../values/StagedFileName.value.ts"

/**
 * A file was staged for review
 *
 * **Details**
 *
 * A file was staged for review, with its name, row count and columns matched by heading.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ImportStaged",
  {
    organizationId: S.String,
    fileName: StagedFileName.annotateKey({ description: "The file's name when it was staged" }),
    rows: S.Natural,
    columns: Columns,
    by: S.String
  },
  $I.named("ImportStaged", { description: "A file was staged for review" })
) {
  static readonly is = S.is(this)
}

/**
 * Makes an open import of the staged file, its organization, rows and columns, with every count at zero.
 *
 * **Gotchas**
 *
 * It does not read the state before: `StageImport` refuses an import that was staged already, so only an unstaged
 * one reaches it.
 *
 * **Example** (Stage a file)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
 *
 * const staged = ImportStaged.Event.make({ organizationId: "org-1", fileName: "items.csv", rows: 120, columns: "sku=A", by: "member-1" })
 * const after = ImportStaged.evolve(ImportState.Unstaged.make({}), staged)
 *
 * if (ImportState.guards.Open(after)) {
 *   after.rows // => 120
 *   after.changes // => 0
 *   after.inForce // => 0
 * }
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Open a staged file)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ImportStaged.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Unstaged.make({})
   * const event = Event.make({organizationId: "org-1", fileName: "items.csv", rows: 2, columns: "{}", by: "ana"})
   * const after = evolve(event)(before)
   *
   * after.status // => "Open"
   * ImportState.guards.Open(after) && after.rows // => 2
   * ```
   */
  (e: Event): (s: ImportState.State) => ImportState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Open a staged file)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ImportStaged.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Unstaged.make({})
   * const event = Event.make({organizationId: "org-1", fileName: "items.csv", rows: 2, columns: "{}", by: "ana"})
   * const after = evolve(before, event)
   *
   * after.status // => "Open"
   * ImportState.guards.Open(after) && after.rows // => 2
   * ```
   */
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (_: ImportState.State, e: Event): ImportState.State => {
  const history = ConfirmPlanHistory.make({ accepted: "", fenced: "" })
  return ImportState.Open.make({
    organizationId: e.organizationId,
    rows: e.rows,
    columns: e.columns,
    confirmedPlan: O.none(),
    planHistory: history
  })
})
