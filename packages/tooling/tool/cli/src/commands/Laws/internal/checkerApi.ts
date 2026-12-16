/**
 * One TypeScript compiler per batch, closed when the calling law leaves its scope.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import type * as Scope from "effect/Scope"

import { API } from "typescript/unstable/async"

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

/**
 * Opens the repository's compiler and releases its project graphs at scope exit.
 *
 * @category programs
 */
export const openChecker = (root: string): Effect.Effect<API, RepoError, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.try({
      try: () => new API({ cwd: root }),
      catch: (cause) => failedTo({ what: "start", cause })
    }),
    (api) =>
      Effect.ignore(ask({ what: "stop", call: () => api.close() }), {
        log: "Debug",
        message: "TypeScript's checker did not stop cleanly; everything it read is already said"
      })
  )
