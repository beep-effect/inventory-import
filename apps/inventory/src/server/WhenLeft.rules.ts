/**
 * WHAT A REQUEST DOES WHEN ITS CLIENT LEAVES. A read stops; a write runs to its end.
 *
 * The HTTP layer interrupts a request's fiber when its `signal` aborts (node_modules/effect/src/http/HttpEffect.ts,
 * `toWebHandler`), and the router makes every route's handler interruptible unless the route says otherwise
 * (node_modules/effect/src/http/HttpRouter.ts, `uninterruptible`). Left alone, that would stop a Confirm between its
 * review and its write, or after the write and before its result was recorded. So the rule is by method: a GET or a
 * HEAD changes nothing and stops, its spans ending as interrupted; any other endpoint is registered uninterruptible,
 * so a Confirm whose client left still writes its one atomic batch and records its result, which the person finds on
 * their next visit.
 *
 * The platform tells the Worker with the `enable_request_signal` compatibility flag (wrangler.jsonc and the stack),
 * the default only from compatibility date 2026-11-17 (Cloudflare's documentation, read 2026-11-30; not measured on
 * the edge: see the plan of goals/rich-telemetry).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

/** The methods that change nothing. */
const reads: ReadonlyArray<string> = ["GET", "HEAD"]

/** Whether a request of this method is a read: one that may stop when its client leaves. */
export const isRead = (method: string): boolean => A.contains(reads, method)

/** A handler as `handleAll` takes one that must run to its end. */
type Finishing<Handler> = { readonly handler: Handler; readonly options: { readonly uninterruptible: true } }

/**
 * A group's handlers as `handleAll` takes them, each write marked to run to its end: told by the method its endpoint
 * declares in the contract, so a new endpoint is covered without a word here.
 *
 * @example handlers.handleAll(finishingWrites(endpoints, Api.groups.imports.endpoints))
 */
export const finishingWrites: {
  <Handlers extends Record<string, unknown>>(declared: {
    readonly [Name in keyof Handlers]: { readonly method: string }
  }): (handlers: Handlers) => { readonly [Name in keyof Handlers]: Handlers[Name] | Finishing<Handlers[Name]> }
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
