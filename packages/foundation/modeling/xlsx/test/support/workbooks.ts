/**
 * Workbooks built from hand-written parts, each named for what it holds. A test asks for one by name and gets its
 * bytes; nothing binary is committed, so what a fixture holds can be read here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Zip from "effect/encoding/Zip"

import { XlsxSheetState } from "@beep/xlsx/XlsxWorkbook"

import { $I } from "../../src/internal/identity.ts"

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
const strictMain = "http://purl.oclc.org/ooxml/spreadsheetml/main"
const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
const pkg = "http://schemas.openxmlformats.org/package/2006/relationships"
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

/** One part of an archive: its path and its text. */
export type Part = readonly [path: string, text: string | Uint8Array]

const archiveWith =
  (options?: Zip.FileOptions) =>
  (parts: ReadonlyArray<Part>): Effect.Effect<Uint8Array> =>
    Stream.fromIterable(A.map(parts, ([path, text]) => Zip.file(path, text, options))).pipe(
      Stream.pipeThroughChannel(Zip.encode()),
      Stream.runCollect,
      Effect.map(Bytes.concat),
      Effect.orDie
    )

/** Parts as one zip archive, in the order given. */
export const archive = archiveWith()

/** Parts stored without compression for fixture tests that inspect the entry bytes. */
export const storedArchive = archiveWith({ method: "Store" })

const emptyText = Effect.succeed("")
const defaultNamespace = Effect.succeed(main)
const defaultOrdering = Effect.succeed(false)
const noParts = Effect.succeed(A.empty<Part>())

/**
 * Hand-built workbook XML parts and archive ordering
 *
 * **Details**
 *
 * Missing XML parts decode to optional values.
 *
 * @see {@link Recipe.Encoded} for the `sheets` array and each entry’s `name`
 */
export class Recipe extends S.Opaque<Recipe, { readonly brand: unique symbol }>()(
  S.Struct({
    sheets: S.Array(
      S.Struct({
        name: S.String.annotateKey({ description: "The name recorded for the sheet" }),
        xml: S.String.annotateKey({ description: "The worksheet XML part as written" }),
        state: XlsxSheetState.omit(["visible"])
          .annotateKey({ description: "Hidden sheet state; left out for a visible sheet" })
          .pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))
      }).annotateKey({ description: "One sheet and its worksheet XML" })
    ).annotateKey({ description: "Sheets in archive and workbook order" }),
    sharedStrings: S.String.annotateKey({
      description: "Shared text XML part; left out when the archive has none"
    }).pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    styles: S.String.annotateKey({ description: "Styles XML part; left out when the archive has none" }).pipe(
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    workbookPr: S.String.annotateKey({ description: "Workbook properties XML" }).pipe(
      S.withConstructorDefault(emptyText),
      S.withDecodingDefaultTypeKey(emptyText)
    ),
    stringsFirst: S.Boolean.annotateKey({ description: "Whether the shared text part precedes worksheet parts" }).pipe(
      S.withConstructorDefault(defaultOrdering),
      S.withDecodingDefaultTypeKey(defaultOrdering)
    ),
    namespace: S.String.annotateKey({ description: "The workbook XML namespace" }).pipe(
      S.withConstructorDefault(defaultNamespace),
      S.withDecodingDefaultTypeKey(defaultNamespace)
    ),
    extra: S.Array(
      S.Tuple([
        S.String.annotateKey({ description: "The extra part path in the archive" }),
        S.Union([
          S.String.annotateKey({ description: "An extra text part" }),
          S.Uint8Array.annotateKey({ description: "An extra binary part" })
        ]).annotateKey({ description: "The exact text or bytes of the extra part" })
      ]).annotateKey({ description: "One extra archive part" })
    )
      .annotateKey({ description: "Additional parts in the requested order" })
      .pipe(S.withConstructorDefault(noParts), S.withDecodingDefaultTypeKey(noParts))
  }).pipe($I.annotate("Recipe", { description: "Hand-built workbook XML parts and archive ordering" }))
) {}

/** `Recipe` on the wire: the explicit fixture inputs before decoding. */
export declare namespace Recipe {
  /**
   * The input representation of `Recipe`.
   *
   * @see {@link Recipe} for the schema that checks the `sheets` array and each entry’s `name`
   * @category models
   */
  export interface Encoded {
    readonly sheets: ReadonlyArray<{
      readonly name: string
      readonly xml: string
      readonly state?: "hidden" | "veryHidden"
    }>
    readonly sharedStrings?: string
    readonly styles?: string
    readonly workbookPr?: string
    readonly stringsFirst?: boolean
    readonly namespace?: string
    readonly extra?: ReadonlyArray<readonly [string, string | Uint8Array]>
  }
}

/** The explicit fixture inputs before decoding at the builder boundary. */
export type RecipeInput = Recipe.Encoded

