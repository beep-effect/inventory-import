/**
 * The address is the only place the app keeps where the person is: the page in the path, the import and its step
 * in the query. A hard refresh therefore lands on the same screen. The rule this file protects (decision "atoms A5"):
 * the address is one atom over the app's own `navigate` (`Route.browser.ts`), so a link, the back button and a refresh
 * behave alike.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { addressNow, followNavigate } from "./Route.browser.ts"

/**
 * The current path and query as one string, following `navigate` and the back and forward buttons.
 *
 * @category constants
 */
export const address: Atom.Atom<string> = Atom.readable((get) => {
  const follow = () => get.setSelf(addressNow())
  const unfollow = followNavigate(follow)
  window.addEventListener("popstate", follow)
  get.addFinalizer(() => {
    unfollow()
    window.removeEventListener("popstate", follow)
  })
  return addressNow()
})

/**
 * The current path and query, read apart at the first question mark only: a question mark after it is part of the
 * query, so /items?search=a?b searches for "a?b".
 *
 * @category constants
 */
export const location: Atom.Atom<{ readonly path: string; readonly params: URLSearchParams }> = Atom.map(
  address,
  (at) =>
    O.match(Str.indexOf("?")(at), {
      onNone: () => ({ path: at, params: new URLSearchParams() }),
      onSome: (mark) => ({ path: Str.slice(0, mark)(at), params: new URLSearchParams(Str.slice(mark + 1)(at)) })
    })
)
