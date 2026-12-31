/**
 * A workbook written as the parts of an .xlsx archive: content types, relationships, the workbook part, the styles
 * that carry the number formats, and one part per sheet. Only values are written (decision X2): text goes inline in
 * its cell, so there is no shared text table, and a cell's style says its number format and nothing else. The
 * workbook must be in canonical form (`XlsxWorkbook.canonical`), which gives every format code one id.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Zip from "effect/encoding/Zip"

import { XlsxAddress, XlsxRange, columnLetters } from "../XlsxAddress.schema.ts"
import { XlsxValue } from "../XlsxCell.schema.ts"
import type { XlsxWorkbook } from "../XlsxWorkbook.schema.ts"
import { FIRST_CUSTOM_FORMAT, XlsxSheetState } from "../XlsxWorkbook.schema.ts"

type Sheet = XlsxWorkbook["sheets"][number]
type Cell = Sheet["rows"][number]["cells"][number]

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
const relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships"
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'

const hex = (unit: number): string => Str.padStart(4, "0")(Str.toUpperCase(unit.toString(16)))
const isHexDigit = (letter: string | undefined): boolean => letter !== undefined && /^[0-9A-Fa-f]$/.test(letter)

/** Whether an Excel escape `_xHHHH_` starts at a place in a text, so its underscore must itself be escaped. */
const escapeStartsAt: {
  (at: number): (text: string) => boolean
  (text: string, at: number): boolean
} = dual(
  2,
  (text: string, at: number): boolean =>
    text[at + 1] === "x" &&
    isHexDigit(text[at + 2]) &&
    isHexDigit(text[at + 3]) &&
    isHexDigit(text[at + 4]) &&
    isHexDigit(text[at + 5]) &&
    text[at + 6] === "_"
)

const entities: R.ReadonlyRecord<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }
const highSurrogate = (unit: number): boolean => Num.between(unit, { minimum: 0xd800, maximum: 0xdbff })
const lowSurrogate = (unit: number): boolean => Num.between(unit, { minimum: 0xdc00, maximum: 0xdfff })

const needsExcelEscape = (unit: number): boolean =>
  (unit < 0x20 && unit !== 0x09 && unit !== 0x0a) || unit === 0xfffe || unit === 0xffff

const needsXmlReference = (unit: number): boolean => unit === 0x09 || unit === 0x0a || unit === 0x0d

