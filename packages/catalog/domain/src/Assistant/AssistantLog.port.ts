/**
 * The table assistant's one trace: an audit line when a model answered. It changes nothing else, so this port has
 * one method and no read.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { Activity } from "@inventory/kernel/Activity"
import type { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * What the table assistant's log does: record one audit line.
 *
 * @category services
 */
export interface AssistantLogShape {
  /** Records that a model answered a request for a view. An answer from the rules is a read and leaves no line. */
  readonly record: (entry: {
    readonly line: Activity
    readonly fact: ActivityFact
  }) => Effect.Effect<void, StorageUnavailable>
}

/**
 * Where the table assistant's audit line goes.
 *
 * @category services
 */
export class AssistantLog extends Context.Service<AssistantLog, AssistantLogShape>()(
  "@inventory/catalog-domain/Assistant/AssistantLog.port/AssistantLog"
) {}
