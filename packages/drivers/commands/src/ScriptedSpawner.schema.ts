/**
 * A scripted child-process spawner for tests: each spawn is answered by a script instead of a real process, and
 * recorded with its arguments, environment and options.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as Types from "effect/Types"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import type * as CommandLine from "effect/process/CommandLine"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { ExitCode, RunOptions } from "./Run.schema.ts"
import { $I } from "./internal/identity.ts"

/** A piped command reached the scripted spawner, which scripts standard commands only. */
class ScriptedPipelineError extends S.TaggedError<ScriptedPipelineError, { readonly brand: unique symbol }>(
  $I.id("ScriptedPipelineError")
)(
  "ScriptedPipelineError",
  { message: S.String },
  { description: "A piped command reached the standard-command-only scripted spawner." }
) {}

/** A script answered with a completion its schema refuses: the test's wiring is wrong. */
class ScriptDefect extends S.TaggedError<ScriptDefect, { readonly brand: unique symbol }>($I.id("ScriptDefect"))(
  "ScriptDefect",
  { message: S.String },
  { description: "A scripted completion its schema refused, raised as a defect." }
) {}

/**
 * A scripted completed run with optional output, exit code and hang flag.
 *
 * **Details**
 *
 * Absent output is empty, an absent exit code is 0, and `hang: true` leaves the exit code unresolved, so a timeout can
 * be tested.
 *
 * **Example** (Script a failing run)
 *
 * ```ts
 * import { ScriptCompletion } from "@beep/commands/ScriptedSpawner"
 *
 * ScriptCompletion.make({ stderr: "boom", exit: 2 }).exit
 * // => 2
 * ```
 *
 * @see {@link ScriptCompletion.Encoded} for fields such as `stdout` and `stderr`
 * @category models
 */
export class ScriptCompletion extends S.Opaque<ScriptCompletion, { readonly brand: unique symbol }>()(
  S.Struct({
    stdout: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Scripted standard output." })),
    stderr: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Scripted standard error." })),
    exit: S.optionalKey(ExitCode).pipe(S.annotateKey({ description: "Scripted integer process exit code." })),
    hang: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Whether exitCode remains unresolved." }))
  }).pipe(
    $I.annotate("ScriptCompletion", {
      description: "A scripted completed run with optional output, exit code and hang flag."
    })
  )
) {
  static readonly is = S.is(this)
}

export declare namespace ScriptCompletion {
  /**
   * {@link ScriptCompletion} as it is encoded: the plain object a script returns.
   *
   * @see {@link ScriptCompletion} for the schema that checks fields such as `stdout` and `stderr`
   * @category models
   */
  export interface Encoded {
    readonly stdout?: string
    readonly stderr?: string
    readonly exit?: number
    readonly hang?: boolean
  }
}

/**
 * A scripted completed run or an opaque platform spawn failure.
 *
 * **Example** (Accept a platform failure)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { ScriptedSpawner, ScriptResult } from "@beep/commands/ScriptedSpawner"
 *
 * S.is(ScriptResult)(ScriptedSpawner.notFound("tool"))
 * // => true
 * ```
 *
 * @see {@link ScriptResult.Encoded} for the input alternatives `PlatformError.PlatformError` and `ScriptCompletion.Encoded`
 * @category models
 */
export const ScriptResult = S.declare(
  (input): input is PlatformError.PlatformError | ScriptCompletion.Encoded =>
    PlatformError.isPlatformError(input) || ScriptCompletion.is(input)
).pipe($I.annotate("ScriptResult", { description: "A scripted completed run or an opaque platform spawn failure." }))

export type ScriptResult = typeof ScriptResult.Type

export declare namespace ScriptResult {
  /**
   * {@link ScriptResult} as it is encoded: what a script returns.
   *
   * @see {@link ScriptResult} for the schema that distinguishes the cases `PlatformError.PlatformError` and `ScriptCompletion.Encoded`
   * @category models
   */
  export type Encoded = PlatformError.PlatformError | ScriptCompletion.Encoded
}

