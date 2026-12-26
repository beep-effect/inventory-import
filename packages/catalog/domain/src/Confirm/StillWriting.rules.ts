/**
 * Whether another import is still writing one of the items a confirm would write, new or replaced: what refuses the
 * confirm with `ItemsStillBeingWritten` until that import's items are written.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import * as ImportState from "../Import/Import.state.ts"
import { ItemOrigins } from "../Item/ItemOrigins.port.ts"
import type { ItemInstance } from "../Item/values/ItemInstance.value.ts"
import { itemsWrittenBy } from "./Confirm.rules.ts"
import { ConfirmPlanStore } from "./ConfirmPlanStore.port.ts"

/** Whether the plan staged under `confirm` writes one of the items asked. */
const plansOneOf = Effect.fnUntraced(function* (input: {
  readonly organizationId: string
  readonly confirm: ConfirmId
  readonly items: HashSet.HashSet<ItemInstance>
}): Effect.fn.Return<boolean, StorageUnavailable, ConfirmPlanStore> {
  const { organizationId, confirm, items } = input
  const plans = yield* ConfirmPlanStore
  const staged = yield* plans.get({ organizationId, commandId: confirm })
  return O.exists(staged, ({ plan }) =>
    A.some(itemsWrittenBy({ organizationId, plan }), (item) => HashSet.has(items, item))
  )
})

/**
 * Whether an import of the organization other than `importId` is still writing one of `items`. An item counts when the
 * plan that import is writing names it, stored already or not, and when that import stored it and the model holds no
 * row of it yet.
 *
 * **Details**
 *
 * `items` are the ones the asking confirm would write: the stored items it replaces, and the new ones, which no table
 * may hold yet and which the other import would store first. Each import that may be writing is asked through
 * `readState`, eight at once, and only the plan of one that is writing is read. A state that cannot be read fails the
 * press. What ends the answer is the import's own state: its items are written, or its confirm is taken back.
 * An import whose confirm was refused never says it is writing, and one `readState` answers none of (the model holds no
 * record of it, or the person cannot read it) is not waited for. A confirm that was cut off is still written by the
 * model, which ends it the same way; from about a day after its staging only its items without a row count.
 *
 * decision: 2026-12-15-a-confirm-waits-for-the-items-still-being-written
 * decision: 2026-12-26-a-confirm-waits-for-new-items-still-being-written-too
 *
 * @category programs
 */
export const anotherStillWrites = Effect.fn("Confirm.anotherStillWrites")(function* <E, R>(input: {
  readonly importId: ImportId
  readonly organizationId: string
  readonly items: ReadonlyArray<ItemInstance>
  readonly readState: (importId: ImportId) => Effect.Effect<O.Option<ImportState.State>, E, R>
}): Effect.fn.Return<boolean, E | StorageUnavailable, R | ConfirmPlanStore | ItemOrigins> {
  const { importId, organizationId } = input
  const plans = yield* ConfirmPlanStore
  const itemOrigins = yield* ItemOrigins
  const origins = yield* itemOrigins.heldImports({ organizationId, items: input.items })
  const storedBy = A.map(origins, (origin) => origin.importId)
  const staging = yield* plans.unwritten({ organizationId, except: importId })
  const items = HashSet.fromIterable(input.items)
  /** The import with the plan it is writing, none when it is not writing. */
  const writingNow = (other: ImportId) =>
    Effect.map(input.readState(other), (state) =>
      state.pipe(
        O.filter(ImportState.State.guards.Imported),
        O.filter(ImportState.itemsBeingWritten),
        O.map((held) => ({ other, confirm: O.flatMap(held.confirmedPlan, ConfirmId.decodeOption) }))
      )
    )
  const others = A.filter(A.dedupe(A.appendAll(storedBy, staging)), (other) => other !== importId)
  const states = yield* Effect.forEach(others, writingNow, { concurrency: 8 })
  const writing = A.getSomes(states)
  if (A.some(writing, ({ other }) => A.contains(storedBy, other))) return true
  const confirms = A.getSomes(A.map(writing, ({ confirm }) => confirm))
  const found = yield* Effect.findFirst(confirms, (confirm) => plansOneOf({ organizationId, confirm, items }))
  return O.isSome(found)
})
