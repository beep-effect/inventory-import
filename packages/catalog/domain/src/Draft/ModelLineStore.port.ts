/**
 * Where Activity's confirm and take-back lines are read from the catalog: the lines `ImportBatches` keeps, and the
 * `activity` lines they stand in for. The app reads it for the audit trail. The one thing not to break: every read is
 * of one organization, as the lines are kept, so a store never hands one organization's lines to another.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { ImportLines } from "@inventory/kernel/ImportLine"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * What `ModelLineStore` does.
 *
 * @category services
 */
export interface ModelLineStoreShape {
  /**
   * The organization's newest `most` lines `ImportBatches` keeps, newest first, and every `activity` line of the
   * organization that one of its lines stands in for.
   */
  readonly recent: (asked: {
    readonly organizationId: OrganizationId
    readonly most: number
  }) => Effect.Effect<ImportLines, StorageUnavailable>
  /**
   * How many lines Activity holds beyond the trail's own: every line `recent` may show, less the trail's lines they
   * stand in for. Below zero where a trail line stands aside for one that is left out.
   */
  readonly added: (organizationId: OrganizationId) => Effect.Effect<number, StorageUnavailable>
}

/**
 * Where the lines `ImportBatches` keeps are read for Activity
 *
 * **When to use**
 *
 * Read it where Activity is put together: the app gives it to the audit trail's read.
 *
 * @category services
 */
export class ModelLineStore extends Context.Service<ModelLineStore, ModelLineStoreShape>()($I.id("ModelLineStore")) {}
