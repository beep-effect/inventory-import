/**
 * A Better Auth hook written as an Effect. Better Auth calls a hook and awaits what it returns, so this file is where
 * an Effect leaves as a Promise: one of the Promise law's entry points, and the only one for hooks. A host's options
 * write no Promise.
 *
 * **Details**
 *
 * The one thing not to break: a refusal must reject with Better Auth's own `APIError`, or Better Auth answers 500 where
 * the person should read why (a closed sign-up reads "FORBIDDEN" with its sentence).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { BetterAuthOptions } from "better-auth"
import { APIError } from "better-auth/api"

import { $I } from "./internal/identity.ts"

/**
 * A hook refused what Better Auth was about to do
 *
 * **Details**
 *
 * A hook refused what Better Auth was about to do (make an account for an email nobody invited). `message` is what
 * the person reads; Better Auth answers 403 with it.
 *
 * @category errors
 */
export class HookRefused extends S.TaggedError<HookRefused, { readonly brand: unique symbol }>($I.id("HookRefused"))(
  "HookRefused",
  {
    message: S.String.pipe(S.annotateKey({ description: "What the person reads, in the app's own words" }))
  },
  { description: "A hook refused what Better Auth was about to do" }
) {
  static readonly is = S.is(this)
}

export declare namespace HookRefused {
  /**
   * The refusal's tag and message.
   *
   * @category models
   */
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
 * `APIError("FORBIDDEN")` with the same sentence. A plugin may also supply its own protocol error, such as a conflict during a directory update.
 *
 * **Example** (Passing an approved value through to Better Auth)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { hook } from "@beep/better-auth/Hooks"
 *
 * const approved = Effect.succeed({ emailVerified: true })
 * const user = await hook(approved)
 * user.emailVerified // => true
 * ```
 *
 * @category converting
 */
export const hook = <A>(effect: Effect.Effect<A, HookRefused | APIError>) => {
  const result = effect.pipe(
    // A refusal rejects the hook's Promise with Better Auth's own error, which it answers as a 403 with the sentence.
    Effect.mapError((refused) =>
      HookRefused.is(refused) ? new APIError("FORBIDDEN", { message: refused.message }) : refused
    )
  )
  return Effect.runPromise(result)
}
