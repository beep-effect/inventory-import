/**
 * The total row count reported by the spreadsheet reader, while reading and when complete.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Nothing yet, an estimate, or a count
 *
 * @see {@link RowEstimateKind.Encoded} for the input alternatives including `"Unknown"` and `"About"`
 * @category models
 */
export const RowEstimateKind = LiteralKit(["Unknown", "About", "Counted"]).pipe(
  $I.annotate("RowEstimateKind", {
    description: "Nothing yet, an estimate, or a count"
  })
)
export type RowEstimateKind = typeof RowEstimateKind.Type
export declare namespace RowEstimateKind {
  /**
   * The word identifying the kind of total reported by the reader.
   *
   * @see {@link RowEstimateKind} for the schema that distinguishes the cases including `"Unknown"` and `"About"`
   * @category models
   */
  export type Encoded = "Unknown" | "About" | "Counted"
}

/**
 * Nobody can say yet: a workbook that is still being opened
 *
 * @see {@link RowsUnknown.Encoded} for the `kind` field
 * @category models
 */
export class RowsUnknown extends S.Opaque<RowsUnknown, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Unknown") }).pipe(
    $I.annotate("RowsUnknown", {
      description: "Nobody can say yet: a workbook that is still being opened"
    })
  )
) {}
export declare namespace RowsUnknown {
  /**
   * A reader report that carries no row count yet.
   *
   * @see {@link RowsUnknown} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Unknown"
  }
}

/**
 * An estimate: the screen says "about"
 *
 * @see {@link RowsAbout.Encoded} for the `kind` and `n` fields
 * @category models
 */
export class RowsAbout extends S.Opaque<RowsAbout, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("About"),
    n: S.Int.annotateKey({ description: "The estimate, worked out from how much of a CSV has been read" })
  }).pipe($I.annotate("RowsAbout", { description: 'An estimate: the screen says "about"' }))
) {}
export declare namespace RowsAbout {
  /**
   * The estimated row count sent with a partial read.
   *
   * @see {@link RowsAbout} for the schema that checks the `kind` and `n` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "About"
    readonly n: number
  }
}

/**
 * A count
 *
 * @see {@link RowsCounted.Encoded} for the `kind` and `n` fields
 * @category models
 */
export class RowsCounted extends S.Opaque<RowsCounted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Counted"),
    n: S.Int.annotateKey({ description: "The count: a workbook once it is open, a CSV once all of it is read" })
  }).pipe($I.annotate("RowsCounted", { description: "A count" }))
) {}
export declare namespace RowsCounted {
  /**
   * The exact number of rows reported by the reader.
   *
   * @see {@link RowsCounted} for the schema that checks the `kind` and `n` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Counted"
    readonly n: number
  }
}

/**
 * How many rows a file has, as far as it is known
 *
 * @see {@link RowEstimate.Encoded} for the input alternatives including `RowsUnknown.Encoded` and `RowsAbout.Encoded`
 * @category models
 */
export const RowEstimate = RowEstimateKind.mapMembers(() => Tuple.make(RowsUnknown, RowsAbout, RowsCounted)).pipe(
  $I.annotate("RowEstimate", { description: "How many rows a file has, as far as it is known" }),
  S.toTaggedUnion("kind")
)
export type RowEstimate = typeof RowEstimate.Type
export declare namespace RowEstimate {
  /**
   * The total as the reader reports it, including whether the count is approximate.
   *
   * @see {@link RowEstimate} for the schema that distinguishes the cases including `RowsUnknown.Encoded` and `RowsAbout.Encoded`
   * @category models
   */
  export type Encoded = RowsUnknown.Encoded | RowsAbout.Encoded | RowsCounted.Encoded
}

/**
 * The estimate a reader's progress says: no total is Unknown, an exact one is Counted, any other is About. The
 * reader reports null on the wire while the total is unknown; `ReaderProgress` decodes it to an Option for this fold.
 *
 * **Example** (Recognizing an estimated total)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { rowsOf } from "@inventory/catalog-web/Upload/values/RowEstimate.value"
 *
 * rowsOf({ rowsAbout: O.some(49600), exact: false }).kind
 * // => "About"
 * ```
 *
 * @category converting
 */
export const rowsOf = (progress: { readonly rowsAbout: O.Option<number>; readonly exact: boolean }): RowEstimate =>
  O.match(progress.rowsAbout, {
    onNone: () => RowEstimate.cases.Unknown.make({}),
    onSome: (n) => (progress.exact ? RowEstimate.cases.Counted.make({ n }) : RowEstimate.cases.About.make({ n }))
  })
