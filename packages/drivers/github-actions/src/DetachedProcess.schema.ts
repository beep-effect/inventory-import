/**
 * Detached children that outlive the step that started them: spawn, readiness probes and reaping.
 *
 * @packageDocumentation
 */

import * as Bool from "effect/Boolean"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as HttpClient from "effect/http/HttpClient"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { IeeeNumber } from "@beep/schema/IeeeNumber"
import * as O from "@beep/utils/Option"

import { DurationInput } from "./DurationInput.schema.ts"
import { isErrno } from "./internal/fsProbe.ts"
import { $I } from "./internal/identity.ts"
import { unstubbed } from "./internal/testDouble.ts"

/**
 * A spawned detached child did not provide a process id.
 *
 * **Example** (Inspect MissingProcessIdError message)
 *
 * ```ts
 * import { MissingProcessIdError } from "@beep/github-actions/DetachedProcess"
 *
 * MissingProcessIdError.make({ message: "No process id was returned" }).message
 * // => "No process id was returned"
 * ```
 *
 * @see {@link MissingProcessIdError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class MissingProcessIdError extends S.TaggedError<MissingProcessIdError, { readonly brand: unique symbol }>(
  $I.id("MissingProcessIdError")
)(
  "MissingProcessIdError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Which command produced no process id." }))
  },
  { description: "A spawned detached child did not provide a process id." }
) {}

export declare namespace MissingProcessIdError {
  /**
   * {@link MissingProcessIdError} as it is encoded.
   *
   * @see {@link MissingProcessIdError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MissingProcessIdError"
    readonly message: string
  }
}

// Effect ChildProcess cannot route detached output to native file descriptors.
const { spawn: spawnChild } = process.getBuiltinModule("node:child_process")
const { closeSync, openSync } = process.getBuiltinModule("node:fs")

/**
 * Raised when the log file for a detached child's output cannot be opened.
 *
 * **Example** (Inspect DetachedLogUnavailableError message)
 *
 * ```ts
 * import { DetachedLogUnavailableError } from "@beep/github-actions/DetachedProcess"
 *
 * DetachedLogUnavailableError.make({ path: "/tmp/server.log" }).message
 * // => "Could not open the detached log file \"/tmp/server.log\""
 * ```
 *
 * @see {@link DetachedLogUnavailableError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class DetachedLogUnavailableError extends S.TaggedError<
  DetachedLogUnavailableError,
  { readonly brand: unique symbol }
>($I.id("DetachedLogUnavailableError"))(
  "DetachedLogUnavailableError",
  {
    /** The log file that could not be opened. */
    path: S.String.pipe(S.annotateKey({ description: "The log file that could not be opened." })),
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when the log file for a detached child's output cannot be opened." }
) {
  /**
   * Guards whether an unknown value is a {@link DetachedLogUnavailableError}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Describes the log path that could not be opened.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { DetachedLogUnavailableError } from "@beep/github-actions/DetachedProcess"
   *
   * DetachedLogUnavailableError.make({ path: "/tmp/server.log" }).message
   * // => "Could not open the detached log file \"/tmp/server.log\""
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Could not open the detached log file "${this.path}"`
  }
}

export declare namespace DetachedLogUnavailableError {
  /**
   * {@link DetachedLogUnavailableError} as it is encoded.
   *
   * @see {@link DetachedLogUnavailableError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DetachedLogUnavailableError"
    readonly path: string
    readonly cause?: S.Json
  }
}

/**
 * Raised when the detached child did not start.
 *
 * **Example** (Inspect DetachedSpawnFailedError message)
 *
 * ```ts
 * import { DetachedSpawnFailedError } from "@beep/github-actions/DetachedProcess"
 *
 * DetachedSpawnFailedError.make({}).message // => "The detached child did not start"
 * ```
 *
 * @see {@link DetachedSpawnFailedError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class DetachedSpawnFailedError extends S.TaggedError<
  DetachedSpawnFailedError,
  { readonly brand: unique symbol }
>($I.id("DetachedSpawnFailedError"))(
  "DetachedSpawnFailedError",
  {
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when the detached child did not start." }
) {
  /**
   * Describes the failure to start the detached child.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { DetachedSpawnFailedError } from "@beep/github-actions/DetachedProcess"
   *
   * DetachedSpawnFailedError.make({}).message // => "The detached child did not start"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return "The detached child did not start"
  }
}

export declare namespace DetachedSpawnFailedError {
  /**
   * {@link DetachedSpawnFailedError} as it is encoded.
   *
   * @see {@link DetachedSpawnFailedError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DetachedSpawnFailedError"
    readonly cause?: S.Json
  }
}

/**
 * Raised when a non-positive pid was handed to DetachedProcess.reap.
 *
 * **Gotchas**
 *
 * See {@link DetachedProcess.reap} for why this is the most important value in the module: a non-positive pid targets
 * a process *group*, not a process.
 *
 * **Example** (Inspect InvalidPidError message)
 *
 * ```ts
 * import { InvalidPidError } from "@beep/github-actions/DetachedProcess"
 *
 * InvalidPidError.make({ pid: 0 }).message
 * // => "Refusing to signal pid 0: a non-positive pid targets a process group, not a process"
 * ```
 *
 * @see {@link InvalidPidError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class InvalidPidError extends S.TaggedError<InvalidPidError, { readonly brand: unique symbol }>(
  $I.id("InvalidPidError")
)(
  "InvalidPidError",
  {
    /** The pid that was refused. */
    pid: IeeeNumber.pipe(S.annotateKey({ description: "The pid that was refused." })),
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when a non-positive pid was handed to DetachedProcess.reap." }
) {
  /**
   * Describes the rejected pid and the process-group signalling risk.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { InvalidPidError } from "@beep/github-actions/DetachedProcess"
   *
   * InvalidPidError.make({ pid: 0 }).message
   * // => "Refusing to signal pid 0: a non-positive pid targets a process group, not a process"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Refusing to signal pid ${this.pid}: a non-positive pid targets a process group, not a process`
  }
}

export declare namespace InvalidPidError {
  /**
   * {@link InvalidPidError} as it is encoded.
   *
   * @see {@link InvalidPidError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidPidError"
    readonly pid: number
    readonly cause?: S.Json
  }
}

/**
 * Raised when a signal was refused, e.g. the process belongs to another user.
 *
 * **Example** (Inspect DetachedSignalFailedError message)
 *
 * ```ts
 * import { DetachedSignalFailedError } from "@beep/github-actions/DetachedProcess"
 *
 * DetachedSignalFailedError.make({ pid: 123 }).message // => "Could not signal pid 123"
 * ```
 *
 * @see {@link DetachedSignalFailedError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class DetachedSignalFailedError extends S.TaggedError<
  DetachedSignalFailedError,
  { readonly brand: unique symbol }
>($I.id("DetachedSignalFailedError"))(
  "DetachedSignalFailedError",
  {
    /** The pid that could not be signalled. */
    pid: S.Finite.pipe(S.annotateKey({ description: "The pid that could not be signalled." })),
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when a signal was refused, e.g. the process belongs to another user." }
) {
  /**
   * Describes the pid that could not be signalled.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { DetachedSignalFailedError } from "@beep/github-actions/DetachedProcess"
   *
   * DetachedSignalFailedError.make({ pid: 123 }).message // => "Could not signal pid 123"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Could not signal pid ${this.pid}`
  }
}

export declare namespace DetachedSignalFailedError {
  /**
   * {@link DetachedSignalFailedError} as it is encoded.
   *
   * @see {@link DetachedSignalFailedError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DetachedSignalFailedError"
    readonly pid: number
    readonly cause?: S.Json
  }
}

/**
 * Raised when the readiness probe never held.
 *
 * **Example** (Inspect DetachedNotReadyError message)
 *
 * ```ts
 * import { DetachedNotReadyError } from "@beep/github-actions/DetachedProcess"
 *
 * DetachedNotReadyError.make({}).message // => "The detached child never became ready"
 * ```
 *
 * @see {@link DetachedNotReadyError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class DetachedNotReadyError extends S.TaggedError<DetachedNotReadyError, { readonly brand: unique symbol }>(
  $I.id("DetachedNotReadyError")
)(
  "DetachedNotReadyError",
  {
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when the readiness probe never held." }
) {
  /**
   * Describes the exhaustion of the readiness probe.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { DetachedNotReadyError } from "@beep/github-actions/DetachedProcess"
   *
   * DetachedNotReadyError.make({}).message // => "The detached child never became ready"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return "The detached child never became ready"
  }
}

export declare namespace DetachedNotReadyError {
  /**
   * {@link DetachedNotReadyError} as it is encoded.
   *
   * @see {@link DetachedNotReadyError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DetachedNotReadyError"
    readonly cause?: S.Json
  }
}

/**
 * Anything that can go wrong spawning, awaiting or reaping a detached child.
 *
 * **Details**
 *
 * One class per failure, rather than one class with a `reason` field. The pid is required on the two members that
 * report one and the path on the one that does, so a value short a field is a compile error rather than a message
 * reading `"undefined"`.
 *
 * @category errors
 */
export type DetachedProcessError =
  | DetachedLogUnavailableError
  | DetachedSpawnFailedError
  | InvalidPidError
  | DetachedSignalFailedError
  | DetachedNotReadyError

/**
 * A validated positive integer process id persisted across action phases.
 *
 * **Details**
 *
 * The schema a pid crosses the phase boundary through.
 *
 * **Gotchas**
 *
 * A pid is persisted in `GITHUB_STATE` by `main` and read back by `post`, which means it makes the round trip as
 * **text**. This is the boundary check on the way back in: a truncated file, an absent key or a `Number("")` all
 * decode to `0`, and `0` is not a process: it is the current process's whole group. Refusing it here means the bad
 * value never reaches {@link DetachedProcess.reap} in the first place, and reap's own guard is the second of two
 * defenses rather than the only one.
 *
 * **The brand is core's**, from `ChildProcessSpawner`: the subprocess vocabulary belongs to core and this package
 * does not re-declare it. What core does not have is a *validating* way to reconstruct one: its constructor is
 * `Brand.nominal`, which applies no runtime check, so `ChildProcessSpawner.ProcessId(0)` succeeds. That is right for a
 * pid the spawner just produced, and wrong for a pid that has been through a text file. This schema is that missing
 * check, and it decodes to core's type so the two are interchangeable.
 *
 * **Example** (Decode a persisted process ID)
 *
 * ```ts
 * import * as Exit from "effect/Exit"
 * import * as S from "effect/Schema"
 *
 * import { ProcessId } from "@beep/github-actions/DetachedProcess"
 *
 * Exit.isFailure(S.decodeExit(ProcessId)(0)) // => true
 * ```
 *
 * @see {@link ProcessId.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ProcessId = S.Number.check(
  S.makeFilter(
    (value: number) => Number.isInteger(value) && value > 0,
    {
      title: "Positive integer process id",
      description: "A positive integer identifying a process rather than a process group."
    },
    true
  ),
  S.isFinite()
).pipe(
  S.brand("ProcessId"),
  $I.annotate("ProcessId", {
    description: "A validated positive integer process id persisted across action phases."
  })
)

export type ProcessId = typeof ProcessId.Type

export declare namespace ProcessId {
  /**
   * {@link ProcessId} as it is encoded.
   *
   * @see {@link ProcessId} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Plain-object detached child launch options retaining optional and explicit-undefined inputs.
 *
 * **Details**
 *
 * How a detached child is started.
 *
 * **Example** (Validate detached launch options)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { DetachedSpawnOptions } from "@beep/github-actions/DetachedProcess"
 *
 * S.is(DetachedSpawnOptions)({ command: "node", logFile: "/tmp/server.log" }) // => true
 * ```
 *
 * @see {@link DetachedSpawnOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DetachedSpawnOptions extends S.Opaque<DetachedSpawnOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The executable. */
    command: S.String.pipe(S.annotateKey({ description: "The executable to start." })),
    /** Its arguments. */
    args: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The executable arguments, omitted for none." }),
      S.optionalKey
    ),
    /**
     * Where the child's stdout and stderr go, opened for append.
     *
     * **Gotchas**
     *
     * A file **descriptor**, not a pipe. An in-process pipe would keep the parent attached to the child and defeat
     * the detachment, which is the upstream limitation this module exists to work around: core's
     * `CommandOptions.stdout` maps to a pipe, and so do its additional fds. If core grows fd routing this becomes a
     * thin adapter over it.
     */
    logFile: S.String.pipe(S.annotateKey({ description: "The file opened for append for stdout and stderr." })),
    /** The working directory. */
    cwd: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The child working directory, omitted to inherit it." })
    ),
    /**
     * The environment the child inherits, before `env` is merged over it.
     *
     * **Details**
     *
     * Omitted, it is the parent's `process.env`: the one sanctioned ambient fallback in this module, the same class
     * of default as `ActionInput.provider`'s environment, and an exception to the package rule stated on `ChildEnv`
     * (ambient process state is never read behind a caller's back) precisely because passing a value here is how a
     * caller opts out of it. Supply it to give the child a controlled block (a test proving exactly what a worker
     * sees, or a worker that must not inherit the action's secrets), remembering that a base without `PATH` costs the
     * child its runtime. An `undefined` value is dropped by Node's spawn, never stringified.
     */
    base: S.optionalKey(S.Record(S.String, S.UndefinedOr(S.String))).pipe(
      S.annotateKey({ description: "The base environment; omitted uses process.env at spawn time." })
    ),
    /**
     * Environment additions.
     *
     * **Gotchas**
     *
     * **Merged over `base` (the parent's environment when omitted), not substituted for it.** A bare environment
     * costs the child `PATH`, which usually means it cannot find its own runtime and dies before writing a word to
     * the log: a failure that looks like a spawn bug and is not. Secrets belong here only via `Secret.forChildEnv`,
     * which masks them on the way out.
     */
    env: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({ description: "Environment additions merged over the base." })
    )
  }).pipe(
    $I.annotate("DetachedSpawnOptions", {
      description: "Plain-object detached child launch options retaining optional and explicit-undefined inputs."
    })
  )
) {}

