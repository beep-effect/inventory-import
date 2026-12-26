/**
 * Whether a confirm is still being written: the import's own, while its draft row reads open, and another import's that
 * writes an item a confirm would write, which refuses that confirm with `ItemsStillBeingWritten`. The one thing not to
 * break: a reopened import is never read as one whose confirm is being written.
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
import type { ItemInstance } from "../Item/values/ItemInstance.value.ts"
import { itemsWrittenBy } from "./Confirm.rules.ts"
import { ConfirmPlanStore } from "./ConfirmPlanStore.port.ts"
import { ConfirmHeld } from "./values/ConfirmHeld.value.ts"

/**
 * Whether the model holds a confirm of an import whose draft row still reads open: `Writing` where the model's own state
 * is imported by one of the presses `waiting`, at a change later than the draft row's.
 *
 * **Details**
 *
 * `state` may be older than the draft row, since it is read without waiting for the import's last change. After a reopen
 * it can still say the import is imported, by the confirm that was reopened. The draft row was then written at the later
 * change, so it is right, and the answer is `NotHeld`. A confirm the draft row does not know yet has the later change.
 *
 * @category predicates
 */
export const confirmHeldOf = (input: {
  readonly waiting: ReadonlyArray<ConfirmId>
  readonly state: O.Option<ImportState.State>
  readonly change: number
}): ConfirmHeld => {
  const { change, state, waiting } = input
  const standing = state.pipe(
    O.filter(ImportState.State.guards.Imported),
    O.filter((held) => held.changes > change),
    O.flatMap((held) => held.confirmedPlan)
  )
  return O.exists(standing, (press) => A.some(waiting, (one) => one === press))
    ? ConfirmHeld.cases.Writing.make({})
    : ConfirmHeld.cases.NotHeld.make({})
}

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
 * plan that import is writing names it, stored already or not.
 *
 * **Details**
 *
 * `items` are the ones the asking confirm would write: the stored items it replaces, and the new ones, which no table
 * may hold yet and which the other import would store first. Each import that may be writing is asked through
 * `readState`, eight at once, and only the plan of one that is writing is read. A state that cannot be read fails the
 * press. What ends the answer is the import's own state: its items are written, or its confirm is taken back.
 * An import whose confirm was refused never says it is writing, and one `readState` answers none of (the model holds no
 * record of it, or the person cannot read it) is not waited for. A confirm whose own request ended early is written by
 * the model all the same, and is waited for like any other.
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
}): Effect.fn.Return<boolean, E | StorageUnavailable, R | ConfirmPlanStore> {
  const { importId, organizationId } = input
  const plans = yield* ConfirmPlanStore
  const staging = yield* plans.unwritten({ organizationId, except: importId })
  const items = HashSet.fromIterable(input.items)
  /** The plan the import is writing, none when it is not writing. */
  const writingNow = (other: ImportId) =>
    Effect.map(input.readState(other), (state) =>
      state.pipe(
        O.filter(ImportState.State.guards.Imported),
        O.filter(ImportState.itemsBeingWritten),
        O.flatMap((held) => O.flatMap(held.confirmedPlan, ConfirmId.decodeOption))
      )
    )
  const writing = yield* Effect.forEach(A.dedupe(staging), writingNow, { concurrency: 8 })
  const confirms = A.getSomes(writing)
  const found = yield* Effect.findFirst(confirms, (confirm) => plansOneOf({ organizationId, confirm, items }))
  return O.isSome(found)
})
