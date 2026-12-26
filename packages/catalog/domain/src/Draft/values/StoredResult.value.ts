/**
 * What a store holds of an import's latest confirm, as `ImportResultStore` hands it: no confirm, a confirm whose items
 * are being written, or one written with every row's outcome. The one thing not to break: nothing is counted before it
 * is stored, so only the written case carries outcomes.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"

import { $I } from "../../internal/identity.ts"

/**
 * No confirm of the import is stored, its items are being written, or they are written
 *
 * **Details**
 *
 * Which of the three a stored result is.
 *
 * @see {@link StoredResultKind.Encoded} for the input alternatives including `"NotConfirmed"` and `"Writing"`
 * @category models
 */
export const StoredResultKind = LiteralKit(["NotConfirmed", "Writing", "Written"]).pipe(
  $I.annotate("StoredResultKind", {
    description: "No confirm of the import is stored, its items are being written, or they are written"
  })
)
export type StoredResultKind = typeof StoredResultKind.Type
export declare namespace StoredResultKind {
  /**
   * The `StoredResultKind` shape as it is encoded.
   *
   * @see {@link StoredResultKind} for the schema that distinguishes the cases including `"NotConfirmed"` and `"Writing"`
   * @category models
   */
  export type Encoded = "NotConfirmed" | "Writing" | "Written"
}

const confirm = S.String.pipe(
  S.annotateKey({ description: "The confirm's id: the command id of the press that made it" })
)
const importedBy = S.String.pipe(
  S.annotateKey({ description: 'Who confirmed, as the member record held it when it was stored, or "A former member"' })
)
const importedAt = S.DateTimeUtc.pipe(S.annotateKey({ description: "When the confirm was recorded" }))
const count = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))

/**
 * The rows and the values the form-only rules changed in the rows a confirm wrote
 *
 * **Details**
 *
 * What the form-only rules changed in the rows a confirm wrote: each row once, each value once.
 *
 * @see {@link FixedCounts.Encoded} for the `rows` and `cells` fields
 * @category models
 */
export class FixedCounts extends S.Opaque<FixedCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: count("Rows written with at least one value a form-only rule changed"),
    cells: count("Values a form-only rule changed, in all")
  }).pipe(
    $I.annotate("FixedCounts", {
      description: "The rows and the values the form-only rules changed in the rows a confirm wrote"
    })
  )
) {}
export declare namespace FixedCounts {
  /**
   * The `FixedCounts` shape as it is encoded.
   *
   * @see {@link FixedCounts} for the schema that checks the `rows` and `cells` fields
   * @category models
   */
  export interface Encoded {
    readonly rows: number
    readonly cells: number
  }
}

/**
 * No confirm of the import is stored for the organization
 *
 * @see {@link NotConfirmedResult.Encoded} for the `kind` field
 * @category models
 */
export class NotConfirmedResult extends S.Opaque<NotConfirmedResult, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NotConfirmed") }).pipe(
    $I.annotate("NotConfirmedResult", {
      description: "No confirm of the import is stored for the organization"
    })
  )
) {}
export declare namespace NotConfirmedResult {
  /**
   * The `NotConfirmedResult` shape as it is encoded.
   *
   * @see {@link NotConfirmedResult} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "NotConfirmed"
  }
}

/**
 * The latest confirm is stored and its items are being written
 *
 * **Details**
 *
 * The latest confirm is stored and its items are being written: which confirm, who and when, and no outcome yet.
 *
 * @see {@link WritingResult.Encoded} for fields such as `kind` and `confirm`
 * @category models
 */
export class WritingResult extends S.Opaque<WritingResult, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Writing"), confirm, importedBy, importedAt }).pipe(
    $I.annotate("WritingResult", {
      description: "The latest confirm is stored and its items are being written"
    })
  )
) {}
export declare namespace WritingResult {
  /**
   * The `WritingResult` shape as it is encoded.
   *
   * @see {@link WritingResult} for the schema that checks fields such as `kind` and `confirm`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Writing"
    readonly confirm: string
    readonly importedBy: string
    readonly importedAt: DateTime.Utc
  }
}

/**
 * The latest confirm's items are written, with every row's outcome
 *
 * **Details**
 *
 * The latest confirm's items are written: which confirm, who and when, every row's outcome, and what the rules changed.
 *
 * @see {@link WrittenResult.Encoded} for fields such as `kind` and `confirm`
 * @category models
 */
export class WrittenResult extends S.Opaque<WrittenResult, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Written"),
    confirm,
    importedBy,
    importedAt,
    outcomes: S.Array(RowOutcome).pipe(S.annotateKey({ description: "Every row's outcome, by row then part" })),
    fixed: FixedCounts.pipe(S.annotateKey({ description: "What the form-only rules changed in the rows written" }))
  }).pipe(
    $I.annotate("WrittenResult", {
      description: "The latest confirm's items are written, with every row's outcome"
    })
  )
) {}
export declare namespace WrittenResult {
  /**
   * The `WrittenResult` shape as it is encoded.
   *
   * @see {@link WrittenResult} for the schema that checks fields such as `kind` and `confirm`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Written"
    readonly confirm: string
    readonly importedBy: string
    readonly importedAt: DateTime.Utc
    readonly outcomes: ReadonlyArray<RowOutcome.Encoded>
    readonly fixed: FixedCounts.Encoded
  }
}

/**
 * What a store holds of an import's latest confirm, read with the union's own `match` and `guards`.
 *
 * @see {@link StoredResult.Encoded} for the input alternatives including `NotConfirmedResult.Encoded` and `WritingResult.Encoded`
 * @category models
 */
export const StoredResult = StoredResultKind.mapMembers(() =>
  Tuple.make(NotConfirmedResult, WritingResult, WrittenResult)
).pipe(
  $I.annotate("StoredResult", {
    description: "What a store holds of an import's latest confirm, read with the union's own `match` and `guards`."
  }),
  S.toTaggedUnion("kind")
)
export type StoredResult = typeof StoredResult.Type
export declare namespace StoredResult {
  /**
   * The `StoredResult` shape as it is encoded.
   *
   * @see {@link StoredResult} for the schema that distinguishes the cases including `NotConfirmedResult.Encoded` and `WritingResult.Encoded`
   * @category models
   */
  export type Encoded = NotConfirmedResult.Encoded | WritingResult.Encoded | WrittenResult.Encoded
}
