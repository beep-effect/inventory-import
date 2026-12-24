/**
 * A region row's text completed for its columns, and the one constructor that completes it.
 * Its readers import it from here, inside the package and out (`@inventory/review/Draft/values/TotalCells.value`).
 *
 * @packageDocumentation
 */

import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

class Completed extends S.Opaque<Completed, { readonly brand: unique symbol }>()(
  S.Record(S.String, S.String).pipe(
    $I.annotate("Completed", { description: "A row completed by the region's sole cell constructor" })
  )
) {}

const completed = new WeakSet<object>()
const completedSources = new WeakMap<
  R.ReadonlyRecord<string, string>,
  { readonly columns: ReadonlyArray<{ readonly id: string }>; readonly cells: Completed }
>()

const text: {
  (column: string): (cells: Completed) => O.Option<string>
  (cells: Completed, column: string): O.Option<string>
} = dual(2, (cells: Completed, column: string): O.Option<string> => R.get<string, string>(cells, column))

/**
 * A row's text completed for every region column
 *
 * **Details**
 *
 * The constructor fills missing columns and records ownership. A sparse row cannot be used until it is completed.
 *
 * @see {@link TotalCells.Encoded} for the `Completed` input
 * @category models
 */
export const TotalCells = S.declare<Completed>(
  (value): value is Completed => P.isObject(value) && completed.has(value),
  {
    toCodecArbitrary: () =>
      S.link<Completed>()(S.Record(S.String, S.String), {
        decode: SchemaGetter.transform((source): Completed => totalCells([], source)),
        encode: SchemaGetter.forbiddenEncoding
      })
  }
).pipe(
  $I.annotate("TotalCells", { description: "A row's text completed for every region column" }),
  withStatics((schema) => ({
    /** Reads owned text, including empty declared cells; an unknown column has no value. */
    text,
    /** Reads owned text, using an empty string when the column is absent. */
    textOrEmpty: (cells: Completed, column: string): string =>
      O.match(text(cells, column), { onNone: () => "", onSome: identity }),
    decodeUnknownOption: S.decodeUnknownOption(schema),
    is: S.is(schema)
  }))
)

// A fix or edit may name a file-only column absent from the source. Keep its recorded before-value unchanged.
/**
 * Read the original text in a column, returning an empty string for a missing cell.
 *
 * @category getters
 */
export const originText: {
  /**
   * Data-last. Reading an absent source column as empty text.
   *
   * **Example** (Reading an absent source column as empty text)
   *
   * ```ts
   * import { originText, totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   *
   * const cells = totalCells([{ id: "sku" }], { sku: "Q-12" })
   *
   * originText("note")(cells) // => ""
   * ```
   */
  (column: string): (cells: TotalCells) => string
  /**
   * Data-first. Reading the SKU from a completed row.
   *
   * **Example** (Reading the SKU from a completed row)
   *
   * ```ts
   * import { originText, totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   *
   * const cells = totalCells([{ id: "sku" }], { sku: "Q-12" })
   *
   * originText(cells, "sku") // => "Q-12"
   * ```
   */
  (cells: TotalCells, column: string): string
} = dual(2, TotalCells.textOrEmpty)

export type TotalCells = typeof TotalCells.Type
export declare namespace TotalCells {
  /**
   * The completed row the schema accepts at its boundary.
   *
   * @see {@link TotalCells} for the schema that checks the `Completed` input
   * @category models
   */
  export type Encoded = Completed
}

/**
 * Completes one row at entry and retains extra file keys. Only this constructor grants membership in TotalCells.
 * A null prototype makes unknown reserved names empty while explicitly supplied reserved keys retain their text.
 *
 * @category constructors
 */
export const totalCells: {
  /**
   * Data-last. Retaining a file column outside the declared layout.
   *
   * **Example** (Retaining a file column outside the declared layout)
   *
   * ```ts
   * import { TotalCells, totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import * as O from "effect/Option"
   *
   * const complete = totalCells({ supplier: "Acme" })
   * O.getOrNull(TotalCells.text(complete([{ id: "sku" }]), "supplier")) // => "Acme"
   * ```
   */
  (source: R.ReadonlyRecord<string, string>): (columns: ReadonlyArray<{ readonly id: string }>) => TotalCells
  /**
   * Data-first. Filling a declared column missing from the file.
   *
   * **Example** (Filling a declared column missing from the file)
   *
   * ```ts
   * import { TotalCells, totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import * as O from "effect/Option"
   *
   * const row = totalCells([{ id: "unit" }], {})
   * O.getOrNull(TotalCells.text(row, "unit")) // => ""
   * ```
   */
  (columns: ReadonlyArray<{ readonly id: string }>, source: R.ReadonlyRecord<string, string>): TotalCells
} = dual(2, (columns: ReadonlyArray<{ readonly id: string }>, source: R.ReadonlyRecord<string, string>): TotalCells =>
  O.match(O.fromUndefinedOr(completedSources.get(source)), {
    onSome: (known) => (known.columns === columns ? known.cells : completeSource(source, columns)),
    onNone: () => completeSource(source, columns)
  })
)

const completeSource: {
  (columns: ReadonlyArray<{ readonly id: string }>): (source: R.ReadonlyRecord<string, string>) => Completed
  (source: R.ReadonlyRecord<string, string>, columns: ReadonlyArray<{ readonly id: string }>): Completed
} = dual(2, (source: R.ReadonlyRecord<string, string>, columns: ReadonlyArray<{ readonly id: string }>): Completed => {
  const cells = Completed.make(source)
  Object.setPrototypeOf(cells, null)
  const missing = Iterable.filterMap(
    columns,
    Filter.fromPredicateOption(({ id }: { readonly id: string }) =>
      R.has<string, string>(cells, id) ? O.none() : O.some([id, ""] as const)
    )
  )
  for (const [key, value] of R.toEntries(R.fromEntries(missing))) R.assignProperty(cells, key, value)
  completed.add(cells)
  completedSources.set(source, { columns, cells })
  return cells
})
