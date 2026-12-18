/**
 * A language press saves the {@link Shipped} tag for the member who pressed it. The development preview from
 * {@link readerTags} lives in the tab.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { LocaleTag, Shipped } from "@beep/locale/LocaleTag"
import { readerTags } from "@beep/locale/LocaleTag"

import { toastCause } from "@inventory/client/Toast.browser"

import { accessApi } from "../Access.runtime.ts"
import { refreshSession, showLanguage } from "./Session.atoms.ts"

const saveLanguage = accessApi.write<Shipped>()((api, payload) => api.identity.setLanguage({ payload }), {
  reactivityKeys: O.none()
})

/**
 * Selects a language with {@link showLanguage}, reporting a refusal through {@link toastCause} while keeping the
 * current one. A successful save triggers {@link refreshSession}.
 * The preview tag in {@link readerTags} shows the language without saving it or refreshing the session.
 *
 * @category programs
 */
export const chooseLanguage = Atom.fn(
  Effect.fnUntraced(function* (tag: LocaleTag, get: Atom.FnContext): Effect.fn.Return<void> {
    if (tag === readerTags.preview) {
      showLanguage({ registry: get.registry, tag })
      return
    }
    const exit = yield* Effect.exit(get.setResult(saveLanguage, tag))
    if (Exit.isFailure(exit)) {
      toastCause(exit.cause, { lead: O.some("Your language could not be saved.") })
      return
    }
    showLanguage({ registry: get.registry, tag })
    get.set(refreshSession, undefined)
  })
)
