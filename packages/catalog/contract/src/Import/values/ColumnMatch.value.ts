/**
 * How one field is filled, by how that was settled: by a heading, by a person, or not at all; its three cases and
 * their makers. The one thing not to break: `matchedColumn` answers the column whatever settled it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { nullAsNone } from "@inventory/kernel/Wire"

import { Field } from "../../values/Field.value.ts"
import { ColumnPick } from "./ColumnPick.value.ts"
import { MatchHow } from "./MatchHow.value.ts"

class MatchedByHeading extends S.Opaque<MatchedByHeading, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("heading"), field: Field, column: ColumnPick }).annotate({
    identifier: "MatchedByHeading",
    description: "The field is filled by the column whose heading names it"
  })
) {}

class MatchedByPerson extends S.Opaque<MatchedByPerson, { readonly brand: unique symbol }>()(
  S.Struct({
    how: S.tag("person"),
    field: Field,
    column: ColumnPick.pipe(nullAsNone({ description: "The column the person chose; null for none, on purpose" }))
  }).annotate({
    identifier: "MatchedByPerson",
    description: "A person chose the field's column, or chose that no column fills it"
  })
) {}

class NotMatched extends S.Opaque<NotMatched, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("none"), field: Field }).annotate({
    identifier: "NotMatched",
    description: "No heading names the field, and nobody has chosen a column for it"
  })
) {}

/**
 * How one field is filled, by how that was settled: by a heading (with its column), by a person (with the column
 * they chose, or none on purpose), or not at all. `matchedColumn` answers the column whatever settled it.
 */
export const ColumnMatch = MatchHow.mapMembers(() => Tuple.make(MatchedByHeading, MatchedByPerson, NotMatched))
  .annotate({
    identifier: "ColumnMatch",
    description: "How one field is filled: from which file column, and how that was settled"
  })
  .pipe(
    S.toTaggedUnion("how"),
    withStatics((Cases) => {
      type Cases = typeof Cases.Type
      return {
        matchedColumn: (match: Cases): O.Option<ColumnPick> =>
          Cases.match(match, {
            heading: (byHeading) => O.some(byHeading.column),
            person: (byPerson) => byPerson.column,
            none: () => O.none()
          })
      }
    })
  )
/** The decoded value of `ColumnMatch`: how one field is filled. */
export type ColumnMatch = typeof ColumnMatch.Type
/** `ColumnMatch` on the wire. */
export declare namespace ColumnMatch {
  export type Encoded =
    | { readonly how: "heading"; readonly field: Field.Encoded; readonly column: ColumnPick.Encoded }
    | { readonly how: "person"; readonly field: Field.Encoded; readonly column: ColumnPick.Encoded | null }
    | { readonly how: "none"; readonly field: Field.Encoded }
}

/**
 * The file column that fills the field, when one does, however it was settled.
 *
 * @example matchedColumn(match) // O.some({ index: 3, header: "Unit", examples: ["EA", "BX"] })
 */
export const matchedColumn = ColumnMatch.matchedColumn

/** A field filled by the column whose heading names it. */
export const matchedByHeading = (match: { readonly field: Field; readonly column: ColumnPick }): ColumnMatch =>
  MatchedByHeading.make(match)

/** A field whose column a person chose, or chose to leave without one. */
export const matchedByPerson = (match: { readonly field: Field; readonly column: O.Option<ColumnPick> }): ColumnMatch =>
  MatchedByPerson.make(match)

/** A field no heading names and nobody has chosen a column for. */
export const notMatched = (match: { readonly field: Field }): ColumnMatch => NotMatched.make(match)
