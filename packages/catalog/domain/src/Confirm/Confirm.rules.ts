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

import { englishWords, fitReasonText } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { changeDecidedBy } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { recordedRowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { UnsettledOutcome } from "@inventory/catalog-contract/Import/values/UnsettledOutcome.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { DisplayName } from "@inventory/kernel/Text"

import { itemKeyOf } from "../Item/ItemText.schema.ts"
import type { ItemInstance } from "../Item/values/ItemInstance.value.ts"
import type { Review } from "../Review/Review.rules.ts"
import { ReviewedRow } from "../Review/Review.rules.ts"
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

/**
 * The English projection used by outstanding plans and digests.
 *
 * @category constants
 */
export const fitted = fitReasonText(englishWords)
/** The sentence-length limit used when fitting reasons into a Confirm plan. */
export {
  /**
   * The sentence-length limit used when fitting reasons into a Confirm plan.
   *
   * @category constants
   */
  maxSentence
} from "@inventory/catalog-contract/Import/RowReason.catalog"

/**
 * Keep the ordered facts for the result and its download, and, for a row nobody settled, the outcome the review gave
 * it (Needs a decision or Cannot import), so the result can name the parts of what was not imported.
 */
const storedReason = (row: ReviewedRow) =>
  OutcomeReason.cases.RowReasons.make({
    reasons: A.map(row.reasons, recordedRowReason),
    unsettled: O.liftPredicate(row.outcome, UnsettledOutcome.is)
  })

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
 * The items a plan writes in the organization, the new ones and the replacements, each once and keyed as the `Item`
 * aggregate keys it (`itemKeyOf` of the SKU's key).
 *
 * @category getters
 */
export const itemsWrittenBy = (input: {
  readonly organizationId: string
  readonly plan: ConfirmPlan
}): ReadonlyArray<ItemInstance> =>
  A.dedupe(
    A.map(plannedItems(input.plan), ({ item }) =>
      itemKeyOf({ organizationId: input.organizationId, sku: skuKey(item) })
    )
  )

/**
 * The plan of a confirm, from the review as it stands. A ready row is created, or replaces the stored item when the
 * person chose that; a row already there is skipped; a row left out says who left it out (`authors` holds who decided
 * each row; a row left out because another was kept names who decided the kept row), and a row still waiting says
 * nobody settled it. A decision nobody is recorded for, or whose stored name is too long or empty to show, names no
 * one: the person who confirms is never named in their place.
 *
 * @category getters
 */
export const confirmPlan = (input: {
  readonly draft: ImportId
  readonly review: Review
  readonly authors: R.ReadonlyRecord<string, string>
}): ConfirmPlan => {
  const { review, authors } = input
  const who = (rowId: string): O.Option<DisplayName> => O.flatMap(R.get(authors, rowId), DisplayName.decodeOption)
  const rows = A.map(review.rows, (row): PlannedRow => {
    const at = {
      rowNumber: row.rowNumber,
      part: O.match(row.part, { onNone: () => oneItemPart, onSome: (part) => part.number }),
      sku: row.values.sku,
      name: row.values.name
    }
    // Every problem of the row, so the not-imported rows and their download name each one.
    const why = storedReason(row)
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
