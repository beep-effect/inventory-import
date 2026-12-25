/**
 * The confirms the catalog's model took that today's tables do not hold. A confirm is written twice, by the model and
 * then by the request that pressed it, so a request that ends in between (a reload, a closed tab) leaves the second
 * write undone; these reads find it. A press whose failure is said in Activity is never one of them.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { CutOffConfirm } from "./values/CutOffConfirm.value.ts"

/**
 * What `CutOffConfirms` reads.
 *
 * @category services
 */
export interface CutOffConfirmsShape {
  /**
   * The presses of one import staged for the model and settled neither way in today's tables: no confirm stored and no
   * failure said. The model may have refused such a press, so this alone does not say a confirm stands. Nor does none
   * say that none stands: a press is no longer among these once its plan was kept for good.
   */
  readonly waiting: (asked: {
    readonly organizationId: OrganizationId
    readonly importId: ImportId
  }) => Effect.Effect<ReadonlyArray<ConfirmId>, StorageUnavailable>
  /** The import's cut-off confirm, once the model has written its own record of it. */
  readonly ofImport: (asked: {
    readonly organizationId: OrganizationId
    readonly importId: ImportId
  }) => Effect.Effect<O.Option<CutOffConfirm>, StorageUnavailable>
  /** How many cut-off confirms of every organization were recorded at or before `at`. */
  readonly countBefore: (at: DateTime.Utc) => Effect.Effect<number, StorageUnavailable>
  /** Those confirms, the longest waiting first: at most `take` of them, after the first `skip`. */
  readonly before: (asked: {
    readonly at: DateTime.Utc
    readonly skip: number
    readonly take: number
  }) => Effect.Effect<ReadonlyArray<CutOffConfirm>, StorageUnavailable>
}

/**
 * The confirms the catalog's model took that today's tables do not hold.
 *
 * @category services
 */
export class CutOffConfirms extends Context.Service<CutOffConfirms, CutOffConfirmsShape>()($I.id("CutOffConfirms")) {}
