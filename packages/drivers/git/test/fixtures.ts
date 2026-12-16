/**
 * A scripted `ChildProcessSpawner` for this package's tests: every spawned `git` is answered by a script instead of
 * a real process, so a test decides the output, the exit code, a hang or a spawn failure.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { $I } from "../src/internal/identity.ts"

/**
 * The plain argv a real spawner hands `git`, with any `Redacted` word unwrapped.
 *
 * @category converting
 */
export const commandArgs = (command: ChildProcess.StandardCommand): ReadonlyArray<string> =>
  A.map(command.args, (word) => (Redacted.isRedacted(word) ? Redacted.value(word) : word))

/**
 * One scripted completed run of git: what it writes, how it exits, or that it never exits.
 *
 * **Details**
 *
 * A left-out stream is empty and a left-out exit code is 0. `hang: true` leaves the exit code unresolved, to exercise
 * a per-run timeout.
 *
 * @see {@link ScriptCompletion.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ScriptCompletion extends S.Opaque<ScriptCompletion, { readonly brand: unique symbol }>()(
  S.Struct({
    exit: S.optionalKey(S.Int).pipe(S.annotateKey({ description: "git's exit code; 0 when left out." })),
    hang: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether git never exits, so a per-run timeout can be exercised." })
    ),
    stderr: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "What git writes to stderr; empty when left out." })
    ),
    stdout: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "What git writes to stdout; empty when left out." })
    )
  }).pipe(
    $I.annotate("ScriptCompletion", {
      description: "One scripted completed run of git: what it writes, how it exits, or that it never exits."
    })
  )
) {
  /**
   * Whether a value is a scripted completed run.
   *
   * @category predicates
   */
  static readonly is = S.is(this)
}

export declare namespace ScriptCompletion {
  /**
   * {@link ScriptCompletion} as it is encoded: the plain object a script returns.
   *
   * @see {@link ScriptCompletion} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly exit?: number
    readonly hang?: boolean
    readonly stderr?: string
    readonly stdout?: string
  }
}

/**
 * What a script answers one spawned git with: a completed run, or the platform failure the spawn itself fails with.
 *
 * @see {@link ScriptResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ScriptResult = S.declare(
  (input): input is ScriptCompletion.Encoded | PlatformError.PlatformError =>
    ScriptCompletion.is(input) || PlatformError.isPlatformError(input)
).pipe(
  $I.annotate("ScriptResult", {
    description:
      "What a script answers one spawned git with: a completed run, or the platform failure the spawn itself fails with."
  })
)

export type ScriptResult = typeof ScriptResult.Type

export declare namespace ScriptResult {
  /**
   * {@link ScriptResult} as it is encoded: what a script returns.
   *
   * @see {@link ScriptResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = ScriptCompletion.Encoded | PlatformError.PlatformError
}

/** The termination statuses a handle reports, each built by its own constructor. */
const ExitStatus = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

/**
 * The parts of a scripted process handle a test chooses; the rest (pid, stdin, extra descriptors, unref) are inert.
 *
 * @category models
 */
export interface HandleParts {
  /**
   * The exit code, or `Effect.never` for a process that never exits.
   */
  readonly exitCode: Effect.Effect<ChildProcessSpawner.ExitCode>
  /**
   * What `isRunning` answers.
   */
  readonly isRunning: boolean
  /**
   * What `kill` runs, so a test can count kills.
   */
  readonly kill: Effect.Effect<void>
  /**
   * The bytes on stdout.
   */
  readonly stdout: Stream.Stream<Uint8Array>
  /**
   * The bytes on stderr.
   */
  readonly stderr: Stream.Stream<Uint8Array>
  /**
   * The bytes on the interleaved stream.
   */
  readonly all: Stream.Stream<Uint8Array>
}

/**
 * A process handle made of the chosen parts, its exit status following its exit code.
 *
 * @category constructors
 */
export const handleOf = (parts: HandleParts): ChildProcessSpawner.ChildProcessHandle =>
  ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(1),
    unref: Effect.succeed(Effect.void),
    getOutputFd: () => Stream.empty,
    getInputFd: () => Sink.drain,
    stdin: Sink.drain,
    exitCode: parts.exitCode,
    exitStatus: parts.exitCode.pipe(Effect.map((code) => ExitStatus.Exited({ code }))),
    isRunning: Effect.succeed(parts.isRunning),
    kill: () => parts.kill,
    stdout: parts.stdout,
    stderr: parts.stderr,
    all: parts.all
  })

/** A scripted text as one chunk of bytes; a left-out text is an empty chunk. */
const bytesOf = (text: string | undefined): Stream.Stream<Uint8Array> =>
  Stream.make(new TextEncoder().encode(P.isUndefined(text) ? "" : text))

/** The handle of a completed script: its two streams, its exit code (0 when left out), or no exit at all. */
const completedRun = (completion: ScriptCompletion.Encoded): ChildProcessSpawner.ChildProcessHandle => {
  const hangs = P.isNotUndefined(completion.hang) && completion.hang
  const exitCode: Effect.Effect<ChildProcessSpawner.ExitCode> = hangs
    ? Effect.never
    : Effect.succeed(ChildProcessSpawner.ExitCode(P.isUndefined(completion.exit) ? 0 : completion.exit))
  return handleOf({
    exitCode,
    isRunning: false,
    kill: Effect.void,
    stdout: bytesOf(completion.stdout),
    stderr: bytesOf(completion.stderr),
    all: bytesOf(completion.stdout)
  })
}

/** The spawn a script's answer makes: a platform failure fails it, a completed run becomes its handle. */
const answer = (
  result: ScriptResult
): Effect.Effect<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> =>
  PlatformError.isPlatformError(result) ? Effect.fail(result) : Effect.succeed(completedRun(result))

/** A piped command reached the scripted spawner, which scripts standard commands only. */
class PipedCommandNotScripted extends S.TaggedError<PipedCommandNotScripted, { readonly brand: unique symbol }>(
  $I.id("PipedCommandNotScripted")
)(
  "PipedCommandNotScripted",
  { message: S.String },
  { description: "A piped command reached the scripted spawner, which scripts standard commands only." }
) {}

/**
 * A scripted `ChildProcessSpawner` layer.
 *
 * **Details**
 *
 * `byArgs` receives the argv (a redacted word unwrapped) and the options of each spawned command, and answers with a
 * completed run or a `PlatformError` to fail the spawn with. A piped command dies: only standard commands are
 * scripted.
 *
 * @category layers
 */
export const scripted = (
  byArgs: (args: ReadonlyArray<string>, options: ChildProcess.StandardCommand["options"]) => ScriptResult
): Layer.Layer<ChildProcessSpawner.ChildProcessSpawner> =>
  Layer.succeed(
    ChildProcessSpawner.ChildProcessSpawner,
    ChildProcessSpawner.make((command) =>
      ChildProcess.isStandardCommand(command)
        ? answer(byArgs(commandArgs(command), command.options))
        : Effect.die(PipedCommandNotScripted.make({ message: "piped commands not scripted" }))
    )
  )

/** The reason a spawn failed, each kind built by its own case's constructor. */
const SpawnFailureReason = S.TaggedUnion({
  NotFound: { method: S.String, module: S.String }
}).pipe($I.annotate("SpawnFailureReason", { description: "The reason a scripted spawn failed." }))

/**
 * The platform failure of a `git` executable that was not found: what a script answers to fail the spawn itself.
 *
 * @category constants
 */
export const spawnNotFound: PlatformError.PlatformError = PlatformError.systemError(
  SpawnFailureReason.cases.NotFound.make({ module: "ChildProcess", method: "spawn" })
)
