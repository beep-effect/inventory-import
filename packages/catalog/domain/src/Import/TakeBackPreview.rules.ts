/**
 * What a take-back of an import would do now, decided from what the model's rows hold of it. The one thing not to
 * break: it says what the walk (`TakeBackItems`) would do, so an item can be removed only while it is on the version its
 * create gave it (`CreateVersion`), and put back only while it is on the version the replace gave it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { changedItemsShown } from "@inventory/catalog-contract/Import/values/TakeBackState.value"

import { CreateVersion } from "../Item/values/CreateVersion.value.ts"
import { TakeBackPreviewRead } from "./values/TakeBackPreviewRead.value.ts"
import type { ConfirmStanding, CreatedInReach, ReplacedInReach, TakeBackReach } from "./values/TakeBackReach.value.ts"

type Reached = CreatedInReach | ReplacedInReach

/** Whether the item is still on the version its create gave it: the version the walk names to remove it. */
const asCreated = ({ confirm, row, part, version }: CreatedInReach): boolean =>
  O.exists(CreateVersion.encodeUnknownOption({ confirm, row, part }), (made: string) => made === version)

/** Whether the item is still on the version this replace gave it: the version the walk names to put it back. */
const asReplaced = ({ replacedBy, version }: ReplacedInReach): boolean => replacedBy === version

/** The last change first, an item with no change recorded after every other, then by SKU. */
const lastChangedFirst = Order.combine(
  Order.flip(Order.mapInput(O.makeOrder(DateTime.Order), (entry: Reached) => entry.changedAt)),
  Order.mapInput(Order.String, (entry: Reached) => entry.sku)
)

/** Each item once, whatever its confirms did to it, in the order the screen names them. */
const itemsOnce = (rows: ReadonlyArray<Reached>): ReadonlyArray<Reached> =>
  pipe(
    A.map(rows, (row) => [row.item, row] as const),
    HashMap.fromIterable,
    HashMap.toValues,
    A.sort(lastChangedFirst)
  )

/** The first items of a list by name. */
const named = (rows: ReadonlyArray<Reached>): ReadonlyArray<ChangedItem> =>
  A.map(A.take(rows, changedItemsShown), ({ sku, name, changedBy, changedAt }) =>
    ChangedItem.make({ sku, name, changedBy, changedAt })
  )

/** The rows of the confirms named. */
const rowsOf =
  (confirms: ReadonlyArray<ConfirmStanding>) =>
  <Row extends Reached>(rows: ReadonlyArray<Row>): ReadonlyArray<Row> => {
    const ids = HashSet.fromIterable(A.map(confirms, ({ id }): string => id))
    return A.filter(rows, ({ confirm }) => HashSet.has(ids, confirm))
  }

/**
 * What a take-back of every confirm in force would do now, or none where the model holds no confirm of the import.
 *
 * **Details**
 *
 * A confirm is in force until its take-back's walk has recorded its numbers. While any confirm in force is still having
 * its items written, the confirms are listed and nothing of them is counted. An item an earlier take-back kept is one its
 * confirm created that is off its create's version, or one it replaced that was not put back.
 *
 * **Example** (Count nothing while the confirm's items are being written)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
 * import { takeBackPreviewOf } from "@inventory/catalog-domain/Import/TakeBackPreview.rules"
 * import { ConfirmStanding, TakeBackReach } from "@inventory/catalog-domain/Import/values/TakeBackReach.value"
 *
 * const id = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c71")
 * const writing = ConfirmStanding.make({ id, created: O.none(), removed: O.none() })
 * const reach = TakeBackReach.make({ confirms: [writing], created: [], replaced: [] })
 *
 * O.map(takeBackPreviewOf(reach), ({ confirms, removable }) => [confirms.length, removable]) // => O.some([1, 0])
 * takeBackPreviewOf(TakeBackReach.make({ confirms: [], created: [], replaced: [] })) // => O.none()
 * ```
 *
 * @category getters
 */
export const takeBackPreviewOf = (reach: TakeBackReach): O.Option<TakeBackPreviewRead> => {
  if (A.isReadonlyArrayEmpty(reach.confirms)) return O.none()
  const inForce = A.filter(reach.confirms, ({ removed }) => O.isNone(removed))
  const writing = A.some(inForce, ({ created }) => O.isNone(created))
  const ofInForce = rowsOf(writing ? [] : inForce)
  const ofTakenBack = rowsOf(A.filter(reach.confirms, ({ removed }) => O.isSome(removed)))
  const created = ofInForce(reach.created)
  const replaced = ofInForce(reach.replaced)
  const changedCreated = A.filter(created, (row) => !asCreated(row))
  const changedReplaced = A.filter(replaced, (row) => !asReplaced(row))
  const changed = itemsOnce([...changedCreated, ...changedReplaced])
  const kept = itemsOnce([
    ...A.filter(ofTakenBack(reach.created), (row) => !asCreated(row)),
    ...ofTakenBack(reach.replaced)
  ])
  return O.some(
    TakeBackPreviewRead.make({
      confirms: A.map(inForce, ({ id }) => id),
      removable: created.length - changedCreated.length,
      restorable: replaced.length - changedReplaced.length,
      changed: named(changed),
      changedCount: changed.length,
      kept: named(kept),
      keptCount: kept.length,
      changedCreatedCount: changedCreated.length,
      changedReplacedCount: changedReplaced.length
    })
  )
}
