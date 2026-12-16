/**
 * The workbook part and what hangs off it: the sheets with their names, states and paths, the date system, the
 * number format of every style, the shared text table, and the names of the parts that are not modelled.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { MAX_FORMAT_CHARS, XlsxNumberFormat } from "../XlsxCell.schema.ts"
import type { XlsxContainer, XlsxFatal } from "../XlsxDiagnostic.schema.ts"
import { DamagedXml, LimitExceeded, MissingPart, NoSheets, NotAWorkbook } from "../XlsxDiagnostic.schema.ts"
import { XlsxReadOptions } from "../XlsxOptions.schema.ts"
import { XlsxDateSystem } from "../XlsxSerial.schema.ts"
import type { XlsxDroppedKind } from "../XlsxWorkbook.schema.ts"
import {
  XlsxDroppedPart,
  XlsxSheetInfo,
  XlsxSheetName,
  XlsxSheetNameKey,
  XlsxSheetState,
  XlsxWorkbook
} from "../XlsxWorkbook.schema.ts"
import { bytesOf, census, collect, sniffContainer, stop } from "./container.ts"
import { $I } from "./identity.ts"
import { RawFormatKind, classify, isDateFormat, renderDate } from "./numberFormat.ts"
import type { Relationship, XmlElement, XmlEvent } from "./ooxml.ts"
import {
  attribute,
  child,
  children,
  eventsOf,
  isTrue,
  localName,
  relationshipsOf,
  relationshipsPath,
  rootOf,
  unescaped,
  writtenCellChars
} from "./ooxml.ts"
import { isXmlSafe } from "./text.ts"
import { detached } from "./trusted.ts"

/** A sheet as the workbook part names it, and where its XML is. */
class SheetEntry extends S.Opaque<SheetEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    name: XlsxSheetInfo.fields.name,
    state: XlsxSheetInfo.fields.state,
    path: S.String.annotateKey({ description: "Resolved worksheet part path inside the archive" })
  }).pipe($I.annotate("SheetEntry", { description: "A worksheet listed in the workbook XML" }))
) {}

/** A style's number format and its rendering classification. */
class StyleFormat extends S.Opaque<StyleFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    format: XlsxNumberFormat.annotateKey({ description: "The number format assigned to the style" }),
    dated: S.Boolean.annotateKey({ description: "Whether a number under the style is a date" }),
    notShown: S.Boolean.annotateKey({ description: "Whether the format has no supported display text" })
  }).pipe($I.annotate("StyleFormat", { description: "Cached rendering information for a worksheet style" }))
) {}

/** The workbook properties used by the reader. */
class WorkbookProperties extends S.Opaque<WorkbookProperties, { readonly brand: unique symbol }>()(
  S.Struct({ dateSystem: XlsxWorkbook.fields.dateSystem }).pipe(
    $I.annotate("WorkbookProperties", { description: "Date settings carried by the workbook properties" })
  )
) {}

