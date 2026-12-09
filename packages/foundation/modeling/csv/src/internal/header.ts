/**
 * The header view: the first record names the columns, every later record becomes an object of own properties keyed
 * by those names. `R.fromEntries` makes own properties, so a heading named `__proto__` is data, never a prototype.
 * A short record fills its missing cells with ""; a long record's extra cells have no heading and are dropped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaParser from "effect/SchemaParser"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CsvFatal, DuplicateHeader, EmptyHeader } from "../CsvDiagnostic.schema.ts"
import type { CsvHeaderRow, CsvRecord } from "../CsvTable.schema.ts"
import { $I } from "./identity.ts"

/** A heading that can name a cell in the header view. */
const Heading = S.NonEmptyString.pipe(
  $I.annotate("Heading", { description: "A nonempty CSV column heading" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    /** The first row supplies at least one heading, each of which names a column. */
    NonEmpty: S.NonEmptyArray(schema).pipe(
      withStatics((headings) => ({ decodeUnknownEffect: SchemaParser.decodeUnknownEffect(headings) }))
    )
  }))
)

const emptyCell = Effect.succeed("")

/** A cell read from a potentially sparse written row. */
class CsvWrittenCell extends S.Opaque<CsvWrittenCell, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(
      S.annotateKey({ description: "The cell text when the row supplies it" }),
      S.withConstructorDefault(emptyCell),
      S.withDecodingDefaultTypeKey(emptyCell)
    )
  }).pipe($I.annotate("CsvWrittenCell", { description: "A cell in a potentially sparse CSV header row" }))
) {
  /** The text for an omitted cell in a written header row. */
  static readonly empty = CsvWrittenCell.make({}).text
}

/**
 * Schemas for heading validation and sparse written cells.
 *
 * @category constants
 */
export const headerSchemas = { Heading, CsvWrittenCell }

/** The table as objects keyed by its first record, or the fatal findings about the header.
 *
 * @category converting
 */
export const toHeaderRows = (table: {
  readonly records: ReadonlyArray<CsvRecord>
}): Result.Result<ReadonlyArray<CsvHeaderRow>, A.NonEmptyReadonlyArray<CsvFatal>> =>
  O.match(A.head(table.records), {
    onNone: () => Result.succeed([]),
    onSome: (header) => {
      const fields = Iterable.filterMap(
        A.map(header, (raw, field) => ({ raw, field })),
        (entry) => Result.fromNullishOr(entry, () => undefined)
      )
      const [, validated] = A.mapAccum(
        fields,
        HashMap.empty<string, number>(),
        (firstFields, { raw, field }): readonly [HashMap.HashMap<string, number>, Result.Result<string, CsvFatal>] => {
          const heading = Heading.decodeUnknownOption(raw)
          if (O.isNone(heading))
            return [firstFields, Result.fail(CsvFatal.make({ finding: EmptyHeader.make({ field }) }))]
          const name = heading.value
          const firstField = HashMap.get(firstFields, name)
          if (O.isSome(firstField)) {
            return [
              firstFields,
              Result.fail(
                CsvFatal.make({ finding: DuplicateHeader.make({ field, firstField: firstField.value, name }) })
              )
            ]
          }
          return [HashMap.set(firstFields, name, field), Result.succeed(name)]
        }
      )
      const [headings, problems] = A.separate(validated)
      if (A.isReadonlyArrayNonEmpty(problems)) return Result.fail(problems)
      return Result.succeed(
        A.map(A.drop(table.records, 1), (record) =>
          R.fromEntries(
            A.map(headings, (name, index): readonly [string, string] => [
              name,
              O.match(O.fromNullishOr(record[index]), {
                onNone: () => CsvWrittenCell.empty,
                onSome: (text) => text
              })
            ])
          )
        )
      )
    }
  })
