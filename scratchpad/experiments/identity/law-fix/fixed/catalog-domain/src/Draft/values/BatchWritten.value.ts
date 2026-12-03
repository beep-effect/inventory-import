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
 * Whose plan an `ItemsWritten` names: a confirm's, or a story's own.
 *
 * @category models
 * @since 0.0.0
 */
export const BatchPlanKind = LiteralKit(["confirm", "story"]).pipe($I.annotate("BatchPlanKind", {
  description: "Whether the written items' plan is a confirm's, staged under its id, or a story's own"
}))
/**
 * The decoded value of `BatchPlanKind`.
 *
 * @category models
 * @since 0.0.0
 */
export type BatchPlanKind = typeof BatchPlanKind.Type
/** `BatchPlanKind` in memory. */
export declare namespace BatchPlanKind {
  export type Encoded = "confirm" | "story"
}

/**
 * A confirm's plan: its command id, the key the plan was staged under.
 *
 * @category models
 * @since 0.0.0
 */
export class ConfirmedPlan extends S.Opaque<ConfirmedPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("confirm"),
    id: ConfirmId.pipe(S.annotateKey({ description: "The confirm's command id: the key its plan was staged under" }))
  }).pipe($I.annotate("ConfirmedPlan", { description: "A confirm's plan, staged under its command id" }))
) {}
/** `ConfirmedPlan` in memory. */
export declare namespace ConfirmedPlan {
  export interface Encoded {
    readonly kind: "confirm"
    readonly id: string
  }
}

/**
 * A plan a story wrote under its own id: never staged, so nothing is counted from it.
 *
 * @category models
 * @since 0.0.0
 */
export class StoryPlan extends S.Opaque<StoryPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("story"),
    id: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The story's own id for the plan" }))
  }).pipe($I.annotate("StoryPlan", { description: "A plan a story wrote under its own id, never staged" }))
) {}
/** `StoryPlan` in memory. */
export declare namespace StoryPlan {
  export interface Encoded {
    readonly kind: "story"
    readonly id: string
  }
}

/**
 * Whose plan an `ItemsWritten` names, read with the union's own `match` and `guards`.
 *
 * @category models
 * @since 0.0.0
 */
export const BatchPlan = BatchPlanKind.mapMembers(() => Tuple.make(ConfirmedPlan, StoryPlan)).pipe(
  S.toTaggedUnion("kind")
)
/**
 * The decoded value of `BatchPlan`.
 *
 * @category models
 * @since 0.0.0
 */
export type BatchPlan = typeof BatchPlan.Type
/** `BatchPlan` in memory. */
export declare namespace BatchPlan {
  export type Encoded = ConfirmedPlan.Encoded | StoryPlan.Encoded
}

const isConfirmId = S.is(ConfirmId)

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
    plan: BatchPlan.pipe(S.annotateKey({ description: "Whose plan the written items were: a confirm's or a story's" })),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the last item was recorded written" })),
    done: ItemWriteTotals.annotateKey({
      description: "What the saga reports it did, as `ItemsWritten` carries it: created, replaced, skipped"
    })
  }).pipe($I.annotate("BatchWritten", { description: "A confirm's items written: its outcomes, values, counts and line" }))
) {
  /**
   * Whose plan an event's plan id is: a confirm's when it reads as a `ConfirmId`, the key a confirm's plan is staged
   * under, else a story's own.
   *
   * @example BatchWritten.planOf("story-plan") // StoryPlan { id: "story-plan" }
   */
  static readonly planOf = (id: string): BatchPlan =>
    isConfirmId(id) ? ConfirmedPlan.make({ id }) : StoryPlan.make({ id })
}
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
    readonly plan: BatchPlan.Encoded
    readonly at: DateTime.Utc
    readonly done: ItemWriteTotals.Encoded
  }
}
