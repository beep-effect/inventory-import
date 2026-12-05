/**
 * One event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { absentAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import * as ImportState from "../Import.state.ts"
import { Columns } from "../values/Columns.value.ts"

/**
 * A column was matched to a field: every field's column after it
 *
 * **Details**
 *
 * Which column fills each field now, every field a match moved included, the number of the match, and who made it:
 * the mapping, and since which match each field reads its column, can be rebuilt from the import's events alone.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ColumnMatched",
  {
    change: Change,
    matching: S.Int,
    columns: Columns,
    by: S.String,
    byName: S.String.pipe(
      absentAsNone({ description: "The matcher’s display name at the press" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  $I.named("ColumnMatched", { description: "A column was matched to a field: every field's column after it" })
) {
  static readonly is = S.is(this)
}

/**
 * Gives an open import the match's columns, matching number and change number; any other state is left as it was.
 *
 * **Example** (Match a column)
 *
 * ```ts
 * import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const before = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 * const match = ColumnMatched.Event.make({ change: 1, matching: 1, columns: "sku=B", by: "member-1" })
 * const after = ColumnMatched.evolve(before, match)
 *
 * if (ImportState.guards.Open(after)) {
 *   after.columns // => "sku=B"
 *   after.matching // => 1
 *   after.changes // => 1
 * }
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record a new column matching)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({change: 3, matching: 1, columns: '{"sku":0}', by: "ana"})
   * const after = evolve(event)(before)
   *
   * ImportState.guards.Open(after) && after.matching // => 1
   * ImportState.guards.Open(after) && after.changes // => 3
   * ```
   */
  (e: Event): (s: ImportState.State) => ImportState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record a new column matching)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({change: 3, matching: 1, columns: '{"sku":0}', by: "ana"})
   * const after = evolve(before, event)
   *
   * ImportState.guards.Open(after) && after.matching // => 1
   * ImportState.guards.Open(after) && after.changes // => 3
   * ```
   */
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (s: ImportState.State, e: Event): ImportState.State =>
  ImportState.guards.Open(s)
    ? ImportState.Open.make(Struct.assign(s, { changes: e.change, matching: e.matching, columns: e.columns }))
    : s
)
