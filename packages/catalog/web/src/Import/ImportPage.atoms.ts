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
import { State } from "@inventory/catalog-domain/Import/Import.state"
import { askedAgainWhenBack } from "@inventory/client/Connection.atoms"
import { member } from "@inventory/client/Member.atoms"
import { isTransient } from "@inventory/client/SayError.rules"

import { removedHere } from "../Draft/Draft.runtime.ts"
import { importTableOf, importViewOf, importViewShownOf } from "./ImportView.atoms.ts"
import { importMatching } from "./Imports.atoms.ts"

/**
 * What the page follows while the address names no import: nothing.
 *
 * @category constants
 */
export const nothingToFollow = Atom.readable((): void => undefined)

/**
 * A removal pushed to this organization takes precedence over the view the page last read. A watch can also
 * refuse a reader after a change of membership, or have no record of a legacy import. Neither means removal.
 *
 * @category constructors
 */
export const importPageViewOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const status = get(importMatching.shown(id))
    if (AsyncResult.isSuccess(status) && State.guards.Removed(status.value.state)) {
      const actor = get(member)
      if (O.isSome(actor) && actor.value.organizationId === status.value.state.organizationId)
        return AsyncResult.fail(
          ImportNotFound.make({
            detail: ReviewFailure.cases.MissingImport.make({}),
            organizationId: actor.value.organizationId
          })
        )
    }
    return get(importViewShownOf(id))
  })
)

/**
 * Mounted by the import page, whatever it draws: an import opened by its address and found removed has no step to
 * follow its draft, and what the person's closed tabs kept for it is let go and named here all the same.
 *
 * @category constructors
 */
export const followRemovalOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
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
    }),
    0
  )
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
        mayPass: isTransient,
        read: importPageViewOf(id),
        askAgain: (registry) => importViewOf(id).askAgain(registry, O.none())
      })
    )
    get.mount(
      askedAgainWhenBack({
        mayPass: isTransient,
        read: importTableOf(id),
        askAgain: (registry) => importTableOf(id).askAgain(registry, O.none())
      })
    )
  })
)

/**
 * The person asked for an import to be read again: its view and its rows, whichever could not be.
 *
 * @category programs
 */
export const readAgain = Atom.fnSync((id: ImportId, get) => {
  if (AsyncResult.isFailure(get.registry.get(importViewOf(id)))) importViewOf(id).askAgain(get.registry, O.none())
  if (AsyncResult.isFailure(get.registry.get(importTableOf(id)))) importTableOf(id).askAgain(get.registry, O.none())
})

/**
 * What the steps read while the address names no import: nothing, and never asked for.
 *
 * @category constants
 */
export const noImport = Atom.make(AsyncResult.initial<never, never>())
