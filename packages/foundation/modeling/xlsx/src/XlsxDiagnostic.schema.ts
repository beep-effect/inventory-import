/**
 * What a read found: the problems that stop it and the oddities it reads past. Each finding carries exactly what it
 * knows, a cell its sheet and address, a part its path, so none has a field that may be missing.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { XlsxAddress, XlsxRange, XlsxRowNumber } from "./XlsxAddress.schema.ts"
import { $I } from "./internal/identity.ts"

const path = S.String.check(S.isMaxLength(1024)).pipe(S.annotateKey({ description: "The part's path in the archive" }))
const sheet = S.String.check(S.isMaxLength(255)).pipe(S.annotateKey({ description: "The sheet's name" }))
const address = XlsxAddress.pipe(S.annotateKey({ description: "The cell" }))
const short = (description: string) => S.String.check(S.isMaxLength(255)).pipe(S.annotateKey({ description }))
const whole = (description: string) =>
  S.Int.check(S.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })).pipe(S.annotateKey({ description }))

/**
 * What a file is, from its first bytes and the names inside
 *
 * **Details**
 *
 * What the first bytes and the names inside say a file is.
 *
 * @see {@link XlsxContainer.Encoded} for the input alternatives including `"Workbook"` and `"MacroWorkbook"`
 * @category models
 */
export const XlsxContainer = LiteralKit([
  "Workbook",
  "MacroWorkbook",
  "Encrypted",
  "LegacyXls",
  "BinaryWorkbook",
  "OpenDocument",
  "Word",
  "OtherZip",
  "OtherOle",
  "NotAnArchive"
]).pipe(
  $I.annotate("XlsxContainer", { description: "What a file is, from its first bytes and the names inside" }),
  withStatics((schema) => ({
    /**
     * The name each container kind is described by in a finding's sentence ("the file is not an .xlsx workbook (legacyXls)").
     *
     * @category utilities
     */
    containerName: schema.match({
      Workbook: () => "workbook",
      MacroWorkbook: () => "macroWorkbook",
      Encrypted: () => "encrypted",
      LegacyXls: () => "legacyXls",
      BinaryWorkbook: () => "binaryWorkbook",
      OpenDocument: () => "openDocument",
      Word: () => "word",
      OtherZip: () => "otherZip",
      OtherOle: () => "otherOle",
      NotAnArchive: () => "notAnArchive"
    })
  }))
)

export type XlsxContainer = typeof XlsxContainer.Type

export declare namespace XlsxContainer {
  /**
   * `XlsxContainer` on the wire.
   *
   * @see {@link XlsxContainer} for the schema that distinguishes the cases including `"Workbook"` and `"MacroWorkbook"`
   * @category models
   */
  export type Encoded =
    | "Workbook"
    | "MacroWorkbook"
    | "Encrypted"
    | "LegacyXls"
    | "BinaryWorkbook"
    | "OpenDocument"
    | "Word"
    | "OtherZip"
    | "OtherOle"
    | "NotAnArchive"
}

/**
 * The file is not an .xlsx workbook
 *
 * **Details**
 *
 * The file is not a workbook this package reads.
 *
 * @see {@link NotAWorkbook.Encoded} for the `kind` and `container` fields
 * @category models
 */
export class NotAWorkbook extends S.Opaque<NotAWorkbook, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("NotAWorkbook"),
    container: XlsxContainer.pipe(S.annotateKey({ description: "What the file is instead" }))
  }).pipe($I.annotate("NotAWorkbook", { description: "The file is not an .xlsx workbook" }))
) {}

export declare namespace NotAWorkbook {
  /**
   * `NotAWorkbook` on the wire.
   *
   * @see {@link NotAWorkbook} for the schema that checks the `kind` and `container` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "NotAWorkbook"
    readonly container: XlsxContainer.Encoded
  }
}

/**
 * A part the workbook names is not in the archive
 *
 * **Details**
 *
 * A part a workbook must have is not in the archive.
 *
 * @see {@link MissingPart.Encoded} for the `kind` and `path` fields
 * @category models
 */
export class MissingPart extends S.Opaque<MissingPart, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("MissingPart"), path }).pipe(
    $I.annotate("MissingPart", { description: "A part the workbook names is not in the archive" })
  )
) {}

