/**
 * What the offline review may say from this browser's copy of the inventory. A missing item is only absent when the
 * copy is verified and was asked for that very SKU. In every other case the check of the row is still pending.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Eq from "effect/Equal"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { Coverage } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { englishReason, englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Review, ReviewedRow } from "@inventory/catalog-domain/Review/Review.rules"
import { differenceLine, noHistory, review, shownDifferences } from "@inventory/catalog-domain/Review/Review.rules"

/**
 * The copy's last answer: the stored items it found, how far it can be trusted, and the SKU keys it was asked for. The
 * draft on screen may have moved on since, so a row is matched by its key.
 *
 * @category models
 */
export interface Comparison {
  readonly coverage: Coverage
  readonly items: ReadonlyArray<ItemFields>
  readonly asked: HashSet.HashSet<string>
}

export type InventoryCopy = Data.TaggedEnum<{
  readonly NotOffered: {}
  readonly Unanswered: {}
  readonly Answered: { readonly answer: Comparison }
}>
/**
 * What the review knows of this browser's copy of the inventory: there is none to ask, it has not answered yet, or it
 * answered. Only an answer can say that the copy never synced.
 *
 * @category models
 */
export const InventoryCopy = Data.taggedEnum<InventoryCopy>()

/**
 * Tell a copy that has not answered from one that is not offered. A first question that failed counts as no answer.
 *
 * @category constructors
 */
export const inventoryCopy = (input: {
  readonly offered: boolean
  readonly last: O.Option<Comparison>
}): InventoryCopy => {
  if (!input.offered) return InventoryCopy.NotOffered()
  return O.match(input.last, {
    onNone: () => InventoryCopy.Unanswered(),
    onSome: (answer) => InventoryCopy.Answered({ answer })
  })
}

interface OfflineDraft {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly decisions: SavedDecisions
}

interface Asked extends OfflineDraft {
  readonly storedItems: ReadonlyArray<ItemFields>
}

/** The last review of each file. A file nothing else holds takes its review along. */
const reviews = new WeakMap<StagedTable, { readonly asked: Asked; readonly found: Review }>()

const reviewKnown = ({ choices, decisions, table }: OfflineDraft) =>
  O.fromUndefinedOr(reviews.get(table)).pipe(
    O.filter(({ asked }) => asked.choices === choices && asked.decisions === decisions)
  )

/**
 * The review of a draft on this device, worked out once for a revision and an answer of the copy.
 *
 * **Details**
 *
 * A long file takes seconds, and the page draws one revision several times: when a save starts, when it ends and at
 * each answer of the copy. An answer that says the same as the last one changes nothing.
 *
 * **Gotchas**
 *
 * The review is kept for the draft as it was read. A draft that is read again, after a reconnect, a takeover or a press
 * about sharing, is another object, and is reviewed again.
 *
 * @category getters
 */
export const offlineReview = (asked: Asked): Review => {
  const known = reviewKnown(asked).pipe(O.filter((last) => Eq.equals(last.asked.storedItems, asked.storedItems)))
  if (O.isSome(known)) return known.value.found
  const found = review({ ...asked, formatters: englishReviewFormatters, ...noHistory })
  reviews.set(asked.table, { asked, found })
  return found
}

/** The longest SKU key an item can have. A longer one is no item's, so there is nothing to ask. */
const longestKey = 64

const askable = (key: string): boolean => Str.isNonEmpty(key) && key.length <= longestKey

/**
 * The SKU keys of a draft's rows, each once, as the review reads them.
 *
 * **Details**
 *
 * `storedItems` are those of the copy's last answer. They change no key. The review on screen is drawn with them right
 * after, and is then the one worked out here.
 *
 * @category getters
 */
export const comparedKeys = (asked: Asked): ReadonlyArray<string> => {
  const { rows } = O.match(reviewKnown(asked), {
    onNone: () => offlineReview(asked),
    onSome: ({ found }) => found
  })
  return A.dedupe(
    A.filter(
      A.map(rows, (row) => skuKey({ sku: row.values.sku })),
      askable
    )
  )
}

/**
 * Whether the inventory check of a row is still to come: no stored item was found for it, and the copy cannot say
 * that there is none.
 *
 * @category predicates
 */
export const checkPending = (input: { readonly copy: InventoryCopy; readonly row: ReviewedRow }): boolean => {
  const { copy, row } = input
  if (O.isSome(row.comparedSku)) return false
  if (!InventoryCopy.$is("Answered")(copy)) return true
  const { asked, coverage } = copy.answer
  const key = skuKey({ sku: row.values.sku })
  return !Coverage.guards.Verified(coverage) || (askable(key) && !HashSet.has(asked, key))
}

/**
 * Why a row has its provisional outcome. A stored item that differs is shown with both values, and nothing here offers
 * to replace it: that choice waits for the check online.
 *
 * @category formatting
 */
export const provisionalReasons = (row: ReviewedRow): string =>
  A.join(
    A.map(row.reasons, (reason) =>
      RowReason.guards.StoredDiffers(reason)
        ? `${A.join(A.map(shownDifferences(row.stored, row.values.uom), differenceLine), "; ")}.`
        : englishReason(reason)
    ),
    " "
  )
