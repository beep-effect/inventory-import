/**
 * One confirm of an import as `ImportBatches` stores it: who confirmed and when, what it did once its items were
 * written, and the take-back that reversed it. The one thing not to break: a count is there only once what it counts is
 * stored, so a batch whose items are still being written holds no count at all, and the same holds for its take-back.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"

/**
 * What a confirm did, counted from what is stored
 *
 * **Details**
 *
 * What a confirm did, counted from what is stored once its items are written.
 *
 * @see {@link BatchCounts.Encoded} for fields such as `created` and `updated`
 * @category models
 */
export class BatchCounts extends S.Opaque<BatchCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    created: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The items this confirm created, as stored" })
    ),
    updated: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The import's rows whose stored item was replaced" })
    ),
    already: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The import's rows found already there" })
    ),
    notImported: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The import's rows not imported" })
    )
  }).pipe($I.annotate("BatchCounts", { description: "What a confirm did, counted from what is stored" }))
) {}
export declare namespace BatchCounts {
  /**
   * The `BatchCounts` shape as it is encoded.
   *
   * @see {@link BatchCounts} for the schema that checks fields such as `created` and `updated`
   * @category models
   */
  export interface Encoded {
    readonly created: number
    readonly updated: number
    readonly already: number
    readonly notImported: number
  }
}

/**
 * What a take-back did, counted from what is stored
 *
 * **Details**
 *
 * What a take-back did, counted once its items' process has stored it.
 *
 * @see {@link TakeBackCounts.Encoded} for fields such as `removed` and `restored`
 * @category models
 */
export class TakeBackCounts extends S.Opaque<TakeBackCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    removed: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The items the confirm created that the take-back removed" })
    ),
    restored: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The stored items the confirm replaced that the take-back put back" })
    ),
    kept: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The items kept because someone changed them since" })
    )
  }).pipe(
    $I.annotate("ImportBatchTakeBackCounts", { description: "What a take-back did, counted from what is stored" })
  )
) {}
export declare namespace TakeBackCounts {
  /**
   * The `TakeBackCounts` shape as it is encoded.
   *
   * @see {@link TakeBackCounts} for the schema that checks fields such as `removed` and `restored`
   * @category models
   */
  export interface Encoded {
    readonly removed: number
    readonly restored: number
    readonly kept: number
  }
}

/**
 * The take-back that reversed a confirm
 *
 * **Details**
 *
 * The take-back that reversed a confirm: who and when, and its counts once they are stored.
 *
 * One take-back may reverse several confirms, and each of their batches holds the same take-back: `counts` are what the
 * take-back's walk did across all of them, so a reader counts a take-back once, not once a batch.
 *
 * @see {@link BatchTakeBack.Encoded} for fields such as `id` and `change`
 * @category models
 */
export class BatchTakeBack extends S.Opaque<BatchTakeBack, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({ description: "The take-back's command id: one take-back may reverse several confirms" })
    ),
    change: Change.pipe(S.annotateKey({ description: "The change of the import the take-back was recorded at" })),
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who took the import back" })),
    byName: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({
        description: 'Their name, as the member record held it when the line was written, or "A former member"'
      })
    ),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the take-back was recorded" })),
    operator: DisplayName.pipe(
      absentAsNone({ description: "The operator signed in as the member who took the import back" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    counts: S.Option(TakeBackCounts).pipe(
      S.annotateKey({ description: "What its walk did across every confirm it reversed; none until the walk is done" })
    )
  }).pipe($I.annotate("BatchTakeBack", { description: "The take-back that reversed a confirm" }))
) {}
export declare namespace BatchTakeBack {
  /**
   * The `BatchTakeBack` shape as it is encoded.
   *
   * @see {@link BatchTakeBack} for the schema that checks fields such as `id` and `change`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly change: Change.Encoded
    readonly by: string
    readonly byName: string
    readonly at: DateTime.Utc
    readonly operator?: DisplayName.Encoded
    readonly counts: O.Option<TakeBackCounts.Encoded>
  }
}

/**
 * One confirm of an import: who, when, what it did, and its take-back
 *
 * **Details**
 *
 * One confirm of an import, as stored: today's `importBatch` row.
 *
 * @see {@link ImportBatch.Encoded} for fields such as `id` and `importId`
 * @category models
 */
export class ImportBatch extends S.Opaque<ImportBatch, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({ description: "The confirm's command id: the key its plan was staged under" })
    ),
    importId: ImportKey.pipe(S.annotateKey({ description: "The import confirmed" })),
    organizationId: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({ description: "The organization of the import" })
    ),
    confirmedBy: S.String.pipe(S.annotateKey({ description: "The id of the member who confirmed" })),
    confirmedByName: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({
        description: 'Their name, as the member record held it when the batch was written, or "A former member"'
      })
    ),
    confirmedAt: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the confirm was recorded" })),
    confirmedOperator: DisplayName.pipe(
      absentAsNone({ description: "The operator signed in as the member who confirmed" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    counts: S.Option(BatchCounts).pipe(
      S.annotateKey({ description: "What the confirm did; none while its items are being written" })
    ),
    takeBack: S.Option(BatchTakeBack).pipe(
      S.annotateKey({ description: "The take-back that reversed it; none while it is in force" })
    )
  }).pipe(
    $I.annotate("ImportBatch", { description: "One confirm of an import: who, when, what it did, and its take-back" })
  )
) {}
export declare namespace ImportBatch {
  /**
   * The `ImportBatch` shape as it is encoded.
   *
   * @see {@link ImportBatch} for the schema that checks fields such as `id` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly importId: string
    readonly organizationId: string
    readonly confirmedBy: string
    readonly confirmedByName: string
    readonly confirmedAt: DateTime.Utc
    readonly confirmedOperator?: DisplayName.Encoded
    readonly counts: O.Option<BatchCounts.Encoded>
    readonly takeBack: O.Option<BatchTakeBack.Encoded>
  }
}
