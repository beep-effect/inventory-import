/**
 * What a match did to a field, as the line above the review leads with it: with the name of whoever matched, or, for a
 * match whose event has no recorded name, the same words with the name dropped (Benjamin, 2026-11-30, "The same
 * words, no name").
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { matchSentence } from "@inventory/catalog-web/Draft/LeftOver.rules"

describe("what a match did to a field", () => {
  it("names whoever matched, when the name was recorded", () => {
    const by = O.some("Marcus")
    expect(matchSentence({ by, field: "sku", matched: O.none(), reads: O.some(true), words: englishWords })).toBe(
      "Marcus matched SKU again"
    )
    expect(matchSentence({ by, field: "sku", matched: O.none(), reads: O.some(false), words: englishWords })).toBe(
      "Marcus cleared the column of SKU"
    )
    expect(
      matchSentence({ by, field: "sku", matched: O.some("name"), reads: O.some(false), words: englishWords })
    ).toBe("Marcus gave the column of SKU to Name")
    expect(matchSentence({ by, field: "sku", matched: O.some("name"), reads: O.some(true), words: englishWords })).toBe(
      "Marcus gave the column of SKU to Name, and SKU now reads another"
    )
  })

  it("keeps the same words and drops only the name, when none was recorded", () => {
    const by = O.none()
    expect(matchSentence({ by, field: "sku", matched: O.none(), reads: O.some(true), words: englishWords })).toBe(
      "SKU was matched again"
    )
    expect(matchSentence({ by, field: "sku", matched: O.none(), reads: O.none(), words: englishWords })).toBe(
      "SKU was matched again"
    )
    expect(matchSentence({ by, field: "sku", matched: O.none(), reads: O.some(false), words: englishWords })).toBe(
      "The column of SKU was cleared"
    )
    expect(
      matchSentence({ by, field: "sku", matched: O.some("name"), reads: O.some(false), words: englishWords })
    ).toBe("The column of SKU was given to Name")
    expect(matchSentence({ by, field: "sku", matched: O.some("name"), reads: O.some(true), words: englishWords })).toBe(
      "The column of SKU was given to Name, and SKU now reads another"
    )
  })
})
