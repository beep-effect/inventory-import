/**
 * A language press saves the shipped tag for the member who pressed it. The development preview lives in the tab.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { Shipped } from "@beep/locale/LocaleTag"
import { LocaleTag } from "@beep/locale/LocaleTag"

import { toastCause } from "@inventory/client/Toast.browser"

import { accessApi } from "../Access.runtime.ts"
import { pseudoLanguage, refreshSession, showLanguage } from "./Session.atoms.ts"

const saveLanguage = accessApi.write<Shipped>()((api, payload) => api.identity.setLanguage({ payload }), {
  reactivityKeys: O.none()
})

/** Selects a language, reporting a refusal while keeping the current one. */
export const chooseLanguage = Atom.fn(
  Effect.fnUntraced(function* (tag: LocaleTag, get: Atom.FnContext): Effect.fn.Return<void> {
    if (LocaleTag.is["en-XA"](tag)) {
      get.set(pseudoLanguage, true)
      showLanguage({ registry: get.registry, tag })
      return
    }
    const exit = yield* Effect.exit(get.setResult(saveLanguage, tag))
    if (Exit.isFailure(exit)) {
      toastCause(exit.cause, { lead: O.some("Your language could not be saved.") })
      return
    }
    get.set(pseudoLanguage, false)
    showLanguage({ registry: get.registry, tag })
    get.set(refreshSession, undefined)
  })
)
