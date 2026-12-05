/**
 * What the import page follows of the import its address names: a read that could not be made is made again, by itself
 * or when the person asks. The one thing not to break: while the address names no import, the page follows and reads
 * nothing, and asks the server for nothing.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { askedAgainWhenBack } from "@inventory/client/Connection.atoms"
import { isTransient } from "@inventory/client/SayError.rules"

import { importTableOf, importViewOf, importViewShownOf } from "./ImportView.atoms.ts"

/**
 * What the page follows while the address names no import: nothing.
 *
 * @category constants
 */
export const nothingToFollow = Atom.readable((): void => undefined)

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
        read: importViewShownOf(id),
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
 * @category constants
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
