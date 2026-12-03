/**
 * Which column fills each of an item's fifteen fields, as a value, and the one encoder that writes it as the text an
 * import holds (`Columns`). How a column was settled, by its heading or by hand, is not in the value: the same column
 * either way is the same text, so a pick by hand of the column a heading already gave is no match (Benjamin,
 * 2026-11-29, "Nothing recorded"). "None, on purpose" is a value of its own, apart from no column found.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"

/**
 * The three things a field's column can be.
 *
 * @category models
 * @since 0.0.0
 */
export const FieldColumnKind = LiteralKit(["column", "noneOnPurpose", "notMatched"]).pipe($I.annotate("FieldColumnKind", {
  description: "column: a file column fills the field. noneOnPurpose: a person chose none. notMatched: none was found"
}))
/**
 * The decoded value of `FieldColumnKind`.
 *
 * @category models
 * @since 0.0.0
 */
export type FieldColumnKind = typeof FieldColumnKind.Type
/**
 * The encoded value of `FieldColumnKind`, written out.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace FieldColumnKind {
  export type Encoded = "column" | "noneOnPurpose" | "notMatched"
}

/**
 * @category models
 * @since 0.0.0
 */
export class ColumnAt extends S.Opaque<ColumnAt, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("column"),
    index: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The file column's position, from 0" })
    )
  }).pipe($I.annotate("ColumnAt", { description: "A file column fills the field, whether its heading or a person gave it" }))
) {}
/**
 * The encoded side of `ColumnAt`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ColumnAt {
  export interface Encoded {
    readonly kind: "column"
    readonly index: number
  }
}

/**
 * @category models
 * @since 0.0.0
 */
export class NoneOnPurpose extends S.Opaque<NoneOnPurpose, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("noneOnPurpose") }).pipe($I.annotate("NoneOnPurpose", { description: "A person chose that no column fills the field" }))
) {}
/**
 * The encoded side of `NoneOnPurpose`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace NoneOnPurpose {
  export interface Encoded {
    readonly kind: "noneOnPurpose"
  }
}

/**
 * @category models
 * @since 0.0.0
 */
export class NotMatched extends S.Opaque<NotMatched, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("notMatched") }).pipe($I.annotate("NotMatched", {
    description: "No heading names the field and nobody chose a column for it"
  }))
) {}
/**
 * The encoded side of `NotMatched`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace NotMatched {
  export interface Encoded {
    readonly kind: "notMatched"
  }
}

/**
 * **Details**
 *
 * What fills one field: a file column by its position, none on purpose, or none found. Who settled a column is not
 * here.
 *
 * @category models
 * @since 0.0.0
 */
export const FieldColumn = FieldColumnKind.mapMembers(() => Tuple.make(ColumnAt, NoneOnPurpose, NotMatched)).pipe(
  $I.annotate("FieldColumn", { description: "What fills one field: a file column, none on purpose, or none found" }),
  S.toTaggedUnion("kind")
)
/**
 * The decoded value of `FieldColumn`.
 *
 * @category models
 * @since 0.0.0
 */
export type FieldColumn = typeof FieldColumn.Type
/**
 * The encoded side of `FieldColumn`: one of its three cases.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace FieldColumn {
  export type Encoded = ColumnAt.Encoded | NoneOnPurpose.Encoded | NotMatched.Encoded
}

/**
 * **Details**
 *
 * Every one of the fifteen fields is there, and the text is written in the item's field order whatever order the
 * value was built in.
 *
 * @category models
 * @since 0.0.0
 */
export const FieldColumns = S.Record(Field, FieldColumn).pipe($I.annotate("FieldColumns", {
  description: "What fills each of an item's fields"
}))
/**
 * The decoded value of `FieldColumns`.
 *
 * @category models
 * @since 0.0.0
 */
export type FieldColumns = typeof FieldColumns.Type
/**
 * The encoded side of `FieldColumns`: each field's column, encoded.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace FieldColumns {
  export type Encoded = { readonly [K in Field.Encoded]: FieldColumn.Encoded }
}

/**
 * **Details**
 *
 * The one encoder of an import's `Columns` text: what `StageImport` and `MatchColumn` carry and `ImportStaged` and
 * `ColumnMatched` record. The same value is always the same text, well under the 10,000 characters `Columns` takes.
 *
 * @category models
 * @since 0.0.0
 */
export const ColumnsText = S.fromJsonString(FieldColumns).pipe($I.annotate("ColumnsText", {
  description: "What fills each of an item's fields, as the one text an import holds"
}))
/**
 * The decoded value of `ColumnsText`.
 *
 * @category models
 * @since 0.0.0
 */
export type ColumnsText = typeof ColumnsText.Type
/**
 * The encoded side of `ColumnsText`: the text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ColumnsText {
  export type Encoded = string
}

const ofMatch: (match: ColumnMatch) => FieldColumn = ColumnMatch.match({
  heading: (byHeading): FieldColumn => ColumnAt.make({ index: byHeading.column.index }),
  person: (byPerson): FieldColumn =>
    O.match(byPerson.column, {
      onNone: (): FieldColumn => NoneOnPurpose.make({}),
      onSome: (column): FieldColumn => ColumnAt.make({ index: column.index })
    }),
  none: (): FieldColumn => NotMatched.make({})
})

/**
 * What fills each field, from the matches of a file's columns. A field the list says twice reads as its last match,
 * and one it leaves out as not matched.
 *
 * @example fieldColumnsOf(matches).sku // { kind: "column", index: 2 }
 * @category rules
 * @since 0.0.0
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
 * read as no column (Benjamin, 2026-11-29, "Read as none"): the text is never refused for one.
 *
 * @example columnRead(columns, { field: "sku", columnCount: 12 }) // O.some(2)
 * @category rules
 * @since 0.0.0
 */
export const columnRead: {
  (from: { readonly field: Field; readonly columnCount: number }): (columns: FieldColumns) => O.Option<number>
  (columns: FieldColumns, from: { readonly field: Field; readonly columnCount: number }): O.Option<number>
} = dual(2, (columns: FieldColumns, from: { readonly field: Field; readonly columnCount: number }): O.Option<number> =>
  FieldColumn.match(columns[from.field], {
    column: ({ index }) => (index < from.columnCount ? O.some(index) : O.none()),
    noneOnPurpose: () => O.none(),
    notMatched: () => O.none()
  })
)
