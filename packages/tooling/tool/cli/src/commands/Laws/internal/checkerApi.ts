/**
 * One compiler server per batch, closed when the calling law leaves its scope.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import type * as Scope from "effect/Scope"

import { API as TsrsApi } from "tsrs/async"
import { API as TypeScriptApi } from "typescript/unstable/async"

import { RepoError } from "../../../Cli.errors.ts"

/**
 * Names the checker operation that failed.
 *
 * @category constructors
 */
export const failedTo = ({ what, cause }: { readonly what: string; readonly cause: unknown }): RepoError =>
  RepoError.make({ path: "typescript", message: `TypeScript's checker could not ${what}: ${Formatter.format(cause)}` })

/**
 * Runs a compiler query with its operation name attached to any error.
 *
 * @category programs
 */
export const ask = <A>(input: {
  readonly what: string
  readonly call: Parameters<typeof Effect.promise<A>>[0]
}): Effect.Effect<A, RepoError> =>
  Effect.tryPromise({ try: input.call, catch: (cause) => failedTo({ what: input.what, cause }) })

interface ClosableApi {
  readonly close: () => ReturnType<Parameters<typeof Effect.promise<void>>[0]>
}

const openApi = <Api extends ClosableApi>(start: () => Api): Effect.Effect<Api, RepoError, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.try({
      try: start,
      catch: (cause) => failedTo({ what: "start", cause })
    }),
    (api) =>
      Effect.ignore(ask({ what: "stop", call: () => api.close() }), {
        log: "Debug",
        message: "TypeScript's checker did not stop cleanly; everything it read is already said"
      })
  )

/**
 * Opens the TypeScript compiler and releases its project graphs at scope exit.
 *
 * @category programs
 */
export const openChecker = (root: string): Effect.Effect<TypeScriptApi, RepoError, Scope.Scope> =>
  openApi(() => new TypeScriptApi({ cwd: root }))

/**
 * Opens the `tsrs` compiler and releases its project graphs at scope exit.
 *
 * @category programs
 */
export const openTsrsChecker = (root: string): Effect.Effect<TsrsApi, RepoError, Scope.Scope> =>
  openApi(() => new TsrsApi({ cwd: root }))
