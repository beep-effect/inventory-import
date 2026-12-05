/**
 * What a confirmed import did, row by row, counted from the stored rows: its wire form, its five counts and how a
 * generated result is drawn so that it adds up. The one thing not to break: a result whose counts are not the rows of
 * each outcome is refused, never shown.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { Instant } from "@inventory/kernel/Text"

import { personName } from "../../internal/described.ts"
import { $I } from "../../internal/identity.ts"
import { RowOutcome } from "./RowOutcome.value.ts"

const RowCount = S.Natural

/**
 * The five counts of a result, each the rows that have its outcome: what `ImportResult` must say, and how its
 * generator says it.
 *
 * **Example** (Counting the results of an empty import)
 *
 * ```ts
 * import { resultCounts } from "@inventory/catalog-contract/Import/values/ImportResult.value"
 *
 * resultCounts([]) // => { created: 0, updated: 0, already: 0, notImported: 0, takenBack: 0 }
 * ```
 */
export const resultCounts = (rows: ReadonlyArray<RowOutcome>) => ({
  created: A.countBy(rows, RowOutcome.isAnyOf(["Created"])),
  updated: A.countBy(rows, RowOutcome.isAnyOf(["Updated"])),
  already: A.countBy(rows, RowOutcome.isAnyOf(["Already"])),
  notImported: A.countBy(rows, RowOutcome.isAnyOf(["NotImported"])),
  takenBack: A.countBy(rows, RowOutcome.isAnyOf(["TakenBack"]))
})

const resultFields = {
  importedBy: personName("Who confirmed the import"),
  importedAt: Instant.pipe(S.annotateKey({ description: "When it was confirmed" })),
  rows: S.Array(RowOutcome).annotateKey({
    description: "Every row of the file with what happened to it; the five counts add up to these"
  })
}

const fixedRows = RowCount.annotateKey({ description: "Rows written with at least one value a form-only rule changed" })

// The wire's form of a result: every count sent, so a reader of the document need not count.
class ImportResultWire extends S.Opaque<ImportResultWire, { readonly brand: unique symbol }>()(
  S.Struct({
    importedBy: resultFields.importedBy,
    importedAt: resultFields.importedAt,
    created: RowCount.annotateKey({ description: "Rows whose item this import created and still has", examples: [11] }),
    updated: RowCount.annotateKey({
      description: "Rows that replaced a stored item with the same SKU, because the person chose to",
      examples: [1]
    }),
    already: RowCount.annotateKey({
      description: "Rows whose SKU the organization already had: nothing was written for them",
      examples: [154]
    }),
    notImported: RowCount.annotateKey({
      description: "Rows left out, by a person or because nobody had settled them",
      examples: [45]
    }),
    takenBack: RowCount.annotateKey({
      description:
        "Rows whose item this import created and a take-back removed, or whose replace of a stored item a take-back undid",
      examples: [0]
    }),
    fixed: S.Struct({
      rows: fixedRows,
      cells: RowCount.annotateKey({
        description: "Values a form-only rule changed, in all: never fewer than the rows they are in"
      })
    }).annotateKey({
      description:
        'What the form-only rules changed without the person, counted from the changed values the confirms stored (`how` "applied by a rule")'
    }),
    rows: resultFields.rows
  }).pipe($I.annotate("ImportResultWire", { description: "The counts and row outcomes sent for a completed import." }))
) {}
// A result as plain values, not the wire class: what `ImportResult` decodes to, so a store builds one as it is.
type ImportResultShape = S.Struct.Type<typeof ImportResultWire.fields>

const isWire: (input: unknown) => input is ImportResultShape = S.is(ImportResultWire)

/**
 * True when the counts are the rows of their outcomes, and the values a rule changed fill at least their rows: rows and
 * values fixed are none together (a fixed value sits in a row), and only a row that was written was fixed (both stores
 * count fixed rows among the created and updated ones).
 */
const addsUp = (result: ImportResultShape): boolean => {
  const counted = resultCounts(result.rows)
  return (
    result.created === counted.created &&
    result.updated === counted.updated &&
    result.already === counted.already &&
    result.notImported === counted.notImported &&
    result.takenBack === counted.takenBack &&
    result.fixed.rows <= result.fixed.cells &&
    (result.fixed.rows === 0) === (result.fixed.cells === 0) &&
    result.fixed.rows <= result.created + result.updated
  )
}

// Draw two counts and put the smaller one first so fixed cells always cover fixed rows, the rows no more than were
// written, and no cells when no row was fixed.
class ImportResultSource extends S.Opaque<ImportResultSource, { readonly brand: unique symbol }>()(
  S.Struct({
    importedBy: resultFields.importedBy,
    importedAt: resultFields.importedAt,
    fixedRows: RowCount,
    fixedCells: RowCount,
    rows: resultFields.rows
  }).pipe(
    $I.annotate("ImportResultSource", {
      description: "The counts and row outcomes used to generate a consistent import result."
    })
  )
) {}

const CountedResult = S.declare((input: unknown): input is ImportResultShape => isWire(input) && addsUp(input)).pipe(
  $I.annotate("CountedResult", {
    description: "A result whose five counts are the rows of their outcomes",
    expected:
      "a result whose counts are the rows of each outcome, whose fixed cells are at least its fixed rows and none when no row was fixed, and whose fixed rows were written",
    toCodecArbitrary: () =>
      S.link<ImportResultShape>()(
        ImportResultSource,
        SchemaTransformation.transform({
          decode: (source) => {
            const counted = resultCounts(source.rows)
            const fixedRows = Num.min(Num.min(source.fixedRows, source.fixedCells), counted.created + counted.updated)
            return {
              importedBy: source.importedBy,
              importedAt: source.importedAt,
              ...counted,
              fixed: { rows: fixedRows, cells: fixedRows === 0 ? 0 : Num.max(source.fixedRows, source.fixedCells) },
              rows: source.rows
            }
          },
          encode: (result) =>
            ImportResultSource.make({
              importedBy: result.importedBy,
              importedAt: result.importedAt,
              fixedRows: result.fixed.rows,
              fixedCells: result.fixed.cells,
              rows: result.rows
            })
        })
      )
  })
)

/**
 * What the confirms of an import did with each row of its file
 *
 * **Details**
 *
 * What a confirmed import did, row by row, counted from the stored rows. Kept with the import, so it survives a
 * reload. The five counts are the Result screen's numbers, so they must be the rows of each outcome and add up to the
 * rows of the file (the import rules: "the outcomes add up"); a result that says otherwise is refused, never shown.
 *
 * @category models
 */
export const ImportResult = ImportResultWire.pipe(
  S.decodeTo(CountedResult),
  $I.annotate("ImportResult", {
    description: "What the confirms of an import did with each row of its file"
  })
)
/** The decoded value of `ImportResult`: what a confirmed import did, row by row, counted from the stored rows. */
export type ImportResult = typeof ImportResult.Type
export declare namespace ImportResult {
  /**
   * `ImportResult` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly importedBy: string
    readonly importedAt: string
    readonly created: number
    readonly updated: number
    readonly already: number
    readonly notImported: number
    readonly takenBack: number
    readonly fixed: { readonly rows: number; readonly cells: number }
    readonly rows: ReadonlyArray<RowOutcome.Encoded>
  }
}
