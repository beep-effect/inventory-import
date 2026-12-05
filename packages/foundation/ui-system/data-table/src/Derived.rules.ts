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

import type { DerivedProperty } from "@beep/table-schema/TableDefinition"

import type { PropertySpec, RowOf } from "./Metadata.rules.ts"

/**
 * A table's derived properties over its stored row `Source`: each one's data type and presence, the stored fields it
 * reads (so a field the table cannot show is not said to be left out when a derived property shows it), and the row
 * with every derived value added.
 *
 * @category models
 */
export interface Derived<Source, Properties extends { readonly [name: string]: PropertySpec }> {
  readonly properties: Properties
  /** The registry names used to compute the properties. */
  readonly entries: ReadonlyArray<DerivedProperty>
  /** The stored fields the derived values are computed from. */
  readonly reads: ReadonlyArray<Extract<keyof Source, string>>
  /** The stored row with each derived value added, computed once. */
  readonly row: <Row extends Source>(source: Row) => Row & RowOf<Properties>
}

/**
 * Whether a field the adapter refused is read by a derived property, so what it holds is shown after all.
 *
 * @category predicates
 */
export const readByDerived: {
  /**
   * Data-last: the refused field's path first, for a check asked of each derived property.
   *
   * **Example** (A field no derived property reads)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { readByDerived } from "@inventory/data-table/Derived.rules"
   *
   * pipe({ reads: ["cost"] }, readByDerived(["unit"])) // => false
   * ```
   */
  (path: ReadonlyArray<string>): (derived: { readonly reads: ReadonlyArray<string> }) => boolean
  /**
   * Data-first: the derived property and the refused field's path.
   *
   * **Example** (A field under one the property reads)
   *
   * ```ts
   * import { readByDerived } from "@inventory/data-table/Derived.rules"
   *
   * readByDerived({ reads: ["cost"] }, ["cost", "amount"]) // => true
   * ```
   */
  (derived: { readonly reads: ReadonlyArray<string> }, path: ReadonlyArray<string>): boolean
} = dual(2, (derived: { readonly reads: ReadonlyArray<string> }, path: ReadonlyArray<string>): boolean =>
  O.exists(A.head(path), (field) => A.contains(derived.reads, field))
)
