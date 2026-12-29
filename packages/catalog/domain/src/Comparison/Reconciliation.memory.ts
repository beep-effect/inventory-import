/**
 * `Reconciliation` over whichever change log and copy it is given. In a test those are the in-memory twins.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ChangeLog } from "./ChangeLog.port.ts"
import { ComparisonCopy } from "./ComparisonCopy.port.ts"
import type { ReconciliationShape } from "./Reconciliation.port.ts"
import { Reconciliation } from "./Reconciliation.port.ts"
import { reconcile } from "./Reconciliation.rules.ts"
import type { UnreadableItem } from "./UnreadableItem.rejection.ts"
import type { Reconciled } from "./values/Reconciled.value.ts"

/**
 * `Reconciliation` over the change log and the copy.
 *
 * @category layers
 */
export const ReconciliationMemory: Layer.Layer<Reconciliation, never, ChangeLog | ComparisonCopy> = Layer.effect(
  Reconciliation,
  Effect.gen(function* () {
    const log = yield* ChangeLog
    const copies = yield* ComparisonCopy
    const compare: ReconciliationShape["compare"] = Effect.fn("Reconciliation.compare")(
      function* (organizationId): Effect.fn.Return<Reconciled, StorageUnavailable | UnreadableItem> {
        const inventory = yield* log.cut(organizationId)
        const copy = yield* copies.contents(organizationId)
        return reconcile({ inventory, copy })
      }
    )
    return Reconciliation.of({ compare })
  })
)
