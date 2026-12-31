/**
 * What the Review step holds for one import besides the catalog's live review: the reader it words the review in, its
 * last suggestions, what the review is worked out from (the staged rows and the model's read of the import), the fix
 * groups the person unticked, and how a confirm made lets the kept review go. The one thing not to break: the review
 * is worked out from what the model stores, never from the import's older view.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { review } from "@inventory/catalog-domain/Review/Review.rules"
import { itemsOfRow } from "@inventory/catalog-domain/Review/Review.rules"
import { apiNow } from "@inventory/client/Api.runtime"
import { member } from "@inventory/client/Member.atoms"
import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"
import type { Member } from "@inventory/kernel/Member"
import { dropFile } from "@inventory/review/SavedProgress/SavedFile.browser"
import { progressOf, progressUnticked } from "@inventory/review/SavedProgress/SavedProgress.atoms"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { catalogRuntime } from "../Catalog.runtime.ts"
import { importTableOf } from "../Import/ImportView.atoms.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"
import { ConfirmHold } from "./values/ConfirmHold.value.ts"
import { ReviewLocal } from "./values/ReviewLocal.value.ts"

/**
 * The current Review reader’s message renderer and number and date formatters.
 *
 * @category constants
 */
export const reviewReader = Atom.make((get) => ({ words: get(readerWording), formatters: get(readerFormatters) }))

/**
 * Holds the undo history and latest suggestions for one import. Each import starts with both empty.
 *
 * @category constructors
 */
export const reviewLocalOf = perKey((_id: ImportId) => Atom.make(ReviewLocal.make({})))

/**
 * Where each import's confirm stands in this tab: kept while a confirm is out, whatever screen is drawn.
 *
 * @category constructors
 */
export const holdOf = perKey((_id: ImportId) => Atom.make(ConfirmHold.make({})).pipe(Atom.keepAlive))

/** True when the two are the same object or hold the same values. */
const sameValues: {
  (next: unknown): (before: unknown) => boolean
  (before: unknown, next: unknown): boolean
} = dual(2, (before: unknown, next: unknown): boolean => before === next || Eq.equals(before, next))

/**
 * What the review is worked out from, besides the decisions: the staged rows, and the choices, stored items, created
 * rows and suggestions of the model's read of the import (`ImportReview`).
 *
 * **Details**
 *
 * Kept as the same object while those parts hold the same values, so the read that follows each act does not work out
 * 50,000 rows again. The parts are compared by value, not by object: each read comes back decoded anew, every part a
 * new object. The staged rows never change and are compared as the object they are.
 *
 * While this tab's confirm is out, the picture the person pressed Import on stays. The items are being written then, and
 * a read taken meanwhile holds them as already there: the review would say the file brings nothing new.
 *
 * @category constructors
 */
export const reviewInputOf = perKey((id: ImportId) =>
  Atom.readable((get): O.Option<ReviewInput> => {
    const read = AsyncResult.value(get(importReviewOf(id)))
    const table = AsyncResult.value(get(importTableOf(id)))
    const held = O.flatten(get.self<O.Option<ReviewInput>>())
    if (get(holdOf(id)).out && O.isSome(held)) return held
    if (O.isNone(read) || O.isNone(table)) return O.none()
    const next: ReviewInput = {
      formatters: get(readerFormatters),
      table: table.value,
      choices: read.value.choices,
      storedItems: read.value.storedItems,
      takenKeys: read.value.takenKeys,
      // The rows an earlier confirm of this import created: each is already there.
      createdIds: read.value.createdIds,
      // The stored suggestions, as the server reads them at the confirm: each is a proposal on its row.
      suggestions: read.value.suggestions,
      // Each row is read as items the way the server reads it at the confirm.
      itemsOf: itemsOfRow
    }
    const same = O.exists(
      held,
      (before) =>
        before.table === next.table &&
        before.formatters === next.formatters &&
        sameValues(before.choices, next.choices) &&
        sameValues(before.storedItems, next.storedItems) &&
        sameValues(before.takenKeys, next.takenKeys) &&
        sameValues(before.createdIds, next.createdIds) &&
        sameValues(before.suggestions, next.suggestions)
    )
    return same ? held : O.some(next)
  })
)
/**
 * The inputs used to rebuild a review before applying its decisions.
 *
 * @category models
 */
export type ReviewInput = Omit<Parameters<typeof review>[0], "decisions" | "table"> & { readonly table: StagedTable }

/** The scope this browser keeps one import's review under, for the person signed in; none while nobody is. */
const scopeFor: {
  (id: ImportId): (signedIn: O.Option<Member>) => O.Option<ProgressScope>
  (signedIn: O.Option<Member>, id: ImportId): O.Option<ProgressScope>
} = dual(2, (signedIn: O.Option<Member>, id: ImportId): O.Option<ProgressScope> =>
  signedIn.pipe(
    O.map((actor) => ({ organizationId: actor.organizationId, memberId: actor.id, screen: `import:${id}` }))
  )
)

/**
 * A confirm made ends the review's kept progress for the person signed in: its unticked rows and the file kept
 * beside it do not come back on the next visit.
 *
 * @category programs
 */
export const forgetReview = (input: { readonly registry: AtomRegistry.AtomRegistry; readonly id: ImportId }): void => {
  const scope = scopeFor(input.registry.get(member), input.id)
  input.registry.set(progressOf(scope), O.none())
  O.map(scope, (scope) =>
    catalogRuntime().runFork(
      dropFile(scope).pipe(Effect.ignore({ log: "Debug", message: "The kept file could not be removed" }))
    )
  )
}

/**
 * The fix groups the person unticked on one import's review, kept with the rest of its saved progress.
 *
 * @category constructors
 */
export const reviewUntickedOf = perKey((id: ImportId) =>
  progressUnticked(
    Atom.map(member, (signedIn) => scopeFor(signedIn, id)),
    apiNow
  )
)
