/**
 * One worksheet part, read event by event: its rows of cells, its merged ranges, its hidden columns and the extent
 * it declares. A reader is fed the part's XML events and hands back each row as its end tag arrives, so a sheet of
 * any length costs one row of memory until the caller keeps the rows. Nothing here trusts the file: a reference
 * that cannot be read is placed after the one before it, and a value that cannot be read is kept as what was
 * written and reported.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableList from "effect/MutableList"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import type * as Xml from "effect/encoding/Xml"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { MAX_COLUMN, MAX_ROW, XlsxAddress, XlsxRange } from "../XlsxAddress.schema.ts"
import { XlsxValue } from "../XlsxCell.schema.ts"
import {
  MAX_FORMULA_CHARS,
  XlsxBlank,
  XlsxBoolean,
  XlsxCell,
  XlsxDate,
  XlsxError,
  XlsxErrorCode,
  XlsxNumber,
  XlsxNumberFormat,
  XlsxText,
  XlsxUnreadable
} from "../XlsxCell.schema.ts"
import type { XlsxFatal, XlsxLimit } from "../XlsxDiagnostic.schema.ts"
import {
  BadAddress,
  DeclaredExtentWrong,
  FictitiousLeapDay,
  FormatNotShown,
  FormulaWithoutResult,
  LimitExceeded,
  MalformedPart,
  RowOutOfOrder,
  UnknownStyle,
  UnreadableCell,
  XlsxWarning
} from "../XlsxDiagnostic.schema.ts"
import type { XlsxReadOptions } from "../XlsxOptions.schema.ts"
import { XlsxSheetOutline } from "../XlsxRead.schema.ts"
import { XlsxDateSystem, XlsxSerial } from "../XlsxSerial.schema.ts"
import { XlsxRow, XlsxSheetCount, XlsxSheetInfo } from "../XlsxWorkbook.schema.ts"
import { stop } from "./container.ts"
import { shifted } from "./formula.ts"
import { $I } from "./identity.ts"
import type { XmlEvent } from "./ooxml.ts"
import { isTrue, localName, unescaped, writtenCellChars } from "./ooxml.ts"
import { serialOf } from "./serial.ts"
import { detached } from "./trusted.ts"
import type { StyleFormat } from "./workbookPart.ts"
import { generalStyle, styleOf } from "./workbookPart.ts"

/**
 * A cell as a row holds it.
 *
 * @category models
 */
export type ReadCell = XlsxRow["cells"][number]

/**
 * A row as the reader hands it on: the fields of `XlsxRow`, already in rising column order.
 *
 * @category models
 */
export interface ReadRow {
  readonly number: number
  readonly hidden: boolean
  readonly cells: ReadonlyArray<ReadCell>
}

const zero = Effect.succeed(0)
const empty = Effect.succeed([])

/**
 * Counts and layout of a parsed worksheet
 *
 * @see {@link SheetLayout.Encoded} for fields such as `declared` and `rows`
 * @category models
 */
