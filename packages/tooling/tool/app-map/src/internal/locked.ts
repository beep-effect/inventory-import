/**
 * Where Playwright calls the mapping guard's locks and hooks and awaits what they return: a locked or gated method's
 * reply, a refused socket's close, and the hooks around each context Playwright's client makes.
 *
 * **Details**
 *
 * Each is a method or callback that Playwright's client, its server or Playwright Test calls and awaits, so each hands
 * back a Promise. A refusal is an Effect's failure run as that Promise, so the caller receives the refusal itself.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"

import type { BrowserContext, WebSocketRoute } from "playwright-core"

/**
 * A locked method: every call is refused with the given refusal, which its caller receives when it awaits the call.
 *
 * @category constructors
 */
export const refusingMethod =
  <E>(refused: E): (() => Promise<never>) =>
  () =>
    Effect.runPromise(Effect.fail(refused))

/**
 * A gated method: the original's own reply while the gate admits the call, the refusal otherwise.
 *
 * **Details**
 *
 * `admits` is asked once a call, with the method's receiver and its arguments, before the original runs.
 *
 * @category constructors
 */
export const gatedMethod = <E>(input: {
  readonly original: Function
  readonly admits: (call: { readonly self: unknown; readonly args: ReadonlyArray<unknown> }) => boolean
  readonly refused: () => E
}): ((this: unknown, ...args: ReadonlyArray<unknown>) => Promise<unknown>) =>
  function (this: unknown, ...args: ReadonlyArray<unknown>): Promise<unknown> {
    return input.admits({ self: this, args })
      ? Reflect.apply(input.original, this, args)
      : Effect.runPromise(Effect.fail(input.refused()))
  }

/**
 * A WebSocket route handler that closes every socket it is given, after telling `onSocket` of it.
 *
 * **Details**
 *
 * Playwright opens a routed socket left unconnected when its handler's Promise settles, so the handler returns the
 * close itself and the socket never reaches a server.
 *
 * @category constructors
 */
export const closingSocket =
  (input: {
    readonly code: number
    readonly reason: string
    readonly onSocket: (socket: WebSocketRoute) => void
  }): ((socket: WebSocketRoute) => Promise<void>) =>
  (socket) => {
    input.onSocket(socket)
    return socket.close({ code: input.code, reason: input.reason })
  }

/**
 * The hooks Playwright's client calls around every context it makes. Playwright Test registers its own the same
 * way (trace recording); the shape is not part of Playwright's published types.
 *
 * @category models
 */
export interface ContextHooks {
  readonly runBeforeCreateBrowserContext: (options: Record<string, unknown>) => Promise<void>
  readonly runAfterCreateBrowserContext: (context: BrowserContext) => Promise<void>
}

/**
 * The context hooks that run the given Effects, the one after each context on the services it is given.
 *
 * @category constructors
 */
export const contextHooks = <E, R>(input: {
  readonly services: Context.Context<R>
  readonly before: (options: Record<string, unknown>) => Effect.Effect<void>
  readonly after: (context: BrowserContext) => Effect.Effect<void, E, R>
}): ContextHooks => ({
  runBeforeCreateBrowserContext: (options) => Effect.runPromise(input.before(options)),
  runAfterCreateBrowserContext: (context) => Effect.runPromiseWith(input.services)(input.after(context))
})
