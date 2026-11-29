/**
 * The header view: the first record names the columns, every later record becomes an object of own properties keyed
 * by those names. `R.fromEntries` makes own properties, so a heading named `__proto__` is data, never a prototype.
 * A short record fills its missing cells with ""; a long record's extra cells have no heading and are dropped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { CsvFatal, DuplicateHeader, EmptyHeader } from "../CsvDiagnostic.schema.ts"
import type { CsvRecord } from "../CsvTable.schema.ts"

/** One row of the header view. */
export type HeaderRow = { readonly [name: string]: string }

/** The table as objects keyed by its first record, or the fatal findings about the header. */
export const toHeaderRows = (table: {
  readonly records: ReadonlyArray<CsvRecord>
}): Result.Result<ReadonlyArray<HeaderRow>, A.NonEmptyReadonlyArray<CsvFatal>> =>
  O.match(A.head(table.records), {
    onNone: () => Result.succeed([]),
    onSome: (header) => {
      const problems: Array<CsvFatal> = []
      A.forEach(header, (name, field) => {
        if (Str.isEmpty(name)) {
          problems.push(CsvFatal.make({ finding: EmptyHeader.make({ field }) }))
          return
        }
        const firstField = A.findFirstIndex(header, (other) => other === name)
        if (O.isSome(firstField) && firstField.value < field) {
          problems.push(CsvFatal.make({ finding: DuplicateHeader.make({ field, firstField: firstField.value, name }) }))
        }
      })
      if (A.isReadonlyArrayNonEmpty(problems)) return Result.fail(problems)
      return Result.succeed(
        A.map(A.drop(table.records, 1), (record) =>
          R.fromEntries(A.map(header, (name, index): readonly [string, string] => [name, record[index] ?? ""]))
        )
      )
    }
  })
