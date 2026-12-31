/**
 * How far the first screen is with counting the rows left to decide of each open import, and what each card says of
 * its own. The rule this file protects: the plain sentence is said only of a count the server gave since the import was
 * last owed one. A count from before is said in the past tense, beside what is being done about it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { leftToDecide, wasLeftToDecide } from "../Import/ImportWords.rules.ts"

/** How many rows wait for a decision, and how many cannot be imported, as the import's own view says it. */
type Progress = ImportView["progress"]

export type CardCount = Data.TaggedEnum<{
  readonly Waiting: { readonly since: number; readonly old: O.Option<Progress> }
  readonly Counting: { readonly since: number; readonly old: O.Option<Progress> }
  readonly Counted: { readonly progress: Progress; readonly change: number }
  readonly Failed: {}
}>
/**
 * One card's count: owed and waiting its turn, being counted, counted, or not to be had.
 *
 * **Details**
 *
 * `since` numbers the last request that had left when the count was owed: only the answer to a later one settles it.
 * `old` is the count the tab held before.
 *
 * @category models
 */
export const CardCount = Data.taggedEnum<CardCount>()

/** The sentence about a count that landed, and whose count it was. */
type Landed = { readonly id: ImportId; readonly text: string }

/**
 * Every card's count, and the sentence about the last one that landed, for a reader who does not see the cards.
 *
 * @category models
 */
export type OpenCounts = {
  readonly cards: HashMap.HashMap<ImportId, CardCount>
  readonly landed: O.Option<Landed>
}

/**
 * No card, and nothing said.
 *
 * @category constants
 */
export const noCounts: OpenCounts = { cards: HashMap.empty(), landed: O.none() }

/**
 * The change a view was read at, as a removal would name it: what a listed import's change is compared with.
 *
 * @category getters
 */
export const changeOf = (view: ImportView): number =>
  O.match(view.press, { onNone: () => view.change, onSome: () => pressOf(view.press).seen })

/**
 * The card once its import may have changed: owed a count again, with the count it had as the old one. One that is
 * being counted goes on, and is counted again if the request that is out had left by then.
 *
 * @category combinators
 */
export const owedAgain =
  (since: number) =>
  (card: CardCount): CardCount =>
    CardCount.$match(card, {
      Waiting: ({ old }) => CardCount.Waiting({ since, old }),
      Counting: ({ old }) => CardCount.Counting({ since, old }),
      Counted: ({ progress }) => CardCount.Waiting({ since, old: O.some(progress) }),
      Failed: () => CardCount.Waiting({ since, old: O.none() })
    })

/**
 * The card whose turn it is.
 *
 * @category combinators
 */
export const beingCounted = (card: CardCount): CardCount =>
  CardCount.$is("Waiting")(card) ? CardCount.Counting({ since: card.since, old: card.old }) : card

/**
 * The card after an answer to request number `sent`: counted, or owed still when that request had left before the count
 * was owed.
 *
 * @category combinators
 */
export const answered =
  (input: { readonly sent: number; readonly view: ImportView }) =>
  (card: CardCount): CardCount => {
    if (!CardCount.$is("Counting")(card)) return card
    return input.sent > card.since
      ? CardCount.Counted({ progress: input.view.progress, change: changeOf(input.view) })
      : CardCount.Waiting({ since: card.since, old: O.some(input.view.progress) })
  }

/**
 * The card after its count failed: said to have failed, or owed still when the request that ended (`landed`) had left
 * before the count was owed. Where no request ended at all (`landed` is what it was before), none could leave, and it
 * is said to have failed: asking on would never end.
 *
 * @category combinators
 */
export const refused =
  (input: { readonly before: number; readonly landed: number }) =>
  (card: CardCount): CardCount => {
    if (!CardCount.$is("Counting")(card)) return card
    return input.landed > card.since || input.landed === input.before ? CardCount.Failed() : CardCount.Waiting(card)
  }

/**
 * Whose turn it is: the first import in the list that is owed a count.
 *
 * @category getters
 */
export const nextOwed =
  (listed: ReadonlyArray<ImportId>) =>
  (cards: OpenCounts["cards"]): O.Option<ImportId> =>
    A.findFirst(listed, (id) => O.exists(HashMap.get(cards, id), CardCount.$is("Waiting")))

const waitingSentence = (input: { readonly old: O.Option<Progress>; readonly uploading: boolean }): string =>
  O.match(input.old, {
    onNone: () => (input.uploading ? "Counted after the upload" : "Not counted yet"),
    onSome: (old) =>
      `${wasLeftToDecide(old)}. ${input.uploading ? "Counted again after the upload." : "Not counted again yet."}`
  })

/**
 * What a card says is left to decide on its file: the count, or what is being done to have it. One the queue does not
 * have yet waits its turn.
 *
 * @category formatting
 */
export const countSentence = (input: { readonly card: O.Option<CardCount>; readonly uploading: boolean }): string =>
  O.match(input.card, {
    onNone: () => waitingSentence({ old: O.none(), uploading: input.uploading }),
    onSome: CardCount.$match({
      Waiting: ({ old }) => waitingSentence({ old, uploading: input.uploading }),
      Counting: ({ old }) =>
        O.match(old, {
          onNone: () => "Counting the rows left to decide",
          onSome: (before) => `${wasLeftToDecide(before)}. Counting again.`
        }),
      Counted: ({ progress }) => leftToDecide(progress),
      Failed: () => "The rows left to decide could not be counted"
    })
  })

const hasLanded = (card: CardCount): boolean => CardCount.$is("Counted")(card) || CardCount.$is("Failed")(card)

/**
 * The sentence about the last count that landed, for as long as its card says the same: nothing once that card has left
 * the list or is owed a count again.
 *
 * @category formatting
 */
export const landedSentence = ({ cards, landed }: OpenCounts): string =>
  landed.pipe(
    O.filter(({ id }) => cards.pipe(HashMap.get(id), O.exists(hasLanded))),
    O.match({ onNone: () => "", onSome: ({ text }) => text })
  )
