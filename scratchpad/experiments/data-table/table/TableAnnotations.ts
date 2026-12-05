/**
 * A row's optional default table, written on its schema and read into the same definition as a builder's table.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Struct from "effect/Struct"

import { ObjectTypeApiName, PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { $I } from "../internal/identity.ts"
import type { ColumnName } from "./Metadata.ts"
import type { TableKeep } from "./TableAddress.ts"
import { ColumnDefinition, TableDefinition, TableOpening } from "./TableDefinition.ts"

/** The default table's ordered columns, limited to the annotating row's fields. */
export interface TableAnnotationOf<Row> {
  readonly columns: A.NonEmptyReadonlyArray<ColumnName<Row>>
  readonly opening: TableOpening
}

declare module "effect/Schema" {
  namespace Annotations {
    interface Key<T> {
      readonly dataTableColumn?: ColumnAnnotation | undefined
      readonly dataTable?: never
    }
    interface Bottom<T, TypeParameters extends ReadonlyArray<Constraint>> {
      readonly dataTable?:
        | { readonly columns: A.NonEmptyReadonlyArray<string>; readonly opening: TableOpening }
        | undefined
      readonly dataTableColumn?: never
    }
  }
}

/**
 * Describes an optional column on both sides of the decoding boundary. Effect keeps an annotation attached before
 * OptionFromOptionalKey on the encoded key, while the definition reader uses the decoded field's annotations.
 *
 * @category constructors
 */
export const annotateOptionalColumn =
  (annotations: Pick<S.Annotations.Key<unknown>, "title" | "description" | "dataTableColumn">) =>
  <Sch extends S.Top>(field: Sch) =>
    S.OptionFromOptionalKey(field.annotateKey(annotations)).annotateKey(annotations)

/**
 * A field's default column settings. The name is the field's and the label is its key title.
 *
 * @category models
 */
export class ColumnAnnotation extends S.Opaque<ColumnAnnotation, { readonly brand: unique symbol }>()(
  S.Struct(pipe(ColumnDefinition.fields, Struct.omit(["property", "label"]))).pipe(
    $I.annotate("ColumnAnnotation", { description: "How a row's default table shows one field." })
  )
) {}

/** Encoded forms of {@link ColumnAnnotation}. */
export declare namespace ColumnAnnotation {
  /** Column settings with the row-supplied name and title omitted. */
  export interface Encoded extends Omit<ColumnDefinition.Encoded, "property" | "label"> {}
}

/**
 * The default table declared by a row, before the reader checks its names against that row.
 *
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

/** Encoded forms of {@link TableAnnotation}. */
export declare namespace TableAnnotation {
  /** The written columns and opening of the default table. */
  export interface Encoded {
    readonly columns: A.NonEmptyReadonlyArray<PropertyApiName.Encoded>
    readonly opening: TableOpening.Encoded
  }
}

const field = S.String.annotateKey({ description: "The field named by the problem." })

/** A reason an annotated row could not supply a default table. */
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

/** The runtime type of {@link AnnotationProblem}. */
export type AnnotationProblem = typeof AnnotationProblem.Type

/** Encoded form of {@link AnnotationProblem}. */
export declare namespace AnnotationProblem {
  /** The problem as data. */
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

type AnnotationResult = Result.Result<TableDefinition, A.NonEmptyReadonlyArray<AnnotationProblem>>

const problem = AnnotationProblem.cases
const isColumnAnnotation = S.is(ColumnAnnotation)
const isTableAnnotation = S.is(TableAnnotation)
const readDefinition = S.decodeUnknownResult(S.toType(TableDefinition), { errors: "all", onExcessProperty: "error" })
const readObjectName = S.decodeUnknownOption(ObjectTypeApiName)

const readColumn: {
  (name: PropertyApiName): (fields: S.Struct.Fields) => Result.Result<ColumnDefinition, AnnotationProblem>
  (fields: S.Struct.Fields, name: PropertyApiName): Result.Result<ColumnDefinition, AnnotationProblem>
} = dual(2, (fields: S.Struct.Fields, name: PropertyApiName): Result.Result<ColumnDefinition, AnnotationProblem> =>
  O.match(R.get(fields, name), {
    onNone: () => Result.fail(problem.ListedFieldMissing.make({ field: name })),
    onSome: (field) =>
      O.match(O.fromUndefinedOr(S.resolveAnnotationsKey(field)?.dataTableColumn), {
        onNone: () => Result.succeed(ColumnDefinition.make({ property: name })),
        onSome: (annotation) =>
          isColumnAnnotation(annotation)
            ? Result.succeed(ColumnDefinition.make({ ...annotation, property: name }))
            : Result.fail(problem.AnnotationNotRead.make({ field: name }))
      })
  })
)

/**
 * Reads the row's own default table, using the caller's choice of where to keep its state.
 *
 * The row declares any values it already supplies as fields. This path adds no named derivations.
 *
 * @category projections
 */
export const definitionFromAnnotations: {
  (keep: TableKeep): (row: AnnotatedRow) => AnnotationResult
  (row: AnnotatedRow, keep: TableKeep): AnnotationResult
} = dual(2, (row: AnnotatedRow, keep: TableKeep): AnnotationResult => {
  const resolved = O.fromUndefinedOr(S.resolveAnnotations(row)?.dataTable)
  if (O.isNone(resolved)) {
    return Result.fail(
      A.of(
        O.isNone(O.fromUndefinedOr(row.ast.annotations?.dataTable))
          ? problem.TableAnnotationMissing.make({})
          : problem.TableAnnotationHidden.make({})
      )
    )
  }
  const annotation = resolved.value
  if (!isTableAnnotation(annotation)) {
    return Result.fail(A.of(problem.TableAnnotationNotRead.make({})))
  }

  const fields: S.Struct.Fields = row.fields
  const columns = A.map(annotation.columns, (name) => readColumn(fields, name))
  const notListed = A.flatMap(R.toEntries(fields), ([name, field]) => {
    const annotated = O.isSome(O.fromUndefinedOr(S.resolveAnnotationsKey(field)?.dataTableColumn))
    return annotated && !A.some(annotation.columns, (column) => column === name)
      ? [problem.AnnotatedNotListed.make({ field: name })]
      : []
  })
  const problems = A.appendAll(A.getFailures(columns), notListed)
  const build = (objectType: ObjectTypeApiName): AnnotationResult =>
    readDefinition({
      objectType,
      keep,
      derived: [],
      columns: A.getSuccesses(columns),
      opening: annotation.opening
    }).pipe(Result.mapError((error) => A.of(problem.DefinitionNotRead.make({ issue: error.message }))))
  return A.match(problems, {
    onNonEmpty: (all) => Result.fail(all),
    onEmpty: () =>
      O.match(readObjectName(SchemaAST.resolveIdentifier(SchemaAST.toType(row.ast))), {
        onNone: () => build(ObjectTypeApiName.make("Row")),
        onSome: build
      })
  })
})
