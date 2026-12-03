/**
 * What a confirm will do with each item of a file, worked out from the review before anything is written. The one
 * thing not to break: the plan is the review's verdict and nothing else. A row is planned as ready only where the
 * review made an item for it, so the store can never be handed an item the screen refused.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { englishReason } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { changeDecidedBy } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { maxReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { DisplayName } from "@inventory/kernel/Text"

import { saidParts } from "../Review/CellReading.rules.ts"
import type { Review } from "../Review/Review.rules.ts"
import { ReviewedRow, unreadReason } from "../Review/Review.rules.ts"
import { plural } from "../Words.rules.ts"
import { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import {
  PlannedAlready,
  PlannedChange,
  PlannedNotImported,
  PlannedReady,
  PlannedRow,
  PlannedUpdate,
  oneItemPart
} from "../values/PlannedRow.value.ts"
import { Sentence } from "./values/Sentence.value.ts"

// Whether a reason's sentence holds something to say (`Sentence`).
const isSentence = S.is(Sentence)

const notListed = (left: number): string => `${plural(left, "more problem is", "more problems are")} not listed here.`

/**
 * The most characters of one sentence a reason keeps whole when its sentences do not all fit. Far under `maxReason`,
 * so the first sentence is always said, whole or by its start.
 *
 * @category constants
 */
export const maxSentence = 600

/**
 * A row's reasons as the one reason a plan holds: joined by a space, and never past `maxReason` nor blank, whatever
 * the review said. The review keeps each sentence short (`said` in `CellReading.rules.ts`), so in practice they all
 * fit and the reason is every one of them; this holds the bound where the plan is made, so a confirm cannot fail on
 * the length of a reason. Where they do not all fit, a sentence longer than `maxSentence` is said by its start, ending
 * "…" (the start of the sentence, not of a value, so no length is given), and a sentence that would then still pass the
 * bound is left off, with every one after it, and the reason ends by saying how many.
 *
 * @category formatting
 * @example fitted(["Name is empty.", 'Category "Misc" is not one of the 5 categories.'])
 * // 'Name is empty. Category "Misc" is not one of the 5 categories.'
 */
export const fitted = (reasons: ReadonlyArray<string>): string =>
  A.match(A.filter(reasons, isSentence), {
    onEmpty: () => englishReason(unreadReason),
    onNonEmpty: (sentences) => {
      const whole = A.join(sentences, " ")
      if (whole.length <= maxReason) return whole
      const short = A.map(sentences, (sentence) =>
        sentence.length <= maxSentence ? sentence : saidParts(sentence).text
      )
      const shortened = A.join(short, " ")
      if (shortened.length <= maxReason) return shortened
      // Some sentence is left off, so the reason ends with the count: its room is kept free of every sentence.
      const room = maxReason - notListed(short.length).length - 1
      const kept = A.reduce(short, { text: "", taken: 0, full: false }, (held, sentence, index) => {
        if (held.full) return held
        const next = Str.isEmpty(held.text) ? sentence : `${held.text} ${sentence}`
        return next.length <= room ? { text: next, taken: index + 1, full: false } : { ...held, full: true }
      })
      return `${kept.text} ${notListed(short.length - kept.taken)}`
    }
  })

/** The English sentence the outcome stores until it can store review cases. */
const storedReason = (reasons: ReadonlyArray<RowReason>): string => fitted(A.map(reasons, englishReason))

/** The row whose decision left this one out: its own, or the kept row it is left out for. */
const leftOutBy = (row: { readonly id: string; readonly leftOutFor: O.Option<string> }): string =>
  O.match(row.leftOutFor, { onNone: () => row.id, onSome: (kept) => kept })

/**
 * The rows of a plan that write an item: the new ones and the replacements.
 *
 * @category getters
 */
export const plannedItems = (
  plan: ConfirmPlan
): ReadonlyArray<Extract<PlannedRow, { readonly status: "Ready" | "Update" }>> =>
  A.filter(plan.rows, PlannedRow.isAnyOf(["Ready", "Update"]))

/**
 * The plan of a confirm, from the review as it stands. A ready row is created, or replaces the stored item when the
 * person chose that; a row already there is skipped; a row left out says who left it out (`authors` holds who
 * decided each row; a row left out because another was kept names who decided the kept row), and a row still waiting says nobody settled it. A decision nobody is recorded for, or whose
 * stored name is too long or empty to show, names no one: the person who confirms is never named in their place
 * (Benjamin, 2026-11-26).
 *
 * @category getters
 */
export const confirmPlan = (input: {
  readonly draft: ImportId
  readonly review: Review
  readonly authors: Readonly<Record<string, string>>
}): ConfirmPlan => {
  const { review, authors } = input
  const who = (rowId: string): O.Option<DisplayName> => O.flatMap(R.get(authors, rowId), S.decodeOption(DisplayName))
  const rows = A.map(review.rows, (row): PlannedRow => {
    const at = {
      rowNumber: row.rowNumber,
      part: O.match(row.part, { onNone: () => oneItemPart, onSome: (part) => part.number }),
      sku: row.values.sku,
      name: row.values.name
    }
    // Every problem of the row, so the not-imported rows and their download name each one.
    const why = storedReason(row.reasons)
    if (ReviewedRow.guards.Ready(row)) {
      const made = {
        ...at,
        item: row.item.value,
        changes: A.map(row.changes, (change) =>
          PlannedChange.make({
            change,
            decidedByName: changeDecidedBy(change) === "Person" ? who(row.id) : O.none()
          })
        )
      }
      return row.update ? PlannedUpdate.make(made) : PlannedReady.make(made)
    }
    if (ReviewedRow.guards.Already(row)) return PlannedAlready.make({ ...at, reason: why })
    return PlannedNotImported.make({
      ...at,
      reason: why,
      // A row left out because another was kept holds no decision: whoever decided the kept row left it out.
      decidedBy: ReviewedRow.guards.Out(row)
        ? DecidedBy.cases.Person.make({ name: who(leftOutBy(row)) })
        : DecidedBy.cases.Nobody.make({})
    })
  })
  return ConfirmPlan.make({ draft: input.draft, rows })
}
