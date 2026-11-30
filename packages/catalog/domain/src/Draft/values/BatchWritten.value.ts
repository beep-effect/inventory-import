/**
 * `ItemsWritten` as `ImportBatchStore` writes it: the confirm's outcomes, changed values, counts and line, from what the
 * saga reports it did. The one thing not to break: it carries the place of its event, so a write handed twice is
 * written once (decision 18).
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

import { ItemWriteTotals } from "../../Import/values/ItemWriteTotals.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { InputPlace } from "./InputPlace.value.ts"

const plan = S.String.check(S.isMinLength(1)).pipe(
  S.annotateKey({ description: "The confirm's command id: the key its plan was staged under" })
)

/**
 * `ItemsWritten` as the store writes it: every row's outcome, the changed values, the counts and the line, each from
 * what the saga reports it did (`done`).
 *
 * @category models
 * @since 0.0.0
 */
export class BatchWritten extends S.Opaque<BatchWritten, { readonly brand: unique symbol }>()(
  S.Struct({
    place: InputPlace,
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose items were written" })),
    plan,
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the last item was recorded written" })),
    done: ItemWriteTotals.annotateKey({
      description: "What the saga reports it did, as `ItemsWritten` carries it: created, replaced, skipped"
    })
  }).annotate({ description: "A confirm's items written: its outcomes, values, counts and line" })
) {}
/**
 * The encoded side of `BatchWritten`.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace BatchWritten {
  export interface Encoded {
    readonly place: InputPlace.Encoded
    readonly importId: string
    readonly plan: string
    readonly at: DateTime.Utc
    readonly done: ItemWriteTotals.Encoded
  }
}
