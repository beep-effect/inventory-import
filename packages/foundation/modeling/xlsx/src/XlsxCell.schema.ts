/**
 * One cell of a worksheet: its column, its value as the file holds it, its formula when it has one, and the number
 * format that says how the value is displayed.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { XlsxColumn } from "./XlsxAddress.schema.ts"
import type { XlsxDateSystem } from "./XlsxSerial.schema.ts"
import { XlsxSerial } from "./XlsxSerial.schema.ts"
import { $I } from "./internal/identity.ts"
import {
  RawFormatKind,
  builtinFormats,
  classify,
  isDateFormat,
  renderDate,
  renderGeneral,
  renderNumber,
  shortDateFormat
} from "./internal/numberFormat.ts"
import { isXmlSafe } from "./internal/text.ts"

/**
 * The most characters one cell holds.
 *
 * @category constants
 */
export const MAX_CELL_CHARS = 32_767

/**
 * The most characters a formula has.
 *
 * @category constants
 */
export const MAX_FORMULA_CHARS = 8192

/**
 * The most characters a number format code has.
 *
 * @category constants
 */
export const MAX_FORMAT_CHARS = 255

/**
 * An error a cell holds in place of a value
 *
 * **Details**
 *
 * An error a cell can hold in place of a value.
 *
 * @see {@link XlsxErrorCode.Encoded} for the spreadsheet error codes, including `#REF!` and `#N/A`
 * @category models
 */
// literal-case: the error values Excel writes in a cell (ECMA-376 ST_CellType e), shown to the person as written
export const XlsxErrorCode = LiteralKit([
  "#NULL!",
  "#DIV/0!",
  "#VALUE!",
  "#REF!",
  "#NAME?",
  "#NUM!",
  "#N/A",
  "#GETTING_DATA"
]).pipe($I.annotate("XlsxErrorCode", { description: "An error a cell holds in place of a value" }))

export type XlsxErrorCode = typeof XlsxErrorCode.Type

export declare namespace XlsxErrorCode {
  /**
   * The error token stored in an Excel error cell, including its leading number sign.
   *
   * @see {@link XlsxErrorCode} for the schema that checks the spreadsheet error codes, including `#REF!` and `#N/A`
   * @category models
   */
  // literal-case: the error values Excel writes in a cell (ECMA-376 ST_CellType e)
  export type Encoded = "#NULL!" | "#DIV/0!" | "#VALUE!" | "#REF!" | "#NAME?" | "#NUM!" | "#N/A" | "#GETTING_DATA"
}

const xmlSafe = S.makeFilter(isXmlSafe, {
  title: "XML-safe text",
  description: "Text that XML can represent without control characters or lone surrogates",
  expected: "text without control characters or lone surrogates"
})

/**
 * The default format: as many digits as fit
 *
 * @see {@link XlsxGeneralFormat.Encoded} for the `kind` field
 * @category models
 */
export class XlsxGeneralFormat extends S.Opaque<XlsxGeneralFormat, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("General") }).pipe(
    $I.annotate("XlsxGeneralFormat", { description: "The default format: as many digits as fit" })
  )
) {}

export declare namespace XlsxGeneralFormat {
  /**
   * `XlsxGeneralFormat` on the wire.
   *
   * @see {@link XlsxGeneralFormat} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "General"
  }
}

/**
 * A format that shows a date or a time
 *
 * @see {@link XlsxDateFormat.Encoded} for the `kind` field
 * @category models
 */
export class XlsxDateFormat extends S.Opaque<XlsxDateFormat, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Date") }).pipe(
    $I.annotate("XlsxDateFormat", { description: "A format that shows a date or a time" })
  )
) {}

export declare namespace XlsxDateFormat {
  /**
   * `XlsxDateFormat` on the wire.
   *
   * @see {@link XlsxDateFormat} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Date"
  }
}

/**
 * A format of zeros: the number padded with zeros
 *
 * **Details**
 *
 * A format of zeros only: the number padded to that many digits, as a code such as 00123 is kept.
 *
 * @see {@link XlsxZeroPaddedFormat.Encoded} for the `kind` and `width` fields
 * @category models
 */
export class XlsxZeroPaddedFormat extends S.Opaque<XlsxZeroPaddedFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("ZeroPadded"),
    width: S.Int.check(S.isBetween({ minimum: 2, maximum: 255 })).pipe(
      S.annotateKey({ description: "Digits the number is padded to" })
    )
  }).pipe($I.annotate("XlsxZeroPaddedFormat", { description: "A format of zeros: the number padded with zeros" }))
) {}