export declare namespace MissingPart {
  /**
   * `MissingPart` on the wire.
   *
   * @see {@link MissingPart} for the schema that checks the `kind` and `path` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "MissingPart"
    readonly path: string
  }
}

/**
 * The archive holds one path twice
 *
 * **Details**
 *
 * The archive holds one path twice, so two readers could be shown two different workbooks.
 *
 * @see {@link DuplicatePart.Encoded} for the `kind` and `path` fields
 * @category models
 */
export class DuplicatePart extends S.Opaque<DuplicatePart, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("DuplicatePart"), path }).pipe(
    $I.annotate("DuplicatePart", { description: "The archive holds one path twice" })
  )
) {}

export declare namespace DuplicatePart {
  /**
   * `DuplicatePart` on the wire.
   *
   * @see {@link DuplicatePart} for the schema that checks the `kind` and `path` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "DuplicatePart"
    readonly path: string
  }
}

/**
 * How the archive is damaged
 *
 * **Details**
 *
 * How an archive is damaged, in the words of Effect's zip reader.
 *
 * @see {@link XlsxArchiveDamage.Encoded} for the input alternatives including `"InvalidHeader"` and `"InvalidData"`
 * @category models
 */
export const XlsxArchiveDamage = LiteralKit([
  "InvalidHeader",
  "InvalidData",
  "Truncated",
  "Checksum",
  "SizeMismatch",
  "Unsupported",
  "BodyConsumed"
]).pipe($I.annotate("XlsxArchiveDamage", { description: "How the archive is damaged" }))

export type XlsxArchiveDamage = typeof XlsxArchiveDamage.Type

export declare namespace XlsxArchiveDamage {
  /**
   * `XlsxArchiveDamage` on the wire.
   *
   * @see {@link XlsxArchiveDamage} for the schema that distinguishes the cases including `"InvalidHeader"` and `"InvalidData"`
   * @category models
   */
  export type Encoded =
    | "InvalidHeader"
    | "InvalidData"
    | "Truncated"
    | "Checksum"
    | "SizeMismatch"
    | "Unsupported"
    | "BodyConsumed"
}

/**
 * The archive is damaged or cut short
 *
 * **Details**
 *
 * The archive itself is damaged, cut short, or uses something this package does not read, such as encryption.
 *
 * @see {@link DamagedArchive.Encoded} for fields such as `kind` and `damage`
 * @category models
 */
export class DamagedArchive extends S.Opaque<DamagedArchive, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("DamagedArchive"),
    damage: XlsxArchiveDamage.pipe(S.annotateKey({ description: "How it is damaged" })),
    reason: short("What the zip reader said")
  }).pipe($I.annotate("DamagedArchive", { description: "The archive is damaged or cut short" }))
) {}

export declare namespace DamagedArchive {
  /**
   * `DamagedArchive` on the wire.
   *
   * @see {@link DamagedArchive} for the schema that checks fields such as `kind` and `damage`
   * @category models
   */
  export interface Encoded {
    readonly kind: "DamagedArchive"
    readonly damage: XlsxArchiveDamage.Encoded
    readonly reason: string
  }
}

/**
 * A part is not well-formed XML
 *
 * @see {@link DamagedXml.Encoded} for fields such as `kind` and `path`
 * @category models
 */
export class DamagedXml extends S.Opaque<DamagedXml, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("DamagedXml"),
    path,
    line: whole("1-based line of the problem, 0 when unknown"),
    column: whole("1-based column of the problem, 0 when unknown"),
    reason: short("What the XML reader said")
  }).pipe($I.annotate("DamagedXml", { description: "A part is not well-formed XML" }))
) {}

