/**
 * A read can stop when its client leaves. A write finishes so the person can recover its result on their next visit.
 *
 * **Details**
 *
 * The HTTP layer interrupts the request fiber when its signal aborts. The router makes a handler interruptible by
 * default. Registering writes as uninterruptible keeps a disconnect from stopping a Confirm between review,
 * its atomic batch and the recording of the result. GET and HEAD handlers retain the router default.
 *
 * The Worker uses the platform’s `enable_request_signal` compatibility flag to receive disconnects. The router tests cover
 * interruption locally. They do not establish when the deployed platform delivers a disconnect.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

/** The methods that change nothing. */
const reads: ReadonlyArray<string> = ["GET", "HEAD"]

/**
 * Whether a request of this method may stop when its client leaves.
 *
 * @category predicates
 */
export const isRead = (method: string): boolean => A.contains(reads, method)

/** A handler as `handleAll` takes one that must run to its end. */
type Finishing<Handler> = { readonly handler: Handler; readonly options: { readonly uninterruptible: true } }

/**
 * A group's handlers as `handleAll` takes them, each write marked to run to its end: told by the method its endpoint
 * declares in the contract, so a new endpoint is covered without a word here.
 *
 * @category combinators
 */
export const finishingWrites: {
  /**
   * Data-last: choose the endpoint methods before supplying handlers.
   *
   * **Example** (Letting a disconnected reader stop)
   *
   * ```ts
   * import { finishingWrites } from "./WhenLeft.rules.ts"
   *
   * const marked = finishingWrites({ list: { method: "GET" } })({ list: "list handler" })
   * marked.list
   * // => "list handler"
   * ```
   */
  <Handlers extends Record<string, unknown>>(declared: {
    readonly [Name in keyof Handlers]: { readonly method: string }
  }): (handlers: Handlers) => { readonly [Name in keyof Handlers]: Handlers[Name] | Finishing<Handlers[Name]> }
  /**
   * Data-first: supply handlers alongside their endpoint methods.
   *
   * **Example** (Finishing an outstanding confirm)
   *
   * ```ts
   * import { finishingWrites } from "./WhenLeft.rules.ts"
   *
   * const marked = finishingWrites({ confirm: "confirm handler" }, { confirm: { method: "POST" } })
   * marked.confirm
   * // => { handler: "confirm handler", options: { uninterruptible: true } }
   * ```
   */
  <Handlers extends Record<string, unknown>>(
    handlers: Handlers,
    declared: { readonly [Name in keyof Handlers]: { readonly method: string } }
  ): { readonly [Name in keyof Handlers]: Handlers[Name] | Finishing<Handlers[Name]> }
} = dual(2, (handlers: Record<string, unknown>, declared: Record<string, { readonly method: string }>) =>
  R.map(handlers, (handler, name) =>
    // An endpoint the contract does not declare cannot be registered at all; were one here, it would finish.
    O.exists(R.get(declared, name), (endpoint) => isRead(endpoint.method))
      ? handler
      : { handler, options: { uninterruptible: true } }
  )
)