// Every unit the rules below can change. A text with none of them is written whole: going through a long text letter by
// letter costs seconds in a workbook of a few megabytes.
const mayNeedEscape = /[\u0000-\u001f"&<>_\ud800-\udfff\ufffe\uffff]/

/**
 * Text for an element. `&`, `<` and `>` become entities. With `cell`, a character XML cannot hold becomes Excel's
 * `_xHHHH_`, as does a carriage return, and an underscore that would read as such an escape is escaped itself;
 * without it, a tab or a line break becomes a character reference, which is what a formula or an attribute needs.
 */
const escaped: {
  (cell: boolean): (text: string) => string
  (text: string, cell: boolean): string
} = dual(2, (text: string, cell: boolean): string => {
  if (!mayNeedEscape.test(text)) return text
  const charUnit = (i: number): number => O.getOrElse(Str.charCodeAt(text, i), () => 0)
  const loneSurrogate = ({ i, unit }: { readonly i: number; readonly unit: number }): boolean =>
    (highSurrogate(unit) && !lowSurrogate(charUnit(i + 1))) || (lowSurrogate(unit) && !highSurrogate(charUnit(i - 1)))
  const escapedCell = (i: number): string => {
    const unit = charUnit(i)
    if (needsExcelEscape(unit) || loneSurrogate({ i, unit })) return `_x${hex(unit)}_`
    const letter = Str.slice(i, i + 1)(text)
    return letter === "_" && escapeStartsAt(text, i) ? "_x005F_" : letter
  }
  const escapedXml = (i: number): string => {
    const unit = charUnit(i)
    return needsXmlReference(unit) ? `&#${unit};` : Str.slice(i, i + 1)(text)
  }
  const escapedUnit = cell ? escapedCell : escapedXml
  const units = Iterable.makeBy((i) => O.getOrElse(R.get(entities, text[i] ?? ""), () => escapedUnit(i)), {
    length: text.length
  })
  return Iterable.reduce(units, "", (out, unit) => out + unit)
})

const cellXml: {
  (row: number, styleOf: (id: number) => number): (cell: Cell) => Result.Result<string, S.SchemaError>
  (cell: Cell, row: number, styleOf: (id: number) => number): Result.Result<string, S.SchemaError>
} = dual(3, (cell: Cell, row: number, styleOf: (id: number) => number): Result.Result<string, S.SchemaError> => {
  const reference = `${columnLetters(cell.column)}${row}`
  const style = styleOf(cell.format.id)
  const open = `<c r="${reference}"${style === 0 ? "" : ` s="${style}"`}`
  const formula = O.match(cell.formula, { onNone: () => "", onSome: (text) => `<f>${escaped(text, false)}</f>` })
  const numeric = (value: number) =>
    Result.map(S.encodeResult(S.FiniteFromString)(value), (text) => `${open}>${formula}<v>${text}</v></c>`)
  return XlsxValue.match(cell.value, {
    Blank: () => Result.succeed(`${open}>${formula}</c>`),
    Text: ({ text }) =>
      Result.succeed(`${open} t="inlineStr">${formula}<is><t xml:space="preserve">${escaped(text, true)}</t></is></c>`),
    Number: ({ value }) => numeric(value),
    Date: ({ serial }) => numeric(serial),
    Boolean: ({ value }) => Result.succeed(`${open} t="b">${formula}<v>${value ? "1" : "0"}</v></c>`),
    Error: ({ code }) => Result.succeed(`${open} t="e">${formula}<v>${escaped(code, false)}</v></c>`),
    Unreadable: ({ raw }) =>
      Result.succeed(`${open} t="e">${formula}<v xml:space="preserve">${escaped(raw, true)}</v></c>`)
  })
})

const sheetXml: {
  (styleOf: (id: number) => number): (sheet: Sheet) => Result.Result<string, S.SchemaError>
  (sheet: Sheet, styleOf: (id: number) => number): Result.Result<string, S.SchemaError>
} = dual(2, (sheet: Sheet, styleOf: (id: number) => number): Result.Result<string, S.SchemaError> => {
  const dimension = O.match(sheet.info.declared, {
    onNone: () => "",
    onSome: (range) => `<dimension ref="${XlsxRange.format(range)}"/>`
  })
  const columns = A.join(
    A.map(sheet.hiddenColumns, (column) => `<col min="${column + 1}" max="${column + 1}" hidden="1"/>`),
    ""
  )
  const rows = Result.all(
    A.map(sheet.rows, (row) =>
      Result.map(
        Result.all(A.map(row.cells, (cell) => cellXml(cell, row.number, styleOf))),
        (cells) => `<row r="${row.number}"${row.hidden ? ' hidden="1"' : ""}>${A.join(cells, "")}</row>`
      )
    )
  )
  const merges = A.join(
    A.map(
      sheet.merges,
      (range) => `<mergeCell ref="${XlsxAddress.format(range.first)}:${XlsxAddress.format(range.last)}"/>`
    ),
    ""
  )
  return Result.map(
    rows,
    (written) =>
      head +
      `<worksheet xmlns="${main}">${dimension}` +
      (Str.isEmpty(columns) ? "" : `<cols>${columns}</cols>`) +
      `<sheetData>${A.join(written, "")}</sheetData>` +
      (Str.isEmpty(merges) ? "" : `<mergeCells count="${sheet.merges.length}">${merges}</mergeCells>`) +
      "</worksheet>"
  )
})

/** The parts of a canonical workbook, each with its path in the archive.
 *
 * @category converting
 */
export const partsOf = (
  workbook: Pick<XlsxWorkbook, "dateSystem" | "sheets">
): Result.Result<ReadonlyArray<readonly [string, string]>, S.SchemaError> => {
  const cells = Iterable.flatMap(workbook.sheets, (sheet) => Iterable.flatMap(sheet.rows, (row) => row.cells))
  const seen = MutableHashSet.make(0)
  const formats = A.filterMap(cells, (cell) => {
    if (MutableHashSet.has(seen, cell.format.id)) return Result.failVoid
    MutableHashSet.add(seen, cell.format.id)
    return Result.succeed(cell.format)
  })
  const styles = MutableHashMap.fromIterable(Iterable.map(formats, (format, index) => [format.id, index + 1] as const))
  const styleOf = (id: number): number =>
    styles.pipe(
      MutableHashMap.get(id),
      O.getOrElse(() => 0)
    )
  const custom = A.filter(formats, (format) => format.id >= FIRST_CUSTOM_FORMAT)
  const numFmts = A.isReadonlyArrayEmpty(custom)
    ? ""
    : `<numFmts count="${custom.length}">${A.join(
        A.map(custom, (format) => `<numFmt numFmtId="${format.id}" formatCode="${escaped(format.code, false)}"/>`),
        ""
      )}</numFmts>`
  const xfs = A.join(
    A.map(
      formats,
      (format) => `<xf numFmtId="${format.id}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`
    ),
    ""
  )
  const stylesXml =
    `${head}<styleSheet xmlns="${main}">${numFmts}` +
    '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    `<cellXfs count="${formats.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xfs}</cellXfs>` +
    "</styleSheet>"
  const sheetPath = (index: number): string => `xl/worksheets/sheet${index + 1}.xml`
  const office = "application/vnd.openxmlformats-officedocument.spreadsheetml"
  const contentTypes =
    `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    `<Override PartName="/xl/workbook.xml" ContentType="${office}.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="${office}.styles+xml"/>` +
    A.join(
      A.map(workbook.sheets, (_, i) => `<Override PartName="/${sheetPath(i)}" ContentType="${office}.worksheet+xml"/>`),
      ""
    ) +
    "</Types>"
  const rootRelationships =
    `${head}<Relationships xmlns="${packageRelationships}">` +
    `<Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  const workbookXml =
    `${head}<workbook xmlns="${main}" xmlns:r="${relationships}">` +
    (workbook.dateSystem === "Date1904" ? '<workbookPr date1904="1"/>' : "") +
    "<sheets>" +
    A.join(
      A.map(
        workbook.sheets,
        (sheet, i) =>
          `<sheet name="${escaped(sheet.info.name, false)}" sheetId="${i + 1}"${XlsxSheetState.is.visible(sheet.info.state) ? "" : ` state="${sheet.info.state}"`} r:id="rId${i + 1}"/>`
      ),
      ""
    ) +
    "</sheets></workbook>"
  const workbookRelationships =
    `${head}<Relationships xmlns="${packageRelationships}">` +
    A.join(
      A.map(
        workbook.sheets,
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="${relationships}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      ),
      ""
    ) +
    `<Relationship Id="rId${workbook.sheets.length + 1}" Type="${relationships}/styles" Target="styles.xml"/>` +
    "</Relationships>"
  const sheets = Result.all(
    A.map(workbook.sheets, (sheet, i) => Result.map(sheetXml(sheet, styleOf), (xml) => [sheetPath(i), xml] as const))
  )
  return Result.map(sheets, (parts) => [
    ["[Content_Types].xml", contentTypes],
    ["_rels/.rels", rootRelationships],
    ["xl/workbook.xml", workbookXml],
    ["xl/_rels/workbook.xml.rels", workbookRelationships],
    ["xl/styles.xml", stylesXml],
    ...parts
  ])
}

/** The parts as one archive. Deflating needs the runtime's `CompressionStream`, so this is an Effect.
 *
 * @category programs
 */
export const archiveOf = (input: {
  readonly parts: ReadonlyArray<readonly [string, string]>
  readonly method: "Deflate" | "Store"
}): Effect.Effect<Uint8Array, Zip.ZipError> =>
  Stream.fromIterable(A.map(input.parts, ([path, text]) => Zip.file(path, text, { method: input.method }))).pipe(
    Stream.pipeThroughChannel(Zip.encode()),
    Stream.runCollect,
    Effect.map(Bytes.concat)
  )
