/**
 * The choices a read or a write takes: which sheets, the caps on what a file may hold or inflate to, and how the
 * written archive is compressed. Every choice has its starting value on its schema.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { cappedCount } from "@beep/schema/Cap"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { MAX_COLUMN, MAX_ROW } from "./XlsxAddress.schema.ts"
import { MAX_CELL_CHARS } from "./XlsxCell.schema.ts"
import { XlsxSheetName } from "./XlsxWorkbook.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Read every sheet
 *
 * @see {@link XlsxAllSheets.Encoded} for the `kind` field
 * @category models
 */
export class XlsxAllSheets extends S.Opaque<XlsxAllSheets, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("All") }).pipe($I.annotate("XlsxAllSheets", { description: "Read every sheet" }))
) {}

export declare namespace XlsxAllSheets {
  /**
   * `XlsxAllSheets` on the wire.
   *
   * @see {@link XlsxAllSheets} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "All"
  }
}

/**
 * Read the sheets of these names
 *
 * **Details**
 *
 * Read the sheets of these names, whatever the case; a name the workbook lacks is passed over.
 *
 * @see {@link XlsxNamedSheets.Encoded} for the `kind` and `names` fields
 * @category models
 */
export class XlsxNamedSheets extends S.Opaque<XlsxNamedSheets, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Named"),
    names: S.NonEmptyArray(XlsxSheetName.annotateKey({ description: "A sheet to read" })).pipe(
      S.annotateKey({ description: "The sheets to read" })
    )
  }).pipe($I.annotate("XlsxNamedSheets", { description: "Read the sheets of these names" }))
) {}

export declare namespace XlsxNamedSheets {
  /**
   * `XlsxNamedSheets` on the wire.
   *
   * @see {@link XlsxNamedSheets} for the schema that checks the `kind` and `names` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Named"
    readonly names: A.NonEmptyReadonlyArray<XlsxSheetName.Encoded>
  }
}

/**
 * Read the first sheet
 *
 * **Details**
 *
 * Read the first sheet only.
 *
 * @see {@link XlsxFirstSheet.Encoded} for the `kind` field
 * @category models
 */
export class XlsxFirstSheet extends S.Opaque<XlsxFirstSheet, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("First") }).pipe($I.annotate("XlsxFirstSheet", { description: "Read the first sheet" }))
) {}

