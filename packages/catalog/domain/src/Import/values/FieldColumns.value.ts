/**
 * Which column fills each of an item's fifteen fields, as a value, and the one encoder that writes it as the text an
 * import holds (`Columns`). How a column was settled, by its heading or by hand, is not in the value: the same column
 * either way is the same text, so a pick by hand of the column a heading already gave is no match. "None, on purpose"
 * is a value of its own, apart from no column found.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"
import { columnsVocabulary } from "../../internal/pascalReviewText.ts"

/**
 * column: a file column fills the field. noneOnPurpose: a person chose none. notMatched: none was found
 *
 * **Details**
 *
 * The three things a field's column can be.
 *
 * @see {@link FieldColumnKind.Encoded} for the input alternatives including `"Column"` and `"NoneOnPurpose"`
 * @see {@link FieldColumn} for the union that these tags distinguish
 * @category models
 */
export const FieldColumnKind = LiteralKit(["Column", "NoneOnPurpose", "NotMatched"]).pipe(
  $I.annotate("FieldColumnKind", {
    description: "column: a file column fills the field. noneOnPurpose: a person chose none. notMatched: none was found"
  })
)
export type FieldColumnKind = typeof FieldColumnKind.Type
export declare namespace FieldColumnKind {
  /**
   * The `FieldColumnKind` shape as it is encoded.
   *
   * @see {@link FieldColumnKind} for the schema that distinguishes the cases including `"Column"` and `"NoneOnPurpose"`
   * @category models
   */
  export type Encoded = "Column" | "NoneOnPurpose" | "NotMatched"
}

/**
 * A file column fills the field, whether its heading or a person gave it
 *
 * @see {@link ColumnAt.Encoded} for the `kind` and `index` fields
 * @category models
 */
export class ColumnAt extends S.Opaque<ColumnAt, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Column"),
    index: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The file column's position, from 0" })
    )
  }).pipe(
    $I.annotate("ColumnAt", { description: "A file column fills the field, whether its heading or a person gave it" })
  )
) {}
export declare namespace ColumnAt {
  /**
   * The `ColumnAt` shape as it is encoded.
   *
   * @see {@link ColumnAt} for the schema that checks the `kind` and `index` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Column"
    readonly index: number
  }
}

/**
 * A person chose that no column fills the field
 *
 * @see {@link NoneOnPurpose.Encoded} for the `kind` field
 * @category models
 */
export class NoneOnPurpose extends S.Opaque<NoneOnPurpose, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NoneOnPurpose") }).pipe(
    $I.annotate("NoneOnPurpose", { description: "A person chose that no column fills the field" })
  )
) {}
export declare namespace NoneOnPurpose {
  /**
   * The `NoneOnPurpose` shape as it is encoded.
   *
   * @see {@link NoneOnPurpose} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "NoneOnPurpose"
  }
}

/**
 * No heading names the field and nobody chose a column for it
 *
 * @see {@link NotMatched.Encoded} for the `kind` field
 * @category models
 */
export class NotMatched extends S.Opaque<NotMatched, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NotMatched") }).pipe(
    $I.annotate("NotMatched", {
      description: "No heading names the field and nobody chose a column for it"
    })
  )
) {}
export declare namespace NotMatched {
  /**
   * The `NotMatched` shape as it is encoded.
   *
   * @see {@link NotMatched} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "NotMatched"
  }
}

/**
 * What fills one field: a file column, none on purpose, or none found
 *
 * **Details**
 *
 * What fills one field: a file column by its position, none on purpose, or none found. Who settled a column is not
 * here.
 *
 * @see {@link FieldColumn.Encoded} for the input alternatives including `ColumnAt.Encoded` and `NoneOnPurpose.Encoded`
 * @see {@link ColumnAt} for a column identified by position
 * @see {@link NoneOnPurpose} for a field deliberately left without a column
 * @see {@link NotMatched} for a field still waiting for a match
 * @category models
 */
export const FieldColumn = FieldColumnKind.mapMembers(() => Tuple.make(ColumnAt, NoneOnPurpose, NotMatched)).pipe(
  $I.annotate("FieldColumn", { description: "What fills one field: a file column, none on purpose, or none found" }),
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema)
  }))
)
export type FieldColumn = typeof FieldColumn.Type
export declare namespace FieldColumn {
  /**
   * The `FieldColumn` shape as it is encoded.
   *
   * @see {@link FieldColumn} for the schema that distinguishes the cases including `ColumnAt.Encoded` and `NoneOnPurpose.Encoded`
   * @category models
   */
  export type Encoded = ColumnAt.Encoded | NoneOnPurpose.Encoded | NotMatched.Encoded
}

/**
 * What fills each of an item's fields
 *
 * **Details**
 *
 * Every one of the fifteen fields is there, and the text is written in the item's field order whatever order the
 * value was built in.
 *
 * @see {@link FieldColumns.Encoded} for the column mapping keyed by item field
 * @see {@link FieldColumn} for the choices available for each field
 * @see {@link ColumnsText} for the JSON representation of the mapping
 * @category models
 */