/**
 * One spawn as its script sees it: the executable, and its arguments as the child receives them.
 *
 * @category models
 */
export interface SpawnRequest {
  /**
   * The executable spawned.
   */
  readonly command: string
  /**
   * Its arguments, a redacted word unwrapped.
   */
  readonly args: ReadonlyArray<string>
}

/**
 * The script a {@link ScriptedSpawner} answers each spawn with: the spawn in, a completion or a platform failure out.
 *
 * **Example** (Script a version probe)
 *
 * ```ts
 * import type { SpawnScript } from "@beep/commands/ScriptedSpawner"
 *
 * const script: SpawnScript = ({ command }) => ({ stdout: `${command} 1.2.3\n` })
 * script({ command: "tool", args: [] })
 * // => { stdout: "tool 1.2.3\n" }
 * ```
 *
 * @category models
 */
export type SpawnScript = (spawn: SpawnRequest) => ScriptResult.Encoded

/** An opaque platform byte input stream. */
const InputStream = S.declare((input): input is Stream.Stream<Uint8Array, PlatformError.PlatformError> =>
  Stream.isStream(input)
).pipe($I.annotate("InputStream", { description: "Opaque platform byte input stream." }))

/** An opaque platform byte output sink. */
const OutputSink = S.declare((input): input is Sink.Sink<Uint8Array, Uint8Array, never, PlatformError.PlatformError> =>
  Sink.isSink(input)
).pipe($I.annotate("OutputSink", { description: "Opaque platform byte output sink." }))

/** The platform's standard-stream modes. */
// literal-case: Node's stdio modes, read as written by the platform
const StdioMode = LiteralKit(["pipe", "inherit", "ignore", "overlapped"]).pipe(
  $I.annotate("StdioMode", { description: "Platform standard-stream modes." })
)

