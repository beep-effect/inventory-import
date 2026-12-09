/**
 * The line under the Items title: how many items the page found, of how many there are, and how they are ordered.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { maxSearchWords } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"
import { countSentence } from "@inventory/catalog-web/Items/ItemsPage.rules"

describe("the Items count line", () => {
  it("counts the items found, and of how many when a search or filter narrowed them", () => {
    expect(countSentence({ total: 1, all: O.some(1), bestFirst: false, leftOut: 0 })).toBe("1 item")
    expect(countSentence({ total: 1200, all: O.none(), bestFirst: false, leftOut: 0 })).toBe("1,200 items")
    expect(countSentence({ total: 3, all: O.some(40), bestFirst: false, leftOut: 0 })).toBe("3 of 40 items")
  })

  it("says the order of a search and the words it left out", () => {
    expect(countSentence({ total: 3, all: O.some(40), bestFirst: true, leftOut: 2 })).toBe(
      `3 of 40 items, best matches first; searched by the first ${maxSearchWords} words`
    )
    expect(countSentence({ total: 0, all: O.some(40), bestFirst: true, leftOut: 0 })).toBe("0 of 40 items")
  })
})