export declare namespace DamagedXml {
  /**
   * `DamagedXml` on the wire.
   *
   * @see {@link DamagedXml} for the schema that checks fields such as `kind` and `path`
   * @category models
   */
  export interface Encoded {
    readonly kind: "DamagedXml"
    readonly path: string
    readonly line: number
    readonly column: number
    readonly reason: string
  }
}

/**
 * Which cap a read ran into
 *
 * @see {@link XlsxLimit.Encoded} for the input alternatives including `"InputBytes"` and `"InflatedBytes"`
 * @category models
 */
export const XlsxLimit = LiteralKit([
  "InputBytes",
  "InflatedBytes",
  "PartBytes",
  "Parts",
  "Sheets",
  "SharedStrings",
  "Rows",
  "Columns",
  "CellChars",
  "Xml"
]).pipe(
  $I.annotate("XlsxLimit", { description: "Which cap a read ran into" }),
  withStatics((schema) => ({
    /**
     * The name each cap is described by in a finding's sentence ("its cap on rows").
     *
     * @category utilities
     */
    limitName: schema.match({
      InputBytes: () => "inputBytes",
      InflatedBytes: () => "inflatedBytes",
      PartBytes: () => "partBytes",
      Parts: () => "parts",
      Sheets: () => "sheets",
      SharedStrings: () => "sharedStrings",
      Rows: () => "rows",
      Columns: () => "columns",
      CellChars: () => "cellChars",
      Xml: () => "xml"
    })
  }))
)

export type XlsxLimit = typeof XlsxLimit.Type

export declare namespace XlsxLimit {
  /**
   * `XlsxLimit` on the wire.
   *
   * @see {@link XlsxLimit} for the schema that distinguishes the cases including `"InputBytes"` and `"InflatedBytes"`
   * @category models
   */
  export type Encoded =
    | "InputBytes"
    | "InflatedBytes"
    | "PartBytes"
    | "Parts"
    | "Sheets"
    | "SharedStrings"
    | "Rows"
    | "Columns"
    | "CellChars"
    | "Xml"
}

/**
 * The file went past one of its caps
 *
 * @see {@link LimitExceeded.Encoded} for fields such as `kind` and `limit`
 * @category models
 */
export class LimitExceeded extends S.Opaque<LimitExceeded, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("LimitExceeded"),
    limit: XlsxLimit.pipe(S.annotateKey({ description: "Which cap" })),
    path
  }).pipe($I.annotate("LimitExceeded", { description: "The file went past one of its caps" }))
) {}

export declare namespace LimitExceeded {
  /**
   * `LimitExceeded` on the wire.
   *
   * @see {@link LimitExceeded} for the schema that checks fields such as `kind` and `limit`
   * @category models
   */
  export interface Encoded {
    readonly kind: "LimitExceeded"
    readonly limit: XlsxLimit.Encoded
    readonly path: string
  }
}

/**
 * How a part is not what the workbook says it is
 *
 * **Details**
 *
 * How a part is not what the workbook says it is: a part named as a sheet that does not open with `<worksheet>`, or
 * one part named by two selected sheets.
 *
 * decision: 2026-12-01-a-cell-the-readers-cannot-read-faithfully-is-unreadable-with-its-reason
 *
 * @see {@link XlsxPartProblem.Encoded} for the input alternatives `"NotAWorksheet"` and `"SharedBySheets"`
 * @category models
 */
export const XlsxPartProblem = LiteralKit(["NotAWorksheet", "SharedBySheets"]).pipe(
  $I.annotate("XlsxPartProblem", { description: "How a part is not what the workbook says it is" })
)

export type XlsxPartProblem = typeof XlsxPartProblem.Type

export declare namespace XlsxPartProblem {
  /**
   * `XlsxPartProblem` on the wire.
   *
   * @see {@link XlsxPartProblem} for the schema that distinguishes the cases `"NotAWorksheet"` and `"SharedBySheets"`
   * @category models
   */
  export type Encoded = "NotAWorksheet" | "SharedBySheets"
}

/**
 * A part is not what the workbook says it is
 *
 * **Details**
 *
 * A part is not what the workbook says it is, so no reading of it would be the sheet the file means.
 *
 * @see {@link MalformedPart.Encoded} for fields such as `kind` and `path`
 * @category models
 */