export declare namespace DetachedSpawnOptions {
  /**
   * {@link DetachedSpawnOptions} as it is encoded.
   *
   * @see {@link DetachedSpawnOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly command: string
    readonly args?: ReadonlyArray<string>
    readonly logFile: string
    readonly cwd?: string
    readonly base?: { readonly [x: string]: string | undefined }
    readonly env?: { readonly [x: string]: string }
  }
}

/**
 * How long to wait for a detached child to become ready.
 *
 * **Details**
 *
 * Both fields start at their usual values when left out: 40 retries after the first probe, 150 milliseconds apart.
 *
 * **Example** (Validate readiness options)
 *
 * ```ts
 * import { ReadinessOptions } from "@beep/github-actions/DetachedProcess"
 *
 * ReadinessOptions.make({}).attempts // => 40
 * ```
 *
 * @see {@link ReadinessOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ReadinessOptions extends S.Opaque<ReadinessOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** How many times to retry after the first probe. */
    attempts: S.Finite.pipe(
      S.annotateKey({ description: "How many times to retry after the first probe. Starts at 40." }),
      S.withConstructorDefault(Effect.succeed(40)),
      S.withDecodingDefaultKey(Effect.succeed(40))
    ),
    /** Time between probes. */
    interval: DurationInput.pipe(
      S.annotateKey({ description: "Time between probes. Starts at 150 milliseconds." }),
      S.withConstructorDefault(Effect.succeed<Duration.Input>("150 millis")),
      S.withDecodingDefaultKey(Effect.succeed<Duration.Input>("150 millis"))
    )
  }).pipe($I.annotate("ReadinessOptions", { description: "How long to wait for a detached child to become ready." }))
) {}

