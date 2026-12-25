/**
 * What a draft keeps of its matches' take-backs (every entry while the import is open, counted only by the rows it can
 * name), and what a judgement read and whether it is still so. What a match takes back is tested in the model's reader
 * (`OutOfForce.test.ts`); the match is the model's `MatchColumn`, so no case here sends one.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { stillAsRead, takenBackOfMatch, withTakeBacks } from "@inventory/catalog-domain/Import/Rematch.rules"
import { ItemsAsRead, noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"

import { as } from "./support.ts"

describe("what a draft keeps of its matches' take-backs", () => {
  const entry = (revision: number): MatchTakeBack =>
    MatchTakeBack.make({
      revision,
      by: "Dana Whitfield",
      field: "unitCost",
      kind: "Accept",
      count: 1,
      rows: [RowId.make("row-2")],
      matched: O.none(),
      reads: O.none(),
      saved: O.none()
    })
  it("keeps every entry while the import is open: a 101st does not let go of the first", () => {
    const kept = A.makeBy(100, (index) => entry(index + 1))
    const after = withTakeBacks({ kept, added: [entry(101)] })
    expect([after.length, A.head(after), A.last(after)]).toEqual([101, O.some(entry(1)), O.some(entry(101))])
  })

  it("counts only the rows it can name: a taken-back key that is not a row id is neither counted nor named", () => {
    const entries = takenBackOfMatch({
      revision: 13,
      by: "Dana Whitfield",
      matched: "sku",
      reads: () => true,
      savedAt: { "row-9": 11, "row-4": 6 },
      notApplied: [
        StaleAccept.make({ rowId: "row-9", field: "sku", kind: "Stored" }, { disableChecks: true }),
        StaleAccept.make({ rowId: "not-a-row", field: "sku", kind: "Stored" }, { disableChecks: true }),
        StaleAccept.make({ rowId: "row-4", field: "sku", kind: "Stored" }, { disableChecks: true }),
        // A field and kind with no row the screen can show has no entry at all.
        StaleAccept.make({ rowId: "row-0", field: "uom", kind: "Accept" }, { disableChecks: true })
      ]
    })
    expect(A.map(entries, (taken) => [taken.field, taken.kind, taken.count, taken.rows, taken.saved])).toEqual([
      ["sku", "Stored", 2, ["row-4", "row-9"], O.some({ "row-4": 6, "row-9": 11 })]
    ])
  })
})

describe("what a judgement read, and whether it is still so", () => {
  const item = { id: "00000000-0000-4000-8000-000000000401", sku: "AAA-0002", revision: 1 }
  const suggestion = "00000000-0000-4000-8000-000000000402"
  const read = ItemsAsRead.cases.Performed.make({
    keys: ["AAA-0002"],
    items: [{ id: ItemId.make(item.id), revision: 1 }],
    created: [{ rowNumber: 3, part: 0 }],
    suggestions: [SuggestionId.make(suggestion)]
  })
  const now = { items: [item], created: [{ rowNumber: 3, part: 0 }], suggestions: [suggestion] }

  it("is a schema of its own: an item's id is an ItemId, and nothing read is a value it built", () => {
    expect([ItemsAsRead.is(read), ItemsAsRead.is(noItemsRead), noItemsRead.asked]).toEqual([true, true, false])
    expect(ItemsAsRead.is(Struct.assign(read, { items: [{ id: "item-1", revision: 1 }] }))).toBe(false)
  })

  it("is still so only while the items, the created rows and the suggestions it read are all as read", () => {
    const states = [
      now,
      { ...now, items: [{ ...item, revision: 2 }] },
      { ...now, created: [] },
      { ...now, suggestions: [suggestion, "00000000-0000-4000-8000-000000000403"] }
    ]
    expect(A.map(states, stillAsRead(read))).toEqual([true, false, false, false])
    // Nothing read: nothing is checked.
    expect(stillAsRead(noItemsRead)({ ...now, created: [] })).toBe(true)
  })
})