/** What standard input is fed from: a mode or a byte stream. */
const InputCarrier = S.Union([StdioMode, InputStream]).pipe(
  $I.annotate("InputCarrier", { description: "Platform stdin carrier." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** Where standard output or standard error goes: a mode or a byte sink. */
const OutputCarrier = S.Union([StdioMode, OutputSink]).pipe(
  $I.annotate("OutputCarrier", { description: "Platform stdout/stderr carrier." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** The platform's buffer encodings. */
// literal-case: Node's buffer encodings, read as written by the platform
const Encoding = LiteralKit([
  "ascii",
  "utf8",
  "utf-8",
  "utf16le",
  "utf-16le",
  "ucs2",
  "ucs-2",
  "base64",
  "base64url",
  "latin1",
  "binary",
  "hex"
]).pipe($I.annotate("Encoding", { description: "Platform buffer encodings." }))

/** The platform's process termination signals. */
// literal-case: POSIX signal names, read as written by the platform
const Signal = LiteralKit([
  "SIGABRT",
  "SIGALRM",
  "SIGBUS",
  "SIGCHLD",
  "SIGCONT",
  "SIGFPE",
  "SIGHUP",
  "SIGILL",
  "SIGINT",
  "SIGIO",
  "SIGIOT",
  "SIGKILL",
  "SIGPIPE",
  "SIGPOLL",
  "SIGPROF",
  "SIGPWR",
  "SIGQUIT",
  "SIGSEGV",
  "SIGSTKFLT",
  "SIGSTOP",
  "SIGSYS",
  "SIGTERM",
  "SIGTRAP",
  "SIGTSTP",
  "SIGTTIN",
  "SIGTTOU",
  "SIGUNUSED",
  "SIGURG",
  "SIGUSR1",
  "SIGUSR2",
  "SIGVTALRM",
  "SIGWINCH",
  "SIGXCPU",
  "SIGXFSZ",
  "SIGBREAK",
  "SIGLOST",
  "SIGINFO"
]).pipe($I.annotate("Signal", { description: "Platform process termination signals." }))

/** The environment a child receives, an explicitly unset variable included. */
const Environment = S.Record(S.String, S.UndefinedOr(S.String)).pipe(
  $I.annotate("Environment", {
    description:
      "Platform environment values, including explicitly undefined entries, mutable as core CommandOptions declares them."
  })
)

/** The environment a command is given, redacted values and explicitly unset variables included. */
const CommandEnvironment = S.Record(S.String, S.UndefinedOr(S.Union([S.String, S.Redacted(S.String)]))).pipe(
  $I.annotate("CommandEnvironment", {
    description: "Platform command environment values, including redacted and explicitly undefined entries."
  })
)

/** A word of a command line as the child receives it: a redacted word unwrapped. */
const wordValue = (word: CommandLine.Word): string => (Redacted.isRedacted(word) ? Redacted.value(word) : word)

/** An environment value as the child receives it. */
const envValue = (value: CommandLine.Word | undefined): string | undefined =>
  P.isUndefined(value) ? value : wordValue(value)

/** An `fd${number}` option key, with every spelling of its number the platform's template accepts. */
const AdditionalFdKey = S.TemplateLiteral([
  "fd",
  S.String.check(
    S.isPattern(
      /^\s*(?:[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|0[xX][\da-fA-F]+|0[bB][01]+|0[oO][0-7]+|\s)\s*$/u,
      { description: "A numeric-template spelling, including whitespace, radix prefixes and exponents." }
    )
  )
]).pipe(
  $I.annotate("AdditionalFdKey", {
    description: "Core fd${number} option keys without narrowing their numeric spellings."
  })
)

/** An additional descriptor: an input fed from a stream, or an output drained into a sink. */
const AdditionalFd = S.Union([
  S.Struct({
    // literal-case: Node's descriptor kinds, read as written by the platform
    type: S.tag("input"),
    stream: S.optionalKey(InputStream)
  }),
  S.Struct({
    // literal-case: Node's descriptor kinds, read as written by the platform
    type: S.tag("output"),
    sink: S.optionalKey(OutputSink)
  })
]).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("AdditionalFd", { description: "An additional descriptor: an input stream or an output sink." })
)

/** Whether a standard-input option is a mode or stream, or a stream with its settings. */
const isStdinOption = (input: unknown): boolean =>
  InputCarrier.is(input) ||
  S.is(S.Struct({ stream: InputCarrier, endOnDone: S.optionalKey(S.Boolean), encoding: S.optionalKey(Encoding) }))(
    input
  )

/** Whether an output option is a mode or sink, or a sink with its settings. */
const isOutputOption = (input: unknown): boolean =>
  OutputCarrier.is(input) || S.is(S.Struct({ stream: S.optionalKey(OutputCarrier) }))(input)

/** The platform's standard-input option. */
const StdinOption = S.declare((input): input is NonNullable<ChildProcess.CommandOptions["stdin"]> =>
  isStdinOption(input)
).pipe($I.annotate("StdinOption", { description: "Platform stdin option: a carrier, or a stream with settings." }))

/** The platform's standard-output or standard-error option. */
const OutputOption = S.declare((input): input is NonNullable<ChildProcess.CommandOptions["stdout"]> =>
  isOutputOption(input)
).pipe($I.annotate("OutputOption", { description: "Platform stdout/stderr option: a carrier, or a sink setting." }))

/** Whether a value has the known shape of the platform's command options. */
const isCommandOptions = S.is(
  S.Struct({
    killSignal: S.optionalKey(Signal),
    forceKillAfter: RunOptions.fields.timeout,
    cwd: S.optionalKey(S.String),
    env: S.optionalKey(CommandEnvironment),
    extendEnv: S.optionalKey(S.Boolean),
    shell: S.optionalKey(S.Union([S.Boolean, S.String])),
    detached: S.optionalKey(S.Boolean),
    windowsHide: S.optionalKey(S.Boolean),
    stdin: S.optionalKey(StdinOption),
    stdout: S.optionalKey(OutputOption),
    stderr: S.optionalKey(OutputOption),
    additionalFds: S.optionalKey(S.Record(AdditionalFdKey, AdditionalFd))
  })
)

/** The platform's complete command options, checked against their known shape and kept as given. */
const CommandOptions = S.declare((input): input is ChildProcess.CommandOptions => isCommandOptions(input)).pipe(
  $I.annotate("CommandOptions", {
    description: "Opaque complete platform command options checked against their known shape."
  })
)

/**
 * An observed spawn with its full options and live unref state.
 *
 * **Details**
 *
 * `args` and `env` are as the child receives them: a redacted word is unwrapped. `unrefed` turns true when the
 * handle's `unref` actually runs.
 *
 * **Example** (Read a recorded spawn)
 *
 * ```ts
 * import { SpawnRecord } from "@beep/commands/ScriptedSpawner"
 *
 * const record = SpawnRecord.make({
 *   command: "tool",
 *   args: ["--version"],
 *   cwd: undefined,
 *   env: undefined,
 *   extendEnv: undefined,
 *   options: {},
 *   unrefed: false
 * })
 * record.args
 * // => ["--version"]
 * ```
 *
 * @see {@link SpawnRecord.Encoded} for fields such as `command` and `args`
 * @category models
 */
export class SpawnRecord extends S.Opaque<SpawnRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    command: S.String.pipe(S.annotateKey({ description: "The spawned executable." })),
    args: S.Array(S.String).pipe(S.annotateKey({ description: "Arguments exactly as spawned." })),
    cwd: S.UndefinedOr(S.String).pipe(S.annotateKey({ description: "The working directory, when set." })),
    env: S.UndefinedOr(Environment).pipe(S.annotateKey({ description: "The environment, when set." })),
    extendEnv: S.UndefinedOr(S.Boolean).pipe(
      S.annotateKey({ description: "Whether parent environment extension was requested." })
    ),
    options: CommandOptions.pipe(S.annotateKey({ description: "The complete platform command options." })),
    unrefed: S.Boolean.pipe(S.annotateKey({ description: "Live state set when unref actually runs." }))
  }).pipe($I.annotate("SpawnRecord", { description: "An observed spawn with its full options and live unref state." }))
) {}

export declare namespace SpawnRecord {
  /**
   * {@link SpawnRecord} as it is encoded.
   *
   * @see {@link SpawnRecord} for the schema that checks fields such as `command` and `args`
   * @category models
   */
  export interface Encoded {
    readonly command: string
    readonly args: ReadonlyArray<string>
    readonly cwd: string | undefined
    readonly env: { readonly [x: string]: string | undefined } | undefined
    readonly extendEnv: boolean | undefined
    readonly options: ChildProcess.CommandOptions
    readonly unrefed: boolean
  }
}

/** A scripted completion with its absent parts settled: empty output, exit code 0, no hang. */
class ScriptOutcome extends S.Opaque<ScriptOutcome, { readonly brand: unique symbol }>()(
  S.Struct({
    stdout: S.String.pipe(
      S.withDecodingDefaultKey(Effect.succeed("")),
      S.annotateKey({ description: "Scripted standard output, empty when none was given." })
    ),
    stderr: S.String.pipe(
      S.withDecodingDefaultKey(Effect.succeed("")),
      S.annotateKey({ description: "Scripted standard error, empty when none was given." })
    ),
    exit: ExitCode.pipe(
      S.withDecodingDefaultKey(Effect.succeed(0)),
      S.annotateKey({ description: "Scripted exit code, 0 when none was given." })
    ),
    hang: S.Boolean.pipe(
      S.withDecodingDefaultKey(Effect.succeed(false)),
      S.annotateKey({ description: "Whether the exit code stays unresolved, false when not said." })
    )
  }).pipe(
    $I.annotate("ScriptOutcome", { description: "A scripted completion with its absent output and exit settled." })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

declare namespace ScriptOutcome {
  export interface Encoded {
    readonly stdout?: string
    readonly stderr?: string
    readonly exit?: number
    readonly hang?: boolean
  }
}

/** The settled outcome of a scripted completion; a completion its schema refuses is a test's wrong wiring. */
const outcomeOf = (completion: ScriptCompletion.Encoded): Effect.Effect<ScriptOutcome> =>
  ScriptOutcome.decodeEffect({ ...completion }).pipe(
    Effect.catchTag("SchemaError", (error) =>
      Effect.die(ScriptDefect.make({ message: `ScriptedSpawner: invalid scripted completion, ${error.message}` }))
    )
  )

/** The bytes of a text as a stream; an empty text is an empty stream. */
const bytes = (text: string): Stream.Stream<Uint8Array, PlatformError.PlatformError> =>
  Str.isEmpty(text) ? Stream.empty : Stream.make(new TextEncoder().encode(text))

/** The exit statuses a handle reports. */
const ExitStatus = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

/** The fields of a scripted spawn failure: the module, the method and what the system said. */
const spawnFailureFields = {
  module: S.String.pipe(S.annotateKey({ description: "The platform module that failed." })),
  method: S.String.pipe(S.annotateKey({ description: "The method that failed." })),
  description: S.String.pipe(S.annotateKey({ description: "What the system said, as Node words it." }))
}

/** A spawn failure with its reason, each built by its own case's constructor. */
const SpawnFailure = S.TaggedUnion({
  NotFound: spawnFailureFields,
  PermissionDenied: spawnFailureFields
}).pipe($I.annotate("SpawnFailure", { description: "A scripted spawn failure with its reason." }))

/** One scripted spawn: the script, the record list, and the standard command spawned. */
interface Spawning {
  readonly script: SpawnScript
  readonly spawns: MutableRef.MutableRef<ReadonlyArray<SpawnRecord>>
  readonly command: ChildProcess.StandardCommand
}

/** The handle of a scripted completion, whose `unref` marks the record. */
const handleOf = Effect.fnUntraced(function* (given: {
  readonly completion: ScriptCompletion.Encoded
  readonly record: Types.Mutable<SpawnRecord>
}): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle> {
  const { completion, record } = given
  const outcome = yield* outcomeOf(completion)
  const exitCode = outcome.hang ? Effect.never : Effect.succeed(ChildProcessSpawner.ExitCode(outcome.exit))
  return ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(4242),
    exitCode,
    exitStatus: Effect.map(exitCode, (code) => ExitStatus.Exited({ code })),
    isRunning: Effect.succeed(false),
    kill: () => Effect.void,
    stdin: Sink.drain,
    stdout: bytes(outcome.stdout),
    stderr: bytes(outcome.stderr),
    all: bytes(`${outcome.stdout}${outcome.stderr}`),
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
    unref: Effect.sync(() => {
      record.unrefed = true
      return Effect.void
    })
  })
})

/** Records a standard command's spawn and answers it with the script. */
const spawnScripted = (
  spawning: Spawning
): Effect.Effect<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> => {
  const { script, spawns, command } = spawning
  const argsAsChildReceives = A.map(command.args, wordValue)
  const envAsChildReceives = P.isUndefined(command.options.env) ? undefined : R.map(command.options.env, envValue)
  return Effect.suspend(() => {
    const record: Types.Mutable<SpawnRecord> = SpawnRecord.make({
      command: command.command,
      args: argsAsChildReceives,
      cwd: command.options.cwd,
      env: envAsChildReceives,
      extendEnv: command.options.extendEnv,
      options: command.options,
      unrefed: false
    })
    MutableRef.update(spawns, (recorded): ReadonlyArray<SpawnRecord> => A.append(recorded, record))
    const result = script({ command: command.command, args: argsAsChildReceives })
    if (PlatformError.isPlatformError(result)) return Effect.fail(result)
    return handleOf({ completion: result, record })
  })
}

/**
 * A scripted child-process spawner for tests: provide its `layer`, run the code under test, then read `spawns`.
 *
 * **Details**
 *
 * Each spawn is recorded before the script answers it. A completion becomes a handle whose output is the scripted
 * text and whose exit code is the scripted one (0 by default); `hang: true` leaves it unresolved. A platform failure
 * fails the spawn. A pipeline dies: script each side separately, or run it end to end against a real platform layer.
 *
 * **Example** (Script a version probe)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
 *
 * const spawner = ScriptedSpawner.make(() => ({ stdout: "1.2.3\n" }))
 * Layer.isLayer(spawner.layer)
 * // => true
 * ```
 *
 * @category layers
 */
export class ScriptedSpawner {
  /**
   * The spawner's layer, to provide to the code under test.
   *
   * @category layers
   */
  readonly layer: Layer.Layer<ChildProcessSpawner.ChildProcessSpawner>

  private readonly recorded: MutableRef.MutableRef<ReadonlyArray<SpawnRecord>>

  private constructor(parts: {
    readonly layer: Layer.Layer<ChildProcessSpawner.ChildProcessSpawner>
    readonly recorded: MutableRef.MutableRef<ReadonlyArray<SpawnRecord>>
  }) {
    this.layer = parts.layer
    this.recorded = parts.recorded
  }

  /**
   * Every spawn so far, in order.
   *
   * @category getters
   */
  get spawns(): ReadonlyArray<SpawnRecord> {
    return MutableRef.get(this.recorded)
  }

  /**
   * A spawner that answers every spawn with the script.
   *
   * **Example** (Script a failing command)
   *
   * ```ts
   * import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
   *
   * ScriptedSpawner.make(() => ({ stderr: "boom", exit: 1 })).spawns
   * // => []
   * ```
   *
   * @category constructors
   */
  static readonly make = (script: SpawnScript): ScriptedSpawner => {
    const spawns = MutableRef.make<ReadonlyArray<SpawnRecord>>(A.empty())
    const layer = Layer.succeed(
      ChildProcessSpawner.ChildProcessSpawner,
      ChildProcessSpawner.make((command) =>
        ChildProcess.isStandardCommand(command)
          ? spawnScripted({ script, spawns, command })
          : Effect.die(
              ScriptedPipelineError.make({
                message:
                  "ScriptedSpawner scripts standard commands only: a piped command (ChildProcess.pipeTo) reached the spawner. Script each side separately, or run the pipeline e2e against a real platform layer."
              })
            )
      )
    )
    return new ScriptedSpawner({ layer, recorded: spawns })
  }

  /**
   * The platform failure of an executable that was not found (`ENOENT`).
   *
   * **Example** (Script a missing executable)
   *
   * ```ts
   * import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
   *
   * ScriptedSpawner.notFound("tool").message
   * // => "NotFound: ChildProcess.spawn: spawn tool ENOENT"
   * ```
   *
   * @category constructors
   */
  static readonly notFound = (command: string): PlatformError.PlatformError =>
    PlatformError.systemError(
      SpawnFailure.cases.NotFound.make({
        module: "ChildProcess",
        method: "spawn",
        description: `spawn ${command} ENOENT`
      })
    )

  /**
   * The platform failure of an executable that may not be run (`EACCES`).
   *
   * **Example** (Script a forbidden executable)
   *
   * ```ts
   * import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
   *
   * ScriptedSpawner.permissionDenied("tool").message
   * // => "PermissionDenied: ChildProcess.spawn: spawn tool EACCES"
   * ```
   *
   * @category constructors
   */
  static readonly permissionDenied = (command: string): PlatformError.PlatformError =>
    PlatformError.systemError(
      SpawnFailure.cases.PermissionDenied.make({
        module: "ChildProcess",
        method: "spawn",
        description: `spawn ${command} EACCES`
      })
    )
}
