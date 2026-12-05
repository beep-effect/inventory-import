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

const readColumn = (
  fields: S.Struct.Fields,
  name: PropertyApiName
): Result.Result<ColumnDefinition, AnnotationProblem> =>
  O.match(R.get(fields, name), {
    onNone: () => Result.fail(problem.ListedFieldMissing.make({ field: name })),
    onSome: (field) => {
      const annotation = S.resolveAnnotationsKey(field)?.dataTableColumn
      return annotation === undefined || isColumnAnnotation(annotation)
        ? Result.succeed(ColumnDefinition.make({ ...annotation, property: name, access: ColumnAccess.Enum.Reads }))
        : Result.fail(problem.AnnotationNotRead.make({ field: name }))
    }
  })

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
  const annotation = S.resolveAnnotations(row)?.dataTable
  if (annotation === undefined) {
    return Result.fail(
      A.of(
        row.ast.annotations?.dataTable === undefined
          ? problem.TableAnnotationMissing.make({})
          : problem.TableAnnotationHidden.make({})
      )
    )
  }
  if (!isTableAnnotation(annotation)) {
    return Result.fail(A.of(problem.TableAnnotationNotRead.make({})))
  }

  const fields: S.Struct.Fields = row.fields
  const columns = A.map(annotation.columns, (name) => readColumn(fields, name))
  const notListed = A.flatMap(R.toEntries(fields), ([name, field]) => {
    const annotated = S.resolveAnnotationsKey(field)?.dataTableColumn !== undefined
    return annotated && !A.some(annotation.columns, (column) => column === name)
      ? [problem.AnnotatedNotListed.make({ field: name })]
      : []
  })
  const problems = A.appendAll(A.getFailures(columns), notListed)
  return A.match(problems, {
    onNonEmpty: (all) => Result.fail(all),
    onEmpty: () =>
      readDefinition({
        objectType: O.getOrElse(readObjectName(SchemaAST.resolveIdentifier(SchemaAST.toType(row.ast))), () =>
          ObjectTypeApiName.make("Row")
        ),
        keep,
        derived: [],
        columns: A.getSuccesses(columns),
        opening: annotation.opening
      }).pipe(Result.mapError((error) => A.of(problem.DefinitionNotRead.make({ issue: error.message }))))
  })
})
