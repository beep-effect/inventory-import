/**
 * What a store holds of an import's latest confirm, as `ImportResultStore` hands it: no confirm, a confirm whose items
 * are being written, or one written with every row's outcome. The one thing not to break: nothing is counted before
 * it is stored (Benjamin, 2026-11-29, "No counts until written"), so only the written case carries outcomes.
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
 * Which of the three a stored result is.
 *
 * @category models
 * @since 0.0.0
 */
export const StoredResultKind = LiteralKit(["notConfirmed", "writing", "written"]).pipe($I.annotate("StoredResultKind", {
  description: "No confirm of the import is stored, its items are being written, or they are written"
}))
/**
 * The decoded value of `StoredResultKind`.
 *
 * @category models
 * @since 0.0.0
 */
export type StoredResultKind = typeof StoredResultKind.Type
/** `StoredResultKind` in memory. */
export declare namespace StoredResultKind {
  export type Encoded = "notConfirmed" | "writing" | "written"
}

const importedBy = S.String.pipe(
  S.annotateKey({ description: 'Who confirmed, as the member record held it when it was stored, or "A former member"' })
)
const importedAt = S.DateTimeUtc.pipe(S.annotateKey({ description: "When the confirm was recorded" }))
const count = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))

/**
 * What the form-only rules changed in the rows a confirm wrote: each row once, each value once.
 *
 * @category models
 * @since 0.0.0
 */
export class FixedCounts extends S.Opaque<FixedCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: count("Rows written with at least one value a form-only rule changed"),
    cells: count("Values a form-only rule changed, in all")
  }).pipe($I.annotate("FixedCounts", {
    description: "The rows and the values the form-only rules changed in the rows a confirm wrote"
  }))
) {}
/** `FixedCounts` in memory. */
export declare namespace FixedCounts {
  export interface Encoded {
    readonly rows: number
    readonly cells: number
  }
}

/**
 * No confirm of the import is stored for the organization.
 *
 * @category models
 * @since 0.0.0
 */
export class NotConfirmedResult extends S.Opaque<NotConfirmedResult, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("notConfirmed") }).pipe($I.annotate("NotConfirmedResult", {
    description: "No confirm of the import is stored for the organization"
  }))
) {}
/** `NotConfirmedResult` in memory. */
export declare namespace NotConfirmedResult {
  export interface Encoded {
    readonly kind: "notConfirmed"
  }
}

/**
 * The latest confirm is stored and its items are being written: who and when, and no outcome yet.
 *
 * @category models
 * @since 0.0.0
 */
export class WritingResult extends S.Opaque<WritingResult, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("writing"), importedBy, importedAt }).pipe($I.annotate("WritingResult", {
    description: "The latest confirm is stored and its items are being written"
  }))
) {}
/** `WritingResult` in memory. */
export declare namespace WritingResult {
  export interface Encoded {
    readonly kind: "writing"
    readonly importedBy: string
    readonly importedAt: DateTime.Utc
  }
}

/**
 * The latest confirm's items are written: who and when, every row's outcome, and what the rules changed.
 *
 * @category models
 * @since 0.0.0
 */
export class WrittenResult extends S.Opaque<WrittenResult, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("written"),
    importedBy,
    importedAt,
    outcomes: S.Array(RowOutcome).pipe(S.annotateKey({ description: "Every row's outcome, by row then part" })),
    fixed: FixedCounts.pipe(S.annotateKey({ description: "What the form-only rules changed in the rows written" }))
  }).pipe($I.annotate("WrittenResult", {
    description: "The latest confirm's items are written, with every row's outcome"
  }))
) {}
/** `WrittenResult` in memory. */
export declare namespace WrittenResult {
  export interface Encoded {
    readonly kind: "written"
    readonly importedBy: string
    readonly importedAt: DateTime.Utc
    readonly outcomes: ReadonlyArray<RowOutcome.Encoded>
    readonly fixed: FixedCounts.Encoded
  }
}

/**
 * What a store holds of an import's latest confirm, read with the union's own `match` and `guards`.
 *
 * @category models
 * @since 0.0.0
 */
export const StoredResult = StoredResultKind.mapMembers(() =>
  Tuple.make(NotConfirmedResult, WritingResult, WrittenResult)
).pipe(S.toTaggedUnion("kind"))
/**
 * The decoded value of `StoredResult`.
 *
 * @category models
 * @since 0.0.0
 */
export type StoredResult = typeof StoredResult.Type
/** `StoredResult` in memory. */
export declare namespace StoredResult {
  export type Encoded = NotConfirmedResult.Encoded | WritingResult.Encoded | WrittenResult.Encoded
}
