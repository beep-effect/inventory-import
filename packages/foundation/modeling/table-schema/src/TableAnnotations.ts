/**
 * A row's optional default table, written on its schema: the annotations a contract package puts on a row and the
 * augmentation of `effect/Schema` (in its own declaration file) that types them.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import { identity, pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { FormatParameters } from "./FormatChoice.ts"
import { PropertyApiName } from "./Identifier.ts"
import type {} from "./SchemaAnnotations.d.ts"
import type { ColumnDrawing, ColumnOpening, OfferRemovals } from "./TableDefinition.ts"
import { ColumnDefinition, TableOpening } from "./TableDefinition.ts"
import { $I } from "./internal/identity.ts"

/**
 * The keys of a row that hold a symbol: an `S.Opaque` class's `brand`, which is a type and never a field.
 *
 * @category models
 */
export type SymbolKeys<Row> = { readonly [K in keyof Row]-?: Row[K] extends symbol ? K : never }[keyof Row]

/**
 * The names a table may name: the row's string keys, less an Opaque class's `brand`. Written over the decoded row,
 * not the schema's fields, so an unknown name's error lists the real names. A run-time row's are every string.
 *
 * @category models
 */
export type ColumnName<Row> = Exclude<Extract<keyof Row, string>, SymbolKeys<Row>>

/**
 * The default table's ordered columns, limited to the annotating row's fields.
 *
 * @category models
 */
export interface TableAnnotationOf<Row> {
  readonly columns: A.NonEmptyReadonlyArray<ColumnName<Row>>
  readonly opening: TableOpening
}

/**
 * Describes an optional column on both sides of the decoding boundary. Effect keeps an annotation attached before
 * OptionFromOptionalKey on the encoded key, while the definition reader uses the decoded field's annotations.
 *
 * @category combinators
 */
export const annotateOptionalColumn =
  (annotations: Pick<S.Annotations.Key<unknown>, "title" | "description" | "dataTableColumn">) =>
  <Sch extends S.Top>(field: Sch) =>
    S.OptionFromOptionalKey(field.annotateKey(annotations)).annotateKey(annotations)

/**
 * How a row's default table shows one field.
 *
 * **Details**
 *
 * A field's default column settings. The name is the field's and the label is its key title. The table's {@link ColumnDefinition} determines whether a value can be edited in its cell.
 *
 * @see {@link ColumnAnnotation.Encoded} for fields such as `drawing` and `parameters`
 * @category models
 */
export class ColumnAnnotation extends S.Opaque<ColumnAnnotation, { readonly brand: unique symbol }>()(
  S.Struct(pipe(ColumnDefinition.fields, Struct.omit(["property", "label", "access"]))).pipe(
    $I.annotate("ColumnAnnotation", { description: "How a row's default table shows one field." })
  )
) {}

export declare namespace ColumnAnnotation {
  /**
   * `ColumnAnnotation` on the wire.
   *
   * @see {@link ColumnAnnotation} for the schema that checks fields such as `drawing` and `parameters`
   * @category models
   */
  export interface Encoded {
    readonly drawing?: ColumnDrawing.Encoded
    readonly parameters?: FormatParameters.Encoded
    readonly without?: OfferRemovals.Encoded
    readonly opening?: ColumnOpening.Encoded
  }
}

/**
 * A row's default table.
 *
 * **Details**
 *
 * The reader checks the names in the default table against the row and reports each {@link AnnotationProblem}.
 *
 * @see {@link TableAnnotation.Encoded} for the `columns` and `opening` fields
 * @category models
 */
export class TableAnnotation extends S.Opaque<TableAnnotation, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: S.NonEmptyArray(PropertyApiName.annotateKey({ description: "A field shown by this table." })).pipe(
      S.annotateKey({ description: "The fields shown, in column order." })
    ),
    opening: TableOpening.pipe(S.annotateKey({ description: "How the default table opens." }))
  }).pipe($I.annotate("TableAnnotation", { description: "A row's default table." }))
) {}

export declare namespace TableAnnotation {
  /**
   * `TableAnnotation` on the wire.
   *
   * @see {@link TableAnnotation} for the schema that checks the `columns` and `opening` fields
   * @category models
   */
  export interface Encoded {
    readonly columns: A.NonEmptyReadonlyArray<PropertyApiName.Encoded>
    readonly opening: TableOpening.Encoded
  }
}

const field = S.String.annotateKey({ description: "The field named by the problem." })

/**
 * A refusal to read a row's default table.
 *
 * **Details**
 *
 * A missing or invalid {@link TableAnnotation} can prevent the row from supplying a default table.
 *
 * @see {@link AnnotationProblem.Encoded} for the refusal tags and the field or issue each can carry
 * @category models
 */
export const AnnotationProblem = S.TaggedUnion({
  TableAnnotationMissing: {},
  TableAnnotationHidden: {},
  TableAnnotationNotRead: {},
  AnnotationNotRead: { field },
  AnnotatedNotListed: { field },
  ListedFieldMissing: { field },
  DefinitionNotRead: {
    issue: S.String.annotateKey({ description: "The schema issues in the assembled definition." })
  }
}).pipe($I.annotate("AnnotationProblem", { description: "A refusal to read a row's default table." }))

export type AnnotationProblem = typeof AnnotationProblem.Type

export declare namespace AnnotationProblem {
  /**
   * `AnnotationProblem` on the wire.
   *
   * @see {@link AnnotationProblem} for the schema that distinguishes a missing annotation from an unreadable definition
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "TableAnnotationMissing" }
    | { readonly _tag: "TableAnnotationHidden" }
    | { readonly _tag: "TableAnnotationNotRead" }
    | { readonly _tag: "AnnotationNotRead"; readonly field: string }
    | { readonly _tag: "AnnotatedNotListed"; readonly field: string }
    | { readonly _tag: "ListedFieldMissing"; readonly field: string }
    | { readonly _tag: "DefinitionNotRead"; readonly issue: string }
}

type AnnotatedRow = S.Top & { readonly fields: S.Struct.Fields }
/**
 * Holds the annotation's column names to the row. The augmentation itself uses the common annotation shape so
 * Effect codecs of different value types remain assignable to their existing generic constraints.
 *
 * @category constructors
 */
export const tableAnnotationFor: {
  <Sch extends AnnotatedRow>(_row: Sch): (annotation: TableAnnotationOf<Sch["Type"]>) => TableAnnotationOf<Sch["Type"]>
  <Fields extends S.Struct.Fields>(
    _fields: Fields
  ): (annotation: TableAnnotationOf<S.Struct<Fields>["Type"]>) => TableAnnotationOf<S.Struct<Fields>["Type"]>
} = () => identity
