/**
 * `ItemsWritten` as `ImportBatchStore` writes it: the confirm's outcomes, changed values, counts and line, from what the
 * saga reports it did. The one thing not to break: it carries the place of its event, so a write handed twice is
 * written once (decision 18).
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import { ItemWriteTotals } from "../../Import/values/ItemWriteTotals.value.ts"
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { InputPlace } from "./InputPlace.value.ts"

/**
 * Whether the written items' plan is a confirm's, staged under its id, or a story's own
 *
 * **Details**
 *
 * Whose plan an `ItemsWritten` names: a confirm's, or a story's own.
 *
 * @see {@link BatchPlanKind.Encoded} for the input alternatives `"Confirm"` and `"Story"`
 * @category models
 */
export const BatchPlanKind = LiteralKit(["Confirm", "Story"]).pipe(
  $I.annotate("BatchPlanKind", {
    description: "Whether the written items' plan is a confirm's, staged under its id, or a story's own"
  })
)
export type BatchPlanKind = typeof BatchPlanKind.Type
export declare namespace BatchPlanKind {
  /**
   * The `BatchPlanKind` shape as it is encoded.
   *
   * @see {@link BatchPlanKind} for the schema that distinguishes the cases `"Confirm"` and `"Story"`
   * @category models
   */
  export type Encoded = "Confirm" | "Story"
}

/**
 * A confirm's plan, staged under its command id
 *
 * **Details**
 *
 * A confirm's plan: its command id, the key the plan was staged under.
 *
 * @see {@link ConfirmedPlan.Encoded} for the `kind` and `id` fields
 * @category models
 */
export class ConfirmedPlan extends S.Opaque<ConfirmedPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Confirm"),
    id: ConfirmId.pipe(S.annotateKey({ description: "The confirm's command id: the key its plan was staged under" }))
  }).pipe($I.annotate("ConfirmedPlan", { description: "A confirm's plan, staged under its command id" }))
) {}
export declare namespace ConfirmedPlan {
  /**
   * The `ConfirmedPlan` shape as it is encoded.
   *
   * @see {@link ConfirmedPlan} for the schema that checks the `kind` and `id` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Confirm"
    readonly id: string
  }
}

/**
 * A plan a story wrote under its own id, never staged
 *
 * **Details**
 *
 * A plan a story wrote under its own id: never staged, so nothing is counted from it.
 *
 * @see {@link StoryPlan.Encoded} for the `kind` and `id` fields
 * @category models
 */
export class StoryPlan extends S.Opaque<StoryPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Story"),
    id: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The story's own id for the plan" }))
  }).pipe($I.annotate("StoryPlan", { description: "A plan a story wrote under its own id, never staged" }))
) {}
export declare namespace StoryPlan {
  /**
   * The `StoryPlan` shape as it is encoded.
   *
   * @see {@link StoryPlan} for the schema that checks the `kind` and `id` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Story"
    readonly id: string
  }
}

/**
 * Whose plan an `ItemsWritten` names, read with the union's own `match` and `guards`.
 *
 * @see {@link BatchPlan.Encoded} for the input alternatives `ConfirmedPlan.Encoded` and `StoryPlan.Encoded`
 * @category models
 */
export const BatchPlan = BatchPlanKind.mapMembers(() => Tuple.make(ConfirmedPlan, StoryPlan)).pipe(
  $I.annotate("BatchPlan", {
    description: "Whose plan an `ItemsWritten` names, read with the union's own `match` and `guards`."
  }),
  S.toTaggedUnion("kind")
)
export type BatchPlan = typeof BatchPlan.Type
export declare namespace BatchPlan {
  /**
   * The `BatchPlan` shape as it is encoded.
   *
   * @see {@link BatchPlan} for the schema that distinguishes the cases `ConfirmedPlan.Encoded` and `StoryPlan.Encoded`
   * @category models
   */
  export type Encoded = ConfirmedPlan.Encoded | StoryPlan.Encoded
}

/**
 * A confirm's items written: its outcomes, values, counts and line
 *
 * **Details**
 *
 * `ItemsWritten` as the store writes it: every row's outcome, the changed values, the counts and the line, each from
 * what the saga reports it did (`done`).
 *
 * @see {@link BatchWritten.Encoded} for fields such as `place` and `importId`
 * @category models
 */
export class BatchWritten extends S.Opaque<BatchWritten, { readonly brand: unique symbol }>()(
  S.Struct({
    place: InputPlace,
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose items were written" })),
    plan: BatchPlan.pipe(S.annotateKey({ description: "Whose plan the written items were: a confirm's or a story's" })),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the last item was recorded written" })),
    done: ItemWriteTotals.annotateKey({
      description: "What the saga reports it did, as `ItemsWritten` carries it: created, replaced, skipped"
    })
  }).pipe(
    $I.annotate("BatchWritten", { description: "A confirm's items written: its outcomes, values, counts and line" })
  )
) {
  /**
   * Whose plan an event's plan id is: a confirm's when it reads as a `ConfirmId`, the key a confirm's plan is staged
   * under, else a story's own.
   *
   * **Example** (Read a story plan id without treating it as a confirm)
   *
   * ```ts
   * import { BatchWritten } from "@inventory/catalog-domain/Draft/values/BatchWritten.value"
   *
   * const plan = BatchWritten.planOf("story-plan")
   * plan.kind // => "Story"
   * plan.id // => "story-plan"
   * ```
   */
  static readonly planOf = (id: string): BatchPlan =>
    ConfirmId.is(id) ? ConfirmedPlan.make({ id }) : StoryPlan.make({ id })
}
export declare namespace BatchWritten {
  /**
   * The `BatchWritten` shape as it is encoded.
   *
   * @see {@link BatchWritten} for the schema that checks fields such as `place` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly place: InputPlace.Encoded
    readonly importId: string
    readonly plan: BatchPlan.Encoded
    readonly at: DateTime.Utc
    readonly done: ItemWriteTotals.Encoded
  }
}
