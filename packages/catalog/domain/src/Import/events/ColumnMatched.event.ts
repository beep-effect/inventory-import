/**
 * One event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { absentAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import * as ImportState from "../Import.state.ts"
import { Columns } from "../values/Columns.value.ts"

/**
 * Which column fills each field now, every field a match moved included, the number of the match, and who made it:
 * the mapping, and since which match each field reads its column, can be rebuilt from the import's events alone.
 *
 * @category models
 * @since 0.0.0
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
) {}

/**
 * Gives an open import the match's columns, matching number and change number; any other state is left as it was.
 *
 * **Example** (Match a column)
 *
 * ```ts
 * import * as ColumnMatched from "./ColumnMatched.event.ts"
 * import * as ImportState from "../Import.state.ts"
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
 * @since 0.0.0
 */
export const evolve: {
  (e: Event): (s: ImportState.State) => ImportState.State
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (s: ImportState.State, e: Event): ImportState.State =>
  ImportState.guards.Open(s)
    ? ImportState.Open.make({ ...s, changes: e.change, matching: e.matching, columns: e.columns })
    : s
)
