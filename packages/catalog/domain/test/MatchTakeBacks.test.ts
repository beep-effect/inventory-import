/**
 * What one match took back, part by part, then what a judgement of stored decisions read, and whether it is still so.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { stillAsRead } from "@inventory/catalog-domain/Import/Rematch.rules"
import { readAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { ItemsAsRead, noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"

import { headings, matchings, named, none, ownRows, pick, read, reviewed, to } from "./matchedColumns.ts"

describe("what one match took back, part by part", () => {
  const sku = matchings(reviewed, [[to("sku", "Alt code")]])

  it("a SKU re-match: the Replaces and Keep-storeds, and the keeps of one of two; an edit stands", () => {
    const found = read({
      columnsAt: sku,
      own: ownRows(
        {
          "row-3": { stored: "Replace" },
          "row-2": { stored: "Keep" },
          "row-4": { kept: true },
          "row-5": { out: true, kept: true },
          "row-6": { edits: { name: "Hemp Rope 10m" } }
        },
        0
      )
    })
    expect(named(found)).toEqual([
      ["row-3", "sku", "Stored", 1, none],
      ["row-2", "sku", "Stored", 1, none],
      ["row-4", "sku", "Twin", 1, none],
      ["row-5", "sku", "Twin", 1, none]
    ])
  })

  it("whether the field named reads a column after it: one that lost its column, and one given it back", () => {
    const columnsAt = matchings(reviewed, [[to("name", "uom")], [pick("name", O.none())]])
    const reads: {
      (field: Field): (matching: number) => boolean
      (matching: number, field: Field): boolean
    } = dual(2, (matching: number, field: Field): boolean =>
      O.isSome(readAt(columnsAt, { matching, columnCount: headings.length })(field))
    )
    const found = read({
      columnsAt,
      own: {
        ...ownRows({ "row-2": { accepted: ["uom", "name"] } }, 0),
        ...ownRows({ "row-3": { accepted: ["uom", "name"] } }, 1)
      }
    })
    expect(named(found)).toEqual([
      ["row-2", "uom", "Accept", 1, none],
      ["row-2", "name", "Accept", 1, none],
      ["row-3", "uom", "Accept", 2, none],
      ["row-3", "name", "Accept", 2, none]
    ])
    expect([reads(1, "name"), reads(1, "uom"), reads(2, "name"), reads(2, "uom")]).toEqual([true, false, false, true])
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
