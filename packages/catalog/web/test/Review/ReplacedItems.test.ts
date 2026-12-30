/**
 * What a refused confirm lists beside its sentence: each stored item the import would replace, with every value that
 * differs as Items holds it now and as the file has it, so the person sees what they would write over.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { heldBackSentence } from "@inventory/catalog-web/Import/ImportWords.rules"
import { replacingSentence } from "@inventory/catalog-web/Review/ReplacedItems.rules"

describe("what a refused confirm would replace", () => {
  it("names the SKU, then each value as Items holds it and as the file has it", () => {
    expect(
      replacingSentence({
        words: englishWords,
        sku: "SHH-9574",
        stored: [
          { field: "name", stored: "Oak Foam Insert, edited", file: "Oak Foam Insert XL" },
          { field: "unitCost", stored: "12.33", file: "" }
        ]
      })
    ).toBe(
      "SHH-9574: Name is “Oak Foam Insert, edited” in Items, “Oak Foam Insert XL” in this file; Unit cost is “12.33” in Items, empty in this file"
    )
  })

  it("says the server's sentence when a stored item changed, and today's words when the import did", () => {
    const said =
      "SHH-9574 (Oak Foam Insert) changed since this review, so nothing was changed. Look at it again before you confirm."
    expect([
      heldBackSentence({
        why: { read: true, apart: 0, said: O.some(said), ahead: false },
        words: englishWords
      }),
      heldBackSentence({
        why: { read: false, apart: 0, said: O.none(), ahead: false },
        words: englishWords
      }),
      // The rows on screen are the newest already: nothing changed under the person.
      ...A.map([false, true], (read) =>
        heldBackSentence({ why: { read, apart: 0, said: O.none(), ahead: true }, words: englishWords })
      )
    ]).toEqual([
      said,
      "Nothing was imported: the import changed while you were reviewing. Its newer version is being read; import again once it is shown.",
      "Nothing was imported yet: the import is still being read. Press Import again in a moment.",
      "Nothing was imported yet: the import is still being read. Press Import again in a moment."
    ])
  })
})