export class MalformedPart extends S.Opaque<MalformedPart, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("MalformedPart"),
    path,
    problem: XlsxPartProblem.pipe(S.annotateKey({ description: "How the part is not what the workbook says" }))
  }).pipe($I.annotate("MalformedPart", { description: "A part is not what the workbook says it is" }))
) {}

export declare namespace MalformedPart {
  /**
   * `MalformedPart` on the wire.
   *
   * @see {@link MalformedPart} for the schema that checks fields such as `kind` and `path`
   * @category models
   */
  export interface Encoded {
    readonly kind: "MalformedPart"
    readonly path: string
    readonly problem: XlsxPartProblem.Encoded
  }
}

/**
 * The read options are outside their bounds
 *
 * **Details**
 *
 * The read options are outside the bounds `XlsxReadOptions` sets (a cap past a worksheet's own, a choice of sheets
 * that is none of the three): they reach a read only from code that skipped the schema, and no read is made with them.
 *
 * @see {@link InvalidOptions.Encoded} for the `kind` field
 * @category models
 */
export class InvalidOptions extends S.Opaque<InvalidOptions, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("InvalidOptions") }).pipe(
    $I.annotate("InvalidOptions", { description: "The read options are outside their bounds" })
  )
) {}

export declare namespace InvalidOptions {
  /**
   * `InvalidOptions` on the wire.
   *
   * @see {@link InvalidOptions} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "InvalidOptions"
  }
}

/**
 * The workbook has no sheet
 *
 * **Details**
 *
 * The workbook names no sheet.
 *
 * @see {@link NoSheets.Encoded} for the `kind` field
 * @category models
 */
export class NoSheets extends S.Opaque<NoSheets, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NoSheets") }).pipe($I.annotate("NoSheets", { description: "The workbook has no sheet" }))
) {}

export declare namespace NoSheets {
  /**
   * `NoSheets` on the wire.
   *
   * @see {@link NoSheets} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "NoSheets"
  }
}

/**
 * What kind of value the cell failed to be
 *
 * **Details**
 *
 * Why a cell could not be read.
 *
 * @see {@link XlsxUnreadableReason.Encoded} for the input alternatives including `"SharedString"` and `"Number"`
 * @category models
 */
export const XlsxUnreadableReason = LiteralKit(["SharedString", "Number", "Boolean", "ErrorCode", "Date"]).pipe(
  $I.annotate("XlsxUnreadableReason", { description: "What kind of value the cell failed to be" }),
  withStatics((schema) => ({
    /**
     * The name each kind of value is described by in a finding's sentence ("could not be read as a number").
     *
     * @category utilities
     */
    unreadableName: schema.match({
      SharedString: () => "sharedString",
      Number: () => "number",
      Boolean: () => "boolean",
      ErrorCode: () => "errorCode",
      Date: () => "date"
    })
  }))
)

export type XlsxUnreadableReason = typeof XlsxUnreadableReason.Type

export declare namespace XlsxUnreadableReason {
  /**
   * `XlsxUnreadableReason` on the wire.
   *
   * @see {@link XlsxUnreadableReason} for the schema that distinguishes the cases including `"SharedString"` and `"Number"`
   * @category models
   */
  export type Encoded = "SharedString" | "Number" | "Boolean" | "ErrorCode" | "Date"
}

/**
 * A cell the file itself gets wrong
 *
 * **Details**
 *
 * A cell the file itself gets wrong: a text index that points nowhere, text where a number belongs.
 *
 * @see {@link UnreadableCell.Encoded} for fields such as `kind` and `sheet`
 * @category models
 */
export class UnreadableCell extends S.Opaque<UnreadableCell, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("UnreadableCell"),
    sheet,
    address,
    reason: XlsxUnreadableReason.pipe(S.annotateKey({ description: "What the cell failed to be" }))
  }).pipe($I.annotate("UnreadableCell", { description: "A cell the file itself gets wrong" }))
) {}