export declare namespace XlsxZeroPaddedFormat {
  /**
   * `XlsxZeroPaddedFormat` on the wire.
   *
   * @see {@link XlsxZeroPaddedFormat} for the schema that checks the `kind` and `width` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "ZeroPadded"
    readonly width: number
  }
}

/**
 * A plain number pattern with fixed decimals
 *
 * **Details**
 *
 * A plain number pattern: fixed decimals, optional thousands separators and percent sign, literal text around.
 *
 * @see {@link XlsxFixedFormat.Encoded} for fields such as `kind` and `decimals`
 * @category models
 */
export class XlsxFixedFormat extends S.Opaque<XlsxFixedFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Fixed"),
    decimals: S.Int.check(S.isBetween({ minimum: 0, maximum: 30 })).pipe(
      S.annotateKey({ description: "Digits after the decimal point" })
    ),
    thousands: S.Boolean.pipe(S.annotateKey({ description: "Whether thousands are separated by commas" })),
    percent: S.Boolean.pipe(S.annotateKey({ description: "Whether the number is shown as a percentage" })),
    prefix: S.String.pipe(S.annotateKey({ description: "Literal text before the number" })),
    suffix: S.String.pipe(S.annotateKey({ description: "Literal text after the number" }))
  }).pipe($I.annotate("XlsxFixedFormat", { description: "A plain number pattern with fixed decimals" }))
) {}

export declare namespace XlsxFixedFormat {
  /**
   * `XlsxFixedFormat` on the wire.
   *
   * @see {@link XlsxFixedFormat} for the schema that checks fields such as `kind` and `decimals`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Fixed"
    readonly decimals: number
    readonly thousands: boolean
    readonly percent: boolean
    readonly prefix: string
    readonly suffix: string
  }
}

/**
 * A format whose displayed text is not worked out
 *
 * **Details**
 *
 * A format this package does not render: fractions, exponents, sections, colours, conditions.
 *
 * @see {@link XlsxOtherFormat.Encoded} for the `kind` field
 * @category models
 */
export class XlsxOtherFormat extends S.Opaque<XlsxOtherFormat, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Other") }).pipe(
    $I.annotate("XlsxOtherFormat", { description: "A format whose displayed text is not worked out" })
  )
) {}