/** The parts of a hand-built workbook. */
export const partsOf = (input: RecipeInput): Effect.Effect<ReadonlyArray<Part>, S.SchemaError> =>
  Effect.map(S.decodeEffect(Recipe)(input), (recipe): ReadonlyArray<Part> => {
    const ns = recipe.namespace
    const sheets = A.map(recipe.sheets, (sheet, i): Part => [`xl/worksheets/sheet${i + 1}.xml`, sheet.xml])
    const strings: ReadonlyArray<Part> = O.match(recipe.sharedStrings, {
      onNone: A.empty,
      onSome: (text): ReadonlyArray<Part> => [["xl/sharedStrings.xml", text]]
    })
    const styles: ReadonlyArray<Part> = O.match(recipe.styles, {
      onNone: A.empty,
      onSome: (text): ReadonlyArray<Part> => [["xl/styles.xml", text]]
    })
    const workbook =
      `${head}<workbook xmlns="${ns}" xmlns:r="${rel}">${recipe.workbookPr}<sheets>` +
      A.join(
        A.map(recipe.sheets, (sheet, i) =>
          O.match(sheet.state, {
            onNone: () => `<sheet name="${sheet.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
            onSome: (state) => `<sheet name="${sheet.name}" sheetId="${i + 1}" state="${state}" r:id="rId${i + 1}"/>`
          })
        ),
        ""
      ) +
      "</sheets></workbook>"
    const sheetLinks = A.join(
      A.map(
        recipe.sheets,
        (_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      ),
      ""
    )
    const withStrings = O.match(recipe.sharedStrings, {
      onNone: () => `${head}<Relationships xmlns="${pkg}">${sheetLinks}`,
      onSome: () =>
        `${head}<Relationships xmlns="${pkg}">${sheetLinks}<Relationship Id="rIdS" Type="${rel}/sharedStrings" Target="sharedStrings.xml"/>`
    })
    const links = O.match(recipe.styles, {
      onNone: () => `${withStrings}</Relationships>`,
      onSome: () => `${withStrings}<Relationship Id="rIdT" Type="${rel}/styles" Target="styles.xml"/></Relationships>`
    })
    return [
      ["[Content_Types].xml", `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`],
      [
        "_rels/.rels",
        `${head}<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
      ],
      ["xl/_rels/workbook.xml.rels", links],
      ...(recipe.stringsFirst === true ? [...strings, ...sheets] : [...sheets, ...strings]),
      ["xl/workbook.xml", workbook],
      ...styles,
      ...recipe.extra
    ]
  })

/** A hand-built workbook as bytes. */
export const workbook = (recipe: RecipeInput): Effect.Effect<Uint8Array, S.SchemaError> =>
  Effect.flatMap(partsOf(recipe), archive)

/**
 * Worksheet XML and its surroundings
 *
 * **Details**
 *
 * The XML fragments surround the rows in the fixture worksheet.
 *
 * @see {@link SheetWrapper.Encoded} for the input fields `rows` and `before`
 */
export class SheetWrapper extends S.Opaque<SheetWrapper, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.String.annotateKey({ description: "Rows as worksheet XML" }),
    before: S.String.annotateKey({ description: "XML before the sheet data" }).pipe(
      S.withConstructorDefault(emptyText),
      S.withDecodingDefaultTypeKey(emptyText)
    ),
    after: S.String.annotateKey({ description: "XML after the sheet data" }).pipe(
      S.withConstructorDefault(emptyText),
      S.withDecodingDefaultTypeKey(emptyText)
    ),
    ns: S.String.annotateKey({ description: "The worksheet namespace" }).pipe(
      S.withConstructorDefault(defaultNamespace),
      S.withDecodingDefaultTypeKey(defaultNamespace)
    )
  }).pipe($I.annotate("SheetWrapper", { description: "Worksheet XML and its surroundings" }))
) {}

/** The worksheet wrapper fields as supplied to the fixture. */
export declare namespace SheetWrapper {
  /**
   * The input representation of `SheetWrapper`.
   *
   * @see {@link SheetWrapper} for the schema that checks the input fields `rows` and `before`
   * @category models
   */
  export interface Encoded {
    readonly rows: string
    readonly before?: string
    readonly after?: string
    readonly ns?: string
  }
}

/** A worksheet part around its rows. */
export const sheet = (rows: string): string => sheetWith({ rows })

/** A worksheet part around its rows, with what comes before or after the sheet data, or another namespace. */
export const sheetWith = (input: Parameters<typeof SheetWrapper.make>[0]): string => {
  const { rows, ns, before, after } = SheetWrapper.make(input)
  return `${head}<worksheet xmlns="${ns}">${before}<sheetData>${rows}</sheetData>${after}</worksheet>`
}

/** A shared text table from its entries, each already XML. */
export const strings = (entries: ReadonlyArray<string>): string =>
  `${head}<sst xmlns="${main}" count="${entries.length}">${A.join(
    A.map(entries, (entry) => `<si>${entry}</si>`),
    ""
  )}</sst>`

/**
 * A styles part whose style 0 is General and whose style n is the nth code given.
 *
 * **Details**
 *
 * `applyNumberFormat` marks each coded style as Excel writes it, with `applyNumberFormat="1"`; without it the styles
 * carry the code alone, as some writers leave them.
 *
 * @category constructors
 */
export const stylesWith = (input: {
  readonly codes: ReadonlyArray<string>
  readonly applyNumberFormat: boolean
}): string =>
  `${head}<styleSheet xmlns="${main}"><numFmts count="${input.codes.length}">` +
  A.join(
    A.map(input.codes, (code, i) => `<numFmt numFmtId="${164 + i}" formatCode="${code}"/>`),
    ""
  ) +
  `</numFmts><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders>` +
  `<cellXfs count="${input.codes.length + 1}"><xf numFmtId="0"/>` +
  A.join(
    A.map(
      input.codes,
      (_, i) => `<xf numFmtId="${164 + i}"${input.applyNumberFormat ? ' applyNumberFormat="1"' : ""}/>`
    ),
    ""
  ) +
  "</cellXfs></styleSheet>"

/** A styles part whose style 0 is General and whose style n is the nth code given, the code alone on each style. */
export const styles = (codes: ReadonlyArray<string>): string => stylesWith({ codes, applyNumberFormat: false })

/** The namespace a Strict workbook uses. */
export const strict = strictMain
