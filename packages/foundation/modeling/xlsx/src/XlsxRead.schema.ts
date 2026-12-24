/**
 * What a read returns: the workbook and what was read past on the way.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { XlsxColumn, XlsxRange } from "./XlsxAddress.schema.ts"
import { XlsxWarning } from "./XlsxDiagnostic.schema.ts"
import { XlsxDateSystem } from "./XlsxSerial.schema.ts"
import type { XlsxDroppedKind } from "./XlsxWorkbook.schema.ts"
import { XlsxSheetCount, XlsxWorkbook } from "./XlsxWorkbook.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * What a file is, from its first bytes and the names inside
 *
 * @category models
 */
export { XlsxContainer } from "./XlsxDiagnostic.schema.ts"

/**
 * A workbook and what was read past
 *
 * **Details**
 *
 * A workbook that was read, with the oddities the read went past.
 *
 * @see {@link XlsxRead.Encoded} for the `workbook` and `warnings` fields
 * @category models
 */
export class XlsxRead extends S.Opaque<XlsxRead, { readonly brand: unique symbol }>()(
  S.Struct({
    workbook: S.suspend(() => XlsxWorkbook).annotateKey({ description: "The workbook" }),
    warnings: S.Array(XlsxWarning.annotateKey({ description: "One oddity" })).pipe(
      S.annotateKey({ description: "What the read went past, in the order it was found" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  }).pipe($I.annotate("XlsxRead", { description: "A workbook and what was read past" }))
) {
  /** The kinds of part the file held that are not modelled, each once. */
  static readonly droppedKinds = (read: {
    readonly workbook: Pick<XlsxWorkbook, "dropped">
  }): ReadonlyArray<XlsxDroppedKind> => A.dedupe(A.map(read.workbook.dropped, (part) => part.kind))

  static readonly Decoded = S.toType(XlsxRead).pipe(
    withStatics((codec) => ({
      decodeUnknownEffect: S.decodeUnknownEffect(codec)
    }))
  )
}

export declare namespace XlsxRead {
  /**
   * `XlsxRead` on the wire.
   *
   * @see {@link XlsxRead} for the schema that checks the `workbook` and `warnings` fields
   * @category models
   */
  export interface Encoded {
    readonly workbook: XlsxWorkbook.Encoded
    readonly warnings?: ReadonlyArray<XlsxWarning.Encoded>
  }
}

/**
 * One sheet, counted and not kept
 *
 * **Details**
 *
 * One sheet in a workbook's outline: how much it holds, and what its XML says beside its rows.
 *
 * @see {@link XlsxSheetOutline.Encoded} for fields such as `count` and `merges`
 * @category models
 */
export class XlsxSheetOutline extends S.Opaque<XlsxSheetOutline, { readonly brand: unique symbol }>()(
  S.Struct({
    count: XlsxSheetCount.pipe(S.annotateKey({ description: "How much the sheet holds" })),
    merges: S.Array(XlsxRange.annotateKey({ description: "One merged range" })).pipe(
      S.annotateKey({ description: "The merged ranges" })
    ),
    hiddenColumns: S.Array(XlsxColumn.annotateKey({ description: "One hidden column" })).pipe(
      S.annotateKey({ description: "The hidden columns" })
    )
  }).pipe($I.annotate("XlsxSheetOutline", { description: "One sheet, counted and not kept" }))
) {}

export declare namespace XlsxSheetOutline {
  /**
   * `XlsxSheetOutline` on the wire.
   *
   * @see {@link XlsxSheetOutline} for the schema that checks fields such as `count` and `merges`
   * @category models
   */
  export interface Encoded {
    readonly count: XlsxSheetCount.Encoded
    readonly merges: ReadonlyArray<XlsxRange.Encoded>
    readonly hiddenColumns: ReadonlyArray<XlsxColumn.Encoded>
  }
}

/**
 * A workbook's date system and its sheets, counted
 *
 * **Details**
 *
 * A workbook without its rows: its date system and every sheet counted. What a sheet chooser needs, and what says
 * which sheet to read.
 *
 * @see {@link XlsxOutline.Encoded} for the `dateSystem` and `sheets` fields
 * @category models
 */
export class XlsxOutline extends S.Opaque<XlsxOutline, { readonly brand: unique symbol }>()(
  S.Struct({
    dateSystem: XlsxDateSystem.pipe(S.annotateKey({ description: "The day the workbook's date serials count from" })),
    sheets: S.Array(XlsxSheetOutline.annotateKey({ description: "One sheet" })).pipe(
      S.annotateKey({ description: "The sheets, in the workbook's order" })
    )
  }).pipe($I.annotate("XlsxOutline", { description: "A workbook's date system and its sheets, counted" }))
) {}

export declare namespace XlsxOutline {
  /**
   * `XlsxOutline` on the wire.
   *
   * @see {@link XlsxOutline} for the schema that checks the `dateSystem` and `sheets` fields
   * @category models
   */
  export interface Encoded {
    readonly dateSystem: XlsxDateSystem.Encoded
    readonly sheets: ReadonlyArray<XlsxSheetOutline.Encoded>
  }
}
