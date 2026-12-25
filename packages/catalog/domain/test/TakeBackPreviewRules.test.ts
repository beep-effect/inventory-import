/**
 * What a take-back would do now, decided from the rows the model holds of an import: which confirms are in force, which
 * items can still be removed or put back, and which are named as changed or kept. Each case is one set of rows and its
 * answer.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { takeBackPreviewOf } from "@inventory/catalog-domain/Import/TakeBackPreview.rules"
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

const untouched = (of: { readonly sku: string; readonly confirm: ConfirmId }) =>
  CreatedInReach.make({ ...item({ ...of, changedAt: O.none() }), row: 2, part: 0, version: `${of.confirm}/2/0` })
const changedCreate = (of: { readonly sku: string; readonly at: DateTime.Utc }) =>
  CreatedInReach.make({
    ...item({ sku: of.sku, confirm: first, changedAt: O.some(of.at) }),
    row: 2,
    part: 0,
    version: "an-edit"
  })
const replacedItem = (of: { readonly sku: string; readonly version: string; readonly confirm: ConfirmId }) =>
  ReplacedInReach.make({
    ...item({ sku: of.sku, confirm: of.confirm, changedAt: O.some(early) }),
    version: of.version,
    replacedBy: "the-replace"
  })

describe("what a take-back would do, from the model's rows", () => {
  it("answers nothing for an import the model holds no confirm of", () => {
    assertNone(takeBackPreviewOf(TakeBackReach.make({ confirms: [], created: [], replaced: [] })))
  })

  it("lists a confirm whose items are still being written, and counts nothing of it", () => {
    const writing = ConfirmStanding.make({ id: first, created: O.none(), removed: O.none() })
    const read = takeBackPreviewOf(
      TakeBackReach.make({ confirms: [writing], created: [untouched({ sku: "BLT-1", confirm: first })], replaced: [] })
    )
    expect(O.map(read, (one) => [one.confirms, one.removable, one.changedCount])).toEqual(O.some([[first], 0, 0]))
  })

  it("removes what is on its create's version and names what is on another", () => {
    const read = takeBackPreviewOf(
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
    const givenBack = CreatedInReach.make({
      ...item({ sku: "BLT-1", confirm: first, changedAt: O.some(early) }),
      row: 2,
      part: 0,
      version: `${first}/2/0`
    })
    const read = takeBackPreviewOf(
      TakeBackReach.make({ confirms: [inForce(first)], created: [givenBack], replaced: [] })
    )
    expect(O.map(read, (one) => [one.removable, one.changedCount])).toEqual(O.some([1, 0]))
  })

  it("puts back what is on the version its replace made and names what moved on", () => {
    const read = takeBackPreviewOf(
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
    const read = takeBackPreviewOf(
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
    const read = takeBackPreviewOf(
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
})