export declare namespace XlsxFirstSheet {
  /**
   * `XlsxFirstSheet` on the wire.
   *
   * @see {@link XlsxFirstSheet} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "First"
  }
}

/**
 * Which sheets a read keeps
 *
 * **Details**
 *
 * Which sheets a read keeps. The others are still named, with no rows.
 *
 * @see {@link XlsxSheetChoice.Encoded} for the input alternatives including `XlsxAllSheets.Encoded` and `XlsxNamedSheets.Encoded`
 * @category models
 */
export const XlsxSheetChoice = LiteralKit(["All", "Named", "First"])
  .mapMembers(() => Tuple.make(XlsxAllSheets, XlsxNamedSheets, XlsxFirstSheet))
  .pipe(S.toTaggedUnion("kind"), $I.annotate("XlsxSheetChoice", { description: "Which sheets a read keeps" }))

export type XlsxSheetChoice = typeof XlsxSheetChoice.Type

export declare namespace XlsxSheetChoice {
  /**
   * `XlsxSheetChoice` on the wire.
   *
   * @see {@link XlsxSheetChoice} for the schema that distinguishes the cases including `XlsxAllSheets.Encoded` and `XlsxNamedSheets.Encoded`
   * @category models
   */
  export type Encoded = XlsxAllSheets.Encoded | XlsxNamedSheets.Encoded | XlsxFirstSheet.Encoded
}

const size: {
  (
    description: string
  ): (fallback: () => ByteSize.ByteSize) => S.withDecodingDefaultTypeKey<S.withConstructorDefault<S.ByteSize>, never>
  (
    fallback: () => ByteSize.ByteSize,
    description: string
  ): S.withDecodingDefaultTypeKey<S.withConstructorDefault<S.ByteSize>, never>
} = dual(
  2,
  (
    fallback: () => ByteSize.ByteSize,
    description: string
  ): S.withDecodingDefaultTypeKey<S.withConstructorDefault<S.ByteSize>, never> =>
    S.ByteSize.pipe(
      S.annotateKey({ description }),
      S.withConstructorDefault(Effect.sync(fallback)),
      S.withDecodingDefaultTypeKey(Effect.sync(fallback))
    )
)

/**
 * The caps a read holds a file to
 *
 * **Details**
 *
 * The caps a read holds a file to. They are counted as bytes are inflated, never taken from the sizes a file
 * declares, so a small file built to inflate without end stops at `maxInflatedBytes`.
 *
 * @see {@link XlsxLimits.Encoded} for fields such as `maxInputBytes` and `maxInflatedBytes`
 * @category models
 */
export class XlsxLimits extends S.Opaque<XlsxLimits, { readonly brand: unique symbol }>()(
  S.Struct({
    maxInputBytes: size(() => ByteSize.mebibytes(3), "Most bytes the file itself may have"),
    maxInflatedBytes: size(() => ByteSize.mebibytes(64), "Most bytes all the file's parts may inflate to"),
    maxPartBytes: size(() => ByteSize.mebibytes(64), "Most bytes one part may inflate to"),
    maxParts: cappedCount(1_000_000, 10_000, "Most parts in the archive"),
    maxSheets: cappedCount(100_000, 1000, "Most sheets in the workbook"),
    maxSharedStrings: cappedCount(100_000_000, 2_000_000, "Most entries in the shared text table"),
    maxRows: cappedCount(MAX_ROW, MAX_ROW, "Most rows read from one sheet"),
    maxColumns: cappedCount(MAX_COLUMN + 1, MAX_COLUMN + 1, "Most columns a cell may be at"),
    maxCellChars: cappedCount(MAX_CELL_CHARS, MAX_CELL_CHARS, "Most characters in one cell")
  }).pipe($I.annotate("XlsxLimits", { description: "The caps a read holds a file to" }))
) {
  /** The starting caps: 3 MiB of file, 64 MiB inflated, a worksheet's own bounds. */
  static readonly default: XlsxLimits = XlsxLimits.make({})
}

export declare namespace XlsxLimits {
  /**
   * `XlsxLimits` on the wire.
   *
   * @see {@link XlsxLimits} for the schema that checks fields such as `maxInputBytes` and `maxInflatedBytes`
   * @category models
   */
  export interface Encoded {
    readonly maxInputBytes?: ByteSize.ByteSize
    readonly maxInflatedBytes?: ByteSize.ByteSize
    readonly maxPartBytes?: ByteSize.ByteSize
    readonly maxParts?: number
    readonly maxSheets?: number
    readonly maxSharedStrings?: number
    readonly maxRows?: number
    readonly maxColumns?: number
    readonly maxCellChars?: number
  }
}

/**
 * How a workbook is read
 *
 * @see {@link XlsxReadOptions.Encoded} for the `sheets` and `limits` fields
 * @category models
 */
export class XlsxReadOptions extends S.Opaque<XlsxReadOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    sheets: XlsxSheetChoice.pipe(
      S.annotateKey({ description: "Which sheets are read" }),
      S.withConstructorDefault(Effect.sync(() => XlsxAllSheets.make({}))),
      S.withDecodingDefaultTypeKey(Effect.sync(() => XlsxAllSheets.make({})))
    ),
    limits: XlsxLimits.pipe(
      S.annotateKey({ description: "The caps the file is held to" }),
      S.withConstructorDefault(Effect.sync(() => XlsxLimits.default)),
      S.withDecodingDefaultTypeKey(Effect.sync(() => XlsxLimits.default))
    )
  }).pipe($I.annotate("XlsxReadOptions", { description: "How a workbook is read" }))
) {
  /** Every sheet, under the starting caps. */
  static readonly default: XlsxReadOptions = XlsxReadOptions.make({})

  static readonly Decoded = S.toType(XlsxReadOptions).pipe(
    withStatics((codec) => ({
      is: S.is(codec)
    }))
  )
}

