/**
 * Where Activity reads the confirm and take-back lines the catalog's model keeps: the app provides it where it runs that
 * model, over the catalog's own read, and the audit trail's read merges them into its page. The one thing not to
 * break: every read names its organization, so one organization's lines never reach another's Activity.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { OrganizationId } from "@inventory/kernel/Ids"
import { ImportLines } from "@inventory/kernel/ImportLine"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * What the read of the model's lines does.
 *
 * @category services
 */
export interface ImportLineSourceShape {
  /** The organization's newest `most` lines the model keeps, newest first, and the trail's lines they stand in for. */
  readonly recent: (asked: {
    readonly organization: OrganizationId
    readonly most: number
  }) => Effect.Effect<ImportLines, StorageUnavailable>
}

/**
 * The confirm and take-back lines the catalog's model keeps, as Activity reads them
 *
 * **When to use**
 *
 * Read it where the audit trail is read. The app provides it beside the catalog's model; a server without that model
 * provides none, and every confirm and take-back keeps its line in the trail itself.
 *
 * @category services
 */
export class ImportLineSource extends Context.Service<ImportLineSource, ImportLineSourceShape>()(
  $I.id("ImportLineSource")
) {
  /** No model, so no line of its own: the trail alone is Activity. */
  static readonly none: Layer.Layer<ImportLineSource> = Layer.sync(ImportLineSource, () => {
    const recent: ImportLineSourceShape["recent"] = () => Effect.succeed(ImportLines.none)
    return ImportLineSource.of({ recent })
  })
}
