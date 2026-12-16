/**
 * Collects one child process's stdout, stderr and exit code at once, each stream bounded in bytes, so a git that
 * writes more than the ceiling is killed before the memory is spent.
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
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/** The ceiling `available` probes under: 16 MiB a stream. */
const PROBE_MAX_OUTPUT_BYTES = 16 * 1024 * 1024

/**
 * Which of a child's two collected streams a byte ceiling was broken on.
 *
 * **Example** (Name a stream as git's words do)
 *
 * ```ts
 * import { CollectedStream } from "./run.ts"
 *
 * CollectedStream.match("Stdout", { Stdout: () => "stdout", Stderr: () => "stderr" })
 * // => "stdout"
 * ```
 *
 * @see {@link CollectedStream.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const CollectedStream = LiteralKit(["Stdout", "Stderr"]).pipe(
  $I.annotate("CollectedStream", {
    description: "Which of a child's two collected streams a byte ceiling was broken on."
  })
)

export type CollectedStream = typeof CollectedStream.Type

export declare namespace CollectedStream {
  /**
   * {@link CollectedStream} as it is encoded.
   *
   * @see {@link CollectedStream} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Stdout" | "Stderr"
}

/**
 * A collected child-process stream grew past its byte ceiling.
 *
 * **Details**
 *
 * The child has already been killed when it surfaces. The classifier turns it into a `GitCommandError` of kind
 * `Truncated`.
 *
 * **Example** (Name the offending stream)
 *
 * ```ts
 * import { OutputTooLarge } from "./run.ts"
 *
 * OutputTooLarge.make({ stream: "Stdout", limit: 1024 }).limit
 * // => 1024
 * ```
 *
 * @see {@link OutputTooLarge.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class OutputTooLarge extends S.TaggedError<OutputTooLarge, { readonly brand: unique symbol }>(
  $I.id("OutputTooLarge")
)(
  "OutputTooLarge",
  {
    stream: CollectedStream.pipe(
      S.annotateKey({ description: "Which of the two collected streams outgrew the limit." })
    ),
    limit: S.Finite.pipe(S.annotateKey({ description: "The per-stream byte ceiling that was exceeded." }))
  },
  { description: "A collected child-process stream grew past its byte ceiling." }
) {
  /**
   * Whether a value is an `OutputTooLarge`.
   *
   * **Example** (Tell a byte-ceiling failure)
   *
   * ```ts
   * import { OutputTooLarge } from "./run.ts"
   *
   * OutputTooLarge.is(OutputTooLarge.make({ stream: "Stderr", limit: 8 }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)
}

/**
 * A stream's name as git's own words spell it, for a message a person reads.
 *
 * **Example** (Spell the stream)
 *
 * ```ts
 * import { streamName } from "./run.ts"
 *
 * streamName("Stderr")
 * // => "stderr"
 * ```
 *
 * @category formatting
 */
export const streamName = (stream: CollectedStream): string =>
  CollectedStream.match(stream, { Stdout: () => "stdout", Stderr: () => "stderr" })

