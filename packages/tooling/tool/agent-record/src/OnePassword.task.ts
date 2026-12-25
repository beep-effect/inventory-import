/**
 * Read one field of a 1Password item through the machine's `op` command.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

/**
 * The value that an `op://` reference names, or nothing when `op` refuses it or does not answer within a minute.
 *
 * **Details**
 *
 * `latest` asks the service account itself, past the local server and the command's own cache. Either can lag behind a
 * value that was just written.
 *
 * @category programs
 */
export const readReference = Effect.fn("agents.readReference")(
  function* (input: {
    readonly reference: string
    readonly latest?: true
  }): Effect.fn.Return<
    O.Option<string>,
    PlatformError.PlatformError,
    ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
  > {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const child = yield* spawner.spawn(
      ChildProcess.make("op", ["read", "--no-newline", input.reference], {
        stdin: "ignore",
        stderr: "ignore",
        env: input.latest === true ? { OP_AGENT_BACKEND: "sa", OP_CACHE: "false" } : {},
        extendEnv: true,
        forceKillAfter: "5 seconds"
      })
    )
    const value = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
    const code = yield* child.exitCode
    return code === 0 ? O.some(value) : O.none()
  },
  Effect.scoped,
  Effect.timeoutOption("1 minute"),
  Effect.map(O.flatten)
)
