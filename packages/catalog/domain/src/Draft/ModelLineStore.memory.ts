/**
 * `ModelLineStore` in memory: the lines `ImportBatches` wrote to its twin (`ImportBatchesMemory`), read as the D1
 * adapter reads `importLineRow`. The one thing not to break: it reads only one organization's lines, newest first.
 *
 * **Gotchas**
 *
 * It names no `activity` line as stood in for: the catalog's own twin holds the former lines, which no audit trail
 * reads. A take-back whose original line that twin holds keeps it, and the model's is left out.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"

import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ImportLine, ImportLines } from "@inventory/kernel/ImportLine"

import { LegacyMemory } from "../Item/LegacyMemory.port.ts"
import { ImportBatchesMemory } from "./ImportBatchStore.memory.ts"
import type { ModelLineStoreShape } from "./ModelLineStore.port.ts"
import { ModelLineStore } from "./ModelLineStore.port.ts"
import type { BatchLine } from "./values/BatchLine.value.ts"
import { BatchAction } from "./values/BatchLine.value.ts"

const newestFirst: Order.Order<BatchLine> = Order.flip(Order.mapInput(DateTime.Order, (line: BatchLine) => line.at))

/** A confirm's line, or the later one that says it finished late. */
const ofConfirm = P.or(BatchAction.is.ImportedItems, BatchAction.is.FinishedACutOffImport)

/** A line as `importLineRow` stores it: beside a fact, the fact's tag and no detail, as the D1 write stores them. */
const storedOf = (line: BatchLine): ImportLine =>
  ImportLine.make({
    id: ActivityId.make(line.id),
    organizationId: OrganizationId.make(line.organizationId),
    actorId: MemberId.make(line.by),
    actorName: line.byName,
    operator: line.operator,
    ...O.match(line.fact, {
      onNone: () => ({ action: line.action, detail: line.detail }),
      onSome: (fact) => ({ action: fact._tag, detail: "" })
    }),
    fact: line.fact,
    createdAt: line.at
  })

/**
 * `ModelLineStore` over the batches' twin.
 *
 * @category layers
 */
export const ModelLineStoreMemory: Layer.Layer<ModelLineStore, never, ImportBatchesMemory> = Layer.effect(
  ModelLineStore,
  Effect.gen(function* () {
    const legacy = yield* Effect.serviceOption(LegacyMemory)
    const { ref } = yield* ImportBatchesMemory
    const shown = Effect.fnUntraced(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<BatchLine>> {
      const state = yield* Ref.get(ref)
      const originals = O.isSome(legacy) ? yield* legacy.value.originalLines(organizationId) : HashSet.empty<string>()
      return A.filter(
        state.lines,
        (line) =>
          line.organizationId === organizationId && (ofConfirm(line.action) || !HashSet.has(originals, line.press))
      )
    })
    const recent: ModelLineStoreShape["recent"] = Effect.fn("ModelLineStore.recent")(
      function* (asked): Effect.fn.Return<ImportLines> {
        const ours = yield* shown(asked.organizationId)
        return ImportLines.make({ lines: A.map(A.take(A.sort(ours, newestFirst), asked.most), storedOf), standIn: [] })
      }
    )
    const added: ModelLineStoreShape["added"] = Effect.fn("ModelLineStore.added")(
      function* (organizationId): Effect.fn.Return<number> {
        const ours = yield* shown(organizationId)
        return ours.length
      }
    )
    return ModelLineStore.of({ recent, added })
  })
)
