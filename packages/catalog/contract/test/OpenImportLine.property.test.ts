/**
 * One open import as the first screen's list sends it: every line the schema generates is valid, and is sent and read
 * back as itself. The list leaves out what is counted from the rows of a file.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"

const line = new TestSchema.Asserts(OpenImportLine)
const sent: OpenImportLine.Encoded = {
  id: "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61",
  fileName: "items_messy.csv",
  startedBy: "Dana Whitfield",
  createdAt: "2026-11-19T05:06:15.445Z",
  rowCount: 200,
  change: 3,
  history: [],
  itemsStored: false
}

describe("an open import in the first screen's list", () => {
  it("generates only valid lines", () => line.arbitrary().verifyGeneration())

  it.effect("is sent and read back as itself", () => line.verifyRoundTripEffect())

  it.effect(
    "carries no number of rows left to decide",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const read = yield* OpenImportLine.decodeEffect(sent)
      expect(Struct.keys(read)).toEqual(R.keys(sent))
    })
  )

  it.effect("refuses a line that does not say whether an item it wrote is stored", () =>
    line.decoding().failEffect(R.remove({ ...sent }, "itemsStored"), 'Missing key\n  at ["itemsStored"]')
  )
})
