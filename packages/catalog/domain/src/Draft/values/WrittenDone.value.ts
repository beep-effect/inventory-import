/**
 * What the saga that writes a confirm's items reports it did, as `ItemsWritten` will carry it (catalog-18): the items it
 * created and replaced, and each row it skipped with why. The one thing not to break: a skipped row is never counted
 * created or updated.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RowId } from "@inventory/catalog-contract/values/RowId.id"

const tally = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * Why the saga that writes a confirm's items skipped a row: `changedSince` when the stored item changed after the
 * confirm and its replace was refused (the other person's edit stays), `alreadyThere` when someone stored its SKU in
 * between and its create recorded nothing.
 *
 * @category models
 * @since 0.0.0
 */
export const SkippedWhy = LiteralKit(["changedSince", "alreadyThere"]).annotate({
  description:
    "Why a row of a confirm was not written: its item changed after the confirm, or its SKU was already there"
})
/**
 * The decoded value of `SkippedWhy`.
 *
 * @category models
 * @since 0.0.0
 */
export type SkippedWhy = typeof SkippedWhy.Type
/**
 * The encoded side of `SkippedWhy`: the same text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace SkippedWhy {
  export type Encoded = "changedSince" | "alreadyThere"
}

/**
 * One row of a confirm that its items' saga did not write, and why.
 *
 * @category models
 * @since 0.0.0
 */
export class SkippedRow extends S.Opaque<SkippedRow, { readonly brand: unique symbol }>()(
  S.Struct({
    row: RowId.pipe(S.annotateKey({ description: "The row of the file, and its part when it holds several items" })),
    why: SkippedWhy.pipe(S.annotateKey({ description: "Why it was not written" }))
  }).annotate({ description: "A row of a confirm its items' saga did not write, and why" })
) {}
/**
 * The encoded side of `SkippedRow`.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace SkippedRow {
  export interface Encoded {
    readonly row: string
    readonly why: SkippedWhy.Encoded
  }
}

/**
 * What the saga that writes a confirm's items reports it did, as `ItemsWritten` will carry it (catalog-18): the items
 * it created, the stored items it replaced, and each row it skipped with why.
 *
 * @category models
 * @since 0.0.0
 */
export class WrittenDone extends S.Opaque<WrittenDone, { readonly brand: unique symbol }>()(
  S.Struct({
    created: tally.pipe(S.annotateKey({ description: "The items the confirm created" })),
    updated: tally.pipe(S.annotateKey({ description: "The stored items the confirm replaced" })),
    skipped: S.Array(SkippedRow).pipe(S.annotateKey({ description: "Each row of the plan not written, and why" }))
  }).annotate({ description: "What the confirm's items' saga did: created, replaced, and each row skipped" })
) {}
/**
 * The encoded side of `WrittenDone`.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace WrittenDone {
  export interface Encoded {
    readonly created: number
    readonly updated: number
    readonly skipped: ReadonlyArray<SkippedRow.Encoded>
  }
}
