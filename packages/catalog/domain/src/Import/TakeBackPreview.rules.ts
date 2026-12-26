/**
 * What a take-back of an import would do now, decided from what the model's rows hold of it. The one thing not to
 * break: it says what the walk (`TakeBackItems`) would do, in the walk's order. An item's replaces are put back latest
 * first, each only while the item is on the version that replace gave it, and an item is removed only while what was put
 * back leaves it on the version its create gave it (`CreateVersion`).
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
import * as P from "effect/Predicate"

import { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { changedItemsShown } from "@inventory/catalog-contract/Import/values/TakeBackState.value"

import { CreateVersion } from "../Item/values/CreateVersion.value.ts"
import type { StoredTakeBackPreview } from "./values/StoredTakeBackPreview.value.ts"
import { CountedPreview, NotConfirmedPreview, StillWritingPreview } from "./values/StoredTakeBackPreview.value.ts"
import { TakeBackPreviewRead } from "./values/TakeBackPreviewRead.value.ts"
import type { ConfirmStanding, CreatedInReach, ReplacedInReach, TakeBackReach } from "./values/TakeBackReach.value.ts"

type Reached = CreatedInReach | ReplacedInReach

/** The version each item is on, by item: now, or as far as the walk has come. */
type Versions = HashMap.HashMap<string, string>

/** Whether an item is on the version named. */
const isOn = (at: { readonly versions: Versions; readonly item: string; readonly version: string }): boolean =>
  at.versions.pipe(
    HashMap.get(at.item),
    O.exists((reached) => reached === at.version)
  )

/** Whether an item is on the version its create gave it: the version the walk names to remove it. */
const asCreated =
  (versions: Versions) =>
  ({ item, confirm, row, part }: CreatedInReach): boolean =>
    O.exists(CreateVersion.encodeUnknownOption({ confirm, row, part }), (version: string) =>
      isOn({ versions, item, version })
    )

/**
 * The walk's restores: each item's copies latest first, each put back only while the item is on the version its replace
 * made, which leaves the item on the version the copy held. Answers the copies kept and the version each item is left on.
 */
const putBack = (from: {
  readonly versions: Versions
  readonly replaced: ReadonlyArray<ReplacedInReach>
}): { readonly versions: Versions; readonly kept: ReadonlyArray<ReplacedInReach> } => {
  const [versions, kept] = A.mapAccum(A.reverse(from.replaced), from.versions, (reached, copy) =>
    isOn({ versions: reached, item: copy.item, version: copy.replacedBy })
      ? [HashMap.set(reached, copy.item, copy.was), O.none<ReplacedInReach>()]
      : [reached, O.some(copy)]
  )
  return { versions, kept: A.getSomes(kept) }
}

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
 * What a take-back of every confirm in force would do now: counted, not countable while one of them is being written,
 * or nothing where the model holds no confirm of the import.
 *
 * **Details**
 *
 * A confirm is in force until its take-back's walk has recorded its numbers. While any confirm in force is still having
 * its items written, however many others are written, the answer is `StillWriting`: the confirms are listed and nothing
 * of them is counted. An item two confirms in force both reached,
 * created and then replaced or replaced twice, is judged as the walk leaves it: with nobody's change since, each replace is
 * put back and the create removed. An item an earlier take-back kept is one its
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
 * takeBackPreviewOf(reach).kind // => "StillWriting"
 * takeBackPreviewOf(TakeBackReach.make({ confirms: [], created: [], replaced: [] })).kind // => "NotConfirmed"
 * ```
 *
 * @category getters
 */
export const takeBackPreviewOf = (reach: TakeBackReach): StoredTakeBackPreview => {
  if (A.isReadonlyArrayEmpty(reach.confirms)) return NotConfirmedPreview.make({})
  const inForce = A.filter(reach.confirms, ({ removed }) => O.isNone(removed))
  const writing = A.some(inForce, ({ created }) => O.isNone(created))
  const ofInForce = rowsOf(writing ? [] : inForce)
  const ofTakenBack = rowsOf(A.filter(reach.confirms, ({ removed }) => O.isSome(removed)))
  const created = ofInForce(reach.created)
  const replaced = ofInForce(reach.replaced)
  const now: Versions = HashMap.fromIterable(
    A.map([...reach.created, ...reach.replaced], ({ item, version }) => [item, version] as const)
  )
  const { kept: changedReplaced, versions: afterRestores } = putBack({ versions: now, replaced })
  const changedCreated = A.filter(created, P.not(asCreated(afterRestores)))
  const changed = itemsOnce([...changedCreated, ...changedReplaced])
  const kept = itemsOnce([
    ...A.filter(ofTakenBack(reach.created), P.not(asCreated(now))),
    ...ofTakenBack(reach.replaced)
  ])
  const preview = TakeBackPreviewRead.make({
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
  return writing ? StillWritingPreview.make({ preview }) : CountedPreview.make({ preview })
}