export declare namespace ReadinessOptions {
  /**
   * {@link ReadinessOptions} as it is encoded.
   *
   * @see {@link ReadinessOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attempts?: number
    readonly interval?: Duration.Input
  }
}

/**
 * The module's operations as a value: the seam a consumer's tests inject.
 *
 * **Details**
 *
 * `DetachedProcess` is statics on a class, deliberately: there is no scope to hang a service off, because the whole
 * point is a child that outlives the process holding any handle to it. The cost of that choice is that the package's
 * `makeTest`/`layerTest` convention has nothing to attach to: statics cannot be swapped by a layer, and a test must
 * never spawn a real child, poll a real port, or, above all, signal a real pid. This interface restores the seam as
 * **parameter injection**: production code takes a `DetachedProcessOps`, defaulting to {@link DetachedProcess.ops},
 * and a test passes {@link DetachedProcess.makeTestOps} with only the members it means to observe.
 *
 * {@link DetachedProcess.httpProbe} is deliberately not a member. It is a probe *constructor* with no process side
 * effect of its own; a test stubs `awaitReady` (the operation that runs the probe) or provides a stub `HttpClient`.
 *
 * @category models
 */
export interface DetachedProcessOps {
  /**
   * {@link DetachedProcess.awaitReady}.
   */
  readonly awaitReady: {
    /**
     * Data-last: the readiness options first, then the probe.
     *
     * **Example** (Wait on a probe given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { DetachedProcessOps } from "@beep/github-actions/DetachedProcess"
     * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
     *
     * const ops: DetachedProcessOps = DetachedProcess.ops
     * Effect.isEffect(ops.awaitReady({ attempts: 2 })(Effect.succeed(true))) // => true
     * ```
     */
    (
      options: ReadinessOptions.Encoded
    ): <E, R>(probe: Effect.Effect<boolean, E, R>) => Effect.Effect<void, E | DetachedProcessError, R>
    /**
     * Data-first: the probe and the readiness options in one call.
     *
     * **Example** (Wait on a probe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { DetachedProcessOps } from "@beep/github-actions/DetachedProcess"
     * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
     *
     * const ops: DetachedProcessOps = DetachedProcess.ops
     * Effect.isEffect(ops.awaitReady(Effect.succeed(true), {})) // => true
     * ```
     */
    <E, R>(
      probe: Effect.Effect<boolean, E, R>,
      options: ReadinessOptions.Encoded
    ): Effect.Effect<void, E | DetachedProcessError, R>
  }
  /**
   * {@link DetachedProcess.reap}.
   */
  readonly reap: {
    /**
     * Data-last: the signal first, then the pid.
     *
     * **Example** (Reap a pid given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { DetachedProcessOps } from "@beep/github-actions/DetachedProcess"
     * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
     *
     * const ops: DetachedProcessOps = DetachedProcess.ops
     * Effect.isEffect(ops.reap("SIGTERM")(0)) // => true
     * ```
     */
    (signal: NodeJS.Signals): (pid: number) => Effect.Effect<boolean, DetachedProcessError>
    /**
     * Data-first: the pid and the signal in one call.
     *
     * **Example** (Reap a pid)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { DetachedProcessOps } from "@beep/github-actions/DetachedProcess"
     * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
     *
     * const ops: DetachedProcessOps = DetachedProcess.ops
     * Effect.isEffect(ops.reap(0, "SIGTERM")) // => true
     * ```
     */
    (pid: number, signal: NodeJS.Signals): Effect.Effect<boolean, DetachedProcessError>
  }
  /**
   * {@link DetachedProcess.spawn}.
   */
  readonly spawn: (
    options: DetachedSpawnOptions.Encoded
  ) => Effect.Effect<ChildProcessSpawner.ProcessId, DetachedProcessError>
}

const dies = unstubbed("DetachedProcess.makeTestOps")

/**
 * A long-lived child that outlives the phase that started it.
 *
 * **Details**
 *
 * The shape an action needs is three separate things, because the child survives the process that spawned it:
 * `main` starts it and persists the pid, `main` or `post` waits on a domain predicate rather than on time, and `post`
 * (a **different process**, holding no handle to the child) signals the pid it read back out of `GITHUB_STATE`.
 *
 * That last step is why this lives here rather than in a command runner. There is no `ChildProcess` to `.kill()`;
 * there is only a number that has been through a text file. See {@link DetachedProcess.reap}.
 *
 * **Example** (Start a detached server and await readiness)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
 *
 * const healthCheck = DetachedProcess.httpProbe("http://localhost:3000/health")
 * const program = Effect.gen(function* () {
 *   const pid = yield* DetachedProcess.spawn({ command: "node", args: ["server.js"], logFile: "/tmp/server.log" })
 *   yield* DetachedProcess.awaitReady(healthCheck, {})
 *   return pid
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category programs
 */
export abstract class DetachedProcess {
  /**
   * Start a detached child with its output routed to a log file.
   *
   * **Details**
   *
   * The parent closes its own copy of the descriptor at once: the child holds a duplicate, so the log keeps filling
   * after the action's process exits, which is the entire point.
   *
   * **Example** (Construct a detached server launch)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
   *
   * const program = DetachedProcess.spawn({ command: "node", args: ["server.js"], logFile: "/tmp/server.log" })
   * Effect.isEffect(program) // => true
   * ```
   *
   * @category programs
   */
  static readonly spawn = Effect.fn("DetachedProcess.spawn")(function* (
    options: DetachedSpawnOptions.Encoded
  ): Effect.fn.Return<ChildProcessSpawner.ProcessId, DetachedLogUnavailableError | DetachedSpawnFailedError> {
    const descriptor = yield* Effect.try({
      try: () => openSync(options.logFile, "a"),
      catch: (cause) => DetachedLogUnavailableError.make({ path: options.logFile, cause })
    })

    const pid = yield* Effect.try({
      try: () => {
        const child = spawnChild(options.command, P.isUndefined(options.args) ? [] : [...options.args], {
          ...O.getSomesStruct({ cwd: O.fromUndefinedOr(options.cwd) }),
          env: { ...(P.isUndefined(options.base) ? process.env : options.base), ...options.env },
          detached: true,
          stdio: ["ignore", descriptor, descriptor]
        })
        // A `ChildProcess` with no `error` listener re-throws the event, so a missing binary would take down the
        // ACTION rather than failing this call: the emit is asynchronous and lands after the check below has already
        // reported the failure properly. The parent has deliberately let go of this child, so there is nothing left
        // for it to do with the event except not die of it.
        child.on("error", () => {})
        child.unref()
        return child.pid
      },
      catch: (cause) => DetachedSpawnFailedError.make({ cause })
    }).pipe(
      Effect.filterOrFail(P.isNotUndefined, () =>
        DetachedSpawnFailedError.make({
          cause: MissingProcessIdError.make({ message: `"${options.command}" produced no process id` })
        })
      ),
      Effect.ensuring(Effect.sync(() => closeSync(descriptor)))
    )

    return ChildProcessSpawner.ProcessId(pid)
  })

