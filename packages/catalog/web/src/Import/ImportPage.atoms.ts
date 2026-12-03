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

import { perKey } from "@beep/browser/PerKey.runtime"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { askedAgainWhenBack } from "@inventory/client/Connection.atoms"
import { isTransient } from "@inventory/client/SayError.rules"

import { importTable, importView, importViewShown } from "../Imports.atoms.ts"

/** What the page follows while the address names no import: nothing. */
export const nothingToFollow = Atom.readable((): void => undefined)

/**
 * Mounted by the page while the address names an import: a read of it that could not be made (the network, the server's
 * own failure) is made again by itself every half minute, and at once when the connection is back.
 */
export const readAgainWhenBackOf = perKey((id: ImportId) =>
  Atom.readable((get): void => {
    get.mount(
      askedAgainWhenBack({
        mayPass: isTransient,
        read: importViewShown(id),
        askAgain: (registry) => importView(id).askAgain(registry, O.none())
      })
    )
    get.mount(
      askedAgainWhenBack({
        mayPass: isTransient,
        read: importTable(id),
        askAgain: (registry) => importTable(id).askAgain(registry, O.none())
      })
    )
  })
)

/** The person asked for an import to be read again: its view and its rows, whichever could not be. */
export const readAgain = Atom.fnSync((id: ImportId, get) => {
  if (AsyncResult.isFailure(get.registry.get(importView(id)))) importView(id).askAgain(get.registry, O.none())
  if (AsyncResult.isFailure(get.registry.get(importTable(id)))) importTable(id).askAgain(get.registry, O.none())
})

/** What the steps read while the address names no import: nothing, and never asked for. */
export const noImport = Atom.make(AsyncResult.initial<never, never>())
