/**
 * How a T3 thread is started on this machine: `t3 thread start --title <title> --provider <instance> --model <model>
 * . -`, run from the clone's root, its first message on standard input, through the T3 CLI that `T3CODE_CLI_PATH`
 * names; and the name of the machine it starts on.
 *
 * **Details**
 *
 * Must not break: a start the CLI refuses, a CLI that cannot be found or started, or an answer that names no thread id
 * is a `ThreadStartFailed` naming what it said; a thread is never taken as started without its id.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { Repo } from "../../Repo.service.ts"
import { readLines } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { SessionKey } from "../Pr/Provenance.schema.ts"
import { LookupFailed } from "../Pr/Sources.schema.ts"
import { machineName } from "./Orchestrator.task.ts"
import type { MachineName } from "./Role.schema.ts"
import type { ThreadOpening } from "./Successor.schema.ts"
import { runT3 } from "./T3Cli.task.ts"
import { ThreadStartFailed } from "./Wake.errors.ts"

/**
 * The start's contract.
 *
 * @category services
 */
export interface ThreadStartShape {
  /** Starts one thread in this clone with its first message, and gives the new thread's id. */
  readonly start: (opening: ThreadOpening) => Effect.Effect<SessionKey, ThreadStartFailed>
  /** The machine threads are started on, as `uname -n` prints it. */
  readonly machine: Effect.Effect<MachineName>
}

/** The thread id a start printed: the last word of its last line, when that is an id. */
const startedId = Effect.fn("ThreadStart.startedId")(function* (
  printed: string
): Effect.fn.Return<SessionKey, ThreadStartFailed> {
  const lines = yield* readLines(printed)
  const id = A.last(lines).pipe(
    O.flatMap((line) => pipe(line, Str.trim, Str.split(/\s+/), A.last)),
    O.flatMap(SessionKey.decodeOption)
  )
  if (O.isSome(id)) return id.value
  return yield* ThreadStartFailed.make({
    said: `t3 thread start printed no thread id: ${LookupFailed.reasonLine(printed)}`
  })
})

/**
 * The exact CLI arguments for an already selected route. The message travels on standard input.
 *
 * @category formatting
 */
export const startArguments = (opening: ThreadOpening): ReadonlyArray<string> => [
  "thread",
  "start",
  "--title",
  opening.title,
  "--provider",
  opening.provider,
  "--model",
  opening.model,
  ...(Str.isEmpty(opening.option) ? [] : ["--option", opening.option]),
  ".",
  "-"
]

/**
 * Starts a T3 thread on this machine.
 *
 * @category services
 */
export class ThreadStart extends Context.Service<ThreadStart, ThreadStartShape>()($I.id("ThreadStart")) {
  /**
   * The real start: the T3 CLI from `T3CODE_CLI_PATH`, started from the repository's root, in the project that root
   * belongs to.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ThreadStart, never, Repo> = Effect.gen(function* () {
    const repo = yield* Repo
    const start: ThreadStartShape["start"] = (opening) =>
      runT3({
        args: startArguments(opening),
        stdin: opening.message,
        failed: (said) => ThreadStartFailed.make({ said })
      }).pipe(Effect.flatMap(startedId), Effect.provideService(Repo, repo))
    const machine: ThreadStartShape["machine"] = machineName().pipe(Effect.provideService(Repo, repo))
    return ThreadStart.of({ start, machine })
  }).pipe(Layer.effect(ThreadStart))
}