export declare namespace UnreadableCell {
  /**
   * `UnreadableCell` on the wire.
   *
   * @see {@link UnreadableCell} for the schema that checks fields such as `kind` and `sheet`
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnreadableCell"
    readonly sheet: string
    readonly address: XlsxAddress.Encoded
    readonly reason: XlsxUnreadableReason.Encoded
  }
}

/**
 * A reference that cannot be read or repeats another
 *
 * **Details**
 *
 * A cell or a row whose reference cannot be read, or that repeats one; it was placed after the one before it.
 *
 * @see {@link BadAddress.Encoded} for fields such as `kind` and `sheet`
 * @category models
 */
export class BadAddress extends S.Opaque<BadAddress, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("BadAddress"),
    sheet,
    row: XlsxRowNumber.pipe(S.annotateKey({ description: "The row it was read in" })),
    raw: short("The reference as written")
  }).pipe($I.annotate("BadAddress", { description: "A reference that cannot be read or repeats another" }))
) {}

export declare namespace BadAddress {
  /**
   * `BadAddress` on the wire.
   *
   * @see {@link BadAddress} for the schema that checks fields such as `kind` and `sheet`
   * @category models
   */
  export interface Encoded {
    readonly kind: "BadAddress"
    readonly sheet: string
    readonly row: XlsxRowNumber.Encoded
    readonly raw: string
  }
}

/**
 * A row written after a later one
 *
 * **Details**
 *
 * A row numbered lower than the one before it; it was put in its place.
 *
 * @see {@link RowOutOfOrder.Encoded} for fields such as `kind` and `sheet`
 * @category models
 */
export class RowOutOfOrder extends S.Opaque<RowOutOfOrder, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("RowOutOfOrder"),
    sheet,
    row: XlsxRowNumber.pipe(S.annotateKey({ description: "The row that came late" }))
  }).pipe($I.annotate("RowOutOfOrder", { description: "A row written after a later one" }))
) {}

export declare namespace RowOutOfOrder {
  /**
   * `RowOutOfOrder` on the wire.
   *
   * @see {@link RowOutOfOrder} for the schema that checks fields such as `kind` and `sheet`
   * @category models
   */
  export interface Encoded {
    readonly kind: "RowOutOfOrder"
    readonly sheet: string
    readonly row: XlsxRowNumber.Encoded
  }
}

/**
 * A cell names a style the workbook does not have
 *
 * **Details**
 *
 * A cell names a style the workbook does not have; it was read as General.
 *
 * @see {@link UnknownStyle.Encoded} for fields such as `kind` and `sheet`
 * @category models
 */
export class UnknownStyle extends S.Opaque<UnknownStyle, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("UnknownStyle"), sheet, address, style: whole("The style index the cell names") }).pipe(
    $I.annotate("UnknownStyle", { description: "A cell names a style the workbook does not have" })
  )
) {}

export declare namespace UnknownStyle {
  /**
   * `UnknownStyle` on the wire.
   *
   * @see {@link UnknownStyle} for the schema that checks fields such as `kind` and `sheet`
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnknownStyle"
    readonly sheet: string
    readonly address: XlsxAddress.Encoded
    readonly style: number
  }
}

/**
 * A format whose displayed text is not worked out
 *
 * **Details**
 *
 * A number format whose displayed text is not worked out, and how many cells of a sheet have it.
 *
 * @see {@link FormatNotShown.Encoded} for fields such as `kind` and `sheet`
 * @category models
 */
export class FormatNotShown extends S.Opaque<FormatNotShown, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("FormatNotShown"),
    sheet,
    code: short("The format code"),
    cells: whole("Cells with a number or a date under the format")
  }).pipe($I.annotate("FormatNotShown", { description: "A format whose displayed text is not worked out" }))
) {}

export declare namespace FormatNotShown {
  /**
   * `FormatNotShown` on the wire.
   *
   * @see {@link FormatNotShown} for the schema that checks fields such as `kind` and `sheet`
   * @category models
   */
  export interface Encoded {
    readonly kind: "FormatNotShown"
    readonly sheet: string
    readonly code: string
    readonly cells: number
  }
}