  /**
   * Poll a predicate until it holds.
   *
   * **Details**
   *
   * A domain predicate rather than a sleep: "the server answers" is the thing being waited for, and any fixed delay is
   * at once too long on a fast runner and too short on a slow one.
   *
   * A probe *failure* is propagated rather than treated as "not ready": a probe that cannot run is a different
   * situation from a child that is not up yet, and silently retrying the first is how a misconfigured probe becomes a
   * timeout six seconds later with nothing to show for it.
   *
   * @category programs
   */
  static readonly awaitReady: {
    /**
     * Data-last: the readiness options first, then the probe.
     *
     * **Example** (Accept a ready predicate given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
     *
     * Effect.succeed(true).pipe(DetachedProcess.awaitReady({ attempts: 2 }), Effect.as("ready"), Effect.runSync)
     * // => "ready"
     * ```
     */
    (
      options: ReadinessOptions.Encoded
    ): <E, R>(probe: Effect.Effect<boolean, E, R>) => Effect.Effect<void, E | DetachedNotReadyError, R>
    /**
     * Data-first: the probe and the readiness options in one call.
     *
     * **Example** (Accept a ready predicate)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
     *
     * const waited = DetachedProcess.awaitReady(Effect.succeed(true), {})
     * waited.pipe(Effect.as("ready"), Effect.runSync) // => "ready"
     * ```
     */
    <E, R>(
      probe: Effect.Effect<boolean, E, R>,
      options: ReadinessOptions.Encoded
    ): Effect.Effect<void, E | DetachedNotReadyError, R>
  } = dual(
    2,
    Effect.fn("DetachedProcess.awaitReady")(function* <E, R>(
      probe: Effect.Effect<boolean, E, R>,
      options: ReadinessOptions.Encoded
    ): Effect.fn.Return<void, E | DetachedNotReadyError, R> {
      const settings = ReadinessOptions.make(options)
      const ready = yield* Effect.repeat(probe, {
        schedule: Schedule.spaced(settings.interval),
        times: settings.attempts,
        until: (answer) => answer
      })
      if (!ready) {
        return yield* DetachedNotReadyError.make({})
      }
    })
  )

