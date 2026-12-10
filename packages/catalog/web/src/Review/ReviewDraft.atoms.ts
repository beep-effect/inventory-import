/**
 * What the Review step holds for one import besides the server's view and the catalog's live review: the reader it
 * words the review in, its last suggestions, what the review is worked out from, the fix groups the person unticked,
 * and how a confirm made lets the kept review go.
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

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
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
import { importTableOf, importViewOf } from "../Import/ImportView.atoms.ts"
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

/** The view's answer, once there is one. */
const viewOf: {
  (id: ImportId): (get: Atom.AtomContext) => O.Option<ImportView>
  (get: Atom.AtomContext, id: ImportId): O.Option<ImportView>
} = dual(2, (get: Atom.AtomContext, id: ImportId): O.Option<ImportView> => AsyncResult.value(get(importViewOf(id))))

/** True when the two are the same object or hold the same values. */
const sameValues: {
  (next: unknown): (before: unknown) => boolean
  (before: unknown, next: unknown): boolean
} = dual(2, (before: unknown, next: unknown): boolean => before === next || Eq.equals(before, next))

/**
 * What the review is worked out from, besides the decisions: kept as the same object while those parts of the view
 * hold the same values, so a new revision of the import does not work out 50,000 rows again. The parts are compared by
 * value, not by object: an import read again comes back decoded anew, every part a new object. The staged rows never
 * change and are compared as the object they are.
 *
 * @category constructors
 */
export const reviewInputOf = perKey((id: ImportId) =>
  Atom.readable((get): O.Option<ReviewInput> => {
    const view = viewOf(get, id)
    const table = AsyncResult.value(get(importTableOf(id)))
    if (O.isNone(view) || O.isNone(table)) return O.none()
    const held = O.flatten(get.self<O.Option<ReviewInput>>())
    const next: ReviewInput = {
      formatters: get(readerFormatters),
      table: table.value,
      choices: view.value.choices,
      storedItems: view.value.storedItems,
      // A server that sends only the row numbers: each row is then one item.
      createdIds: view.value.createdIds,
      // The stored suggestions, as the server reads them at the confirm: each is a proposal on its row.
      suggestions: view.value.suggestions,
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
export type ReviewInput = Omit<Parameters<typeof review>[0], "decisions">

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
 * @category combinators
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
