/**
 * What the import page follows of the import its address names: a read that could not be made is made again, by itself
 * or when the person asks. The one thing not to break: while the address names no import, the page follows and reads
 * nothing, and asks the server for nothing.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportNotFound as ModelImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import { State } from "@inventory/catalog-domain/Import/Import.state"
import { askedAgainWhenBack } from "@inventory/client/Connection.atoms"
import { member } from "@inventory/client/Member.atoms"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { removedHere } from "../Draft/Draft.runtime.ts"
import { importPageViewOf, importTableOf, importViewOf, removalOf } from "./ImportView.atoms.ts"
import { followStatus, importReviewOf } from "./Imports.atoms.ts"
import { readAgainByItself } from "./ReadAgain.rules.ts"

/**
 * What the page follows while the address names no import: nothing.
 *
 * @category constants
 */
export const nothingToFollow = Atom.readable((): void => undefined)

/**
 * Mounted by the import page, whatever it draws: an import opened by its address and found removed has no step to
 * follow its draft, and what the person's closed tabs kept for it is let go and named here all the same.
 *
 * @category constructors
 */
export const followRemovalOf = perKey(
  followStatus({
    // Only an actual removal may displace the HTTP view. A refused watch can also mean the person left
    // the organization, or the model has no record of the import.
    seen: ({ registry, id, state }) => {
      if (!State.guards.Removed(state)) return
      const actor = registry.get(member)
      if (O.isNone(actor) || actor.value.organizationId !== state.organizationId) return
      registry.set(
        removalOf(id),
        O.some(
          ImportNotFound.make({
            detail: ReviewFailure.cases.MissingImport.make({}),
            organizationId: actor.value.organizationId
          })
        )
      )
    },
    alongside: ({ get, id }) => {
      const registry = get.registry
      get.subscribe(
        importPageViewOf(id),
        (result) => {
          if (!AsyncResult.isFailure(result) || result.waiting) return
          const gone = result.cause.pipe(Cause.findErrorOption, O.filter(ImportNotFound.is))
          if (O.isSome(gone)) removedHere({ registry, id, error: gone.value })
        },
        { immediate: true }
      )
    }
  })
)

/**
 * Mounted by the page while the address names an import: a read of it that could not be made (the network, the server's
 * own failure) is made again by itself every half minute, and at once when the connection is back.
 *
 * @category constructors
 */
export const readAgainWhenBackOf = perKey((id: ImportId) =>
  Atom.readable((get): void => {
    get.mount(
      askedAgainWhenBack({
        mayPass: readAgainByItself,
        read: importPageViewOf(id),
        askAgain: (registry) => importViewOf(id).askAgain(registry, O.none())
      })
    )
    get.mount(
      askedAgainWhenBack({
        mayPass: readAgainByItself,
        read: importTableOf(id),
        askAgain: (registry) => importTableOf(id).askAgain(registry, O.none())
      })
    )
  })
)

/**
 * The review the Review step opens on, as the page says of it: a try that could not be read and is about to be made
 * once more reads as being asked, so it passes without a word. The storage's own failure is asked again here too, as
 * the page says of every read of an import (`readAgainSentence`).
 *
 * @category constructors
 */
export const importReviewSaidOf = perKey((id: ImportId) => {
  const read = importReviewOf(id)
  const stored = askedAgainWhenBack({
    mayPass: StorageUnavailable.is,
    read,
    askAgain: (registry) => registry.refresh(read)
  })
  return Atom.readable((get): Atom.Type<typeof read> => {
    get(stored)
    const tryAhead = get(read.back)
    const now = get(read)
    // Gone: the page is told by the import's status, and says it then (`followRemovalOf`).
    const gone = AsyncResult.isFailure(now) && now.cause.pipe(Cause.findErrorOption, O.exists(ModelImportNotFound.is))
    return tryAhead || gone ? AsyncResult.initial(true) : now
  })
})

/**
 * The person asked for an import to be read again: its view, its rows and its review, whichever could not be.
 *
 * @category programs
 */
export const readAgain = Atom.fnSync((id: ImportId, get) => {
  if (AsyncResult.isFailure(get.registry.get(importViewOf(id)))) importViewOf(id).askAgain(get.registry, O.none())
  if (AsyncResult.isFailure(get.registry.get(importTableOf(id)))) importTableOf(id).askAgain(get.registry, O.none())
  const review = importReviewOf(id)
  // Only a step that opened it holds the review: asking for it here would read it for nothing.
  if (get.registry.getNodes().has(review) && AsyncResult.isFailure(get.registry.get(review)))
    get.registry.refresh(review)
})

/**
 * What the steps read while the address names no import: nothing, and never asked for.
 *
 * @category constants
 */
export const noImport = Atom.make(AsyncResult.initial<never, never>())
