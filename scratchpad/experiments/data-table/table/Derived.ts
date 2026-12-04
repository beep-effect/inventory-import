/**
 * A derived property: a fact about a row that its stored shape spells in a way no one data type names (an item's
 * stocking, a union of three shapes, says whether it is active and since when it is discontinued), said once with its
 * data type. Once declared it is a property like any other: the table's metadata gains its definition
 * (`Metadata.withDerived`) and each row its value, computed once where the rows are held, so it sorts, filters, facets
 * and draws through the same paths as a stored property. Decision a-table-may-add-a-derived-property.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { PropertySpec, RowOf } from "./Metadata.ts"

/**
 * How each derived value is computed from the stored row, typed by its declared data type and presence.
 *
 * @category models
 */
export type DerivedGets<Source, Properties extends { readonly [name: string]: PropertySpec }> = {
  readonly [K in keyof Properties]: (row: Source) => RowOf<Properties>[K]
}

/**
 * A table's derived properties over its stored row `Source`: each one's data type and presence, the stored fields it
 * reads (so a field the table cannot show is not said to be left out when a derived property shows it), and the row
 * with every derived value added.
 *
 * @category models
 */
export interface Derived<Source, Properties extends { readonly [name: string]: PropertySpec }> {
  readonly properties: Properties
  /** The stored fields the derived values are computed from. */
  readonly reads: ReadonlyArray<Extract<keyof Source, string>>
  /** The stored row with each derived value added, computed once. */
  readonly row: <Row extends Source>(source: Row) => Row & RowOf<Properties>
}

/**
 * Makes a table's derived properties: `Derived.of<StoredItem>()(properties, gets, reads)`. The properties are read
 * first (their data types fix each value's type), then each value's computation is held to it by the compiler.
 *
 * @category constructors
 */
export const Derived = {
  of:
    <Source>() =>
    <const Properties extends { readonly [name: string]: PropertySpec }>(
      properties: Properties,
      gets: DerivedGets<Source, Properties>,
      reads: ReadonlyArray<Extract<keyof Source, string>>
    ): Derived<Source, Properties> => ({
      properties,
      reads,
      row: <Row extends Source>(source: Row): Row & RowOf<Properties> => {
        const each: Readonly<Record<string, (row: Source) => unknown>> = gets
        const computed = R.map(each, (get) => get(source))
        // The one place a row gains its derived values: each computed by its own `get`, typed by `RowOf`.
        return { ...source, ...computed } as Row & RowOf<Properties>
      }
    })
}

/**
 * Whether a field the adapter refused is read by a derived property, so what it holds is shown after all.
 *
 * @category predicates
 */
export const readByDerived: {
  (path: ReadonlyArray<string>): (derived: { readonly reads: ReadonlyArray<string> }) => boolean
  (derived: { readonly reads: ReadonlyArray<string> }, path: ReadonlyArray<string>): boolean
} = dual(
  2,
  (derived: { readonly reads: ReadonlyArray<string> }, path: ReadonlyArray<string>): boolean =>
    O.exists(A.head(path), (field) => A.contains(derived.reads, field))
)
