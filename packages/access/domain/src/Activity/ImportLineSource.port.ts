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
 * The read that {@link ImportLineSource} supplies to the audit trail.
 *
 * @category services
 */
export interface ImportLineSourceShape {
  /** The organization's newest {@link ImportLines}, including the trail lines they replace. */
  readonly recent: (asked: {
    readonly organization: OrganizationId
    readonly most: number
  }) => Effect.Effect<ImportLines, StorageUnavailable>
  /** How many lines Activity holds beyond the trail's own: the model's lines, less the trail lines they replace. */
  readonly added: (organization: OrganizationId) => Effect.Effect<number, StorageUnavailable>
}

/**
 * The confirm and take-back lines the catalog's model keeps, as Activity reads them
 *
 * **When to use**
 *
 * Read it where the audit trail is read. The app provides it beside the catalog's model; a server without that model
 * provides none, and every confirm and take-back keeps its line in the trail itself.
 *
 * @see {@link ImportLineSource.none} for the layer to use on servers without the catalog model
 * @category services
 */
export class ImportLineSource extends Context.Service<ImportLineSource, ImportLineSourceShape>()(
  $I.id("ImportLineSource")
) {
  /** Returns {@link ImportLines.none} and adds no line, so the trail alone supplies Activity. */
  static readonly none: Layer.Layer<ImportLineSource> = Layer.sync(ImportLineSource, () => {
    const recent: ImportLineSourceShape["recent"] = () => Effect.succeed(ImportLines.none)
    const added: ImportLineSourceShape["added"] = () => Effect.succeed(0)
    return ImportLineSource.of({ recent, added })
  })
}
