/**
 * A model receipt kept under the reactivity keys its command named until it expires or is acknowledged.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { Commit } from "./Receipt.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A committed write kept for the reads that may need to wait for it
 *
 * **Details**
 *
 * A receipt queued for the page's member.
 *
 * @see {@link Owed.Encoded} for fields such as `id` and `keys`
 * @see {@link Commit} for the receipt queued for the member
 * @category models
 */
export class Owed extends S.Opaque<Owed, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Finite.annotateKey({ description: "The queue entry's identity" }),
    keys: S.Union([S.Array(S.Unknown), S.Record(S.String, S.Array(S.Unknown))]).annotateKey({
      description: "The reactivity keys whose reads can wait for this receipt"
    }),
    receipt: Commit,
    at: S.DateTimeUtc.annotateKey({ description: "When the command answered" })
  }).pipe($I.annotate("Owed", { description: "A committed write kept for the reads that may need to wait for it" }))
) {}

export declare namespace Owed {
  /**
   * The encoded form accepted by the `Owed` schema.
   *
   * @see {@link Owed} for the schema that checks fields such as `id` and `keys`
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly keys: ReadonlyArray<unknown> | R.ReadonlyRecord<string, ReadonlyArray<unknown>>
    readonly receipt: Commit.Encoded
    readonly at: DateTime.Utc
  }
}
