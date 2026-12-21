/**
 * `ModelLineStore` in memory: the lines `ImportBatches` wrote to its twin (`ImportBatchesMemory`), read as the D1
 * adapter reads `importLineRow`. The one thing not to break: it reads only one organization's lines, newest first.
 *
 * **Gotchas**
 *
 * It names no `activity` line as stood in for, and asks no press to be held: in memory, today's confirm writes its
 * line to the catalog's own twin, which no audit trail reads. A take-back's line is read only once `takeBackLineKept`
 * says the model keeps it and the original write did not store its own line.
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
import * as Ref from "effect/Ref"

import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ImportLine, ImportLines } from "@inventory/kernel/ImportLine"

import { LineKept, takeBackLineKept } from "../Import/values/LineKept.value.ts"
import { LegacyMemory } from "../Item/LegacyMemory.port.ts"
import { ImportBatchesMemory } from "./ImportBatchStore.memory.ts"
import type { ModelLineStoreShape } from "./ModelLineStore.port.ts"
import { ModelLineStore } from "./ModelLineStore.port.ts"
import type { BatchLine } from "./values/BatchLine.value.ts"
import { BatchAction } from "./values/BatchLine.value.ts"

const newestFirst: Order.Order<BatchLine> = Order.flip(Order.mapInput(DateTime.Order, (line: BatchLine) => line.at))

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
    const recent: ModelLineStoreShape["recent"] = Effect.fn("ModelLineStore.recent")(
      function* (asked): Effect.fn.Return<ImportLines> {
        const state = yield* Ref.get(ref)
        const originals = O.isSome(legacy)
          ? yield* legacy.value.originalLines(asked.organizationId)
          : HashSet.empty<string>()
        const ours = A.filter(
          state.lines,
          (line) =>
            line.organizationId === asked.organizationId &&
            (BatchAction.is.ImportedItems(line.action) ||
              (LineKept.is.ByTheModel(takeBackLineKept) && !HashSet.has(originals, line.press)))
        )
        return ImportLines.make({ lines: A.map(A.take(A.sort(ours, newestFirst), asked.most), storedOf), standIn: [] })
      }
    )
    return ModelLineStore.of({ recent })
  })
)
