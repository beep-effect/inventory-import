/**
 * The browser's seam to the API, with no contract in it. The app builds one runtime with one client for the whole
 * contract (one runtime, one DevTools connection) and each web package binds these helpers to the client tag it
 * declares, so a screen calls `call((api) => api.people.list())` against its own context's groups only. The rule this
 * file protects: a write is retried only for a failure that may pass, never for a refusal.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import type * as ManagedRuntime from "effect/ManagedRuntime"
import * as Schedule from "effect/Schedule"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { RequestId } from "@inventory/kernel/Ids"

import { isTransient } from "./SayError.rules.ts"

/**
 * A write is sent again twice at most, waiting longer each time, only for a failure that may pass.
 *
 * @category constants
 */
export const writeRetry = {
  schedule: Schedule.exponential("400 millis").pipe(Schedule.jittered),
  times: 2,
  while: isTransient
} as const

/**
 * One program against the API as an Effect carrying the runtime's services, for what runs outside an atom: nothing is
 * sent until it runs, and a typed API error fails as itself.
 *
 * @category models
 */
export type Call<Client> = <A, E>(use: (client: Client) => Effect.Effect<A, E>) => Effect.Effect<A, E>

/**
 * Runs a longer program against the API in the background; interrupting the fiber aborts its requests.
 *
 * @category models
 */
export type Fork<Client> = <A, E>(use: (client: Client) => Effect.Effect<A, E>) => Fiber.Fiber<A, E>

/**
 * The three ways a screen reaches the API, bound to one client.
 *
 * @category models
 */
export interface Api<Client> {
  readonly call: Call<Client>
  /** One write: a failure that may pass is sent again, twice at most, waiting longer each time; a refusal is not. */
  readonly callWrite: Call<Client>
  readonly fork: Fork<Client>
}

/**
 * The helpers for one client, run on `runtime`, which must provide `tag`. The app calls it once for the whole
 * contract; a web package calls it with its own tag over the same runtime.
 *
 * @category constructors
 */
export const makeApi: {
  /**
   * Data-last. Binding a service before choosing its runtime.
   *
   * **Example** (Binding a service before choosing its runtime)
   *
   * ```ts
   * import * as Context from "effect/Context"
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import * as ManagedRuntime from "effect/ManagedRuntime"
   * import { makeApi } from "@inventory/client/Call.runtime"
   *
   * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Call.runtime.1/Stock") {}
   * const runtime = ManagedRuntime.make(Layer.succeed(Stock, { count: 7 }))
   *
   * const api = makeApi(Stock)(runtime)
   * const count = await Effect.runPromise(api.call((stock) => Effect.succeed(stock.count))).finally(() => runtime.dispose())
   * count // => 7
   * ```
   */
  <Client, R>(tag: Context.Key<R, Client>): (runtime: ManagedRuntime.ManagedRuntime<R, never>) => Api<Client>
  /**
   * Data-first. Reading the service supplied by the runtime.
   *
   * **Example** (Reading the service supplied by the runtime)
   *
   * ```ts
   * import * as Context from "effect/Context"
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import * as ManagedRuntime from "effect/ManagedRuntime"
   * import { makeApi } from "@inventory/client/Call.runtime"
   *
   * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Call.runtime.2/Stock") {}
   * const runtime = ManagedRuntime.make(Layer.succeed(Stock, { count: 7 }))
   *
   * const api = makeApi(runtime, Stock)
   * const count = await Effect.runPromise(api.call((stock) => Effect.succeed(stock.count))).finally(() => runtime.dispose())
   * count // => 7
   * ```
   */
  <Client, R>(runtime: ManagedRuntime.ManagedRuntime<R, never>, tag: Context.Key<R, Client>): Api<Client>
} = dual(2, <Client, R>(runtime: ManagedRuntime.ManagedRuntime<R, never>, tag: Context.Key<R, Client>): Api<Client> => {
  const run = <A, E>(use: (client: Client) => Effect.Effect<A, E>) => Effect.flatMap(tag, use)
  // The runtime's own services, given as a Context, read when the Effect runs: a runtime disposed or rebuilt after the
  // Effect was made is the one it meets.
  const call: Call<Client> = (use) =>
    Effect.suspend(() => Effect.flatMap(runtime.contextEffect, (context) => Effect.provideContext(run(use), context)))
  return {
    call,
    callWrite: (use) => call((client) => use(client).pipe(Effect.retry(writeRetry))),
    fork: (use) => runtime.runFork(run(use))
  }
})

/**
 * A key for one thing the person does: make it once per click of a write button (or per Confirm), and send the same
 * key if that request is retried. The server writes once per key, so a retry or a double submit adds nothing.
 *
 * @category constructors
 */
export const newRequestId = (): RequestId => RequestId.make(SecureRandom.uuidV4Unsafe())
