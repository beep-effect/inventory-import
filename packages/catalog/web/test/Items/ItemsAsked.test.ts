/**
 * What the Items page says instead of asking the server: a search or a filter in the address longer than the server
 * takes is named with its limit and its length, and one that fits says nothing, so the page asks as usual.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { maxFilterText } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { maxSearch } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"
import { filterTooLongSentence, searchTooLongSentence } from "@inventory/catalog-web/Items/ItemsAsked.rules"

describe("a question the Items page does not ask", () => {
  it("is a search past the box's limit, said with its length", () => {
    assertNone(searchTooLongSentence(Str.repeat(maxSearch)("x")))
    expect(searchTooLongSentence(Str.repeat(maxSearch + 1)("x"))).toEqual(
      O.some("A search can be at most 200 characters; this one has 201.")
    )
  })

  it("is a filter whose text, alone or in a list, is past the limit, said with the longest", () => {
    assertNone(filterTooLongSentence([{ value: Str.repeat(maxFilterText)("x") }, { value: ["a", "b"] }]))
    expect(filterTooLongSentence([{ value: "bolt" }, { value: ["a", Str.repeat(maxFilterText + 5)("x")] }])).toEqual(
      O.some("A filter can compare at most 200 characters; one here has 205.")
    )
  })
})