const workbookPropertiesFromXml = S.Option(S.String).pipe(
  S.decodeTo(WorkbookProperties, {
    decode: SchemaGetter.transform((token) => (O.exists(token, isTrue) ? { dateSystem: "Date1904" } : {})),
    encode: SchemaGetter.transform(({ dateSystem }) => (dateSystem === "Date1904" ? O.some("1") : O.none()))
  }),
  $I.annotate("WorkbookPropertiesFromXml", {
    description: "Workbook properties decoded from the date1904 attribute"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

/** A workbook opened: everything but its sheets' rows. */
class Opened extends S.Opaque<Opened, { readonly brand: unique symbol }>()(
  S.Struct({
    bytes: S.Uint8Array.annotateKey({ description: "Original workbook archive for subsequent passes" }),
    limits: XlsxReadOptions.fields.limits.annotateKey({
      description: "Limits in force for the workbook and worksheet readers"
    }),
    dateSystem: XlsxDateSystem.annotateKey({ description: "Date system used for serials in this workbook" }),
    sheets: S.NonEmptyArray(SheetEntry).annotateKey({ description: "Worksheets in workbook order" }),
    styles: S.Array(StyleFormat).annotateKey({ description: "Rendering information by cell style index" }),
    strings: S.Array(S.String).annotateKey({ description: "Shared text by string table index" }),
    dropped: S.Array(XlsxDroppedPart).annotateKey({ description: "Archive parts outside the workbook model" })
  }).pipe($I.annotate("Opened", { description: "Workbook metadata and archive bytes before reading rows" }))
) {}

export type {
  /**
   * Workbook metadata and archive bytes before reading rows
   *
   * @category models
   */
  Opened
}
export type {
  /**
   * A worksheet listed in the workbook XML
   *
   * @category models
   */
  SheetEntry
}
export type {
  /**
   * Cached rendering information for a worksheet style
   *
   * @category models
   */
  StyleFormat
}

/** What the sheet reader needs to know of a number format.
 *
 * @category converting
 */
export const styleOf = (format: XlsxNumberFormat): StyleFormat => {
  const dated = isDateFormat(format.code)
  return StyleFormat.make({
    format,
    dated,
    notShown: dated
      ? O.isNone(renderDate({ code: format.code, serial: 1, date1904: false }))
      : RawFormatKind.guards.Other(classify(format.code))
  })
}

/**
 * The style used when the workbook supplies no applicable format.
 *
 * @category constants
 */
export const generalStyle = styleOf(XlsxNumberFormat.general)

const malformed: {
  (reason: string): (path: string) => XlsxFatal
  (path: string, reason: string): XlsxFatal
} = dual(2, (path: string, reason: string): XlsxFatal =>
  stop(DamagedXml.make({ path: Str.slice(0, 1024)(path), line: 0, column: 0, reason }))
)

const endsWith: {
  (kind: string): (type: string) => boolean
  (type: string, kind: string): boolean
} = dual(2, (type: string, kind: string): boolean => Str.endsWith(`/${kind}`)(type))

/** The number format of each style index, from the styles part. */
const stylesOf = Effect.fnUntraced(function* (input: {
  readonly path: string
  readonly bytes: Uint8Array
  readonly limits: XlsxReadOptions["limits"]
}): Effect.fn.Return<{ readonly styles: ReadonlyArray<StyleFormat>; readonly more: boolean }, XlsxFatal> {
  const root = yield* rootOf({ path: input.path, bytes: input.bytes, cellChars: input.limits.maxCellChars })
  const numFmts = child({ of: root, name: "numFmts" })
  const codes = numFmts.pipe(
    O.map((of) => children({ of, name: "numFmt" })),
    O.getOrElse(A.empty<XmlElement>),
    A.filterMap((numFmt) => {
      const id = Number(numFmt.attributes["numFmtId"])
      const code = numFmt.attributes["formatCode"] ?? ""
      return Number.isInteger(id) && id >= 0 && id <= 65535 && code.length <= MAX_FORMAT_CHARS && isXmlSafe(code)
        ? Result.succeed([id, code] as const)
        : Result.failVoid
    }),
    HashMap.fromIterable
  )
  const formats = MutableHashMap.empty<number, StyleFormat>()
  const formatOf = (id: number): StyleFormat => {
    const known = MutableHashMap.get(formats, id)
    if (O.isSome(known)) return known.value
    const format = codes.pipe(
      HashMap.get(id),
      O.map((code) => XlsxNumberFormat.make({ id, code })),
      O.orElse(() => XlsxNumberFormat.builtin(id))
    )
    const made = format.pipe(
      O.map(styleOf),
      O.getOrElse(() => (id === 0 ? generalStyle : styleOf(XlsxNumberFormat.make({ id }))))
    )
    MutableHashMap.set(formats, id, made)
    return made
  }
  const cellXfs = child({ of: root, name: "cellXfs" })
  const styles = cellXfs.pipe(
    O.map((of) => children({ of, name: "xf" })),
    O.getOrElse(A.empty),
    A.map((xf) => {
      const id = Number(O.getOrElse(R.get(xf.attributes, "numFmtId"), () => "0"))
      return Number.isInteger(id) && id >= 0 && id <= 65535 ? formatOf(id) : generalStyle
    })
  )
  const countOf = (name: string): number => {
    const element = child({ of: root, name })
    return O.match(element, { onNone: () => 0, onSome: ({ children }) => A.countBy(children, (c) => !P.isString(c)) })
  }
  const more = countOf("fonts") > 1 || countOf("fills") > 2 || countOf("borders") > 1 || countOf("dxfs") > 0
  return { styles, more }
})

/** The shared text table: each entry's text, its formatted runs joined and its phonetic runs left out. */
const stringsOf = Effect.fnUntraced(function* (input: {
  readonly path: string
  readonly bytes: Uint8Array
  readonly limits: XlsxReadOptions["limits"]
}): Effect.fn.Return<ReadonlyArray<string>, XlsxFatal> {
  let count = 0
  let depth = 0
  let entryAt = -1
  let phoneticAt = -1
  let textAt = -1
  let text = ""
  let failed: O.Option<"SharedStrings" | "CellChars"> = O.none()
  // Each kind of event, told by its case (built once for the table: one is sent per tag and per text).
  const step = Match.typeTags<XmlEvent>()({
    StartElement: (event): O.Option<string> => {
      depth += 1
      const name = localName(event.name)
      if (entryAt === -1) {
        if (name === "si" && depth === 2) {
          entryAt = depth
          text = ""
        }
      } else if (phoneticAt === -1) {
        if (name === "rPh") phoneticAt = depth
        else if (name === "t") textAt = depth
      }
      return O.none()
    },
    EndElement: (): O.Option<string> => {
      let value = O.none<string>()
      if (depth === textAt) textAt = -1
      else if (depth === phoneticAt) phoneticAt = -1
      else if (depth === entryAt) {
        entryAt = -1
        const read = unescaped(text)
        if (count >= input.limits.maxSharedStrings) failed = O.some("SharedStrings")
        else if (read.length > input.limits.maxCellChars) failed = O.some("CellChars")
        else {
          count += 1
          value = O.some(detached(read))
        }
      }
      depth -= 1
      return value
    },
    Text: (event): O.Option<string> => {
      if (textAt === -1) return O.none()
      text += event.text
      // The limit is on the text as read; what is held while it is written out is bounded by its longest spelling.
      if (text.length > writtenCellChars(input.limits.maxCellChars)) failed = O.some("CellChars")
      return O.none()
    },
    Declaration: () => O.none<string>(),
    Doctype: () => O.none<string>(),
    Comment: () => O.none<string>(),
    ProcessingInstruction: () => O.none<string>()
  })
  const strings = yield* eventsOf({
    path: input.path,
    body: Stream.make(input.bytes),
    cellChars: input.limits.maxCellChars
  }).pipe(
    Stream.takeWhile(() => O.isNone(failed)),
    Stream.filterMap(Filter.fromPredicateOption((event) => (O.isNone(failed) ? step(event) : O.none()))),
    Stream.runCollect
  )
  if (O.isSome(failed)) {
    return yield* Effect.fail(stop(LimitExceeded.make({ limit: failed.value, path: Str.slice(0, 1024)(input.path) })))
  }
  return strings
})

/** The recognized dropped parts, in their original precedence order. */
const droppedKinds: ReadonlyArray<readonly [string, XlsxDroppedKind]> = [
  ["/theme/", "Theme"],
  ["vbaProject", "Macros"],
  ["/charts/", "Chart"],
  ["/chartsheets/", "Chart"],
  ["/drawings/", "Drawing"],
  ["/media/", "Drawing"],
  ["omments", "Comments"],
  ["/tables/", "Table"],
  ["pivot", "Pivot"],
  ["/externalLinks/", "ExternalLink"]
]

const droppedKindOf = (path: string): XlsxDroppedKind => {
  const known = A.findFirst(droppedKinds, ([piece]) => Str.includes(piece)(path))
  if (O.isSome(known)) return known.value[1]
  if (Str.startsWith("docProps/")(path)) return "Properties"
  return "Other"
}

/** The content types of a spreadsheet's main part: a workbook and a template, each with and without macros. */
const spreadsheetMainTypes: ReadonlyArray<string> = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
  "application/vnd.ms-excel.sheet.macroEnabled.main+xml",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml",
  "application/vnd.ms-excel.template.macroEnabled.main+xml"
]

/**
 * Whether the archive's content types call a part a spreadsheet's main part (one of `spreadsheetMainTypes`), and not
 * a document's or a presentation's. No content types, or none for the part, is no.
 */
const spreadsheetTyped = Effect.fnUntraced(function* (input: {
  readonly kept: HashMap.HashMap<string, Uint8Array>
  readonly part: string
  readonly limits: XlsxReadOptions["limits"]
}): Effect.fn.Return<boolean, XlsxFatal> {
  const types = HashMap.get(input.kept, "[Content_Types].xml")
  if (O.isNone(types)) return false
  const root = yield* rootOf({
    path: "[Content_Types].xml",
    bytes: types.value,
    cellChars: input.limits.maxCellChars
  })
  return A.some(
    children({ of: root, name: "Override" }),
    (override) =>
      override.attributes["PartName"] === `/${input.part}` &&
      A.contains(spreadsheetMainTypes, override.attributes["ContentType"] ?? "")
  )
})

/** Checks the input cap and refuses containers that cannot be spreadsheets. */
const workbookContainer = Effect.fnUntraced(function* (input: {
  readonly bytes: Uint8Array
  readonly limits: XlsxReadOptions["limits"]
}): Effect.fn.Return<XlsxContainer, XlsxFatal> {
  const { bytes, limits } = input
  if (bytes.length > bytesOf(limits.maxInputBytes)) {
    return yield* Effect.fail(stop(LimitExceeded.make({ limit: "InputBytes", path: "" })))
  }
  const container = sniffContainer(bytes)
  // A zip whose bytes name no workbook part may still be one: its main part can have another name, which only its
  // root relationships and its content types say. So such a zip is opened, and refused below unless they say so.
  if (container !== "Workbook" && container !== "MacroWorkbook" && container !== "OtherZip") {
    return yield* Effect.fail(stop(NotAWorkbook.make({ container })))
  }
  return container
})

/**
 * Opens a workbook: checks what the file is, counts every part against the caps, and reads the workbook part, the
 * styles and the shared text. The sheets' own XML is left for the pass that reads rows.
 *
 * @category programs
 */
export const open = Effect.fnUntraced(function* (input: {
  readonly bytes: Uint8Array
  readonly limits: XlsxReadOptions["limits"]
}): Effect.fn.Return<Opened, XlsxFatal> {
  const { bytes, limits } = input
  const container = yield* workbookContainer(input)
  // Until its root relationships say otherwise, a zip that names no workbook part is no workbook: an archive that
  // cannot be read that far is said to be what its bytes showed, not a damaged workbook.
  const unproven = <A>(read: Effect.Effect<A, XlsxFatal>): Effect.Effect<A, XlsxFatal> =>
    container === "OtherZip" ? Effect.mapError(read, () => stop(NotAWorkbook.make({ container }))) : read
  const first = yield* unproven(
    census({
      bytes,
      limits,
      // Every small XML part is held on this pass, so the workbook part, the styles and the shared text are usually
      // in hand without a second one; this pass skips XML files whose paths contain `/worksheets/`.
      keep: (path) =>
        Str.endsWith(".rels")(path) ||
        path === "[Content_Types].xml" ||
        (Str.endsWith(".xml")(path) && !Str.includes("/worksheets/")(path))
    })
  )
  const present = MutableHashSet.fromIterable(first.paths)
  const partOf = Effect.fnUntraced(function* (from: {
    readonly kept: typeof first.kept
    readonly path: string
  }): Effect.fn.Return<Uint8Array, XlsxFatal> {
    const found = HashMap.get(from.kept, from.path)
    return O.isSome(found)
      ? found.value
      : yield* Effect.fail(stop(MissingPart.make({ path: Str.slice(0, 1024)(from.path) })))
  })
  const relationships = Effect.fnUntraced(function* (
    part: string
  ): Effect.fn.Return<ReadonlyArray<Relationship>, XlsxFatal> {
    const path = relationshipsPath(part)
    const root = yield* rootOf({
      path,
      bytes: yield* partOf({ kept: first.kept, path }),
      cellChars: limits.maxCellChars
    })
    return relationshipsOf({ root, part })
  })
  const rootRelationships = MutableHashSet.has(present, "_rels/.rels") ? yield* unproven(relationships("")) : []
  const main = O.map(
    A.findFirst(rootRelationships, (r) => endsWith(r.type, "officeDocument")),
    (r) => r.path
  )
  /** Confirms an otherwise unrecognized ZIP by its declared main part. */
  const proveWorkbook = Effect.fnUntraced(function* (): Effect.fn.Return<void, XlsxFatal> {
    if (container !== "OtherZip") return
    const typed = O.isSome(main) && (yield* unproven(spreadsheetTyped({ kept: first.kept, part: main.value, limits })))
    if (!typed) return yield* Effect.fail(stop(NotAWorkbook.make({ container })))
  })
  yield* proveWorkbook()
  const workbookPath = O.getOrElse(main, () => "xl/workbook.xml")
  if (!MutableHashSet.has(present, workbookPath)) {
    return yield* Effect.fail(stop(MissingPart.make({ path: Str.slice(0, 1024)(workbookPath) })))
  }
  const links: ReadonlyArray<Relationship> = yield* relationships(workbookPath)
  const pathOfKind = (kind: string): O.Option<string> =>
    A.findFirst(links, (r) => endsWith(r.type, kind)).pipe(
      O.map((r) => r.path),
      O.filter((path) => MutableHashSet.has(present, path))
    )
  const stylesPath = pathOfKind("styles")
  const stringsPath = pathOfKind("sharedStrings")
  const wanted = MutableHashSet.fromIterable(
    A.filter(
      [workbookPath, ...O.toArray(stylesPath), ...O.toArray(stringsPath)],
      (path) => !HashMap.has(first.kept, path)
    )
  )
  /** Holds missing parts from a later pass, only when the first pass missed them. */
  const collectRemaining = Effect.fnUntraced(function* (): Effect.fn.Return<typeof first.kept, XlsxFatal> {
    if (MutableHashSet.size(wanted) === 0) return first.kept
    return yield* collect({ bytes, wanted: (path) => MutableHashSet.has(wanted, path) }).pipe(
      Effect.map((second) => HashMap.union(first.kept, second))
    )
  })
  const kept = yield* collectRemaining()
  const root = yield* rootOf({
    path: workbookPath,
    bytes: yield* partOf({ kept, path: workbookPath }),
    cellChars: limits.maxCellChars
  })
  const properties = child({ of: root, name: "workbookPr" })
  const date1904 = O.flatMap(properties, (element) => R.get(element.attributes, "date1904"))
  const { dateSystem } = yield* workbookPropertiesFromXml
    .decodeEffect(date1904)
    .pipe(Effect.mapError((error) => malformed(workbookPath, error.message)))
  const listed = child({ of: root, name: "sheets" })
  const names = MutableHashSet.empty<O.Option<XlsxSheetNameKey>>()
  let count = 0
  const readSheetName = Effect.fnUntraced(function* (sheet: XmlElement): Effect.fn.Return<XlsxSheetName, XlsxFatal> {
    const written = sheet.attributes["name"] ?? ""
    const name = Str.isEmpty(written) ? `Sheet${count + 1}` : written
    if (!XlsxSheetName.is(name)) return yield* Effect.fail(malformed(workbookPath, "a sheet's name cannot be read"))
    const key = XlsxSheetNameKey.decodeUnknownOption(name)
    if (MutableHashSet.has(names, key)) {
      return yield* Effect.fail(malformed(workbookPath, "two sheets have one name"))
    }
    MutableHashSet.add(names, key)
    return name
  })
  const sheets = yield* listed.pipe(
    O.map((of) => children({ of, name: "sheet" })),
    O.getOrElse(A.empty<XmlElement>),
    Effect.filterMapEffect(
      Effect.fnUntraced(function* (sheet): Effect.fn.Return<Result.Result<SheetEntry, void>, XlsxFatal> {
        const id = attribute({ attributes: sheet.attributes, name: "id" })
        const link = O.flatMap(id, (value) => A.findFirst(links, (r) => r.id === value))
        if (O.isNone(link))
          return yield* Effect.fail(malformed(workbookPath, "a sheet names a relationship the workbook lacks"))
        if (!endsWith(link.value.type, "worksheet")) return Result.failVoid
        const path = link.value.path
        if (!MutableHashSet.has(present, path)) {
          return yield* Effect.fail(stop(MissingPart.make({ path: Str.slice(0, 1024)(path) })))
        }
        const name = yield* readSheetName(sheet)
        const state = XlsxSheetState.decodeUnknownOption(sheet.attributes["state"])
        const entry = SheetEntry.make(
          O.match(state, {
            onNone: () => ({ name, path }),
            onSome: (state) => ({ name, state, path })
          })
        )
        count += 1
        if (count > limits.maxSheets) return yield* Effect.fail(stop(LimitExceeded.make({ limit: "Sheets", path: "" })))
        return Result.succeed(entry)
      }),
      { concurrency: 1 }
    )
  )
  if (!A.isArrayNonEmpty(sheets)) return yield* Effect.fail(stop(NoSheets.make({})))
  const read = MutableHashSet.fromIterable([
    workbookPath,
    ...O.toArray(stylesPath),
    ...O.toArray(stringsPath),
    ...A.map(sheets, (sheet) => sheet.path)
  ])
  const styled = O.isSome(stylesPath)
    ? yield* stylesOf({
        path: stylesPath.value,
        bytes: yield* partOf({ kept, path: stylesPath.value }),
        limits
      })
    : { styles: [], more: false }
  const strings = O.isSome(stringsPath)
    ? yield* stringsOf({
        path: stringsPath.value,
        bytes: yield* partOf({ kept, path: stringsPath.value }),
        limits
      })
    : []
  const dropped = A.filterMap(first.paths, (path) => {
    if (path.length > 1024 || Str.endsWith(".rels")(path) || path === "[Content_Types].xml") return Result.failVoid
    if (!MutableHashSet.has(read, path))
      return Result.succeed(XlsxDroppedPart.make({ path, kind: droppedKindOf(path) }))
    return styled.more && O.contains(stylesPath, path)
      ? Result.succeed(XlsxDroppedPart.make({ path, kind: "Styles" }))
      : Result.failVoid
  })
  return Opened.make({ bytes, limits, dateSystem, sheets, styles: styled.styles, strings, dropped })
})
