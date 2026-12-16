/**
 * One spawn of a command, its stdout and stderr drained together and its exit code read from the same handle.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { $I } from "./identity.ts"

/**
 * The plain-object output and exit code collected from one spawn handle.
 *
 * **Details**
 *
 * What one run produced: stdout and stderr interleaved, and the exit code.
 *
 * **Example** (Validate SpawnOnceResult input)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { SpawnOnceResult } from "./spawn.ts"
 *
 * S.is(SpawnOnceResult)({ output: "installed", code: 0 }) // => true
 * ```
 *
 * @see {@link SpawnOnceResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SpawnOnceResult extends S.Opaque<SpawnOnceResult, { readonly brand: unique symbol }>()(
  S.Struct({
    output: S.String.pipe(S.annotateKey({ description: "The interleaved stdout and stderr from one spawn." })),
    code: S.Finite.pipe(
      S.annotateKey({ description: "The same spawn's finite exit code, without applying caller policy." })
    )
  }).pipe(
    $I.annotate("SpawnOnceResult", {
      description: "The plain-object output and exit code collected from one spawn handle."
    })
  )
) {}

export declare namespace SpawnOnceResult {
  /**
   * {@link SpawnOnceResult} as it is encoded.
   *
   * @see {@link SpawnOnceResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly output: string
    readonly code: number
  }
}

/**
 * Spawn `command` once, drain `stdout` and `stderr`, then read the exit code from the same handle. Never fails on a
 * non-zero exit: that is the caller's policy.
 *
 * **Gotchas**
 *
 * Use one spawn handle for interleaved output and exit code: separate `spawner.string` and `exitCode` convenience
 * calls execute the command twice. A second .NET extraction can then fail while its captured output reports the first
 * successful run. Drain output before awaiting exit so a full pipe cannot deadlock a chatty command; the stream ends
 * at exit. Callers keep their own exit-code policy, including the cache's `tar -k` warnings, and map `PlatformError`
 * themselves.
 *
 * @category programs
 */
export const spawnOnce: {
  /**
   * Data-last: the command first, then the spawner.
   *
   * **Example** (Construct a single-spawn program with the spawner given last)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   * import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
   *
   * import { spawnOnce } from "./spawn.ts"
   *
   * const program = Effect.flatMap(ChildProcessSpawner.ChildProcessSpawner, spawnOnce(ChildProcess.make("tar", ["--version"])))
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    command: ChildProcess.Command
  ): (
    spawner: ChildProcessSpawner.ChildProcessSpawner["Service"]
  ) => Effect.Effect<SpawnOnceResult, PlatformError.PlatformError>
  /**
   * Data-first: the spawner and the command in one call.
   *
   * **Example** (Construct a single-spawn program)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   * import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
   *
   * import { spawnOnce } from "./spawn.ts"
   *
   * const program = Effect.flatMap(ChildProcessSpawner.ChildProcessSpawner, (spawner) =>
   *   spawnOnce(spawner, ChildProcess.make("tar", ["--version"]))
   * )
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    spawner: ChildProcessSpawner.ChildProcessSpawner["Service"],
    command: ChildProcess.Command
  ): Effect.Effect<SpawnOnceResult, PlatformError.PlatformError>
} = dual(
  2,
  Effect.fnUntraced(function* (
    spawner: ChildProcessSpawner.ChildProcessSpawner["Service"],
    command: ChildProcess.Command
  ): Effect.fn.Return<SpawnOnceResult, PlatformError.PlatformError, Scope.Scope> {
    const handle = yield* spawner.spawn(command)
    const output = yield* handle.all.pipe(Stream.decodeText, Stream.mkString)
    const code = yield* handle.exitCode
    return SpawnOnceResult.make({ output, code })
  }, Effect.scoped)
)
