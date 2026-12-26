/**
 * One event of an import's history as the model's rows hold it: a confirm, or the take-back of one or more. The one
 * thing not to break: a number or a time that is not stored yet is none, never zero and never another event's time.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { BatchCounts, TakeBackCounts } from "./ImportBatch.value.ts"

/**
 * A confirm of an import, or a take-back, with what is stored of it so far
 *
 * **Details**
 *
 * `Confirmed` has its counts and the time its items were written once `ImportBatches` stored them. `TakenBack` is one
 * event for every confirm the take-back reversed, and has the walk's totals and the time the walk finished once that
 * is stored.
 *
 * **Gotchas**
 *
 * The two times are the Activity lines' own. A line stored before lines named their press gives no time, so counts
 * without a time are an older import's, not a mistake.
 *
 * @see {@link StoredEvent.Encoded} for the cases `Confirmed.Encoded` and `TakenBack.Encoded`
 * @category models
 */
export const StoredEvent = S.TaggedUnion({
  Confirmed: {
    confirm: S.String.pipe(
      S.annotateKey({ description: "The confirm's id: the command id of the press that made it" })
    ),
    by: S.String.pipe(
      S.annotateKey({
        description: 'Who confirmed, as the member record held it when it was stored, or "A former member"'
      })
    ),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the confirm was recorded" })),
    counts: S.Option(BatchCounts).pipe(
      S.annotateKey({ description: "What the confirm did; none while its items are being written" })
    ),
    writtenAt: S.Option(S.DateTimeUtc).pipe(
      S.annotateKey({ description: "When its items were written, from its Activity line; none where no line says it" })
    )
  },
  TakenBack: {
    takeBack: S.String.pipe(S.annotateKey({ description: "The take-back's command id" })),
    confirm: S.String.pipe(
      S.annotateKey({ description: "The first confirm it reversed; one take-back of several confirms is one event" })
    ),
    by: S.String.pipe(
      S.annotateKey({
        description: 'Who took it back, as the member record held it when it was stored, or "A former member"'
      })
    ),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the take-back was recorded" })),
    counts: S.Option(TakeBackCounts).pipe(
      S.annotateKey({ description: "What its walk did across every confirm it reversed; none until the walk is done" })
    ),
    finishedAt: S.Option(S.DateTimeUtc).pipe(
      S.annotateKey({ description: "When its walk finished, from its Activity line; none where no line says it" })
    )
  }
}).pipe(
  $I.annotate("StoredEvent", {
    description: "A confirm of an import, or a take-back, with what is stored of it so far"
  })
)
export type StoredEvent = typeof StoredEvent.Type
export declare namespace StoredEvent {
  /**
   * A confirm, with what is stored of it.
   *
   * @category models
   */
  export type Confirmed = Extract<StoredEvent, { readonly _tag: "Confirmed" }>
  /**
   * A take-back of one or more confirms, with what is stored of it.
   *
   * @category models
   */
  export type TakenBack = Extract<StoredEvent, { readonly _tag: "TakenBack" }>
  /**
   * The encoded form accepted by the `StoredEvent` schema.
   *
   * @see {@link StoredEvent} for the schema that distinguishes the cases `Confirmed.Encoded` and `TakenBack.Encoded`
   * @category models
   */
  export type Encoded = Confirmed.Encoded | TakenBack.Encoded
  /**
   * The stored state of a confirm. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace Confirmed {
    /**
     * The `Confirmed` case of `StoredEvent` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Confirmed"
      readonly confirm: string
      readonly by: string
      readonly at: DateTime.Utc
      readonly counts: O.Option<BatchCounts.Encoded>
      readonly writtenAt: O.Option<DateTime.Utc>
    }
  }
  /**
   * The stored state of a take-back. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace TakenBack {
    /**
     * The `TakenBack` case of `StoredEvent` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TakenBack"
      readonly takeBack: string
      readonly confirm: string
      readonly by: string
      readonly at: DateTime.Utc
      readonly counts: O.Option<TakeBackCounts.Encoded>
      readonly finishedAt: O.Option<DateTime.Utc>
    }
  }
}
