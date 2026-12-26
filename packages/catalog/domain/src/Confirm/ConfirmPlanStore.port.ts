/**
 * Staging and reading the immutable work for a confirm.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { ConfirmPlanExpiryPage, ExpiringConfirmPlan } from "./values/ExpiringConfirmPlan.value.ts"
import type { StagedConfirmPlan } from "./values/StagedConfirmPlan.value.ts"

/**
 * What the confirm planner and the batch need from a plan store.
 *
 * @category services
 */
export interface ConfirmPlanStoreShape {
  /** Atomically keep and return the first plan for this organization and command id, including when attempts race. */
  readonly stage: (input: {
    readonly organizationId: string
    readonly plan: StagedConfirmPlan
  }) => Effect.Effect<StagedConfirmPlan, StorageUnavailable>
  /** Read the organization's first plan for the command id from the confirm's event envelope. */
  readonly get: (key: {
    readonly organizationId: string
    readonly commandId: ConfirmId
  }) => Effect.Effect<O.Option<StagedConfirmPlan>, StorageUnavailable>
  /**
   * Read the organization's imports, other than `except`, that may still be writing a plan: each has a recorded confirm
   * whose items are not counted yet, or a plan with no counts that the sweep has not kept. A plan is staged before its
   * confirm is sent, so an import is not missed before the model has recorded its confirm, and the confirm answers it
   * however long its writing takes. One whose confirm was refused, or that has just ended, can be among them, so the
   * caller asks each import whether it is still writing.
   */
  readonly unwritten: (asked: {
    readonly organizationId: string
    readonly except: ImportId
  }) => Effect.Effect<ReadonlyArray<ImportId>, StorageUnavailable>
  /**
   * The presses of one import staged for the model and ended neither way: not taken back and no failure said. The model
   * may have refused such a press, so this alone does not say a confirm stands. Nor does none say that none stands: a
   * press is no longer among these once its plan was kept for good.
   */
  readonly waiting: (asked: {
    readonly organizationId: OrganizationId
    readonly importId: ImportId
  }) => Effect.Effect<ReadonlyArray<ConfirmId>, StorageUnavailable>
  /** Read the next page of unchecked plans in tenant, staging time, and command order. */
  readonly expired: (
    input: ConfirmPlanExpiryPage
  ) => Effect.Effect<ReadonlyArray<ExpiringConfirmPlan>, StorageUnavailable>
  /** Keep a generation after the import confirms its accepted reference. Safe to replay. */
  readonly keepAccepted: (candidate: ExpiringConfirmPlan) => Effect.Effect<void, StorageUnavailable>
  /** After authorization by the import, remove only the generation seen by the sweep. Safe to replay. */
  readonly removeExpired: (candidate: ExpiringConfirmPlan) => Effect.Effect<void, StorageUnavailable>
}

/**
 * The confirm plans available to be written once an import has accepted the command.
 *
 * @category services
 */
export class ConfirmPlanStore extends Context.Service<ConfirmPlanStore, ConfirmPlanStoreShape>()(
  $I.id("ConfirmPlanStore")
) {}
