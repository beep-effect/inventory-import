/**
 * The workbooks the parity test reads: the fixtures, for the sheet the reader would pick and for every sheet a person
 * could choose, and files built here from hand-written parts, each named for what it holds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Zip from "effect/encoding/Zip"

import { stylesWith } from "@beep/xlsx/XlsxWorkbooks"

const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
const pkg = "http://schemas.openxmlformats.org/package/2006/relationships"
const office = "application/vnd.openxmlformats-officedocument.spreadsheetml"

/** A sheet after the first: its name and its XML. */
type OtherSheet = { readonly name: string; readonly xml: string }

/**
 * A workbook from hand-written parts: the XML of its sheet "Items" and of the `others` after it, and a styles part
 * whose style n is the nth code.
 */
export const workbookStart = {
  codes: A.empty<string>(),
  others: A.empty<OtherSheet>(),
  strings: `${head}<sst xmlns="${main}"/>`
}
export const built = Effect.fnUntraced(function* (input: {
  readonly sheet: string
  readonly codes: ReadonlyArray<string>
  readonly strings: string
  readonly others: ReadonlyArray<OtherSheet>
}): Effect.fn.Return<Uint8Array> {
  const others = A.map(input.others, (other, at) => ({ ...other, part: `sheet${at + 2}.xml`, id: `rId${at + 4}` }))
  const each = (say: (other: (typeof others)[number]) => string): string => A.join(A.map(others, say), "")
  const styles = stylesWith({ codes: input.codes, applyNumberFormat: true })
  const types =
    `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="${office}.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${office}.worksheet+xml"/>` +
    each(({ part }) => `<Override PartName="/xl/worksheets/${part}" ContentType="${office}.worksheet+xml"/>`) +
    `<Override PartName="/xl/styles.xml" ContentType="${office}.styles+xml"/>` +
    `<Override PartName="/xl/sharedStrings.xml" ContentType="${office}.sharedStrings+xml"/></Types>`
  const parts: ReadonlyArray<readonly [string, string]> = [
    ["[Content_Types].xml", types],
    [
      "_rels/.rels",
      `${head}<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    ],
    [
      "xl/workbook.xml",
      `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Items" sheetId="1" r:id="rId1"/>` +
        each(({ name, id }) => `<sheet name="${name}" sheetId="${Str.slice(3)(id)}" r:id="${id}"/>`) +
        `</sheets></workbook>`
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${head}<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/>` +
        each(({ id, part }) => `<Relationship Id="${id}" Type="${rel}/worksheet" Target="worksheets/${part}"/>`) +
        `<Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/>` +
        `<Relationship Id="rId3" Type="${rel}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`
    ],
    ["xl/styles.xml", styles],
    ["xl/sharedStrings.xml", input.strings],
    ["xl/worksheets/sheet1.xml", input.sheet],
    ...A.map(others, ({ part, xml }): readonly [string, string] => [`xl/worksheets/${part}`, xml])
  ]
  return yield* Stream.fromIterable(A.map(parts, ([path, text]) => Zip.file(path, text))).pipe(
    Stream.pipeThroughChannel(Zip.encode()),
    Stream.runCollect,
    Effect.map(Bytes.concat),
    Effect.orDie
  )
})
/** A text cell at `ref`. */
export const text: {
  (value: string): (ref: string) => string
  (ref: string, value: string): string
} = dual(2, (ref: string, value: string): string => `<c r="${ref}" t="inlineStr"><is><t>${value}</t></is></c>`)
const bare = (value: string) => `<c t="inlineStr"><is><t>${value}</t></is></c>`
const header = `<row r="1">${text("A1", "SKU")}${text("B1", "Name")}${text("C1", "Quantity")}${text("D1", "Counted")}</row>`
/** A sheet's XML around its rows, with what comes before them. */
export const worksheet: {
  (before: string): (rows: string) => string
  (rows: string, before: string): string
} = dual(
  2,
  (rows: string, before: string): string =>
    `${head}<worksheet xmlns="${main}">${before}<sheetData>${rows}</sheetData></worksheet>`
)
const sheetOf: {
  (before: string): (rows: string) => string
  (rows: string, before: string): string
} = dual(2, (rows: string, before: string): string => worksheet(`${header}${rows}`, before))

const sharedFormulas =
  `<row r="2">${text("A2", "A-1")}${text("B2", "Bolt")}<c r="C2"><v>2</v></c><c r="D2"><f t="shared" ref="D2:D4" si="0">C2*$C$2+1</f><v>5</v></c></row>` +
  `<row r="3">${text("A3", "A-2")}${text("B3", "Nut")}<c r="C3"><v>3</v></c><c r="D3"><f t="shared" si="0"/><v>7</v></c></row>` +
  `<row r="4">${text("A4", "A-3")}${text("B4", "Washer")}<c r="C4"><v>4</v></c><c r="D4"><f t="shared" si="0"/><v>9</v></c></row>`

