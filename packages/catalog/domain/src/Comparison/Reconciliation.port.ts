/**
 * The check that lets a copy be called complete.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { UnreadableItem } from "./UnreadableItem.rejection.ts"
import type { Reconciled } from "./values/Reconciled.value.ts"

/**
 * What the check does.
 *
 * @category services
 */
export interface ReconciliationShape {
  /**
   * Compares the organization's copy with the inventory at one position. It matches only when the source, the position,
   * the count and the digest all agree. It reads and never repairs.
   */
  readonly compare: (organizationId: OrganizationId) => Effect.Effect<Reconciled, StorageUnavailable | UnreadableItem>
}

/**
 * Whether the copy holds what the inventory holds.
 *
 * @category services
 */
export class Reconciliation extends Context.Service<Reconciliation, ReconciliationShape>()($I.id("Reconciliation")) {}