export class SheetLayout extends S.Opaque<SheetLayout, { readonly brand: unique symbol }>()(
  S.Struct({
    declared: XlsxSheetInfo.fields.declared,
    rows: XlsxSheetCount.fields.rows.pipe(S.withConstructorDefault(zero)),
    rowsWithValues: XlsxSheetCount.fields.rowsWithValues.pipe(S.withConstructorDefault(zero)),
    cellsWithValues: XlsxSheetCount.fields.cellsWithValues.pipe(S.withConstructorDefault(zero)),
    lastRow: XlsxSheetCount.fields.lastRow.pipe(
      S.withConstructorDefault<typeof XlsxSheetCount.fields.lastRow>(Effect.succeedNone)
    ),
    merges: XlsxSheetOutline.fields.merges.pipe(S.withConstructorDefault<typeof XlsxSheetOutline.fields.merges>(empty)),
    hiddenColumns: XlsxSheetOutline.fields.hiddenColumns.pipe(
      S.withConstructorDefault<typeof XlsxSheetOutline.fields.hiddenColumns>(empty)
    ),
    unordered: S.Boolean.pipe(
      S.annotateKey({ description: "Whether any row came after a later one" }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annotate("SheetLayout", { description: "Counts and layout of a parsed worksheet" }))
) {
  /** Layout for a sheet whose rows were not read. */
  static readonly empty: SheetLayout = SheetLayout.make({})
}

export declare namespace SheetLayout {
  /**
   * The encoded counts, extents and column visibility of a sheet.
   *
   * @see {@link SheetLayout} for the schema that checks fields such as `declared` and `rows`
   * @category models
   */
  export interface Encoded {
    readonly declared?: O.Option<XlsxRange.Encoded>
    readonly rows: XlsxSheetCount.Encoded["rows"]
    readonly rowsWithValues: XlsxSheetCount.Encoded["rowsWithValues"]
    readonly cellsWithValues: XlsxSheetCount.Encoded["cellsWithValues"]
    readonly lastRow: XlsxSheetCount.Encoded["lastRow"]
    readonly merges: XlsxSheetOutline.Encoded["merges"]
    readonly hiddenColumns: XlsxSheetOutline.Encoded["hiddenColumns"]
    readonly unordered: boolean
  }
}

const none: ReadonlyArray<ReadRow> = []
/**
 * What the `t` attribute of a cell says it holds (ECMA-376 part 1, 18.18.11): a shared string, a formula's string,
 * a boolean, an error, an ISO date, inline text, or a number. A cell with no `t`, or one nobody knows, is a number.
 */
// literal-case: SpreadsheetML (ECMA-376) values of a cell's t attribute
const CellType = LiteralKit(["s", "str", "b", "e", "d", "inlineStr", "n"]).pipe(
  $I.annotate("CellType", { description: "Worksheet XML tokens that identify the kind of cell value" })
)
type CellType = typeof CellType.Type

const cellTypeByName: R.ReadonlyRecord<string, CellType> = CellType.Enum

const XmlNumber = S.Trim.pipe(
  S.decodeTo(S.String.check(S.isPattern(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/))),
  S.decodeTo(S.FiniteFromString),
  $I.annotate("XmlNumber", { description: "A finite decimal number in a worksheet cell" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
const XmlBoolean = S.Trim.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  // literal-case: the xsd:boolean tokens SpreadsheetML writes
  S.decodeTo(S.Literals(["0", "1", "false", "true"])),
  S.decodeTo(
    S.Boolean,
    SchemaTransformation.transform({
      decode: (token) => token === "1" || token === "true",
      encode: (value) => (value ? "1" : "0")
    })
  ),
  $I.annotate("XmlBoolean", { description: "A worksheet boolean written as 0, 1, false or true" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
const isoDate = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?Z?)?$/
/** A shared-text index as a cell writes it: whole decimal digits, nothing else (a blank is no index, not 0). */
const sharedIndex = /^\d+$/

const shortDate: StyleFormat = styleOf(XlsxNumberFormat.shortDate)
const blank = XlsxBlank.make({})
const yes = XlsxBoolean.make({ value: true })
const no = XlsxBoolean.make({ value: false })

const letters: R.ReadonlyRecord<string, number> = R.fromIterableWith(
  A.fromIterable("ABCDEFGHIJKLMNOPQRSTUVWXYZ").entries(),
  ([index, letter]) => [letter, index + 1]
)

const hasRowDigits: {
  (offset: number): (reference: string) => boolean
  (reference: string, offset: number): boolean
} = dual(2, (reference: string, offset: number): boolean => {
  const start = reference[offset] === "$" ? offset + 1 : offset
  for (let index = start; index < reference.length; index += 1) {
    const digit = reference[index] ?? ""
    if (digit < "0" || digit > "9") return false
  }
  return start < reference.length
})

/**
 * The 0-based column of a cell reference such as `B7`, or -1 when it is not one. Read for every cell of every
 * sheet, so it is a loop over the letters with no pattern and no allocation; the row comes from the row element.
 */
const columnOf = (reference: string): number => {
  let column = 0
  let index = reference[0] === "$" ? 1 : 0
  while (index < reference.length) {
    const letter = letters[reference[index] ?? ""]
    if (letter === undefined) break
    column = column * 26 + letter
    if (column > MAX_COLUMN + 1) return -1
    index += 1
  }
  return hasRowDigits(reference, index) ? column - 1 : -1
}

/**
 * Reads one worksheet part. Feed it the part's events with `push`; each call returns the rows that ended in it.
 * `failed` holds the finding that stopped the read, after which events are ignored.
 *
 * @category models
 */
export class SheetReader {
  private readonly warningBuffer = MutableList.make<XlsxWarning>()
  private readonly failedRef = MutableRef.make<O.Option<XlsxFatal>>(O.none())

  private readonly depth = MutableRef.make(0)
  private readonly section = MutableRef.make("")
  private readonly declared = MutableRef.make<O.Option<XlsxRange>>(O.none())
  private readonly merges = MutableList.make<XlsxRange>()
  private readonly hiddenColumns = MutableHashSet.empty<number>()
  private readonly masters = MutableHashMap.empty<
    string,
    { readonly text: string; readonly column: number; readonly row: number }
  >()
  private readonly notShown = MutableHashMap.empty<string, number>()

  private readonly rowCount = MutableRef.make(0)
  private readonly rowsWithValues = MutableRef.make(0)
  private readonly cellsWithValues = MutableRef.make(0)
  private readonly lastRowWithValues = MutableRef.make(0)
  private readonly previousRow = MutableRef.make(0)
  private readonly unordered = MutableRef.make(false)
  private readonly firstColumn = MutableRef.make(Number.MAX_SAFE_INTEGER)
  private readonly lastColumn = MutableRef.make(-1)
  private readonly firstRow = MutableRef.make(0)

  private readonly inRow = MutableRef.make(false)
  private readonly rowNumber = MutableRef.make(0)
  private readonly rowHidden = MutableRef.make(false)
  private readonly cells = MutableList.make<ReadCell>()
  private readonly cellsSorted = MutableRef.make(true)
  private readonly lastCellColumn = MutableRef.make(-1)
  private readonly held = MutableRef.make(0)

  private readonly inCell = MutableRef.make(false)
  private readonly cellColumn = MutableRef.make(0)
  private readonly cellType = MutableRef.make<CellType>("n")
  private readonly cellStyle = MutableRef.make<O.Option<number>>(O.none())
  private readonly cellReference = MutableRef.make("")
  // literal-case: SpreadsheetML element names (<v>, <f>, <t>)
  private readonly target = MutableRef.make<"" | "v" | "f" | "t">("")
  private readonly targetDepth = MutableRef.make(-1)
  private readonly skipDepth = MutableRef.make(-1)
  private readonly hasValue = MutableRef.make(false)
  private readonly valueText = MutableRef.make("")
  private readonly hasInline = MutableRef.make(false)
  private readonly inlineText = MutableRef.make("")
  private readonly hasFormula = MutableRef.make(false)
  private readonly formulaText = MutableRef.make("")
  private readonly formulaShared = MutableRef.make("")

  private readonly sheet: string
  private readonly path: string
  private readonly styles: ReadonlyArray<StyleFormat>
  private readonly strings: ReadonlyArray<string>
  private readonly date1904: boolean
  private readonly limits: XlsxReadOptions["limits"]

  /** Findings accumulated so far, in file order. */
  get warnings(): ReadonlyArray<XlsxWarning> {
    return MutableList.toArray(this.warningBuffer)
  }

  /** The fatal finding that stopped the sheet, if any. */
  get failed(): O.Option<XlsxFatal> {
    return this.failedRef.current
  }

  constructor(input: {
    readonly sheet: string
    readonly path: string
    readonly styles: ReadonlyArray<StyleFormat>
    readonly strings: ReadonlyArray<string>
    readonly date1904: boolean
    readonly limits: XlsxReadOptions["limits"]
  }) {
    this.sheet = input.sheet
    this.path = input.path
    this.styles = input.styles
    this.strings = input.strings
    this.date1904 = input.date1904
    this.limits = input.limits
  }

  /**
   * What each kind of event does, told by its case (built once: a sheet sends one per tag and per text): text goes into
   * the value being read, an element opened or closed moves the depth, and the rest of the XML says nothing of cells.
   */
  private readonly step = Match.typeTags<XmlEvent>()({
    Text: (event): ReadonlyArray<ReadRow> => this.text(event.text),
    StartElement: (event): ReadonlyArray<ReadRow> => this.opened(event),
    EndElement: (): ReadonlyArray<ReadRow> => this.closed(),
    Declaration: () => none,
    Doctype: () => none,
    Comment: () => none,
    ProcessingInstruction: () => none
  })

  /** Takes one event of the part and returns the rows that ended with it. */
  push(event: XmlEvent): ReadonlyArray<ReadRow> {
    return O.isSome(this.failed) ? none : this.step(event)
  }

  private text(text: string): ReadonlyArray<ReadRow> {
    if (this.target.current === "v") this.valueText.current += text
    else if (this.target.current === "t") this.inlineText.current += text
    else if (this.target.current === "f") this.formulaText.current += text
    return none
  }

  private opened(event: Xml.StartElement): ReadonlyArray<ReadRow> {
    this.depth.current += 1
    this.start(event)
    return none
  }

  private closed(): ReadonlyArray<ReadRow> {
    const depth = this.depth.current
    this.depth.current -= 1
    if (this.closeText(depth)) return none
    if (this.inCell.current && depth === 4) {
      this.endCell()
      return none
    }
    if (this.inRow.current && depth === 3) return this.endRow()
    if (depth === 2) this.section.current = ""
    return none
  }

  private closeText(depth: number): boolean {
    if (depth === this.targetDepth.current) {
      this.target.current = ""
      this.targetDepth.current = -1
      return true
    }
    if (depth === this.skipDepth.current) {
      this.skipDepth.current = -1
      return true
    }
    return false
  }

  /** What the sheet's XML said beside its rows, once every event has been pushed. Adds the sheet's own findings. */
  finish(): SheetLayout {
    for (const [code, cells] of this.notShown) {
      this.warn(FormatNotShown.make({ sheet: this.sheet, code: Str.slice(0, 255)(code), cells }))
    }
    this.checkDeclaredExtent()
    return SheetLayout.make({
      declared: this.declared.current,
      merges: MutableList.toArray(this.merges),
      hiddenColumns: A.fromIterable(this.hiddenColumns),
      rows: this.rowCount.current,
      rowsWithValues: this.rowsWithValues.current,
      cellsWithValues: this.cellsWithValues.current,
      lastRow: this.lastRowWithValues.current === 0 ? O.none() : O.some(this.lastRowWithValues.current),
      unordered: this.unordered.current
    })
  }

  private checkDeclaredExtent(): void {
    const found =
      this.lastRowWithValues.current === 0
        ? O.none()
        : O.some(
            XlsxRange.make({
              first: XlsxAddress.make({ column: this.firstColumn.current, row: this.firstRow.current }),
              last: XlsxAddress.make({ column: this.lastColumn.current, row: this.lastRowWithValues.current })
            })
          )
    if (O.isSome(this.declared.current) && O.isSome(found)) {
      const declared = this.declared.current.value
      if (!XlsxRange.contains(declared, found.value.first) || !XlsxRange.contains(declared, found.value.last)) {
        this.warn(DeclaredExtentWrong.make({ sheet: this.sheet, declared, found }))
      }
    }
  }

  private warn(finding: XlsxWarning["finding"]): void {
    if (this.warningBuffer.length < 10_000) MutableList.append(this.warningBuffer, XlsxWarning.make({ finding }))
  }

  private fail(limit: XlsxLimit): void {
    this.failedRef.current = O.some(stop(LimitExceeded.make({ limit, path: Str.slice(0, 1024)(this.path) })))
  }

  /** The part is not what the workbook says it is: the read stops with the part named. */
  private refuse(problem: MalformedPart["problem"]): void {
    this.failedRef.current = O.some(stop(MalformedPart.make({ path: Str.slice(0, 1024)(this.path), problem })))
  }

  private start(event: Xml.StartElement): void {
    const depth = this.depth.current
    // The part a workbook names as a sheet opens with <worksheet>, in any prefix; anything else is not a sheet, and
    // reading it as an empty one would show a sheet the file does not have. Every reader of a sheet comes here.
    if (depth === 1) {
      if (localName(event.name) !== "worksheet") this.refuse("NotAWorksheet")
      return
    }
    if (this.skipDepth.current !== -1) return
    if (depth === 2) return this.openSection(event)
    if (depth === 3) return this.openSectionEntry(event)
    if (depth === 4) return this.openRowEntry(event)
    this.openCellContent(event)
  }

  private openRowEntry(event: Xml.StartElement): void {
    if (this.inRow.current && localName(event.name) === "c") this.startCell(event.attributes)
    else this.openCellContent(event)
  }

  private openSection(event: Xml.StartElement): void {
    const name = localName(event.name)
    this.section.current = name
    if (name === "dimension") this.declared.current = XlsxRange.parse(event.attributes["ref"] ?? "")
  }

  private openSectionEntry(event: Xml.StartElement): void {
    const name = localName(event.name)
    if (this.section.current === "sheetData" && name === "row") this.startRow(event.attributes)
    if (this.section.current === "mergeCells" && name === "mergeCell") this.addMerge(event.attributes)
    if (this.section.current === "cols" && name === "col") this.addHiddenColumns(event.attributes)
  }

  private addMerge(attributes: R.ReadonlyRecord<string, string>): void {
    const range = XlsxRange.parse(attributes["ref"] ?? "")
    if (O.isSome(range)) MutableList.append(this.merges, range.value)
  }

  private addHiddenColumns(attributes: R.ReadonlyRecord<string, string>): void {
    if (!isTrue(attributes["hidden"])) return
    const first = Number(attributes["min"])
    const last = Math.min(Number(attributes["max"]), this.limits.maxColumns)
    if (!Number.isInteger(first) || !Number.isInteger(last)) return
    for (let column = Math.max(first, 1); column <= last; column += 1)
      MutableHashSet.add(this.hiddenColumns, column - 1)
  }

  private openCellContent(event: Xml.StartElement): void {
    if (!this.inCell.current) return
    const name = localName(event.name)
    if (this.depth.current !== 5) {
      this.openInlineText(name)
      return
    }
    if (name === "is") this.hasInline.current = true
    if (name === "v") {
      this.hasValue.current = true
      this.captureText("v")
    }
    if (name === "f") this.openFormula(event.attributes)
  }

  private openFormula(attributes: R.ReadonlyRecord<string, string>): void {
    this.hasFormula.current = true
    this.formulaShared.current = attributes["t"] === "shared" ? (attributes["si"] ?? "") : ""
    this.captureText("f")
  }

  private openInlineText(name: string): void {
    if (!this.hasInline.current || Str.isNonEmpty(this.target.current)) return
    if (name === "rPh") this.skipDepth.current = this.depth.current
    if (name === "t") this.captureText(name)
  }

  private captureText(target: typeof this.target.current): void {
    this.target.current = target
    this.targetDepth.current = this.depth.current
  }

  private startRow(attributes: R.ReadonlyRecord<string, string>): void {
    const written = attributes["r"]
    let number = this.previousRow.current + 1
    if (written !== undefined) {
      const parsed = Number(written)
      if (Number.isInteger(parsed) && parsed >= 1) number = parsed
      else
        this.warn(
          BadAddress.make({ sheet: this.sheet, row: Math.min(number, MAX_ROW), raw: Str.slice(0, 255)(written) })
        )
    }
    this.rowCount.current += 1
    if (number > MAX_ROW || this.rowCount.current > this.limits.maxRows) {
      this.fail("Rows")
      return
    }
    if (number <= this.previousRow.current) {
      this.unordered.current = true
      this.warn(RowOutOfOrder.make({ sheet: this.sheet, row: number }))
    } else this.previousRow.current = number
    this.inRow.current = true
    this.rowNumber.current = number
    this.rowHidden.current = isTrue(attributes["hidden"])
    MutableList.clear(this.cells)
    this.cellsSorted.current = true
    this.lastCellColumn.current = -1
    this.held.current = 0
  }

  private endRow(): ReadonlyArray<ReadRow> {
    this.inRow.current = false
    if (O.isSome(this.failed)) return none
    const cells = MutableList.toArray(this.cells)
    if (this.held.current > 0) {
      this.rowsWithValues.current += 1
      this.cellsWithValues.current += this.held.current
      if (this.firstRow.current === 0 || this.rowNumber.current < this.firstRow.current)
        this.firstRow.current = this.rowNumber.current
      if (this.rowNumber.current > this.lastRowWithValues.current)
        this.lastRowWithValues.current = this.rowNumber.current
    }
    return [
      {
        number: this.rowNumber.current,
        hidden: this.rowHidden.current,
        cells: this.cellsSorted.current
          ? cells
          : A.sort(
              cells,
              Order.mapInput(Order.Number, (cell: ReadCell) => cell.column)
            )
      }
    ]
  }

  private startCell(attributes: R.ReadonlyRecord<string, string>): void {
    const written = attributes["r"]
    let column = this.lastCellColumn.current + 1
    if (written !== undefined) {
      const parsed = columnOf(written)
      if (parsed >= 0) column = parsed
      else
        this.warn(BadAddress.make({ sheet: this.sheet, row: this.rowNumber.current, raw: Str.slice(0, 255)(written) }))
    }
    if (column >= this.limits.maxColumns) {
      this.fail("Columns")
      return
    }
    this.inCell.current = true
    this.cellColumn.current = column
    this.cellReference.current = written ?? ""
    this.cellType.current = O.getOrElse(R.get(cellTypeByName, attributes["t"] ?? "n"), (): CellType => "n")
    const style = attributes["s"]
    this.cellStyle.current = style === undefined ? O.none() : O.some(Number(style))
    this.hasValue.current = false
    this.valueText.current = ""
    this.hasInline.current = false
    this.inlineText.current = ""
    this.hasFormula.current = false
    this.formulaText.current = ""
    this.formulaShared.current = ""
  }

  private styleFormat(address: () => XlsxAddress): StyleFormat {
    // No `s` is style 0; a written `s` is the style it names, and one the workbook lacks (-1, a fraction, past the
    // last style) is read as General with a warning unless the written index is 0 and the workbook has no styles. The warning names a whole index it can hold, else 0.
    if (O.isNone(this.cellStyle.current)) return this.styles[0] ?? generalStyle
    const index = this.cellStyle.current.value
    const whole = Number.isSafeInteger(index) && index >= 0
    const style = whole ? this.styles[index] : undefined
    if (style !== undefined) return style
    this.warnUnknownStyle(index, whole, address)
    return generalStyle
  }

  private readonly warnUnknownStyle: {
    (whole: boolean, address: () => XlsxAddress): (index: number) => void
    (index: number, whole: boolean, address: () => XlsxAddress): void
  } = dual(3, (index: number, whole: boolean, address: () => XlsxAddress): void => {
    if (A.isReadonlyArrayNonEmpty(this.styles) || index !== 0) {
      const style = whole ? index : 0
      this.warn(UnknownStyle.make({ sheet: this.sheet, address: address(), style }))
    }
  })

  private endCell(): void {
    this.inCell.current = false
    if (O.isSome(this.failed)) return
    const column = this.cellColumn.current
    const row = this.rowNumber.current
    const address = (): XlsxAddress => XlsxAddress.make({ column, row })
    const formula = this.readFormula()
    if (O.isSome(this.failed)) return
    const writtenStyle = this.styleFormat(address)
    const raw = this.rawCellText
    if (!this.fitsCell(raw)) {
      this.fail("CellChars")
      return
    }
    const value = this.readValue(raw, writtenStyle, address)
    if (XlsxValue.guards.Blank(value) && O.isNone(formula)) return
    const style = this.displayStyle(value, writtenStyle)
    this.warnAboutValue(value, style, address)
    if (!this.acceptColumn(column)) return
    this.appendCell({ column, value, formula, format: style.format })
  }

  private get rawCellText(): string {
    return this.hasInline.current ? this.inlineText.current : this.valueText.current
  }

  private fitsCell(raw: string): boolean {
    return raw.length <= writtenCellChars(this.limits.maxCellChars) && unescaped(raw).length <= this.limits.maxCellChars
  }

  private readFormula(): O.Option<string> {
    if (!this.hasFormula.current) return O.none()
    const text = this.sharedFormulaText()
    if (text.length > MAX_FORMULA_CHARS * 4) {
      this.fail("CellChars")
      return O.none()
    }
    return O.some(XlsxCell.isFormulaText(text) ? text : "")
  }

  private sharedFormulaText(): string {
    const text = this.formulaText.current
    const shared = this.formulaShared.current
    if (Str.isEmpty(shared)) return text
    const column = this.cellColumn.current
    const row = this.rowNumber.current
    if (Str.isNonEmpty(text)) {
      MutableHashMap.set(this.masters, shared, { text, column, row })
      return text
    }
    const master = MutableHashMap.get(this.masters, shared)
    if (O.isNone(master)) return text
    return shifted({ formula: master.value.text, columns: column - master.value.column, rows: row - master.value.row })
  }

  private readonly displayStyle: {
    (style: StyleFormat): (value: XlsxValue) => StyleFormat
    (value: XlsxValue, style: StyleFormat): StyleFormat
  } = dual(2, (value: XlsxValue, style: StyleFormat): StyleFormat =>
    this.cellType.current === "d" && XlsxValue.guards.Date(value) && !style.dated ? shortDate : style
  )

  private readonly readValue: {
    (style: StyleFormat, address: () => XlsxAddress): (raw: string) => XlsxValue
    (raw: string, style: StyleFormat, address: () => XlsxAddress): XlsxValue
  } = dual(3, (raw: string, style: StyleFormat, address: () => XlsxAddress): XlsxValue => {
    const unreadable = (reason: UnreadableCell["reason"]): XlsxValue => {
      this.warn(UnreadableCell.make({ sheet: this.sheet, address: address(), reason }))
      const written = unescaped(raw)
      return XlsxUnreadable.make({
        kind: "Unreadable",
        raw: detached(XlsxErrorCode.is(written) ? `'${written}` : written)
      })
    }
    if (this.cellType.current === "inlineStr") {
      return this.hasInline.current ? XlsxText.make({ kind: "Text", text: detached(unescaped(raw)) }) : blank
    }
    if (!this.hasValue.current && !this.hasInline.current) return blank
    return CellType.matchOrElse(
      this.cellType.current,
      {
        s: () => {
          const written = Str.trim(raw)
          const text = sharedIndex.test(written) ? this.strings[Number(written)] : undefined
          return text === undefined ? unreadable("SharedString") : XlsxText.make({ kind: "Text", text })
        },
        str: () => XlsxText.make({ kind: "Text", text: detached(unescaped(raw)) }),
        b: () => {
          const decoded = XmlBoolean.decodeOption(raw)
          return O.match(decoded, { onNone: () => unreadable("Boolean"), onSome: (value) => (value ? yes : no) })
        },
        e: (): XlsxValue => (XlsxErrorCode.is(raw) ? XlsxError.make({ code: raw }) : unreadable("ErrorCode")),
        d: () => {
          // A clock past 23:59:59 is no time of day: it would roll into another valid-looking date, so it is
          // unreadable. The fraction of a second is kept: rounding it is the format's to do, when it renders.
          const serial = Str.match(isoDate)(Str.trim(raw)).pipe(
            O.filter(
              (found) => Number(found[4] ?? "0") <= 23 && Number(found[5] ?? "0") <= 59 && Number(found[6] ?? "0") <= 59
            ),
            O.flatMap((found) =>
              serialOf({
                parts: {
                  year: Number(found[1]),
                  month: Number(found[2]),
                  day: Number(found[3]),
                  hour: Number(found[4] ?? "0"),
                  minute: Number(found[5] ?? "0"),
                  second: Number(found[6] ?? "0") + Number(`0${found[7] ?? ""}`)
                },
                date1904: this.date1904
              })
            )
          )
          if (O.isNone(serial) || serial.value > XlsxDateSystem.maxSerial(this.date1904 ? "Date1904" : "Date1900"))
            return unreadable("Date")
          return XlsxDate.make({ kind: "Date", serial: serial.value })
        }
      },
      // A number, which is also what a cell of no type or of a type nobody knows holds.
      () => {
        const text = Str.trim(raw)
        if (Str.isEmpty(text)) return blank
        const decoded = XmlNumber.decodeOption(raw)
        if (O.isNone(decoded)) return unreadable("Number")
        const number = decoded.value
        return style.dated &&
          XlsxSerial.is(number) &&
          number <= XlsxDateSystem.maxSerial(this.date1904 ? "Date1904" : "Date1900")
          ? XlsxDate.make({ kind: "Date", serial: number })
          : XlsxNumber.make({ kind: "Number", value: number })
      }
    )
  })

  private readonly warnAboutValue: {
    (style: StyleFormat, address: () => XlsxAddress): (value: XlsxValue) => void
    (value: XlsxValue, style: StyleFormat, address: () => XlsxAddress): void
  } = dual(3, (value: XlsxValue, style: StyleFormat, address: () => XlsxAddress): void => {
    XlsxValue.matchOrElse(
      value,
      {
        Blank: () => this.warn(FormulaWithoutResult.make({ sheet: this.sheet, address: address() })),
        Date: ({ serial }) => {
          if (!this.date1904 && Math.floor(serial) === 60) {
            this.warn(FictitiousLeapDay.make({ sheet: this.sheet, address: address() }))
          }
          if (style.notShown) this.countNotShown(style.format.code)
        },
        Number: () => {
          if (style.notShown && !style.dated) this.countNotShown(style.format.code)
        }
      },
      () => undefined
    )
  })

  private acceptColumn(column: number): boolean {
    if (column <= this.lastCellColumn.current) {
      for (const cell of MutableList.toArray(this.cells)) {
        if (cell.column === column) {
          this.warn(
            BadAddress.make({
              sheet: this.sheet,
              row: this.rowNumber.current,
              raw: Str.slice(0, 255)(this.cellReference.current)
            })
          )
          return false
        }
      }
      this.cellsSorted.current = false
    } else this.lastCellColumn.current = column
    return true
  }

  private appendCell(cell: ReadCell): void {
    const column = cell.column
    if (XlsxValue.holdsSomething(cell.value)) {
      this.held.current += 1
      if (column < this.firstColumn.current) this.firstColumn.current = column
      if (column > this.lastColumn.current) this.lastColumn.current = column
    }
    MutableList.append(this.cells, cell)
  }

  private countNotShown(code: string): void {
    MutableHashMap.set(
      this.notShown,
      code,
      this.notShown.pipe(
        MutableHashMap.get(code),
        O.getOrElse(() => 0)
      ) + 1
    )
  }
}

/** A read row as the `XlsxRow` it is.
 *
 * @category converting
 */
export const toRow = (row: ReadRow): XlsxRow => XlsxRow.make(row)
