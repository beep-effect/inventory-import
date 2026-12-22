/**
 * Where a cell is on a sheet: a 0-based column, a 1-based row as Excel numbers them, an address such as `B7` and a
 * range such as `A1:C3`. Every position is bounded by what a worksheet can hold, so a generated one is real.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Reducer from "effect/Reducer"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The last column a worksheet has, 0-based: `XFD`.
 *
 * @category constants
 */
export const MAX_COLUMN = 16_383

/**
 * The last row a worksheet has.
 *
 * @category constants
 */
export const MAX_ROW = 1_048_576

/**
 * A 0-based worksheet column, A being 0 and XFD 16,383
 *
 * **Details**
 *
 * A 0-based column of a worksheet, `A` being 0 and `XFD` 16,383.
 *
 * @see {@link XlsxColumn.Encoded} for the xlsx column supplied as a number
 * @see {@link XlsxColumnFromLetters} for how column letters map to the zero-based index
 * @category models
 */
export const XlsxColumn = S.Int.check(S.isBetween({ minimum: 0, maximum: MAX_COLUMN })).pipe(
  $I.annotate("XlsxColumn", { description: "A 0-based worksheet column, A being 0 and XFD 16,383" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type XlsxColumn = typeof XlsxColumn.Type

export declare namespace XlsxColumn {
  /**
   * `XlsxColumn` on the wire.
   *
   * @see {@link XlsxColumn} for the schema that checks the xlsx column supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A worksheet row as Excel numbers it, from 1 to 1,048,576
 *
 * **Details**
 *
 * A row of a worksheet as Excel numbers it, from 1.
 *
 * @see {@link XlsxRowNumber.Encoded} for the xlsx row number supplied as a number
 * @category models
 */
export const XlsxRowNumber = S.Int.check(S.isBetween({ minimum: 1, maximum: MAX_ROW })).pipe(
  $I.annotate("XlsxRowNumber", { description: "A worksheet row as Excel numbers it, from 1 to 1,048,576" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type XlsxRowNumber = typeof XlsxRowNumber.Type

export declare namespace XlsxRowNumber {
  /**
   * `XlsxRowNumber` on the wire.
   *
   * @see {@link XlsxRowNumber} for the schema that checks the xlsx row number supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * The letters Excel shows for a column.
 *
 * **Example** (Letters of a column)
 *
 * ```ts
 * import { columnLetters } from "@beep/xlsx/XlsxAddress"
 *
 * columnLetters(0) // => "A"
 * columnLetters(27) // => "AB"
 * ```
 *
 * @category formatting
 */
export const columnLetters = (column: XlsxColumn): string =>
  prependLetters.combineAll(
    Iterable.unfold(column + 1, (remaining) => {
      if (!(remaining > 0)) return O.none()
      const place = (remaining - 1) % 26
      return O.some([String.fromCharCode(65 + place), Math.floor((remaining - 1) / 26)])
    })
  )

const prependLetters = Reducer.flip(Str.ReducerConcat)

const ColumnLetters = S.NonEmptyString.check(S.isMaxLength(3)).pipe(
  S.decode(SchemaTransformation.toUpperCase()),
  $I.annotate("ColumnLetters", { description: "Column reference letters in uppercase" })
)

/**
 * The column a run of letters names, when it is one a worksheet has. Lower case is accepted.
 *
 * **Example** (Column of letters)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { columnFromLetters } from "@beep/xlsx/XlsxAddress"
 *
 * columnFromLetters("AB") // => O.some(27)
 * columnFromLetters("XFE") // => O.none()
 * ```
 *
 * @category converting
 */
export const columnFromLetters = (letters: string): O.Option<XlsxColumn> => XlsxColumnFromLetters.decodeOption(letters)

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

/** The 0-based column of uppercase letters, counted in base 26; `XlsxColumn` then bounds it. */
const columnOfLetters = SchemaGetter.transformEffect<number, string>((uppercase) => {
  const places = A.takeWhileFilter(uppercase, (letter) =>
    Result.fromOption(Str.indexOf(letter)(ALPHABET), () => letter)
  )
  // Each accepted letter is one UTF-16 unit. A shorter prefix found an invalid letter.
  return places.length === uppercase.length
    ? Effect.succeed(A.reduce(places, 0, (column, place) => column * 26 + place + 1) - 1)
    : Effect.fail(new SchemaIssue.InvalidValue({ message: `"${uppercase}" is not a column's letters` }, uppercase))
})

/**
 * A 0-based worksheet column from its letters
 *
 * **Details**
 *
 * A column from the letters Excel shows for it, such as `AB`; lower case is accepted, and it encodes back to its
 * uppercase letters.
 *
 * @see {@link XlsxColumnFromLetters.Encoded} for the xlsx column from letters supplied as a string
 * @see {@link XlsxColumn} for the zero-based index decoded from the letters
 * @category models
 */
export const XlsxColumnFromLetters = ColumnLetters.pipe(
  S.decodeTo(XlsxColumn, { decode: columnOfLetters, encode: SchemaGetter.transform(columnLetters) }),
  $I.annotate("XlsxColumnFromLetters", { description: "A 0-based worksheet column from its letters" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type XlsxColumnFromLetters = typeof XlsxColumnFromLetters.Type

export declare namespace XlsxColumnFromLetters {
  /**
   * `XlsxColumnFromLetters` on the wire.
   *
   * @see {@link XlsxColumnFromLetters} for the schema that checks the xlsx column from letters supplied as a string
   * @category models
   */
  export type Encoded = string
}
const addressPattern = /^\$?([A-Za-z]{1,3})\$?([1-9][0-9]{0,6})$/
const rangePattern = /^([^:]+)(?::([^:]+))?$/

/**
 * One cell's place on a sheet
 *
 * **Details**
 *
 * One cell's place: its column and its row.
 *
 * **Example** (Parse and format)
 *
 * ```ts
 * import { XlsxAddress } from "@beep/xlsx/XlsxAddress"
 * import * as O from "effect/Option"
 *
 * O.map(XlsxAddress.parse("$B$7"), XlsxAddress.format) // => O.some("B7")
 * ```
 *
 * @see {@link XlsxAddress.Encoded} for the `column` and `row` fields
 * @see {@link XlsxRowNumber} for the one-based row
 * @see {@link XlsxColumn} for the zero-based column
 * @category models
 */
export class XlsxAddress extends S.Opaque<XlsxAddress, { readonly brand: unique symbol }>()(
  S.Struct({
    column: XlsxColumn.pipe(S.annotateKey({ description: "The cell's 0-based column" })),
    row: XlsxRowNumber.pipe(S.annotateKey({ description: "The cell's row, from 1" }))
  }).pipe($I.annotate("XlsxAddress", { description: "One cell's place on a sheet" }))
) {
  /** The address a reference such as `B7` or `$B$7` names, when it is on the sheet. */
  static readonly parse = (reference: string): O.Option<XlsxAddress> => XlsxAddressFromReference.decodeOption(reference)

  /** The reference Excel writes for an address: `B7`. */
  static readonly format = (address: Pick<XlsxAddress, "column" | "row">): string =>
    `${columnLetters(address.column)}${address.row}`
}

export declare namespace XlsxAddress {
  /**
   * `XlsxAddress` on the wire.
   *
   * @see {@link XlsxAddress} for the schema that checks the `column` and `row` fields
   * @category models
   */
  export interface Encoded {
    readonly column: XlsxColumn.Encoded
    readonly row: XlsxRowNumber.Encoded
  }
}

/** The column and row a reference's text names; `XlsxAddress` then bounds them. */
const addressOfReference = SchemaGetter.transformEffect<XlsxAddress.Encoded, string>((reference) =>
  Effect.fromOption(
    O.flatMap(O.fromNullishOr(addressPattern.exec(reference)), (found) =>
      O.flatMap(O.all([A.get(found, 1), A.get(found, 2)]), ([letters, digits]) =>
        O.map(columnFromLetters(letters), (column) => ({ column, row: Number(digits) }))
      )
    ),
    () => new SchemaIssue.InvalidValue({ message: `"${reference}" is not a cell's reference` }, reference)
  )
)

/**
 * A cell's address from its reference, such as B7
 *
 * **Details**
 *
 * A cell's address from the reference Excel writes, such as `B7` or `$B$7`; it encodes back to `B7`.
 *
 * @see {@link XlsxAddressFromReference.Encoded} for the xlsx address from reference supplied as a string
 * @see {@link XlsxAddress} for the coordinates decoded from a reference
 * @category models
 */
export const XlsxAddressFromReference = S.String.pipe(
  S.decodeTo(XlsxAddress, { decode: addressOfReference, encode: SchemaGetter.transform(XlsxAddress.format) }),
  $I.annotate("XlsxAddressFromReference", { description: "A cell's address from its reference, such as B7" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type XlsxAddressFromReference = typeof XlsxAddressFromReference.Type

export declare namespace XlsxAddressFromReference {
  /**
   * `XlsxAddressFromReference` on the wire.
   *
   * @see {@link XlsxAddressFromReference} for the schema that checks the xlsx address from reference supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A rectangle of cells, by two opposite corners
 *
 * **Details**
 *
 * A rectangle of cells, named by two opposite corners. A range read from a file or parsed from a reference has its
 * top-left corner first; one built by hand may have its corners either way round, and `ordered` puts them right.
 *
 * **Example** (Parse a range)
 *
 * ```ts
 * import { XlsxRange } from "@beep/xlsx/XlsxAddress"
 * import * as O from "effect/Option"
 *
 * O.map(XlsxRange.parse("A1:C3"), XlsxRange.format) // => O.some("A1:C3")
 * O.map(XlsxRange.parse("B2"), XlsxRange.format) // => O.some("B2:B2")
 * ```
 *
 * @see {@link XlsxRange.Encoded} for the `first` and `last` fields
 * @category models
 */
export class XlsxRange extends S.Opaque<XlsxRange, { readonly brand: unique symbol }>()(
  S.Struct({
    first: XlsxAddress.pipe(S.annotateKey({ description: "One corner: the top-left one, once ordered" })),
    last: XlsxAddress.pipe(S.annotateKey({ description: "The opposite corner: the bottom-right one, once ordered" }))
  }).pipe($I.annotate("XlsxRange", { description: "A rectangle of cells, by two opposite corners" }))
) {
  /** The same rectangle with its top-left corner first and its bottom-right corner last. */
  static readonly ordered = (range: XlsxRange.Encoded): XlsxRange =>
    XlsxRange.make({
      first: XlsxAddress.make({
        column: Math.min(range.first.column, range.last.column),
        row: Math.min(range.first.row, range.last.row)
      }),
      last: XlsxAddress.make({
        column: Math.max(range.first.column, range.last.column),
        row: Math.max(range.first.row, range.last.row)
      })
    })

  /** The range a reference such as `A1:C3` names, ordered; one cell alone is the range of that cell. */
  static readonly parse = (reference: string): O.Option<XlsxRange> => XlsxRangeFromReference.decodeOption(reference)

  /** The reference Excel writes for a range, top-left corner first: `A1:C3`. */
  static readonly format = (range: XlsxRange.Encoded): string => {
    const ordered = XlsxRange.ordered(range)
    return `${XlsxAddress.format(ordered.first)}:${XlsxAddress.format(ordered.last)}`
  }

  /** Whether an address lies inside a range. */
  static readonly contains: {
    /**
     * Data-first. Including the bottom-right cell.
     *
     * **Example** (Including the bottom-right cell)
     *
     * ```ts
     * import { XlsxAddress, XlsxRange } from "@beep/xlsx/XlsxAddress"
     * import * as O from "effect/Option"
     *
     * const range = O.getOrThrow(XlsxRange.parse("B2:C3"))
     * XlsxRange.contains(range, O.getOrThrow(XlsxAddress.parse("C3"))) // => true
     * ```
     */
    (range: Pick<XlsxRange, "first" | "last">, address: Pick<XlsxAddress, "column" | "row">): boolean
    /**
     * Data-last. Excluding the first column outside the range.
     *
     * **Example** (Excluding the first column outside the range)
     *
     * ```ts
     * import { XlsxAddress, XlsxRange } from "@beep/xlsx/XlsxAddress"
     * import * as O from "effect/Option"
     *
     * const includesD2 = XlsxRange.contains(O.getOrThrow(XlsxAddress.parse("D2")))
     * XlsxRange.parse("B2:C3").pipe(O.getOrThrow, includesD2) // => false
     * ```
     */
    (address: Pick<XlsxAddress, "column" | "row">): (range: Pick<XlsxRange, "first" | "last">) => boolean
  } = dual(2, (range: Pick<XlsxRange, "first" | "last">, address: Pick<XlsxAddress, "column" | "row">): boolean => {
    const ordered = XlsxRange.ordered(range)
    return (
      Num.between(address.column, { minimum: ordered.first.column, maximum: ordered.last.column }) &&
      address.row >= ordered.first.row &&
      address.row <= ordered.last.row
    )
  })
}

export declare namespace XlsxRange {
  /**
   * `XlsxRange` on the wire.
   *
   * @see {@link XlsxRange} for the schema that checks the `first` and `last` fields
   * @category models
   */
  export interface Encoded {
    readonly first: XlsxAddress.Encoded
    readonly last: XlsxAddress.Encoded
  }
}

/** The two corners a range's text names, ordered; one cell alone is both corners. */
const rangeOfReference = SchemaGetter.transformEffect<XlsxRange.Encoded, string>((reference) =>
  Effect.fromOption(
    O.flatMap(O.fromNullishOr(rangePattern.exec(reference)), (found) => {
      const first = O.flatMap(A.get(found, 1), XlsxAddress.parse)
      const last = O.match(O.fromUndefinedOr(found[2]), { onNone: () => first, onSome: XlsxAddress.parse })
      return O.flatMap(first, (a) => O.map(last, (b) => XlsxRange.ordered({ first: a, last: b })))
    }),
    () => new SchemaIssue.InvalidValue({ message: `"${reference}" is not a range's reference` }, reference)
  )
)

/**
 * A range from its reference, such as A1:C3
 *
 * **Details**
 *
 * A range from the reference Excel writes, such as `A1:C3` or `B2`, ordered; it encodes back to `A1:C3`, top-left
 * corner first.
 *
 * @see {@link XlsxRangeFromReference.Encoded} for the xlsx range from reference supplied as a string
 * @see {@link XlsxRange} for the coordinates decoded from a reference
 * @category models
 */
export const XlsxRangeFromReference = S.String.pipe(
  S.decodeTo(XlsxRange, { decode: rangeOfReference, encode: SchemaGetter.transform(XlsxRange.format) }),
  $I.annotate("XlsxRangeFromReference", { description: "A range from its reference, such as A1:C3" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type XlsxRangeFromReference = typeof XlsxRangeFromReference.Type

export declare namespace XlsxRangeFromReference {
  /**
   * `XlsxRangeFromReference` on the wire.
   *
   * @see {@link XlsxRangeFromReference} for the schema that checks the xlsx range from reference supplied as a string
   * @category models
   */
  export type Encoded = string
}
