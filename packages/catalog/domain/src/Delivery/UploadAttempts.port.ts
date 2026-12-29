/**
 * The bindings of upload keys to uploads. The adapter that stores them is in `catalog-host`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { UploadAttempt } from "./values/UploadAttempt.value.ts"

/**
 * What the store of attempts does.
 *
 * @category services
 */
export interface UploadAttemptsShape {
  /**
   * Binds the key to the attempt's upload, or answers the binding the key already has, in one step. The caller begins
   * the upload under the id that is answered, whether its own or an earlier one's. A key bound with another digest is
   * refused.
   */
  readonly bind: (attempt: UploadAttempt) => Effect.Effect<UploadAttempt, UploadKeyReused | StorageUnavailable>
  /** Removes every binding of an organization that is leaving. */
  readonly forget: (organizationId: OrganizationId) => Effect.Effect<void, StorageUnavailable>
}

/**
 * The store of upload attempts. A binding outlives its upload and the import it became.
 *
 * **Details**
 *
 * It holds no standing: how the upload stands is read from the upload and the import under the bound id.
 *
 * @category services
 */
export class UploadAttempts extends Context.Service<UploadAttempts, UploadAttemptsShape>()($I.id("UploadAttempts")) {}
