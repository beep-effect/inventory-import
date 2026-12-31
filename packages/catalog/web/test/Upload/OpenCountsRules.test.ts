/**
 * What a card says is left to decide, for each state of its count: the plain sentence only for a count that stands.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { wasLeftToDecide } from "@inventory/catalog-web/Import/ImportWords.rules"
import { CardCount, answered, countSentence, owedAgain, refused } from "@inventory/catalog-web/Upload/OpenCounts.rules"

import { viewAt } from "../support/catalog.ts"

const progress = { ...viewAt({}).progress, decision: 24, cannot: 21, rows: 200 }
const old = O.some(progress)
const none = O.none<typeof progress>()

describe("what a card says of its count", () => {
  it("says a count that stands plainly, and one from before as what it was", () => {
    const said = (card: CardCount) => countSentence({ card: O.some(card), uploading: false })
    expect(said(CardCount.Counted({ progress, change: 1 }))).toBe(
      "24 of 200 rows need a decision, 21 cannot be imported"
    )
    expect(said(CardCount.Counting({ since: 0, old }))).toBe(
      "24 of 200 rows needed a decision, 21 could not be imported. Counting again."
    )
    expect(said(CardCount.Waiting({ since: 0, old }))).toBe(
      "24 of 200 rows needed a decision, 21 could not be imported. Not counted again yet."
    )
    expect(said(CardCount.Counting({ since: 0, old: none }))).toBe("Counting the rows left to decide")
    expect(said(CardCount.Waiting({ since: 0, old: none }))).toBe("Not counted yet")
    expect(said(CardCount.Failed())).toBe("The rows left to decide could not be counted")
  })

  it("says during an upload that the count comes after it", () => {
    const said = (before: typeof none) =>
      countSentence({ card: O.some(CardCount.Waiting({ since: 0, old: before })), uploading: true })
    expect(said(none)).toBe("Counted after the upload")
    expect(said(old)).toBe(
      "24 of 200 rows needed a decision, 21 could not be imported. Counted again after the upload."
    )
    expect(countSentence({ card: O.none(), uploading: true })).toBe("Counted after the upload")
  })

  it("says in the past what an old count found", () => {
    expect(wasLeftToDecide({ decision: 0, cannot: 0, rows: 200 })).toBe("Nothing was left to decide")
    expect(wasLeftToDecide({ decision: 0, cannot: 1, rows: 1 })).toBe("1 of 1 row could not be imported")
    expect(wasLeftToDecide({ decision: 1, cannot: 0, rows: 200 })).toBe("1 of 200 rows needed a decision")
  })
})

describe("which answer settles a count", () => {
  const counting = CardCount.Counting({ since: 3, old: none })
  const view = viewAt({ progress, change: 2 })

  it("is one to a request that left after the count was owed", () => {
    expect(answered({ sent: 4, view })(counting)).toEqual(CardCount.Counted({ progress, change: 2 }))
    expect(answered({ sent: 3, view })(counting)).toEqual(CardCount.Waiting({ since: 3, old }))
    expect(refused({ before: 3, landed: 4 })(counting)).toEqual(CardCount.Failed())
    expect(refused({ before: 2, landed: 3 })(counting)).toEqual(CardCount.Waiting({ since: 3, old: none }))
  })

  it("is given up when no request could leave", () => {
    expect(refused({ before: 3, landed: 3 })(counting)).toEqual(CardCount.Failed())
  })

  it("keeps the count it had when it is owed again", () => {
    expect(owedAgain(5)(CardCount.Counted({ progress, change: 2 }))).toEqual(CardCount.Waiting({ since: 5, old }))
    expect(owedAgain(5)(counting)).toEqual(CardCount.Counting({ since: 5, old: none }))
    expect(owedAgain(5)(CardCount.Failed())).toEqual(CardCount.Waiting({ since: 5, old: none }))
  })
})