/**
 * A formula the file saved no result for
 *
 * **Details**
 *
 * A formula with no saved result: the cell reads as blank.
 *
 * @see {@link FormulaWithoutResult.Encoded} for fields such as `kind` and `sheet`
 * @category models
 */
export class FormulaWithoutResult extends S.Opaque<FormulaWithoutResult, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("FormulaWithoutResult"), sheet, address }).pipe(
    $I.annotate("FormulaWithoutResult", { description: "A formula the file saved no result for" })
  )
) {}

export declare namespace FormulaWithoutResult {
  /**
   * `FormulaWithoutResult` on the wire.
   *
   * @see {@link FormulaWithoutResult} for the schema that checks fields such as `kind` and `sheet`
   * @category models
   */
  export interface Encoded {
    readonly kind: "FormulaWithoutResult"
    readonly sheet: string
    readonly address: XlsxAddress.Encoded
  }
}

/**
 * A date cell holds 29 February 1900
 *
 * **Details**
 *
 * A date cell holds serial 60 of the 1900 system: 29 February 1900, a day that never was.
 *
 * @see {@link FictitiousLeapDay.Encoded} for fields such as `kind` and `sheet`
 * @category models
 */
export class FictitiousLeapDay extends S.Opaque<FictitiousLeapDay, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("FictitiousLeapDay"), sheet, address }).pipe(
    $I.annotate("FictitiousLeapDay", { description: "A date cell holds 29 February 1900" })
  )
) {}

export declare namespace FictitiousLeapDay {
  /**
   * `FictitiousLeapDay` on the wire.
   *
   * @see {@link FictitiousLeapDay} for the schema that checks fields such as `kind` and `sheet`
   * @category models
   */
  export interface Encoded {
    readonly kind: "FictitiousLeapDay"
    readonly sheet: string
    readonly address: XlsxAddress.Encoded
  }
}

/**
 * A sheet's declared extent misses its cells
 *
 * **Details**
 *
 * The extent a sheet declares is not the extent of its cells.
 *
 * @see {@link DeclaredExtentWrong.Encoded} for fields such as `kind` and `sheet`
 * @category models
 */
export class DeclaredExtentWrong extends S.Opaque<DeclaredExtentWrong, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("DeclaredExtentWrong"),
    sheet,
    declared: XlsxRange.pipe(S.annotateKey({ description: "The extent the file claims" })),
    found: S.Option(XlsxRange).pipe(S.annotateKey({ description: "The extent of the cells that hold something" }))
  }).pipe($I.annotate("DeclaredExtentWrong", { description: "A sheet's declared extent misses its cells" }))
) {}

export declare namespace DeclaredExtentWrong {
  /**
   * `DeclaredExtentWrong` on the wire.
   *
   * @see {@link DeclaredExtentWrong} for the schema that checks fields such as `kind` and `sheet`
   * @category models
   */
  export interface Encoded {
    readonly kind: "DeclaredExtentWrong"
    readonly sheet: string
    readonly declared: XlsxRange.Encoded
    readonly found: O.Option<XlsxRange.Encoded>
  }
}

/**
 * What a read goes past
 *
 * @see {@link XlsxWarningFinding.Encoded} for the input alternatives including `UnreadableCell.Encoded` and `BadAddress.Encoded`
 * @category models
 */
export const XlsxWarningFinding = LiteralKit([
  "UnreadableCell",
  "BadAddress",
  "RowOutOfOrder",
  "UnknownStyle",
  "FormatNotShown",
  "FormulaWithoutResult",
  "FictitiousLeapDay",
  "DeclaredExtentWrong"
])
  .mapMembers(() =>
    Tuple.make(
      UnreadableCell,
      BadAddress,
      RowOutOfOrder,
      UnknownStyle,
      FormatNotShown,
      FormulaWithoutResult,
      FictitiousLeapDay,
      DeclaredExtentWrong
    )
  )
  .pipe(S.toTaggedUnion("kind"), $I.annotate("XlsxWarningFinding", { description: "What a read goes past" }))

