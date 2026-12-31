/**
 * How a workbook was read: its sheets, and the one the table came from.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"

import { $I } from "../../internal/identity.ts"
import { SheetChoice } from "./SheetChoice.value.ts"
import { SheetSummary } from "./SheetSummary.value.ts"

class WorkbookFields extends S.Opaque<WorkbookFields, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Xlsx", {
    sheets: S.Array(SheetSummary).check(S.isNonEmpty()),
    chosen: SheetChoice
  }).pipe($I.annotate("WorkbookFields", { description: "The listed sheets and selected sheet" }))
) {
  static readonly is = S.is(this)
}

class WorkbookDraw extends S.Opaque<WorkbookDraw, { readonly brand: unique symbol }>()(
  S.Struct({
    sheets: S.NonEmptyArray(SheetSummary),
    index: S.Natural,
    reason: SheetChoice.fields.reason,
    explanation: SheetChoice.fields.explanation
  }).pipe($I.annotate("WorkbookDraw", { description: "Sheets and a seed for choosing one of them" }))
) {}

type WorkbookShape = S.Struct.Type<typeof WorkbookFields.fields>
const isWorkbook: (input: unknown) => input is WorkbookShape = WorkbookFields.is

// Draw the choice from the same list so generation never has to guess a matching name or position.
const GeneratedWorkbook = S.declare(isWorkbook).pipe(
  $I.annotate("GeneratedWorkbook", {
    description: "A workbook's sheet list and the choice drawn from it",
    toCodecArbitrary: () =>
      S.link<WorkbookShape>()(WorkbookDraw, {
        decode: SchemaGetter.transform(({ sheets, index, reason, explanation }: WorkbookDraw) => {
          const position = (index % sheets.length) + 1
          const selected = A.getUnsafe(sheets, position - 1)
          return WorkbookFields.make({
            sheets: A.map(sheets, (sheet, i) => SheetSummary.make(Struct.assign(sheet, { position: i + 1 }))),
            chosen: SheetChoice.make({ name: selected.name, position, sheetCount: sheets.length, reason, explanation })
          })
        }),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

/** True when the choice names a sheet of the list by its position and name, and counts the list. */
const isListed = ({ sheets, chosen }: Pick<WorkbookFields, "sheets" | "chosen">): boolean =>
  chosen.sheetCount === sheets.length &&
  O.exists(
    A.get(sheets, chosen.position - 1),
    (sheet) => sheet.position === chosen.position && sheet.name === chosen.name
  )

/**
 * How a workbook was read: every sheet, and which one the table came from and why.
 *
 * **Details**
 *
 * The chosen sheet's position, name and sheet count must agree with the listed sheets.
 *
 * @see {@link WorkbookFormat.Encoded} for fields such as `_tag` and `sheets`
 * @category models
 */
export class WorkbookFormat extends S.Opaque<WorkbookFormat, { readonly brand: unique symbol }>()(
  WorkbookFields.pipe(S.decodeTo(GeneratedWorkbook))
    .check(
      S.makeFilter(isListed, {
        title: "Choice of a listed workbook sheet",
        description: "The chosen sheet's position, name and count agree with the workbook's sheet list"
      })
    )
    .pipe(
      $I.annotate("WorkbookFormat", {
        description: "How a workbook was read: every sheet, and which one the table came from and why."
      })
    )
) {
  /** Build a workbook from its listed and selected sheets. */
  static readonly fromSheets = (input: Pick<WorkbookFields, "sheets" | "chosen">): WorkbookFormat =>
    WorkbookFormat.make(WorkbookFields.make(input))

  static readonly is = S.is(this)

  /** Tell whether a choice agrees with the sheets it was made from, before a workbook is built of the two. */
  static readonly isListed = isListed
}
export declare namespace WorkbookFormat {
  /**
   * The `WorkbookFormat` shape as it is encoded.
   *
   * @see {@link WorkbookFormat} for the schema that checks fields such as `_tag` and `sheets`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Xlsx"
    readonly sheets: ReadonlyArray<SheetSummary.Encoded>
    readonly chosen: SheetChoice.Encoded
  }
}
