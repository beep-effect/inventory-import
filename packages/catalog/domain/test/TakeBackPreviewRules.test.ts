/**
 * What a take-back would do now, decided from the rows the model holds of an import: which confirms are in force, which
 * items can still be removed or put back, and which are named as changed or kept. Each case is one set of rows and its
 * answer.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { changedItemsShown } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { takeBackPreviewOf } from "@inventory/catalog-domain/Import/TakeBackPreview.rules"
import {
  NotConfirmedPreview,
  StoredTakeBackPreview
} from "@inventory/catalog-domain/Import/values/StoredTakeBackPreview.value"
import {
  ConfirmStanding,
  CreatedInReach,
  ReplacedInReach,
  TakeBackReach
} from "@inventory/catalog-domain/Import/values/TakeBackReach.value"

const first = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c71")
const second = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c72")

/** A confirm whose items are written and whose take-back's walk has recorded nothing. */
const inForce = (id: ConfirmId) => ConfirmStanding.make({ id, created: O.some(1), removed: O.none() })
/** A confirm whose items are still being written. */
const writing = (id: ConfirmId) => ConfirmStanding.make({ id, created: O.none(), removed: O.none() })
/** A confirm whose take-back's walk is recorded. */
const takenBack = (id: ConfirmId) => ConfirmStanding.make({ id, created: O.some(1), removed: O.some(1) })

const early = DateTime.makeUnsafe("2026-12-18T09:00:00Z")
const late = DateTime.makeUnsafe("2026-12-19T13:00:00Z")

/** What every item says of itself; `changedAt` none is an item nobody changed. */
const item = (of: {
  readonly sku: string
  readonly confirm: ConfirmId
  readonly changedAt: O.Option<DateTime.Utc>
}) => ({
  sku: of.sku,
  name: `Item ${of.sku}`,
  changedBy: O.map(of.changedAt, () => "Marcus Oyelaran"),
  changedAt: of.changedAt,
  item: `org_prairie/${of.sku}`,
  confirm: of.confirm
})

/** The version a confirm's create leaves its item on. */
const madeBy = (confirm: ConfirmId) => `${confirm}/2/0`
const createdItem = ({ version, ...of }: Parameters<typeof item>[0] & { readonly version: string }) =>
  CreatedInReach.make({ ...item(of), row: 2, part: 0, version })
const untouched = (of: { readonly sku: string; readonly confirm: ConfirmId }) =>
  createdItem({ ...of, changedAt: O.none(), version: madeBy(of.confirm) })
const changedCreate = (of: { readonly sku: string; readonly at: DateTime.Utc }) =>
  createdItem({ sku: of.sku, confirm: first, changedAt: O.some(of.at), version: "an-edit" })
const replacedItem = (of: {
  readonly sku: string
  readonly version: string
  readonly confirm: ConfirmId
  readonly was?: string
  readonly replacedBy?: string
}) =>
  ReplacedInReach.make({
    was: "as-stored",
    replacedBy: "the-replace",
    ...of,
    ...item({ sku: of.sku, confirm: of.confirm, changedAt: O.some(early) })
  })

/** The preview of a reach whose confirms in force are all written; none for the other answers. */
const countedOf = (reach: TakeBackReach) =>
  O.map(O.liftPredicate(takeBackPreviewOf(reach), StoredTakeBackPreview.guards.Counted), ({ preview }) => preview)

