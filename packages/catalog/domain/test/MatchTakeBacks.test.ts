/**
 * What one match took back, part by part.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { readAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"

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