export declare namespace OutputTooLarge {
  /**
   * {@link OutputTooLarge} as it is encoded.
   *
   * @see {@link OutputTooLarge} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OutputTooLarge"
    readonly stream: CollectedStream.Encoded
    readonly limit: number
  }
}

/** One stream to collect: its bytes, its name and its ceiling. */
interface Bounded {
  readonly stream: Stream.Stream<Uint8Array, PlatformError.PlatformError>
  readonly name: CollectedStream
  readonly limit: number
}

/** A stream decoded into text, failing with {@link OutputTooLarge} the moment its bytes pass the ceiling. */
const collectBounded = (bounded: Bounded): Effect.Effect<string, PlatformError.PlatformError | OutputTooLarge> =>
  bounded.stream.pipe(
    Stream.mapAccumEffect(
      () => 0,
      (seen, chunk) => {
        const total = seen + chunk.length
        return total > bounded.limit
          ? Effect.fail(OutputTooLarge.make({ stream: bounded.name, limit: bounded.limit }))
          : Effect.succeed<readonly [number, ReadonlyArray<Uint8Array>]>([total, [chunk]])
      }
    ),
    Stream.decodeText,
    Stream.mkString
  )

/**
 * The stdout, stderr, and exit code of one completed run, collected separately.
 *
 * **Example** (Make a collected run)
 *
 * ```ts
 * import { Collected } from "./run.ts"
 *
 * Collected.make({ exitCode: 0, stderr: "", stdout: "ok\n" }).exitCode
 * // => 0
 * ```
 *
 * @see {@link Collected.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Collected extends S.Opaque<Collected, { readonly brand: unique symbol }>()(
  S.Struct({
    exitCode: S.Finite.pipe(S.annotateKey({ description: "The run's process exit code." })),
    stderr: S.String.pipe(S.annotateKey({ description: "The run's decoded stderr text." })),
    stdout: S.String.pipe(S.annotateKey({ description: "The run's decoded stdout text." }))
  }).pipe(
    $I.annotate("Collected", {
      description: "The stdout, stderr, and exit code of one completed run, collected separately."
    })
  )
) {}

export declare namespace Collected {
  /**
   * {@link Collected} as it is encoded.
   *
   * @see {@link Collected} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly exitCode: number
    readonly stderr: string
    readonly stdout: string
  }
}

/** The collection with its arguments in place: spawn, read both streams and the exit code at once, then close. */
const collectFrom = Effect.fnUntraced(function* (run: {
  readonly command: ChildProcess.Command
  readonly maxOutputBytes: number
}): Effect.fn.Return<
  Collected,
  PlatformError.PlatformError | OutputTooLarge,
  ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const { command, maxOutputBytes } = run
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const handle = yield* spawner.spawn(command)
  const [stdout, stderr, exitCode] = yield* Effect.all(
    [
      collectBounded({ stream: handle.stdout, name: CollectedStream.Enum.Stdout, limit: maxOutputBytes }),
      collectBounded({ stream: handle.stderr, name: CollectedStream.Enum.Stderr, limit: maxOutputBytes }),
      handle.exitCode
    ],
    { concurrency: "unbounded" }
  ).pipe(
    Effect.catchTag("OutputTooLarge", (error) =>
      handle
        .kill()
        .pipe(
          Effect.ignore({ log: "Debug", message: "the kill of a child past its output ceiling failed" }),
          Effect.andThen(Effect.fail(error))
        )
    )
  )
  return Collected.make({ stdout, stderr, exitCode: Number(exitCode) })
}, Effect.scoped)

/**
 * Spawns `command` and collects its stdout, stderr and exit code as one record, each stream bounded to
 * `maxOutputBytes`.
 *
 * **Details**
 *
 * The ceiling is per stream and counted on raw bytes as they arrive, never on a finished string whose memory is
 * already spent. The first stream past it kills the child (so the other stops growing too) before the run fails with
 * {@link OutputTooLarge}; nothing partial is returned. The kill is best effort: the scope's release also signals the
 * process group.
 *
 * **Gotchas**
 *
 * Both streams and the exit code are read at once, and that is load-bearing: read one after the other, a run
 * deadlocks when either pipe's buffer fills, git blocked writing to a pipe nobody drains while the reader waits on the
 * other stream. The ceiling does not change that: both streams keep draining up to the byte that breaks it.
 *
 * @category programs
 */
export const runCollected: {
  /**
   * Data-last: the ceiling first, for a pipe.
   *
   * **Example** (Collect a run in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { runCollected } from "./run.ts"
   *
   * Effect.isEffect(pipe(ChildProcess.make("git", ["--version"]), runCollected(64 * 1024)))
   * // => true
   * ```
   */
  (
    maxOutputBytes: number
  ): (
    command: ChildProcess.Command
  ) => Effect.Effect<Collected, PlatformError.PlatformError | OutputTooLarge, ChildProcessSpawner.ChildProcessSpawner>
  /**
   * Data-first: the command, then the ceiling.
   *
   * **Example** (Collect a run)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { runCollected } from "./run.ts"
   *
   * const program = runCollected(ChildProcess.make("git", ["--version"]), 64 * 1024)
   * Effect.isEffect(program)
   * // => true
   * ```
   */
  (
    command: ChildProcess.Command,
    maxOutputBytes: number
  ): Effect.Effect<Collected, PlatformError.PlatformError | OutputTooLarge, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  2,
  (
    command: ChildProcess.Command,
    maxOutputBytes: number
  ): Effect.Effect<Collected, PlatformError.PlatformError | OutputTooLarge, ChildProcessSpawner.ChildProcessSpawner> =>
    collectFrom({ command, maxOutputBytes })
)

/**
 * Whether `command` can be run at all.
 *
 * **Details**
 *
 * Any completed run proves the command exists, whatever its exit code. Only a `PlatformError` (the spawn itself
 * failing, the executable not found) means it is unavailable.
 *
 * **Example** (Probe for an executable)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as ChildProcess from "effect/process/ChildProcess"
 *
 * import { available } from "./run.ts"
 *
 * ChildProcess.make("git", ["--version"]).pipe(available, Effect.isEffect)
 * // => true
 * ```
 *
 * @category predicates
 */
export const available = (
  command: ChildProcess.Command
): Effect.Effect<boolean, never, ChildProcessSpawner.ChildProcessSpawner> =>
  runCollected(command, PROBE_MAX_OUTPUT_BYTES).pipe(
    Effect.as(true),
    Effect.orElseSucceed(() => false)
  )