export const FieldColumns = S.Record(Field, FieldColumn).pipe(
  $I.annotate("FieldColumns", {
    description: "What fills each of an item's fields"
  }),
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema)
  }))
)
export type FieldColumns = typeof FieldColumns.Type
export declare namespace FieldColumns {
  /**
   * The `FieldColumns` shape as it is encoded.
   *
   * @see {@link FieldColumns} for the schema that checks the column mapping keyed by item field
   * @category models
   */
  export type Encoded = R.ReadonlyRecord<Field.Encoded, FieldColumn.Encoded>
}

/**
 * What fills each of an item's fields, as the one text an import holds
 *
 * **Details**
 *
 * The one encoder of an import's `Columns` text: what `StageImport` and `MatchColumn` carry and `ImportStaged` and
 * `ColumnMatched` record. The same value is always the same text, well under the 10,000 characters `Columns` takes.
 *
 * @see {@link ColumnsText.Encoded} for the columns text supplied as a string
 * @see {@link FieldColumns} for the mapping decoded from the text
 * @category models
 */
export const ColumnsText = S.String.pipe(
  S.decodeTo(S.String, columnsVocabulary),
  S.decodeTo(S.fromJsonString(FieldColumns)),
  $I.annotate("ColumnsText", {
    description: "What fills each of an item's fields, as the one text an import holds"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    encodeOption: S.encodeOption(schema)
  }))
)
export type ColumnsText = typeof ColumnsText.Type
export declare namespace ColumnsText {
  /**
   * The `ColumnsText` shape as it is encoded.
   *
   * @see {@link ColumnsText} for the schema that checks the columns text supplied as a string
   * @category models
   */
  export type Encoded = string
}

const ofMatch: (match: ColumnMatch) => FieldColumn = ColumnMatch.match({
  Heading: (byHeading): FieldColumn => ColumnAt.make({ index: byHeading.column.index }),
  Person: (byPerson): FieldColumn =>
    O.match(byPerson.column, {
      onNone: (): FieldColumn => NoneOnPurpose.make({}),
      onSome: (column): FieldColumn => ColumnAt.make({ index: column.index })
    }),
  None: (): FieldColumn => NotMatched.make({})
})

/**
 * What fills each field, from the matches of a file's columns. A field the list says twice reads as its last match,
 * and one it leaves out as not matched.
 *
 * **Example** (Keep the column position and preserve an unmatched field)
 *
 * ```ts
 * import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
 * import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
 * import { fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
 *
 * const matches = [ColumnMatch.cases.Heading.make({
 *   field: "sku", column: ColumnPick.make({ index: 2, header: "sku", examples: ["BLT-0042"] })
 * })]
 * const columns = fieldColumnsOf(matches)
 * columns.sku.kind === "Column" && columns.sku.index // => 2
 * columns.name.kind // => "NotMatched"
 * ```
 *
 * @category constructors
 */
export const fieldColumnsOf = (matches: ReadonlyArray<ColumnMatch>): FieldColumns => {
  const of = (field: Field): FieldColumn =>
    O.match(
      A.findLast(matches, (match) => match.field === field),
      { onNone: (): FieldColumn => NotMatched.make({}), onSome: ofMatch }
    )
  // Each field by name, so a field added to the item fails the type-check here.
  return {
    sku: of("sku"),
    name: of("name"),
    description: of("description"),
    category: of("category"),
    uom: of("uom"),
    unitCost: of("unitCost"),
    quantityOnHand: of("quantityOnHand"),
    reorderPoint: of("reorderPoint"),
    isActive: of("isActive"),
    lotTracked: of("lotTracked"),
    tags: of("tags"),
    firstReceivedOn: of("firstReceivedOn"),
    discontinuedOn: of("discontinuedOn"),
    dimensions: of("dimensions"),
    vendors: of("vendors")
  }
}

/**
 * The position of the column a field reads in a file of `columnCount` columns. A position the file does not have is
 * read as no column: the text is never refused for one.
 *
 * **Details**
 *
 * `columnRead(columns, { field: "sku", columnCount: 12 })` gives `O.some(2)`.
 *
 * @category getters
 */
export const columnRead: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Read a matched SKU column by its zero-based position)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { ColumnAt, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
   * import { columnRead } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
   *
   * const columns = { ...fieldColumnsOf([]), sku: ColumnAt.make({ index: 2 }) }
   * const after = columnRead({ field: "sku", columnCount: 12 })(columns)
   *
   * O.isSome(after) && after.value // => 2
   * ```
   */
  (from: { readonly field: Field; readonly columnCount: number }): (columns: FieldColumns) => O.Option<number>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read a matched SKU column by its zero-based position)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { ColumnAt, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
   * import { columnRead } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
   *
   * const columns = { ...fieldColumnsOf([]), sku: ColumnAt.make({ index: 2 }) }
   * const after = columnRead(columns, { field: "sku", columnCount: 12 })
   *
   * O.isSome(after) && after.value // => 2
   * ```
   */
  (columns: FieldColumns, from: { readonly field: Field; readonly columnCount: number }): O.Option<number>
} = dual(2, (columns: FieldColumns, from: { readonly field: Field; readonly columnCount: number }): O.Option<number> =>
  FieldColumn.match(columns[from.field], {
    Column: ({ index }) => (index < from.columnCount ? O.some(index) : O.none()),
    NoneOnPurpose: () => O.none(),
    NotMatched: () => O.none()
  })
)