  /**
   * A readiness probe over HTTP: `true` when a `GET` answers 2xx.
   *
   * **Details**
   *
   * The probe {@link DetachedProcess.awaitReady} almost always wants: an HTTP `GET` at a port the child is still
   * binding, where connection-refused *is* "not up yet". The probe's error channel must stay empty, because
   * `awaitReady` deliberately propagates probe failures, and a refused connection is not a failure of the probe.
   *
   * So this probe never fails: a refused connection, any other transport error and a non-2xx answer all collapse to
   * `false`, leaving `awaitReady`'s own exhaustion as the only failure left. That is a deliberate opt-out of the
   * propagate-probe-failures posture, and it is only sound because every failure an HTTP readiness check can see
   * means the same thing here. The cost is the documented one: a *misconfigured* probe (a typo'd port, a wrong path)
   * is indistinguishable from a child that never came up, and reports as {@link DetachedNotReadyError} only after the
   * full budget. A probe whose failures are meaningfully distinct should stay a hand-written effect with those
   * failures in `E`.
   *
   * The request goes through core's `HttpClient` (`Action.run` provides it ambiently) rather than a bare `fetch`, per
   * the package rule that everything that *can* go through a core contract does.
   *
   * **Example** (Construct an HTTP readiness check)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
   *
   * Effect.isEffect(DetachedProcess.httpProbe("http://localhost:3000/health")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly httpProbe = (url: string | URL): Effect.Effect<boolean, never, HttpClient.HttpClient> =>
    HttpClient.get(url).pipe(
      Effect.map((response) => response.status >= 200 && response.status < 300),
      Effect.orElseSucceed(() => false)
    )

  /**
   * Signal a pid that came back across the phase boundary.
   *
   * **Gotchas**
   *
   * **The guard is the reason this function exists.** `process.kill(0, …)` signals the caller's entire process group
   * and `process.kill(-1, …)` signals every process the user owns, so on a GitHub runner an unguarded reap of a pid
   * that decoded to `0` takes down the job that is running it. The value is exactly the one most likely to be wrong:
   * it is what an absent state key, a truncated state file or a `Number("")` all produce.
   *
   * A non-positive pid therefore fails **typed and before any signal is sent**. The parameter is a plain `number`
   * rather than a {@link ProcessId} on purpose: the value arrives as text from another process, so the type system
   * stopped applying the moment it crossed that boundary, and a guard that only a well-typed caller can trip is not a
   * guard.
   *
   * Answers `false` for a process that is already gone, because a `post` phase finding its child already dead is the
   * normal ending, not a failure. The usual signal is `"SIGTERM"`.
   *
   * @category programs
   */
  static readonly reap: {
    /**
     * Data-last: the signal first, then the pid.
     *
     * **Example** (Reject a process-group pid given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
     *
     * const program = DetachedProcess.reap("SIGTERM")(0).pipe(
     *   Effect.match({ onFailure: (error) => error._tag, onSuccess: String })
     * )
     * Effect.runSync(program) // => "InvalidPidError"
     * ```
     */
    (signal: NodeJS.Signals): (pid: number) => Effect.Effect<boolean, InvalidPidError | DetachedSignalFailedError>
    /**
     * Data-first: the pid and the signal in one call.
     *
     * **Example** (Reject a process-group pid before signalling)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
     *
     * const program = DetachedProcess.reap(0, "SIGTERM").pipe(
     *   Effect.match({ onFailure: (error) => error._tag, onSuccess: String })
     * )
     * Effect.runSync(program) // => "InvalidPidError"
     * ```
     */
    (pid: number, signal: NodeJS.Signals): Effect.Effect<boolean, InvalidPidError | DetachedSignalFailedError>
  } = dual(
    2,
    Effect.fn("DetachedProcess.reap")(function* (
      pid: number,
      signal: NodeJS.Signals
    ): Effect.fn.Return<boolean, InvalidPidError | DetachedSignalFailedError> {
      if (!Number.isInteger(pid) || pid <= 0) {
        return yield* InvalidPidError.make({ pid })
      }
      return yield* Effect.try({
        try: () => {
          process.kill(pid, signal)
          return true
        },
        catch: (cause) => DetachedSignalFailedError.make({ pid, cause })
      }).pipe(
        // Classify the errno the wrapper carries, not the wrapper itself: the tagged error has no `code`, so testing
        // it never matched ESRCH.
        Effect.catch((error) =>
          Bool.match(isErrno(error.cause, "ESRCH"), {
            onTrue: () => Effect.succeed(false),
            onFalse: () => Effect.fail(error)
          })
        )
      )
    })
  )

