/**
 * The app's own way to move between addresses through the browser's history: `navigate` without a page load,
 * `leaveApp` with one, and `linkTo` for a link. The rule this file protects (decision "atoms A5"): the address atom
 * (`Route.atoms.ts`) follows `navigate` through the one list of followers kept here, so a link, the back button and a
 * refresh behave alike. This file never imports the atoms file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { leavingApp } from "./Route.data.ts"

/**
 * The current path and query as one string, as the browser holds them now.
 *
 * @category getters
 */
export const addressNow = (): string => `${window.location.pathname}${window.location.search}`

// Told when `navigate` changes the address: the address atom, while something reads it.
let followers: ReadonlyArray<() => void> = []

/**
 * Tells `follow` each time `navigate` changes the address, until the function it answers is called.
 *
 * @category programs
 */
export const followNavigate = (follow: () => void): (() => void) => {
  followers = [...followers, follow]
  return () => {
    followers = A.filter(followers, (entry) => entry !== follow)
  }
}

/**
 * Goes to an address inside the app without a page load. `replace` keeps the back button on the previous screen.
 *
 * @category programs
 */
export const navigate: {
  /**
   * Data-last. Replacing the current address including its query.
   *
   * **Example** (Replacing the current address including its query)
   *
   * ```ts
   * import { navigate } from "@inventory/ui/Route.browser"
   * import { onTestFinished, vi } from "vitest"
   * import { addressNow } from "@inventory/ui/Route.browser"
   *
   * const address = new URL("https://example.test/start")
   * const writes: string[] = []
   * const history = {
   *   pushState: (_state: unknown, _title: string, to: string) => { address.href = new URL(to, address).href; writes.push("push") },
   *   replaceState: (_state: unknown, _title: string, to: string) => { address.href = new URL(to, address).href; writes.push("replace") }
   * }
   *
   * vi.stubGlobal("window", { location: address, history })
   * onTestFinished(() => {
   *   vi.unstubAllGlobals()
   * })
   * navigate({ replace: true })("/items?page=2")
   * addressNow() // => "/items?page=2"
   * writes // => ["replace"]
   * ```
   */
  (options: { readonly replace: boolean }): (to: string) => void
  /**
   * Data-first. Leaving a repeated navigation out of the history.
   *
   * **Example** (Leaving a repeated navigation out of the history)
   *
   * ```ts
   * import { navigate } from "@inventory/ui/Route.browser"
   * import { onTestFinished, vi } from "vitest"
   * import { addressNow } from "@inventory/ui/Route.browser"
   *
   * const address = new URL("https://example.test/start")
   * const writes: string[] = []
   * const history = {
   *   pushState: (_state: unknown, _title: string, to: string) => { address.href = new URL(to, address).href; writes.push("push") },
   *   replaceState: (_state: unknown, _title: string, to: string) => { address.href = new URL(to, address).href; writes.push("replace") }
   * }
   *
   * vi.stubGlobal("window", { location: address, history })
   * onTestFinished(() => {
   *   vi.unstubAllGlobals()
   * })
   * navigate("/items", { replace: false })
   * navigate("/items", { replace: false })
   * addressNow() // => "/items"
   * writes // => ["push"]
   * ```
   */
  (to: string, options: { readonly replace: boolean }): void
} = dual(2, (to: string, options: { readonly replace: boolean }) => {
  if (to === addressNow()) return
  if (options.replace) window.history.replaceState(null, "", to)
  else window.history.pushState(null, "", to)
  for (const follow of followers) follow()
})

/**
 * Leaves the app for `to` with a page load, on purpose: nothing asks before the page goes.
 *
 * @category programs
 */
export const leaveApp = (to: string): void => {
  window.dispatchEvent(new Event(leavingApp))
  window.location.assign(to)
}

type InternalLink = {
  readonly href: string
  readonly onClick: (event: {
    readonly metaKey: boolean
    readonly ctrlKey: boolean
    readonly shiftKey: boolean
    readonly preventDefault: () => void
  }) => void
}

/**
 * What a link inside the app takes: the address, and a click that goes there without a page load. A click with a
 * modifier key is left to the browser, so "open in a new tab" still works.
 *
 * @category constructors
 */
export const linkTo: {
  /**
   * Data-last. Keeping a modified click available to the browser.
   *
   * **Example** (Keeping a modified click available to the browser)
   *
   * ```ts
   * import { linkTo } from "@inventory/ui/Route.browser"
   * import * as O from "effect/Option"
   *
   * let prevented = false
   * linkTo(O.none())("/items").onClick({ metaKey: true, ctrlKey: false, shiftKey: false, preventDefault: () => { prevented = true } })
   * prevented // => false
   * ```
   */
  (after: O.Option<() => void>): (to: string) => InternalLink
  /**
   * Data-first. Building a link with its query intact.
   *
   * **Example** (Building a link with its query intact)
   *
   * ```ts
   * import { linkTo } from "@inventory/ui/Route.browser"
   * import * as O from "effect/Option"
   *
   * linkTo("/items?page=2", O.none()).href // => "/items?page=2"
   * ```
   */
  (to: string, after: O.Option<() => void>): InternalLink
} = dual(2, (to: string, after: O.Option<() => void>): InternalLink => ({
  href: to,
  onClick: (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    navigate(to, { replace: false })
    O.map(after, (run) => run())
  }
}))