export declare namespace XlsxOtherFormat {
  /**
   * `XlsxOtherFormat` on the wire.
   *
   * @see {@link XlsxOtherFormat} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Other"
  }
}

const otherFormat = (): XlsxFormatKind => XlsxOtherFormat.make({})

/**
 * What a number format is
 *
 * **Details**
 *
 * What a number format is, as far as displayed text is worked out for it.
 *
 * @see {@link XlsxFormatKind.Encoded} for the input alternatives including `XlsxGeneralFormat.Encoded` and `XlsxDateFormat.Encoded`
 * @category models
 */
export const XlsxFormatKind = LiteralKit(["General", "Date", "ZeroPadded", "Fixed", "Other"])
  .mapMembers(() =>
    Tuple.make(XlsxGeneralFormat, XlsxDateFormat, XlsxZeroPaddedFormat, XlsxFixedFormat, XlsxOtherFormat)
  )
  .pipe(S.toTaggedUnion("kind"), $I.annotate("XlsxFormatKind", { description: "What a number format is" }))

export type XlsxFormatKind = typeof XlsxFormatKind.Type

export declare namespace XlsxFormatKind {
  /**
   * `XlsxFormatKind` on the wire.
   *
   * @see {@link XlsxFormatKind} for the schema that distinguishes the cases including `XlsxGeneralFormat.Encoded` and `XlsxDateFormat.Encoded`
   * @category models
   */
  export type Encoded =
    | XlsxGeneralFormat.Encoded
    | XlsxDateFormat.Encoded
    | XlsxZeroPaddedFormat.Encoded
    | XlsxFixedFormat.Encoded
    | XlsxOtherFormat.Encoded
}

/**
 * How a cell's number is displayed
 *
 * **Details**
 *
 * A number format: its id in the workbook's styles and the code that says how a number is displayed.
 *
 * **Example** (What a code is)
 *
 * ```ts
 * import { XlsxNumberFormat, XlsxZeroPaddedFormat } from "@beep/xlsx/XlsxCell"
 *
 * XlsxNumberFormat.kind({ code: "00000" }) // => XlsxZeroPaddedFormat.make({ width: 5 })
 * XlsxNumberFormat.kind({ code: "yyyy-mm-dd" }).kind // => "Date"
 * ```
 *
 * @see {@link XlsxNumberFormat.Encoded} for the `id` and `code` fields
 * @see {@link XlsxFormatKind} for the classifications returned by `kind`
 * @category models
 */
export class XlsxNumberFormat extends S.Opaque<XlsxNumberFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.check(S.isBetween({ minimum: 0, maximum: 65_535 })).pipe(
      S.annotateKey({ description: "The format's id in the workbook's styles; 0 to 163 are Excel's own" }),
      S.withConstructorDefault(Effect.succeed(0)),
      S.withDecodingDefaultTypeKey(Effect.succeed(0))
    ),
    code: S.String.check(S.isMaxLength(MAX_FORMAT_CHARS), xmlSafe).pipe(
      S.annotateKey({ description: "The format code, such as 0.00 or yyyy-mm-dd" }),
      S.withConstructorDefault(Effect.succeed("General")),
      S.withDecodingDefaultTypeKey(Effect.succeed("General"))
    )
  }).pipe($I.annotate("XlsxNumberFormat", { description: "How a cell's number is displayed" }))
) {
  /** The General format, which every cell has until it is given another. */
  static readonly general: XlsxNumberFormat = XlsxNumberFormat.make({})

  /** Excel's built-in short date. */
  static readonly shortDate: XlsxNumberFormat = XlsxNumberFormat.make(shortDateFormat)

  /** The format Excel has built in under an id, for the ids a file may leave unwritten. */
  static readonly builtin = (id: number): O.Option<XlsxNumberFormat> =>
    O.map(R.get(builtinFormats, String(id)), (code) => XlsxNumberFormat.make({ id, code }))

  /** Whether a format shows its number as a date or a time. */
  static readonly isDate = (format: Pick<XlsxNumberFormat, "code">): boolean => isDateFormat(format.code)

  /** What a format is, as far as displayed text is worked out for it. */
  static readonly kind = (format: Pick<XlsxNumberFormat, "code">): XlsxFormatKind =>
    RawFormatKind.match(classify(format.code), {
      General: (): XlsxFormatKind => XlsxGeneralFormat.make({}),
      Date: (): XlsxFormatKind => XlsxDateFormat.make({}),
      ZeroPadded: ({ width }): XlsxFormatKind =>
        O.match(XlsxZeroPaddedFormat.makeOption({ width }), { onNone: otherFormat, onSome: identity }),
      Fixed: ({ decimals, thousands, percent, prefix, suffix }): XlsxFormatKind =>
        O.match(XlsxFixedFormat.makeOption({ decimals, thousands, percent, prefix, suffix }), {
          onNone: otherFormat,
          onSome: identity
        }),
      Other: otherFormat
    })
}

export declare namespace XlsxNumberFormat {
  /**
   * `XlsxNumberFormat` on the wire.
   *
   * @see {@link XlsxNumberFormat} for the schema that checks the `id` and `code` fields
   * @category models
   */
  export interface Encoded {
    readonly id?: number
    readonly code?: string
  }
}

const cellText = S.String.check(S.isMaxLength(MAX_CELL_CHARS))

/**
 * No value
 *
 * **Details**
 *
 * A cell that holds nothing: only a formula with no saved result has one.
 *
 * @see {@link XlsxBlank.Encoded} for the `kind` field
 * @category models
 */
export class XlsxBlank extends S.Opaque<XlsxBlank, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Blank") }).pipe($I.annotate("XlsxBlank", { description: "No value" }))
) {}