export type XlsxWarningFinding = typeof XlsxWarningFinding.Type

export declare namespace XlsxWarningFinding {
  /**
   * `XlsxWarningFinding` on the wire.
   *
   * @see {@link XlsxWarningFinding} for the schema that distinguishes the cases including `UnreadableCell.Encoded` and `BadAddress.Encoded`
   * @category models
   */
  export type Encoded =
    | UnreadableCell.Encoded
    | BadAddress.Encoded
    | RowOutOfOrder.Encoded
    | UnknownStyle.Encoded
    | FormatNotShown.Encoded
    | FormulaWithoutResult.Encoded
    | FictitiousLeapDay.Encoded
    | DeclaredExtentWrong.Encoded
}

/** The kinds of what stops a read: the tags of `XlsxFatalFinding`, and its guard against a warning's kind. */
const XlsxFatalKind = LiteralKit([
  "NotAWorkbook",
  "MissingPart",
  "DuplicatePart",
  "DamagedArchive",
  "DamagedXml",
  "LimitExceeded",
  "MalformedPart",
  "InvalidOptions",
  "NoSheets"
])

/**
 * What stops a read
 *
 * @see {@link XlsxFatalFinding.Encoded} for the input alternatives including `NotAWorkbook.Encoded` and `MissingPart.Encoded`
 * @category models
 */
export const XlsxFatalFinding = XlsxFatalKind.mapMembers(() =>
  Tuple.make(
    NotAWorkbook,
    MissingPart,
    DuplicatePart,
    DamagedArchive,
    DamagedXml,
    LimitExceeded,
    MalformedPart,
    InvalidOptions,
    NoSheets
  )
).pipe(S.toTaggedUnion("kind"), $I.annotate("XlsxFatalFinding", { description: "What stops a read" }))

export type XlsxFatalFinding = typeof XlsxFatalFinding.Type

export declare namespace XlsxFatalFinding {
  /**
   * `XlsxFatalFinding` on the wire.
   *
   * @see {@link XlsxFatalFinding} for the schema that distinguishes the cases including `NotAWorkbook.Encoded` and `MissingPart.Encoded`
   * @category models
   */
  export type Encoded =
    | NotAWorkbook.Encoded
    | MissingPart.Encoded
    | DuplicatePart.Encoded
    | DamagedArchive.Encoded
    | DamagedXml.Encoded
    | LimitExceeded.Encoded
    | MalformedPart.Encoded
    | InvalidOptions.Encoded
    | NoSheets.Encoded
}

/**
 * An oddity the read went past
 *
 * @see {@link XlsxWarning.Encoded} for the `severity` and `finding` fields
 * @category models
 */
export class XlsxWarning extends S.Opaque<XlsxWarning, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.tag("Warning"),
    finding: XlsxWarningFinding.pipe(S.annotateKey({ description: "What was read past" }))
  }).pipe($I.annotate("XlsxWarning", { description: "An oddity the read went past" }))
) {}

export declare namespace XlsxWarning {
  /**
   * `XlsxWarning` on the wire.
   *
   * @see {@link XlsxWarning} for the schema that checks the `severity` and `finding` fields
   * @category models
   */
  export interface Encoded {
    readonly severity: "Warning"
    readonly finding: XlsxWarningFinding.Encoded
  }
}

/**
 * A problem that stopped the read
 *
 * @see {@link XlsxFatal.Encoded} for the `severity` and `finding` fields
 * @category models
 */
export class XlsxFatal extends S.Opaque<XlsxFatal, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.tag("Fatal"),
    finding: XlsxFatalFinding.pipe(S.annotateKey({ description: "What stopped the read" }))
  }).pipe($I.annotate("XlsxFatal", { description: "A problem that stopped the read" }))
) {}