export declare namespace XlsxReadOptions {
  /**
   * `XlsxReadOptions` on the wire.
   *
   * @see {@link XlsxReadOptions} for the schema that checks the `sheets` and `limits` fields
   * @category models
   */
  export interface Encoded {
    readonly sheets?: XlsxSheetChoice.Encoded
    readonly limits?: XlsxLimits.Encoded
  }
}

/**
 * Whether the written parts are deflated or stored
 *
 * **Details**
 *
 * Whether the written archive's parts are deflated or stored as they are.
 *
 * @see {@link XlsxCompression.Encoded} for the input alternatives `"Deflate"` and `"Store"`
 * @category models
 */
export const XlsxCompression = LiteralKit(["Deflate", "Store"]).pipe(
  $I.annotate("XlsxCompression", { description: "Whether the written parts are deflated or stored" })
)

export type XlsxCompression = typeof XlsxCompression.Type

export declare namespace XlsxCompression {
  /**
   * `XlsxCompression` on the wire.
   *
   * @see {@link XlsxCompression} for the schema that distinguishes the cases `"Deflate"` and `"Store"`
   * @category models
   */
  export type Encoded = "Deflate" | "Store"
}

/**
 * How a workbook is written
 *
 * @see {@link XlsxWriteOptions.Encoded} for the `compression` field
 * @category models
 */
export class XlsxWriteOptions extends S.Opaque<XlsxWriteOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    compression: XlsxCompression.pipe(
      S.annotateKey({ description: "Whether the parts are deflated or stored" }),
      S.withConstructorDefault(Effect.succeed("Deflate" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("Deflate" as const))
    )
  }).pipe($I.annotate("XlsxWriteOptions", { description: "How a workbook is written" }))
) {
  /** Deflated parts. */
  static readonly default: XlsxWriteOptions = XlsxWriteOptions.make({})
}

export declare namespace XlsxWriteOptions {
  /**
   * `XlsxWriteOptions` on the wire.
   *
   * @see {@link XlsxWriteOptions} for the schema that checks the `compression` field
   * @category models
   */
  export interface Encoded {
    readonly compression?: XlsxCompression.Encoded
  }
}

/**
 * How a codec reads and writes
 *
 * **Details**
 *
 * The options of a codec: how it reads and how it writes.
 *
 * @see {@link XlsxCodecOptions.Encoded} for the `read` and `write` fields
 * @category models
 */
export class XlsxCodecOptions extends S.Opaque<XlsxCodecOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    read: XlsxReadOptions.pipe(
      S.annotateKey({ description: "How the codec reads" }),
      S.withConstructorDefault(Effect.sync(() => XlsxReadOptions.default)),
      S.withDecodingDefaultTypeKey(Effect.sync(() => XlsxReadOptions.default))
    ),
    write: XlsxWriteOptions.pipe(
      S.annotateKey({ description: "How the codec writes" }),
      S.withConstructorDefault(Effect.sync(() => XlsxWriteOptions.default)),
      S.withDecodingDefaultTypeKey(Effect.sync(() => XlsxWriteOptions.default))
    )
  }).pipe($I.annotate("XlsxCodecOptions", { description: "How a codec reads and writes" }))
) {
  /** The starting options of both directions. */
  static readonly default: XlsxCodecOptions = XlsxCodecOptions.make({})
}

export declare namespace XlsxCodecOptions {
  /**
   * `XlsxCodecOptions` on the wire.
   *
   * @see {@link XlsxCodecOptions} for the schema that checks the `read` and `write` fields
   * @category models
   */
  export interface Encoded {
    readonly read?: XlsxReadOptions.Encoded
    readonly write?: XlsxWriteOptions.Encoded
  }
}