export declare namespace XlsxBlank {
  /**
   * `XlsxBlank` on the wire.
   *
   * @see {@link XlsxBlank} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Blank"
  }
}

/**
 * Text
 *
 * **Details**
 *
 * Text, as written.
 *
 * @see {@link XlsxText.Encoded} for the `kind` and `text` fields
 * @category models
 */
export class XlsxText extends S.Opaque<XlsxText, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Text"),
    text: cellText.pipe(S.annotateKey({ description: "The text, never trimmed or coerced" }))
  }).pipe($I.annotate("XlsxText", { description: "Text" }))
) {
  static readonly Decoded = S.toType(XlsxText).pipe(
    withStatics((codec) => ({
      is: S.is(codec)
    }))
  )
}

export declare namespace XlsxText {
  /**
   * `XlsxText` on the wire.
   *
   * @see {@link XlsxText} for the schema that checks the `kind` and `text` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Text"
    readonly text: string
  }
}

/**
 * A number
 *
 * **Details**
 *
 * A number that is not shown as a date.
 *
 * @see {@link XlsxNumber.Encoded} for the `kind` and `value` fields
 * @see {@link XlsxDate} for a numeric cell formatted as a date or time
 * @category models
 */
export class XlsxNumber extends S.Opaque<XlsxNumber, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Number"),
    value: S.Finite.pipe(S.annotateKey({ description: "The number as stored" }))
  }).pipe($I.annotate("XlsxNumber", { description: "A number" }))
) {}

export declare namespace XlsxNumber {
  /**
   * `XlsxNumber` on the wire.
   *
   * @see {@link XlsxNumber} for the schema that checks the `kind` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Number"
    readonly value: number
  }
}

/**
 * TRUE or FALSE
 *
 * @see {@link XlsxBoolean.Encoded} for the `kind` and `value` fields
 * @category models
 */
export class XlsxBoolean extends S.Opaque<XlsxBoolean, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Boolean"),
    value: S.Boolean.pipe(S.annotateKey({ description: "TRUE or FALSE" }))
  }).pipe($I.annotate("XlsxBoolean", { description: "TRUE or FALSE" }))
) {}

export declare namespace XlsxBoolean {
  /**
   * `XlsxBoolean` on the wire.
   *
   * @see {@link XlsxBoolean} for the schema that checks the `kind` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Boolean"
    readonly value: boolean
  }
}

/**
 * A spreadsheet error such as #N/A
 *
 * @see {@link XlsxError.Encoded} for the `kind` and `code` fields
 * @see {@link XlsxErrorCode} for the recognized spreadsheet errors
 * @category models
 */
export class XlsxError extends S.Opaque<XlsxError, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Error"),
    code: XlsxErrorCode.pipe(S.annotateKey({ description: "Which error" }))
  }).pipe($I.annotate("XlsxError", { description: "A spreadsheet error such as #N/A" }))
) {}

export declare namespace XlsxError {
  /**
   * `XlsxError` on the wire.
   *
   * @see {@link XlsxError} for the schema that checks the `kind` and `code` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Error"
    readonly code: XlsxErrorCode.Encoded
  }
}

/**
 * A date or a time, as its serial
 *
 * **Details**
 *
 * A number whose format shows a date or a time.
 *
 * @see {@link XlsxDate.Encoded} for the `kind` and `serial` fields
 * @see {@link XlsxNumberFormat} for how the display format identifies dates and times
 * @see {@link XlsxSerial} for the number stored in the workbook
 * @category models
 */
export class XlsxDate extends S.Opaque<XlsxDate, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Date"),
    serial: XlsxSerial.pipe(S.annotateKey({ description: "The date as stored, in the workbook's date system" }))
  }).pipe($I.annotate("XlsxDate", { description: "A date or a time, as its serial" }))
) {}

export declare namespace XlsxDate {
  /**
   * `XlsxDate` on the wire.
   *
   * @see {@link XlsxDate} for the schema that checks the `kind` and `serial` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Date"
    readonly serial: XlsxSerial.Encoded
  }
}

/**
 * A cell the file itself got wrong
 *
 * **Details**
 *
 * What a file wrote where no value can be read: a text index that points nowhere, text where a number belongs.
 *
 * @see {@link XlsxUnreadable.Encoded} for the `kind` and `raw` fields
 * @category models
 */
export class XlsxUnreadable extends S.Opaque<XlsxUnreadable, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Unreadable"),
    raw: cellText
      .check(
        S.makeFilter((raw: string) => !XlsxErrorCode.is(raw), {
          title: "Unreadable cell text",
          description: "Raw text that cannot be mistaken for a recognized Excel error code",
          expected: "text that is not an error code"
        })
      )
      .pipe(S.annotateKey({ description: "What the file wrote in the cell" }))
  }).pipe($I.annotate("XlsxUnreadable", { description: "A cell the file itself got wrong" }))
) {}

