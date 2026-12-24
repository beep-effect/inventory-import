/**
 * How one field is filled, by how that was settled: by a heading, by a person, or not at all; its three cases are made
 * with `ColumnMatch.cases.<case>.make`. The one thing not to break: `matchedColumn` answers the column whatever
 * settled it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"
import { ColumnPick } from "./ColumnPick.value.ts"
import { MatchHow } from "./MatchHow.value.ts"

class MatchedByHeading extends S.Opaque<MatchedByHeading, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("Heading"), field: Field, column: ColumnPick }).pipe(
    $I.annotate("MatchedByHeading", {
      description: "The field is filled by the column whose heading names it"
    })
  )
) {}

class MatchedByPerson extends S.Opaque<MatchedByPerson, { readonly brand: unique symbol }>()(
  S.Struct({
    how: S.tag("Person"),
    field: Field,
    column: ColumnPick.pipe(nullAsNone({ description: "The column the person chose; null for none, on purpose" }))
  }).pipe(
    $I.annotate("MatchedByPerson", {
      description: "A person chose the field's column, or chose that no column fills it"
    })
  )
) {}

class NotMatched extends S.Opaque<NotMatched, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("None"), field: Field }).pipe(
    $I.annotate("NotMatched", {
      description: "No heading names the field, and nobody has chosen a column for it"
    })
  )
) {}

/**
 * How one field is filled: from which file column, and how that was settled
 *
 * **Details**
 *
 * How one field is filled, by how that was settled: by a heading (with its column), by a person (with the column
 * they chose, or none on purpose), or not at all. `matchedColumn` answers the column whatever settled it.
 *
 * How one field is filled.
 *
 * @see {@link ColumnMatch.Encoded} for input fields such as `how` and `field`
 * @category models
 */
export const ColumnMatch = MatchHow.mapMembers(() => Tuple.make(MatchedByHeading, MatchedByPerson, NotMatched)).pipe(
  $I.annotate("ColumnMatch", {
    description: "How one field is filled: from which file column, and how that was settled"
  }),
  S.toTaggedUnion("how"),
  withStatics((Cases) => {
    type Cases = typeof Cases.Type
    return {
      matchedColumn: (match: Cases): O.Option<ColumnPick> =>
        Cases.match(match, {
          Heading: (byHeading) => O.some(byHeading.column),
          Person: (byPerson) => byPerson.column,
          None: () => O.none()
        })
    }
  })
)
export type ColumnMatch = typeof ColumnMatch.Type
export declare namespace ColumnMatch {
  /**
   * `ColumnMatch` on the wire.
   *
   * @see {@link ColumnMatch} for the schema that checks input fields such as `how` and `field`
   * @category models
   */
  export type Encoded =
    | { readonly how: "Heading"; readonly field: Field.Encoded; readonly column: ColumnPick.Encoded }
    | { readonly how: "Person"; readonly field: Field.Encoded; readonly column: ColumnPick.Encoded | null }
    | { readonly how: "None"; readonly field: Field.Encoded }
}

/**
 * The file column that fills the field, when one does, however it was settled.
 *
 * **Example** (Reading the column picked for the unit of measure)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { ColumnMatch, matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
 *
 * const read = S.decodeEffect(ColumnMatch)
 * const column = { index: 3, header: "Unit", examples: ["EA", "BX"] }
 * const match = await Effect.runPromise(read({ how: "Heading", field: "uom", column }))
 * const picked = O.getOrThrow(matchedColumn(match))
 * picked.index // => 3
 * picked.header // => "Unit"
 * picked.examples // => ["EA", "BX"]
 * ```
 *
 * @category getters
 */
export const matchedColumn = ColumnMatch.matchedColumn