  /**
   * The real operations: the production default for a {@link DetachedProcessOps} parameter.
   *
   * **Details**
   *
   * The members ARE the statics (same references, not wrappers), so taking the seam costs a consumer nothing over
   * calling the statics directly.
   *
   * **Example** (Inspect the production operation seam)
   *
   * ```ts
   * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
   *
   * DetachedProcess.ops.spawn === DetachedProcess.spawn // => true
   * ```
   *
   * @category constants
   */
  static readonly ops: DetachedProcessOps = {
    spawn: DetachedProcess.spawn,
    awaitReady: DetachedProcess.awaitReady,
    reap: DetachedProcess.reap
  }

  /**
   * A test double. Unstubbed members die rather than silently succeeding.
   *
   * **Details**
   *
   * The package's `makeTest` convention, on the module's one non-service. Every member a test does not stub dies
   * loudly **naming the member** when it runs, because silence is worse here than anywhere else in the package: a
   * spawn that silently "succeeds" fakes a child that does not exist, and a reap that silently succeeds asserts
   * nothing about the one call whose production form signals a real pid.
   *
   * **Example** (Stub reaping without signalling a process)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { DetachedProcess } from "@beep/github-actions/DetachedProcess"
   *
   * const ops = DetachedProcess.makeTestOps({
   *   reap: dual(2, (_pid: number, _signal: NodeJS.Signals) => Effect.succeed(false))
   * })
   * Effect.runSync(ops.reap(123, "SIGTERM")) // => false
   * ```
   *
   * @category constructors
   */
  static readonly makeTestOps = (overrides?: Partial<DetachedProcessOps>): DetachedProcessOps => ({
    spawn: () => dies("spawn"),
    awaitReady: dual(
      2,
      <E, R>(
        _probe: Effect.Effect<boolean, E, R>,
        _options: ReadinessOptions.Encoded
      ): Effect.Effect<void, E | DetachedProcessError, R> => dies("awaitReady")
    ),
    reap: dual(2, (_pid: number, _signal: NodeJS.Signals): Effect.Effect<boolean, DetachedProcessError> =>
      dies("reap")
    ),
    ...overrides
  })
}