export declare namespace XlsxUnreadable {
  /**
   * `XlsxUnreadable` on the wire.
   *
   * @see {@link XlsxUnreadable} for the schema that checks the `kind` and `raw` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Unreadable"
    readonly raw: string
  }
}

/**
 * What a cell holds
 *
 * **Details**
 *
 * What a cell holds.
 *
 * @see {@link XlsxValue.Encoded} for the input alternatives including `XlsxBlank.Encoded` and `XlsxText.Encoded`
 * @category models
 */
export const XlsxValue = LiteralKit(["Blank", "Text", "Number", "Boolean", "Error", "Date", "Unreadable"])
  .mapMembers(() => Tuple.make(XlsxBlank, XlsxText, XlsxNumber, XlsxBoolean, XlsxError, XlsxDate, XlsxUnreadable))
  .pipe(
    S.toTaggedUnion("kind"),
    $I.annotate("XlsxValue", { description: "What a cell holds" }),
    withStatics((schema) => ({
      /** Whether the value counts as data for sheet bounds and row counts. */
      holdsSomething: schema.matchOrElse(
        { Blank: () => false, Unreadable: () => false, Text: ({ text }) => Str.isNonEmpty(text) },
        () => true
      ),
      /** The heading contributed by a value in the first row of a record sheet. */
      recordHeading: schema.matchOrElse(
        {
          Text: ({ text }) => O.liftPredicate(text, Str.isNonEmpty),
          Number: ({ value }) => O.some(renderGeneral(value))
        },
        O.none<string>
      )
    }))
  )

export type XlsxValue = typeof XlsxValue.Type

export declare namespace XlsxValue {
  /**
   * `XlsxValue` on the wire.
   *
   * @see {@link XlsxValue} for the schema that distinguishes the cases including `XlsxBlank.Encoded` and `XlsxText.Encoded`
   * @category models
   */
  export type Encoded =
    | XlsxBlank.Encoded
    | XlsxText.Encoded
    | XlsxNumber.Encoded
    | XlsxBoolean.Encoded
    | XlsxError.Encoded
    | XlsxDate.Encoded
    | XlsxUnreadable.Encoded
}

const FormulaText = S.String.check(S.isMaxLength(MAX_FORMULA_CHARS), xmlSafe).pipe(
  $I.annotate("FormulaText", { description: "XML-safe formula text without its equals sign" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * One cell of a worksheet
 *
 * **Details**
 *
 * One cell: where it is in its row, what it holds, its formula and its number format. A formula is kept without its
 * `=`, and the value beside it is the result the file saved. A cell read from a file holds a date exactly when its
 * number is under a date format and in the range of dates; `canonical` puts a cell built by hand in that form.
 *
 * **Example** (Displayed text)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { XlsxCell, XlsxNumber, XlsxNumberFormat } from "@beep/xlsx/XlsxCell"
 *
 * const sku = XlsxCell.make({
 *   column: 0,
 *   value: XlsxNumber.make({ value: 123 }),
 *   format: XlsxNumberFormat.make({ id: 164, code: "00000" })
 * })
 * XlsxCell.shown(sku, "Date1900") // => O.some("00123")
 * ```
 *
 * @see {@link XlsxCell.Encoded} for fields such as `column` and `value`
 * @category models
 */
export class XlsxCell extends S.Opaque<XlsxCell, { readonly brand: unique symbol }>()(
  S.Struct({
    column: XlsxColumn.pipe(S.annotateKey({ description: "The cell's 0-based column" })),
    value: XlsxValue.pipe(S.annotateKey({ description: "What the cell holds; for a formula, its saved result" })),
    formula: S.Option(FormulaText).pipe(
      S.annotateKey({ description: "The cell's formula without its equals sign, when it has one" }),
      S.withConstructorDefault(Effect.succeedNone),
      S.withDecodingDefaultTypeKey(Effect.succeedNone)
    ),
    format: XlsxNumberFormat.pipe(
      S.annotateKey({ description: "How the cell's number is displayed" }),
      S.withConstructorDefault(Effect.sync(() => XlsxNumberFormat.general)),
      S.withDecodingDefaultTypeKey(Effect.sync(() => XlsxNumberFormat.general))
    )
  }).pipe($I.annotate("XlsxCell", { description: "One cell of a worksheet" }))
) {
  /** Whether text can be kept as a cell formula. */
  static readonly isFormulaText = FormulaText.is

  /**
   * The cell as a file gives it back: a date under a format that is not a date format gets Excel's short date
   * (`m/d/yy`), and a number in the range of dates under a date format is the date it would be read as.
   */
  static readonly canonical = <C extends Pick<XlsxCell, "column" | "value" | "formula" | "format">>(
    cell: C
  ): C | XlsxCell => {
    const dated = isDateFormat(cell.format.code)
    if (XlsxValue.guards.Date(cell.value) && !dated) {
      return XlsxCell.make({ ...cell, format: XlsxNumberFormat.shortDate })
    }
    if (XlsxValue.guards.Number(cell.value) && dated && XlsxSerial.is(cell.value.value)) {
      return XlsxCell.make({ ...cell, value: XlsxDate.make({ serial: cell.value.value }) })
    }
    return cell
  }

  /** A cell with no value at a column, for a formula to be put in. */
  static readonly blank = (column: XlsxColumn): XlsxCell => XlsxCell.make({ column, value: XlsxBlank.make({}) })

  /**
   * The text Excel would display for the cell's number or date, when this package works it out: for the General
   * format, dates and times, zero-padding and plain number patterns. None for any other value or format.
   */
  static readonly shown: {
    /**
     * Data-first. Padding an identifier to five digits.
     *
     * **Example** (Padding an identifier to five digits)
     *
     * ```ts
     * import { XlsxCell, XlsxNumber, XlsxNumberFormat } from "@beep/xlsx/XlsxCell"
     * import * as O from "effect/Option"
     *
     * const cell = { value: XlsxNumber.make({ value: 123 }), format: XlsxNumberFormat.make({ id: 164, code: "00000" }) }
     * O.getOrThrow(XlsxCell.shown(cell, "Date1900")) // => "00123"
     * ```
     */
    (cell: Pick<XlsxCell, "value" | "format">, system: XlsxDateSystem): O.Option<string>
    /**
     * Data-last. Suppressing floating-point noise in General format.
     *
     * **Example** (Suppressing floating-point noise in General format)
     *
     * ```ts
     * import { XlsxCell, XlsxNumber, XlsxNumberFormat } from "@beep/xlsx/XlsxCell"
     * import * as O from "effect/Option"
     *
     * const cell = { value: XlsxNumber.make({ value: 0.1 + 0.2 }), format: XlsxNumberFormat.general }
     * O.getOrThrow(XlsxCell.shown("Date1904")(cell)) // => "0.3"
     * ```
     */
    (system: XlsxDateSystem): (cell: Pick<XlsxCell, "value" | "format">) => O.Option<string>
  } = dual(2, (cell: Pick<XlsxCell, "value" | "format">, system: XlsxDateSystem): O.Option<string> => {
    const code = cell.format.code
    return XlsxValue.matchOrElse(
      cell.value,
      {
        Date: ({ serial }) => renderDate({ code, serial, date1904: system === "Date1904" }),
        Number: ({ value }) =>
          RawFormatKind.matchOrElse(
            classify(code),
            {
              General: () => O.some(renderGeneral(value)),
              ZeroPadded: (kind) => renderNumber({ kind, value }),
              Fixed: (kind) => renderNumber({ kind, value })
            },
            O.none<string>
          )
      },
      O.none<string>
    )
  })
}

export declare namespace XlsxCell {
  /**
   * `XlsxCell` on the wire.
   *
   * @see {@link XlsxCell} for the schema that checks fields such as `column` and `value`
   * @category models
   */
  export interface Encoded {
    readonly column: XlsxColumn.Encoded
    readonly value: XlsxValue.Encoded
    readonly formula?: O.Option<string>
    readonly format?: XlsxNumberFormat.Encoded
  }
}
