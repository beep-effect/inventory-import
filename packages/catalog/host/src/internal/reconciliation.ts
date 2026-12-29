/**
 * The check of the copy against the inventory, over the change log and the copy the process has.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import type { ReconciliationShape } from "@inventory/catalog-domain/Comparison/Reconciliation.port"
import { Reconciliation } from "@inventory/catalog-domain/Comparison/Reconciliation.port"
import { reconcile } from "@inventory/catalog-domain/Comparison/Reconciliation.rules"

/**
 * `Reconciliation` that reads both databases at the same time. A change made between the two reads leaves them at
 * different positions, which is answered as lagging and never as a match.
 *
 * @category layers
 */
export const ReconciliationLive: Layer.Layer<Reconciliation, never, ChangeLog | ComparisonCopy> = Layer.effect(
  Reconciliation,
  Effect.gen(function* () {
    const log = yield* ChangeLog
    const copies = yield* ComparisonCopy
    const compare: ReconciliationShape["compare"] = Effect.fn("Reconciliation.compare")((organizationId) =>
      Effect.map(
        Effect.all(
          { inventory: log.cut(organizationId), copy: copies.contents(organizationId) },
          { concurrency: "unbounded" }
        ),
        reconcile
      )
    )
    return Reconciliation.of({ compare })
  })
)