const textStrings =
  `${head}<sst xmlns="${main}"><si><t>plain</t></si>` +
  `<si><r><t>two </t></r><r><rPr><b/></rPr><t>runs</t></r><rPh sb="0" eb="1"><t>phonetic</t></rPh></si>` +
  `<si><t xml:space="preserve"> spaced </t></si><si><t>tab_x0009_bed</t></si></sst>`
const textRows =
  `<row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2" t="s"><v>1</v></c><c r="C2" t="str"><f>A2&amp;"!"</f><v>plain!</v></c><c r="D2" t="s"><v>2</v></c></row>` +
  `<row r="3"><c r="A3" t="s"><v>3</v></c>${text("B3", "a &amp; b &lt;c&gt;")}<c r="C3" t="inlineStr"><is><r><t>rich </t></r><r><t>inline</t></r></is></c><c r="D3" t="b"><v>0</v></c></row>`

const formatCodes = ["yyyy-mm-dd", "h:mm:ss", "00000", "$#,##0.00", "0%", "m/d/yy h:mm", "d-mmm-yy"]
const formatRows = A.join(
  A.map(
    [59, 60, 61, 0.75, 46_085.604_166_666_66, 123, 1234.5, 0.5],
    (value, i) =>
      `<row r="${i + 2}">${text(`A${i + 2}`, `S-${i}`)}` +
      A.join(
        A.map(formatCodes, (_, style) => `<c r="${"BCDEFGH"[style]}${i + 2}" s="${style + 1}"><v>${value}</v></c>`),
        ""
      ) +
      "</row>"
  ),
  ""
)

const bareRows = `<row>${bare("A-1")}<c><v>1</v></c></row><row r="5" hidden="1">${text("A5", "A-2")}<c r="C5"><v>2</v></c></row>`
const prefixedCell: {
  (value: string): (ref: string) => string
  (ref: string, value: string): string
} = dual(
  2,
  (ref: string, value: string): string => `<x:c r="${ref}" t="inlineStr"><x:is><x:t>${value}</x:t></x:is></x:c>`
)
const prefixed =
  `<?xml version="1.0"?><x:worksheet xmlns:x="${main}"><x:dimension ref="A1:B3"/><x:sheetData>` +
  `<x:row r="1">${prefixedCell("A1", "SKU")}${prefixedCell("B1", "Quantity")}</x:row>` +
  `<x:row r="2">${prefixedCell("A2", "A-1")}<x:c r="B2"><x:v>4</x:v></x:c></x:row>` +
  `<x:row r="3">${prefixedCell("A3", "A-2")}<x:c r="B3"><x:v>5</x:v></x:c></x:row>` +
  `</x:sheetData><x:mergeCells count="1"><x:mergeCell ref="A3:B3"/></x:mergeCells></x:worksheet>`

/** A workbook whose sheet declares rows 1 to 3 and holds rows 1 to 5. */
export const lyingExtent = built({
  ...workbookStart,
  sheet: sheetOf(
    A.join(
      A.map(
        [2, 3, 4, 5],
        (r) => `<row r="${r}">${text(`A${r}`, `A-${r}`)}${text(`B${r}`, "Bolt")}<c r="C${r}"><v>${r}</v></c></row>`
      ),
      ""
    ),
    '<dimension ref="A1:D3"/>'
  )
})

/** The fixtures every sheet of which is read. */
export const fixtureNames = [
  "date-1904.xlsx",
  "empty.xlsx",
  "libreoffice.xlsx",
  "messy.xlsx",
  "no-header.xlsx",
  "sheets.xlsx"
]

/** One workbook to read: its name, its bytes, and the sheet chosen (none for the reader's own pick). */
export interface XlsxCase {
  readonly name: string
  readonly bytes: Effect.Effect<Uint8Array>
  readonly sheet: O.Option<string>
}

/** The files built by hand, and a fixture cut short. `read` loads a fixture's bytes. */
export const builtCases = (read: (name: string) => Uint8Array): ReadonlyArray<XlsxCase> => [
  {
    name: "built-shared-formulas",
    bytes: built({ ...workbookStart, sheet: sheetOf(sharedFormulas, "") }),
    sheet: O.none()
  },
  {
    name: "built-text",
    bytes: built({ ...workbookStart, sheet: sheetOf(textRows, ""), strings: textStrings }),
    sheet: O.none()
  },
  {
    name: "built-formats",
    bytes: built({ ...workbookStart, sheet: sheetOf(formatRows, ""), codes: formatCodes }),
    sheet: O.none()
  },
  {
    name: "built-bare-references",
    bytes: built({ ...workbookStart, sheet: sheetOf(bareRows, '<cols><col min="2" max="2" hidden="1"/></cols>') }),
    sheet: O.none()
  },
  { name: "built-prefixed", bytes: built({ ...workbookStart, sheet: prefixed }), sheet: O.none() },
  { name: "cut-short", bytes: Effect.sync(() => read("messy.xlsx").subarray(0, 3000)), sheet: O.none() }
]
