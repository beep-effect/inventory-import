/**
 * Staging and reading the immutable work for a confirm.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import type { ConfirmPlanExpiryPage, ExpiringConfirmPlan } from "./values/ExpiringConfirmPlan.value.ts"
import type { StagedConfirmPlan } from "./values/StagedConfirmPlan.value.ts"

/** What the confirm planner and the batch need from a plan store. */
export interface ConfirmPlanStoreShape {
  /** Atomically keep and return the first plan for this organization and command id, including when attempts race. */
  readonly stage: (input: {
    readonly organizationId: string
    readonly plan: StagedConfirmPlan
  }) => Effect.Effect<StagedConfirmPlan>
  /** Read the organization's first plan for the command id from the confirm's event envelope. */
  readonly get: (key: {
    readonly organizationId: string
    readonly commandId: ConfirmId
  }) => Effect.Effect<O.Option<StagedConfirmPlan>>
  /** Read the next page of unchecked plans in tenant, staging time, and command order. */
  readonly expired: (input: ConfirmPlanExpiryPage) => Effect.Effect<ReadonlyArray<ExpiringConfirmPlan>>
  /** Keep a generation after the import confirms its accepted reference. Safe to replay. */
  readonly keepAccepted: (candidate: ExpiringConfirmPlan) => Effect.Effect<void>
  /** After authorization by the import, remove only the generation seen by the sweep. Safe to replay. */
  readonly removeExpired: (candidate: ExpiringConfirmPlan) => Effect.Effect<void>
}

/** The confirm plans available to be written once an import has accepted the command. */
export class ConfirmPlanStore extends Context.Service<ConfirmPlanStore, ConfirmPlanStoreShape>()(
  "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port/ConfirmPlanStore"
) {}
