/**
 * Reads a row's own default table, annotated on its schema, into the same definition as a builder's table.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Struct from "effect/Struct"

import { ColumnAccess } from "@beep/table-schema/Edit"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import { ObjectTypeApiName } from "@beep/table-schema/Identifier"
import type { TableKeep } from "@beep/table-schema/TableAddress"
import { AnnotationProblem, ColumnAnnotation, TableAnnotation } from "@beep/table-schema/TableAnnotations"
import { ColumnDefinition, TableDefinition } from "@beep/table-schema/TableDefinition"

type AnnotatedRow = S.Top & { readonly fields: S.Struct.Fields }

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
        onNone: () => Result.succeed(ColumnDefinition.make({ property: name, access: ColumnAccess.Enum.Reads })),
        onSome: (annotation) =>
          isColumnAnnotation(annotation)
            ? Result.succeed(
                ColumnDefinition.make(Struct.assign(annotation, { property: name, access: ColumnAccess.Enum.Reads }))
              )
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
