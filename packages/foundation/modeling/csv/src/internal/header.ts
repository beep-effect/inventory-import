/**
 * The header view: the first record names the columns, every later record becomes an object of own properties keyed
 * by those names. `R.fromEntries` makes own properties, so a heading named `__proto__` is data, never a prototype.
 * A short record fills its missing cells with ""; a long record's extra cells have no heading and are dropped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { CsvFatal, DuplicateHeader, EmptyHeader } from "../CsvDiagnostic.schema.ts"
import type { CsvRecord } from "../CsvTable.schema.ts"
import { $CsvId } from "./identity.ts"

const $I = $CsvId.create("internal/header")
/** A heading that can name a cell in the header view. */
const Heading = S.NonEmptyString.pipe($I.annoteSchema("Heading", { description: "A nonempty CSV column heading" }))
const decodeHeading = S.decodeUnknownOption(Heading)

const emptyCell = Effect.succeed("")

/** A cell read from a potentially sparse written row. */
class CsvWrittenCell extends S.Opaque<CsvWrittenCell, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(
      S.annotateKey({ description: "The cell text when the row supplies it" }),
      S.withConstructorDefault(emptyCell),
      S.withDecodingDefaultTypeKey(emptyCell)
    )
  }).pipe($I.annoteSchema("CsvWrittenCell", { description: "A cell in a potentially sparse CSV header row" }))
) {}

/** Schemas for heading validation and sparse written cells. */
export const headerSchemas = { Heading, CsvWrittenCell }

/** The schema's text for an omitted cell in either header projection. */
export const emptyHeaderCell = CsvWrittenCell.make({}).text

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
      const headings: Array<string> = []
      const firstFields = MutableHashMap.empty<string, number>()
      A.forEach(header, (raw, field) => {
        const heading = decodeHeading(raw)
        if (O.isNone(heading)) {
          problems.push(CsvFatal.make({ finding: EmptyHeader.make({ field }) }))
          return
        }
        const name = heading.value
        headings.push(name)
        const firstField = MutableHashMap.get(firstFields, name)
        if (O.isSome(firstField)) {
          problems.push(CsvFatal.make({ finding: DuplicateHeader.make({ field, firstField: firstField.value, name }) }))
        } else {
          MutableHashMap.set(firstFields, name, field)
        }
      })
      if (A.isReadonlyArrayNonEmpty(problems)) return Result.fail(problems)
      return Result.succeed(
        A.map(A.drop(table.records, 1), (record) =>
          R.fromEntries(
            A.map(headings, (name, index): readonly [string, string] => [
              name,
              O.match(O.fromNullishOr(record[index]), {
                onNone: () => emptyHeaderCell,
                onSome: (text) => text
              })
            ])
          )
        )
      )
    }
  })
