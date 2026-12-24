/**
 * The in-process Playwright server API used by the guard and recording driver.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"

/** Resolve a client through its current connection. A locked test worker deliberately returns nothing.
 * @category getters
 */
export const liveImplementation = (client: object): unknown => {
  const connection: unknown = Reflect.get(client, "_connection")
  if (!P.isObject(connection)) return undefined
  const resolve: unknown = Reflect.get(connection, "toImpl")
  return P.isFunction(resolve) ? Reflect.apply(resolve, connection, [client]) : undefined
}

/** Call a method on the Playwright server object that owns it.
 * @category programs
 */
export const call = (input: {
  readonly session: object
  readonly method: string
  readonly args: ReadonlyArray<unknown>
}): unknown => Reflect.apply(Reflect.get(input.session, input.method), input.session, [...input.args])

/** Await a server CDP command, leaving protocol error disclosure to the caller.
 * @category programs
 */
export const send = (input: {
  readonly session: object
  readonly method: string
  readonly params?: object
  readonly failure?: string
  readonly onError?: (cause: unknown) => string
}): Effect.Effect<unknown, string> => {
  const failed = () => input.failure ?? input.method + " failed"
  return Effect.try({
    try: () => call({ session: input.session, method: "send", args: [input.method, input.params] }),
    catch: failed
  }).pipe(
    // Every call of the server's DevTools session is asynchronous: anything but a pending reply is a failed call.
    Effect.filterOrFail(P.isPromiseLike, failed),
    Effect.flatMap((reply) => Effect.tryPromise({ try: () => reply, catch: input.onError ?? failed }))
  )
}