describe("what a take-back would do, from the model's rows", () => {
  it("answers nothing for an import the model holds no confirm of", () => {
    const none = TakeBackReach.make({ confirms: [], created: [], replaced: [] })
    expect(takeBackPreviewOf(none)).toEqual(NotConfirmedPreview.make({}))
  })

  it.each([
    { name: "alone", confirms: [writing(first)], listed: [first] },
    { name: "beside one that is written", confirms: [inForce(first), writing(second)], listed: [first, second] }
  ])("says a confirm in force is still being written, $name, and counts nothing", ({ confirms, listed }) => {
    const read = takeBackPreviewOf(
      TakeBackReach.make({ confirms, created: [untouched({ sku: "BLT-1", confirm: first })], replaced: [] })
    )
    assertTrue(StoredTakeBackPreview.guards.StillWriting(read))
    const { preview } = read
    expect([preview.confirms, preview.removable, preview.changedCount]).toEqual([listed, 0, 0])
  })

  it("removes what is on its create's version and names what is on another", () => {
    const read = countedOf(
      TakeBackReach.make({
        confirms: [inForce(first)],
        created: [untouched({ sku: "BLT-1", confirm: first }), changedCreate({ sku: "BLT-2", at: early })],
        replaced: []
      })
    )
    expect(
      O.map(read, (one) => [one.removable, one.changedCount, one.changedCreatedCount, A.map(one.changed, (c) => c.sku)])
    ).toEqual(O.some([1, 1, 1, ["BLT-2"]]))
  })

  it("removes an item a later import replaced and gave back, which is on its create's version with a change behind it", () => {
    const givenBack = createdItem({ sku: "BLT-1", confirm: first, changedAt: O.some(early), version: madeBy(first) })
    const read = countedOf(TakeBackReach.make({ confirms: [inForce(first)], created: [givenBack], replaced: [] }))
    expect(O.map(read, (one) => [one.removable, one.changedCount])).toEqual(O.some([1, 0]))
  })

  it("puts back what is on the version its replace made and names what moved on", () => {
    const read = countedOf(
      TakeBackReach.make({
        confirms: [inForce(second)],
        created: [],
        replaced: [
          replacedItem({ sku: "BLT-1", version: "the-replace", confirm: second }),
          replacedItem({ sku: "BLT-2", version: "an-edit", confirm: second })
        ]
      })
    )
    expect(
      O.map(read, (one) => [
        one.restorable,
        one.changedCount,
        one.changedReplacedCount,
        A.map(one.changed, (c) => c.sku)
      ])
    ).toEqual(O.some([1, 1, 1, ["BLT-2"]]))
  })

  it("keeps out of force only a confirm whose walk is recorded, and names what that walk kept", () => {
    const read = countedOf(
      TakeBackReach.make({
        confirms: [takenBack(first), inForce(second)],
        created: [changedCreate({ sku: "BLT-1", at: early }), untouched({ sku: "BLT-2", confirm: second })],
        replaced: [replacedItem({ sku: "BLT-3", version: "an-edit", confirm: first })]
      })
    )
    expect(
      O.map(read, (one) => [
        one.confirms,
        one.removable,
        one.changedCount,
        one.keptCount,
        A.map(one.kept, (k) => k.sku)
      ])
    ).toEqual(O.some([[second], 1, 0, 2, ["BLT-1", "BLT-3"]]))
  })

  it("names the last changed first, items changed together by SKU, and an item reached twice once", () => {
    const read = countedOf(
      TakeBackReach.make({
        confirms: [inForce(first), inForce(second)],
        created: [
          changedCreate({ sku: "BLT-3", at: early }),
          changedCreate({ sku: "BLT-1", at: early }),
          changedCreate({ sku: "BLT-2", at: late })
        ],
        replaced: [replacedItem({ sku: "BLT-1", version: "an-edit", confirm: second })]
      })
    )
    expect(
      O.map(read, (one) => [
        A.map(one.changed, (c) => c.sku),
        one.changedCount,
        one.changedCreatedCount,
        one.changedReplacedCount
      ])
    ).toEqual(O.some([["BLT-2", "BLT-1", "BLT-3"], 3, 3, 1]))
  })

  it("counts every changed item and names only the latest twenty", () => {
    const skus = A.makeBy(changedItemsShown + 1, (n) => `BLT-${n + 100}`)
    const read = countedOf(
      TakeBackReach.make({
        confirms: [inForce(first)],
        created: A.map(skus, (sku, n) => changedCreate({ sku, at: n === changedItemsShown ? late : early })),
        replaced: []
      })
    )
    const named = [`BLT-${changedItemsShown + 100}`, ...A.take(skus, changedItemsShown - 1)]
    expect(O.map(read, (one) => [one.changedCount, A.map(one.changed, (c) => c.sku)])).toEqual(O.some([21, named]))
  })

  it("puts back, then removes, an item a later confirm of the import replaced and nobody changed since", () => {
    const now = "the-replace"
    const created = createdItem({ sku: "BLT-1", confirm: first, changedAt: O.some(early), version: now })
    const read = countedOf(
      TakeBackReach.make({
        confirms: [inForce(first), inForce(second)],
        created: [created],
        replaced: [replacedItem({ sku: "BLT-1", version: now, confirm: second, was: madeBy(first) })]
      })
    )
    expect(O.map(read, (one) => [one.removable, one.restorable, one.changedCount])).toEqual(O.some([1, 1, 0]))
  })

  it("puts back both replaces of an item the import replaced twice, the latest first", () => {
    const read = countedOf(
      TakeBackReach.make({
        confirms: [inForce(first), inForce(second)],
        created: [],
        replaced: [
          replacedItem({ sku: "BLT-1", version: "second-replace", confirm: first, replacedBy: "first-replace" }),
          replacedItem({
            sku: "BLT-1",
            version: "second-replace",
            confirm: second,
            was: "first-replace",
            replacedBy: "second-replace"
          })
        ]
      })
    )
    expect(O.map(read, (one) => [one.restorable, one.changedCount])).toEqual(O.some([2, 0]))
  })

  it("keeps an item replaced twice and edited since, named once and counted for each replace", () => {
    const read = countedOf(
      TakeBackReach.make({
        confirms: [inForce(first), inForce(second)],
        created: [],
        replaced: [
          replacedItem({ sku: "BLT-1", version: "an-edit", confirm: first, replacedBy: "first-replace" }),
          replacedItem({
            sku: "BLT-1",
            version: "an-edit",
            confirm: second,
            was: "first-replace",
            replacedBy: "second-replace"
          })
        ]
      })
    )
    expect(O.map(read, (one) => [one.restorable, one.changedCount, one.changedReplacedCount])).toEqual(
      O.some([0, 1, 2])
    )
  })
})
