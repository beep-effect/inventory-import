import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { takenPartsSentence } from "@inventory/catalog-web/Review/TakeBack.rules"

it("names the first ten rows a match took a decision from, and counts them all", () => {
  const rows = A.makeBy(205, (index) => `row-${index + 2}`)
  const said = takenPartsSentence({
    lead: "Dana Whitfield matched Unit again",
    kind: "Accept",
    count: rows.length,
    rows,
    words: englishWords
  })
  expect(said).toBe(
    "Dana Whitfield matched Unit again: 205 accepted proposals were taken back, on rows 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 and 195 more."
  )
})