export declare namespace XlsxFatal {
  /**
   * `XlsxFatal` on the wire.
   *
   * @see {@link XlsxFatal} for the schema that checks the `severity` and `finding` fields
   * @category models
   */
  export interface Encoded {
    readonly severity: "Fatal"
    readonly finding: XlsxFatalFinding.Encoded
  }
}

/**
 * One finding and how serious
 *
 * **Details**
 *
 * One finding and how serious it is.
 *
 * @see {@link XlsxDiagnostic.Encoded} for the input alternatives `XlsxWarning.Encoded` and `XlsxFatal.Encoded`
 * @category models
 */
export const XlsxDiagnostic = LiteralKit(["Warning", "Fatal"])
  .mapMembers(() => Tuple.make(XlsxWarning, XlsxFatal))
  .pipe(S.toTaggedUnion("severity"), $I.annotate("XlsxDiagnostic", { description: "One finding and how serious" }))

export type XlsxDiagnostic = typeof XlsxDiagnostic.Type

export declare namespace XlsxDiagnostic {
  /**
   * `XlsxDiagnostic` on the wire.
   *
   * @see {@link XlsxDiagnostic} for the schema that distinguishes the cases `XlsxWarning.Encoded` and `XlsxFatal.Encoded`
   * @category models
   */
  export type Encoded = XlsxWarning.Encoded | XlsxFatal.Encoded
}

const at = (finding: { readonly sheet: string; readonly address: Pick<XlsxAddress, "column" | "row"> }): string =>
  `${XlsxAddress.format(finding.address)} on "${finding.sheet}"`

const isFatalFinding = (finding: XlsxWarningFinding | XlsxFatalFinding): finding is XlsxFatalFinding =>
  XlsxFatalKind.is(finding.kind)

/**
 * A finding in one sentence that names the part or the cell. For logs and tests: an app writes its own sentences for
 * the person.
 *
 * @category formatting
 */
export const describeFinding: (finding: XlsxWarningFinding | XlsxFatalFinding) => string = (finding) =>
  isFatalFinding(finding)
    ? XlsxFatalFinding.match(finding, {
        NotAWorkbook: (f) => `the file is not an .xlsx workbook (${XlsxContainer.containerName(f.container)})`,
        MissingPart: (f) => `the part ${f.path} is missing`,
        DuplicatePart: (f) => `the archive holds ${f.path} twice`,
        DamagedArchive: (f) => `the archive is damaged (${f.damage}): ${f.reason}`,
        DamagedXml: (f) => `${f.path} is not well-formed at ${f.line}:${f.column}: ${f.reason}`,
        LimitExceeded: (f) => `the file went past its cap on ${XlsxLimit.limitName(f.limit)} in ${f.path}`,
        MalformedPart: (f) =>
          XlsxPartProblem.is.NotAWorksheet(f.problem)
            ? `${f.path} is named as a sheet and is not a worksheet`
            : `${f.path} is named by two of the sheets read`,
        InvalidOptions: () => "the read options are outside the bounds XlsxReadOptions sets",
        NoSheets: () => "the workbook has no sheet"
      })
    : XlsxWarningFinding.match(finding, {
        UnreadableCell: (f) => `${at(f)} could not be read as a ${XlsxUnreadableReason.unreadableName(f.reason)}`,
        BadAddress: (f) => `a reference in row ${f.row} of "${f.sheet}" cannot be used: ${f.raw}`,
        RowOutOfOrder: (f) => `row ${f.row} of "${f.sheet}" was written after a later row`,
        UnknownStyle: (f) => `${at(f)} names style ${f.style}, which the workbook does not have`,
        FormatNotShown: (f) => `${f.cells} cells of "${f.sheet}" have the format ${f.code}, which is not rendered`,
        FormulaWithoutResult: (f) => `the formula in ${at(f)} has no saved result`,
        FictitiousLeapDay: (f) => `${at(f)} holds 29 February 1900, a day that never was`,
        DeclaredExtentWrong: (f) =>
          `"${f.sheet}" declares ${XlsxRange.format(f.declared)} and holds ${O.match(f.found, {
            onNone: () => "nothing",
            onSome: XlsxRange.format
          })}`
      })
