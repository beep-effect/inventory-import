/**
 * A Better Auth hook written as an Effect. Better Auth calls a hook and awaits what it returns, so this file is where
 * an Effect leaves as a Promise: one of the Promise law's entry points, and the only one for hooks. A host's options
 * write no Promise.
 *
 * The one thing not to break: a refusal must reject with Better Auth's own `APIError`, or Better Auth answers 500 where
 * the person should read why (a closed sign-up reads "FORBIDDEN" with its sentence).
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { BetterAuthOptions } from "better-auth"
import { APIError } from "better-auth/api"

import { $BetterAuthId } from "./internal/identity.ts"

const $I = $BetterAuthId.create("BetterAuthHooks")

/**
 * A hook refused what Better Auth was about to do (make an account for an email nobody invited). `message` is what
 * the person reads; Better Auth answers 403 with it.
 *
 * @category errors
 */
export class HookRefused extends S.TaggedError<HookRefused, { readonly brand: unique symbol }>($I`HookRefused`)(
  "HookRefused",
  {
    message: S.String.pipe(S.annotateKey({ description: "What the person reads, in the app's own words" }))
  },
  $I.annoteError<HookRefused>("HookRefused", { description: "A hook refused what Better Auth was about to do" })
) {}

/**
 * `HookRefused` on the wire.
 *
 * @category errors
 */
export declare namespace HookRefused {
  export interface Encoded {
    readonly _tag: "HookRefused"
    readonly message: string
  }
}

/**
 * Where Better Auth hands work it does after answering (rate-limit updates, cleanup), so the platform keeps it alive:
 * a Worker passes its `waitUntil`. Named here so a host's settings need not name a Promise.
 *
 * @category models
 */
export type AuthBackgroundTasks = NonNullable<NonNullable<BetterAuthOptions["advanced"]>["backgroundTasks"]>["handler"]

/**
 * Runs a hook for Better Auth: its value is what the hook answers, and a `HookRefused` rejects as Better Auth's
 * `APIError("FORBIDDEN")` with the same sentence. Named here so a host's settings need not name a Promise.
 *
 * @example
 * before: (user) => hook(mayCreate(user.email) ? Effect.void : Effect.fail(HookRefused.make({ message: closed })))
 *
 * @category models
 */
export type Hook = <A>(effect: Effect.Effect<A, HookRefused>) => Promise<A>

/**
 * The hook runner on `context`: each hook runs with those services (`Effect.runPromiseWith`), so its log lines and
 * spans go where the services send them. A test with no services names `Context.empty()`.
 *
 * @category runners
 */
export const hookWith =
  (context: Context.Context<never>): Hook =>
  (effect) =>
    Effect.runPromiseWith(context)(
      Effect.catch(effect, (refused) => Effect.die(new APIError("FORBIDDEN", { message: refused.message })))
    )

/**
 * The hook runner on the services of the construction that asks for it, as Alchemy's Better Auth package captures
 * its context: yielded where Better Auth's options are built, never Effect's default runtime.
 *
 * @category runners
 */
export const makeHook: Effect.Effect<Hook> = Effect.map(Effect.context<never>(), hookWith)
