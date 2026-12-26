/**
 * The presses of a confirm staged for the catalog's model that have not ended. The model takes a press before the
 * tables the screens read show it, so a request that ends in between (a reload, a closed tab) is found again here. A
 * press whose failure is said in Activity is never one of them.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * What `CutOffConfirms` reads.
 *
 * @category services
 */
export interface CutOffConfirmsShape {
  /**
   * The presses of one import staged for the model and ended neither way: not taken back and no failure said. The model
   * may have refused such a press, so this alone does not say a confirm stands. Nor does none say that none stands: a
   * press is no longer among these once its plan was kept for good.
   */
  readonly waiting: (asked: {
    readonly organizationId: OrganizationId
    readonly importId: ImportId
  }) => Effect.Effect<ReadonlyArray<ConfirmId>, StorageUnavailable>
}

/**
 * The presses of a confirm staged for the catalog's model that have not ended.
 *
 * @category services
 */
export class CutOffConfirms extends Context.Service<CutOffConfirms, CutOffConfirmsShape>()($I.id("CutOffConfirms")) {}
