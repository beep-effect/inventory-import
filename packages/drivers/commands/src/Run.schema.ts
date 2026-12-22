/**
 * Running a command and reading what it produced: its output captured under a byte budget, its secrets redacted, and
 * each way it can go wrong a typed error.
 *
 * **Details**
 *
 * Every helper takes a `ChildProcess.Command` and needs a `ChildProcessSpawner`: a platform layer in a program, a
 * `ScriptedSpawner` in a test. A non-zero exit is an error only for the helpers that read the output as a result
 * (`text`, `lines`, `json`); `collect`, `exitCode` and `succeeds` report it as data.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { REDACTED, Redaction } from "./Redaction.rules.ts"
import { OutputTooLarge, collectBounded } from "./internal/capture.ts"
import { $I } from "./internal/identity.ts"
import { hasText, stripEdges } from "./internal/text.ts"

/** Run options that no schema of theirs accepts: wiring that is wrong, raised as a defect. */
class RunDefect extends S.TaggedError<RunDefect, { readonly brand: unique symbol }>($I.id("RunDefect"))(
  "RunDefect",
  { message: S.String },
  { description: "Run options that their schema refused, raised as a defect." }
) {}

/** The output a line-by-line JSON read found nothing in. */
class EmptyJsonLineError extends S.TaggedError<EmptyJsonLineError, { readonly brand: unique symbol }>(
  $I.id("EmptyJsonLineError")
)(
  "EmptyJsonLineError",
  { message: S.String },
  { description: "Captured stdout contained no non-empty line to decode as JSON." }
) {}

/**
 * The per-stream output budget a run gets when its options name none: 16 MiB.
 *
 * **Example** (Read the default budget)
 *
 * ```ts
 * import { DEFAULT_MAX_OUTPUT_BYTES } from "@beep/commands/Run"
 *
 * DEFAULT_MAX_OUTPUT_BYTES
 * // => 16777216
 * ```
 *
 * @category constants
 */
export const DEFAULT_MAX_OUTPUT_BYTES = 16 * 1024 * 1024

/** The most characters of captured output an error message quotes. */
const MAX_MESSAGE_CHARS = 2000

/** A numeric policy value with no refinement, infinity included. */
const PolicyNumber = S.declare(P.isNumber).pipe(
  $I.annotate("PolicyNumber", {
    description: "An upstream numeric policy value without additional refinement, infinity included."
  })
)

/** A finite number written as text. */
const FiniteText = S.FiniteFromString.pipe(
  $I.annotate("FiniteText", { description: "A finite number written as text." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/** The number of a duration written as text, before its unit. */
const DurationNumberText = S.String.check(
  S.isPattern(/^[+-]?\d*\.?\d+(?:[Ee][+-]?\d+)?\s*$/),
  S.makeFilter((text: string) => O.isSome(FiniteText.decodeOption(stripEdges(text))), {
    description: "The duration numeric component retains the finite-number constraint after trimming whitespace."
  })
).pipe(
  $I.annotate("DurationNumberText", {
    description: "A duration number with optional whitespace before the unit separator."
  })
)

/** A duration written as text: a number, a space and a unit. */
const DurationText = S.TemplateLiteral([
  DurationNumberText,
  " ",
  // literal-case: Effect's own duration units, read as written by `Duration.fromInput`
  S.Literals([
    "nano",
    "nanos",
    "micro",
    "micros",
    "milli",
    "millis",
    "second",
    "seconds",
    "minute",
    "minutes",
    "hour",
    "hours",
    "day",
    "days",
    "week",
    "weeks"
  ])
]).pipe(
  $I.annotate("DurationText", { description: "A duration written as text: a number, a space and a unit." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** An infinite duration, written as text. */
// literal-case: the words `Duration.fromInput` reads for an infinite duration
const InfiniteDurationText = S.Literals(["Infinity", "-Infinity"]).pipe(
  $I.annotate("InfiniteDurationText", { description: "An infinite duration, written as text." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** A duration given as its parts, each optional. */
class DurationParts extends S.Opaque<DurationParts, { readonly brand: unique symbol }>()(
  S.Struct({
    weeks: S.optionalKey(PolicyNumber).pipe(S.annotateKey({ description: "Whole or fractional weeks." })),
    days: S.optionalKey(PolicyNumber).pipe(S.annotateKey({ description: "Days." })),
    hours: S.optionalKey(PolicyNumber).pipe(S.annotateKey({ description: "Hours." })),
    minutes: S.optionalKey(PolicyNumber).pipe(S.annotateKey({ description: "Minutes." })),
    seconds: S.optionalKey(PolicyNumber).pipe(S.annotateKey({ description: "Seconds." })),
    milliseconds: S.optionalKey(PolicyNumber).pipe(S.annotateKey({ description: "Milliseconds." })),
    microseconds: S.optionalKey(PolicyNumber).pipe(S.annotateKey({ description: "Microseconds." })),
    nanoseconds: S.optionalKey(PolicyNumber).pipe(S.annotateKey({ description: "Nanoseconds." }))
  }).pipe($I.annotate("DurationParts", { description: "A duration given as its parts, each optional." }))
) {
  static readonly is = S.is(this)
}

declare namespace DurationParts {
  export interface Encoded {
    readonly weeks?: number
    readonly days?: number
    readonly hours?: number
    readonly minutes?: number
    readonly seconds?: number
    readonly milliseconds?: number
    readonly microseconds?: number
    readonly nanoseconds?: number
  }
}

/** The guards of each form a `Duration.Input` takes. */
const durationInputForms: ReadonlyArray<(input: unknown) => boolean> = [
  S.is(S.Duration),
  P.isNumber,
  P.isBigInt,
  S.is(S.Tuple([PolicyNumber, PolicyNumber])),
  DurationText.is,
  InfiniteDurationText.is,
  DurationParts.is
]

/** Any input Effect reads as a duration, kept in the form it was given. */
const DurationInput = S.declare((input): input is Duration.Input =>
  A.some(durationInputForms, (isForm) => isForm(input))
).pipe(
  $I.annotate("DurationInput", { description: "Opaque Effect duration input preserving its original representation." })
)

/**
 * An integer process exit code.
 *
 * **Example** (Check an exit code)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { ExitCode } from "@beep/commands/Run"
 *
 * S.is(ExitCode)(1)
 * // => true
 * ```
 *
 * @see {@link ExitCode.Encoded} for the exit code supplied as a number
 * @category models
 */
export const ExitCode = S.Int.pipe($I.annotate("ExitCode", { description: "An integer process exit code." }))

export type ExitCode = typeof ExitCode.Type

export declare namespace ExitCode {
  /**
   * {@link ExitCode} as it is encoded.
   *
   * @see {@link ExitCode} for the schema that checks the exit code supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Why a command failed: it exited non-zero, it could not be spawned, or it ran out of time.
 *
 * **Example** (Tell a timeout)
 *
 * ```ts
 * import { CommandFailureKind } from "@beep/commands/Run"
 *
 * CommandFailureKind.is.Timeout("Timeout")
 * // => true
 * ```
 *
 * @see {@link CommandFailureKind.Encoded} for the input alternatives including `"NonZero"` and `"Spawn"`
 * @category models
 */
export const CommandFailureKind = LiteralKit(["NonZero", "Spawn", "Timeout"]).pipe(
  $I.annotate("CommandFailureKind", {
    description: "Why a command failed: it exited non-zero, it could not be spawned, or it ran out of time."
  })
)

export type CommandFailureKind = typeof CommandFailureKind.Type

export declare namespace CommandFailureKind {
  /**
   * {@link CommandFailureKind} as it is encoded.
   *
   * @see {@link CommandFailureKind} for the schema that distinguishes the cases including `"NonZero"` and `"Spawn"`
   * @category models
   */
  export type Encoded = "NonZero" | "Spawn" | "Timeout"
}

/**
 * Which way a command's output was unusable: not JSON, JSON of the wrong shape, or more than its budget.
 *
 * **Example** (Tell output over its budget)
 *
 * ```ts
 * import { CommandOutputKind } from "@beep/commands/Run"
 *
 * CommandOutputKind.is.TooLarge("TooLarge")
 * // => true
 * ```
 *
 * @see {@link CommandOutputKind.Encoded} for the input alternatives including `"NotJson"` and `"Schema"`
 * @category models
 */
export const CommandOutputKind = LiteralKit(["NotJson", "Schema", "TooLarge"]).pipe(
  $I.annotate("CommandOutputKind", {
    description:
      "Which way a command's output was unusable: not JSON, JSON of the wrong shape, or more than its budget."
  })
)

export type CommandOutputKind = typeof CommandOutputKind.Type

export declare namespace CommandOutputKind {
  /**
   * {@link CommandOutputKind} as it is encoded.
   *
   * @see {@link CommandOutputKind} for the schema that distinguishes the cases including `"NotJson"` and `"Schema"`
   * @category models
   */
  export type Encoded = "NotJson" | "Schema" | "TooLarge"
}

/**
 * Timeout, redaction and byte-budget policy for a run.
 *
 * **Details**
 *
 * `timeout` bounds the whole run; `redact` names the secrets scrubbed from output and errors; `maxOutputBytes` bounds
 * each captured stream, {@link DEFAULT_MAX_OUTPUT_BYTES} when absent. The helpers take the plain encoded shape, so a
 * caller passes an object literal.
 *
 * **Example** (Construct run options)
 *
 * ```ts
 * import { RunOptions } from "@beep/commands/Run"
 *
 * RunOptions.make({ maxOutputBytes: 1024 }).maxOutputBytes
 * // => 1024
 * ```
 *
 * @see {@link RunOptions.Encoded} for fields such as `timeout` and `redact`
 * @category models
 */
export class RunOptions extends S.Opaque<RunOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    timeout: S.optionalKey(DurationInput).pipe(S.annotateKey({ description: "Optional ceiling for the whole run." })),
    redact: S.optionalKey(S.String.pipe(S.Redacted, S.Array)).pipe(
      S.annotateKey({ description: "Secret values scrubbed from output and errors." })
    ),
    maxOutputBytes: S.optionalKey(PolicyNumber).pipe(
      S.annotateKey({ description: "Optional per-stream byte ceiling." })
    )
  }).pipe($I.annotate("RunOptions", { description: "Timeout, redaction and byte-budget policy for a run." }))
) {}

export declare namespace RunOptions {
  /**
   * The plain options shape the run helpers accept, so a caller can pass an object literal.
   *
   * @see {@link RunOptions} for the schema that checks fields such as `timeout` and `redact`
   * @category models
   */
  export interface Encoded {
    readonly timeout?: Duration.Input
    readonly redact?: ReadonlyArray<Redacted.Redacted<string>>
    readonly maxOutputBytes?: number
  }
}

/** The policy a run works under: its options with the budget and the secrets settled. */
class RunPolicy extends S.Opaque<RunPolicy, { readonly brand: unique symbol }>()(
  S.Struct({
    timeout: S.OptionFromOptionalKey(DurationInput).pipe(
      S.annotateKey({ description: "The ceiling for the whole run, when one was given." })
    ),
    redact: S.String.pipe(
      S.Redacted,
      S.Array,
      S.withDecodingDefaultKey(Effect.succeed([])),
      S.annotateKey({ description: "The secrets scrubbed from output and errors, none when none were given." })
    ),
    maxOutputBytes: PolicyNumber.pipe(
      S.withDecodingDefaultKey(Effect.succeed(DEFAULT_MAX_OUTPUT_BYTES)),
      S.annotateKey({ description: "The per-stream byte ceiling, 16 MiB when none was given." })
    )
  }).pipe($I.annotate("RunPolicy", { description: "The options of one run with their budget and secrets settled." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

declare namespace RunPolicy {
  export interface Encoded {
    readonly timeout?: Duration.Input
    readonly redact?: ReadonlyArray<Redacted.Redacted<string>>
    readonly maxOutputBytes?: number
  }
}

/** The policy of a run's options; options their schema refuses are wiring that is wrong, so they die. */
const policyOf = (options: RunOptions.Encoded | undefined): Effect.Effect<RunPolicy> =>
  RunPolicy.decodeEffect({ ...options }).pipe(
    Effect.catchTag("SchemaError", (error) =>
      Effect.die(RunDefect.make({ message: `Run: invalid options, ${error.message}` }))
    )
  )

/**
 * What one completed run produced.
 *
 * **Details**
 *
 * `stdout` and `stderr` are redacted. The command can return a nonzero `exitCode`.
 * Read {@link CommandOutput.succeeded} to see whether it succeeded.
 *
 * **Example** (Read a completed run)
 *
 * ```ts
 * import { CommandOutput } from "@beep/commands/Run"
 *
 * CommandOutput.make({ stdout: "ok", stderr: "", exitCode: 0 }).succeeded
 * // => true
 * ```
 *
 * @see {@link CommandOutput.Encoded} for the encoded `stdout`, `stderr` and `exitCode` fields
 * @category models
 */
export class CommandOutput extends S.Class<CommandOutput, { readonly brand: unique symbol }>($I.id("CommandOutput"))(
  {
    stdout: S.String.pipe(S.annotateKey({ description: "Captured standard output, redacted." })),
    stderr: S.String.pipe(S.annotateKey({ description: "Captured standard error, redacted." })),
    exitCode: ExitCode.pipe(
      S.annotateKey({ description: "The process exit code. A non-zero value is NOT an error at this level." })
    )
  },
  { description: "What one completed run produced." }
) {
  /**
   * Whether the process exited with code 0.
   *
   * **Example** (Tell a failed exit)
   *
   * ```ts
   * import { CommandOutput } from "@beep/commands/Run"
   *
   * const output: CommandOutput = CommandOutput.make({ stdout: "", stderr: "no", exitCode: 2 })
   * output.succeeded
   * // => false
   * ```
   *
   * @category predicates
   */
  get succeeded(): boolean {
    return this.exitCode === 0
  }
}

export declare namespace CommandOutput {
  /**
   * {@link CommandOutput} as it is encoded.
   *
   * @see {@link CommandOutput} for the schema that checks fields such as `stdout` and `stderr`
   * @category models
   */
  export interface Encoded {
    readonly stdout: string
    readonly stderr: string
    readonly exitCode: number
  }
}

/** A command as an error names it: its executable, or `a | b` for a pipeline, and its arguments as text. */
interface Described {
  readonly command: string
  readonly args: ReadonlyArray<string>
}

/** The executable and arguments of a command; a pipeline is named by both sides and carries no arguments. */
const describeCommand = (command: ChildProcess.Command): Described => {
  if (ChildProcess.isStandardCommand(command)) return { command: command.command, args: A.map(command.args, String) }
  const left = describeCommand(command.left)
  const right = describeCommand(command.right)
  return { command: `${left.command} | ${right.command}`, args: [] }
}

/** A command as an error names it, its arguments with every declared secret and every secret flag's value redacted. */
const describeSafely = (failed: {
  readonly command: ChildProcess.Command
  readonly secrets: ReadonlyArray<Redacted.Redacted<string>> | undefined
}): Described => {
  const described = describeCommand(failed.command)
  const declared = O.fromUndefinedOr(failed.secrets).pipe(A.fromOption, A.flatten)
  return { command: described.command, args: Redaction.scrubArgs(Redaction.applyArgs(described.args, declared)) }
}

/** The end of a captured text, at most {@link MAX_MESSAGE_CHARS} characters, saying how much was cut from its head. */
const tail = (text: string): string => {
  const trimmed = stripEdges(text)
  if (trimmed.length <= MAX_MESSAGE_CHARS) return trimmed
  return `...[${trimmed.length - MAX_MESSAGE_CHARS} chars truncated from head]...\n${Str.takeRight(MAX_MESSAGE_CHARS)(trimmed)}`
}

/** The stream an error quotes: standard error when it says anything, else standard output. */
const quotedStream = (streams: {
  readonly stderr?: string | undefined
  readonly stdout?: string | undefined
}): O.Option<string> =>
  pipe(
    O.filter(O.fromUndefinedOr(streams.stderr), hasText),
    O.orElse(() => O.filter(O.fromUndefinedOr(streams.stdout), hasText))
  )

/**
 * Whether a platform failure says the executable was not found.
 *
 * **Example** (Tell a missing executable from another failure)
 *
 * ```ts
 * import * as PlatformError from "effect/PlatformError"
 *
 * import { isNotFound } from "@beep/commands/Run"
 *
 * isNotFound(PlatformError.systemError({ _tag: "NotFound", module: "ChildProcess", method: "spawn" }))
 * // => true
 * ```
 *
 * @category predicates
 */
export const isNotFound = (error: PlatformError.PlatformError): boolean =>
  Match.value(error.reason).pipe(
    Match.tag("NotFound", () => true),
    Match.orElse(() => false)
  )

/** The captured standard streams a failure carries, each redacted and present only when the process ran. */
const capturedStreams = {
  stderr: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "Captured standard error, redacted, when the process ran." })
  ),
  stdout: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "Captured standard output, redacted, when the process ran." })
  )
}

/**
 * A command that could not be run, or that ran and failed.
 *
 * **Details**
 *
 * `kind` says why: `NonZero` (it ran and exited non-zero, with its exit code and output), `Spawn` (it could not be
 * started, with the platform failure as `cause`) or `Timeout` (it outlived its `timeout`). `args` and the output are
 * redacted.
 *
 * **Example** (Build a spawn failure)
 *
 * ```ts
 * import { CommandFailedError } from "@beep/commands/Run"
 *
 * CommandFailedError.make({ kind: "Spawn", command: "tool", args: [] }).message
 * // => 'Command "tool" failed'
 * ```
 *
 * @see {@link CommandFailedError.Encoded} for fields such as `_tag` and `kind`
 * @category errors
 */
export class CommandFailedError extends S.TaggedError<CommandFailedError, { readonly brand: unique symbol }>(
  $I.id("CommandFailedError")
)(
  "CommandFailedError",
  {
    kind: CommandFailureKind.pipe(S.annotateKey({ description: "Why it failed." })),
    command: S.String.pipe(S.annotateKey({ description: 'The executable (or `"a | b"` for a pipeline).' })),
    args: S.Array(S.String).pipe(S.annotateKey({ description: "argv, redacted." })),
    exitCode: S.optionalKey(ExitCode).pipe(S.annotateKey({ description: "The exit code, when the process ran." })),
    ...capturedStreams,
    cause: S.optionalKey(S.Defect()).pipe(S.annotateKey({ description: "The absorbed platform failure, for `Spawn`." }))
  },
  { description: "A command that could not be run, or that ran and failed." }
) {
  /**
   * The failure of a command that ran and exited non-zero, with its output.
   *
   * @category constructors
   */
  static readonly nonZero: {
    /**
     * Data-first: the command, its output, then the secrets.
     *
     * **Example** (Build a non-zero failure)
     *
     * ```ts
     * import * as ChildProcess from "effect/process/ChildProcess"
     *
     * import { CommandFailedError, CommandOutput } from "@beep/commands/Run"
     *
     * const output = CommandOutput.make({ stdout: "", stderr: "boom", exitCode: 2 })
     * CommandFailedError.nonZero(ChildProcess.make("tool", ["run"]), output, []).exitCode
     * // => 2
     * ```
     */
    (
      command: ChildProcess.Command,
      output: CommandOutput,
      secrets?: ReadonlyArray<Redacted.Redacted<string>> | undefined
    ): CommandFailedError
    /**
     * Data-last: the output and the secrets first, the command after.
     *
     * **Example** (Build a non-zero failure in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as ChildProcess from "effect/process/ChildProcess"
     *
     * import { CommandFailedError, CommandOutput } from "@beep/commands/Run"
     *
     * const output = CommandOutput.make({ stdout: "", stderr: "boom", exitCode: 2 })
     * pipe(ChildProcess.make("tool", ["run"]), CommandFailedError.nonZero(output, [])).kind
     * // => "NonZero"
     * ```
     */
    (
      output: CommandOutput,
      secrets?: ReadonlyArray<Redacted.Redacted<string>> | undefined
    ): (command: ChildProcess.Command) => CommandFailedError
  } = dual(
    (args) => ChildProcess.isCommand(args[0]),
    (
      command: ChildProcess.Command,
      output: CommandOutput,
      secrets?: ReadonlyArray<Redacted.Redacted<string>> | undefined
    ): CommandFailedError => {
      const described = describeSafely({ command, secrets })
      return CommandFailedError.make({
        kind: CommandFailureKind.Enum.NonZero,
        command: described.command,
        args: described.args,
        exitCode: output.exitCode,
        stderr: output.stderr,
        stdout: output.stdout
      })
    }
  )

  /**
   * The failure of a command that could not be started, with the platform failure as its cause.
   *
   * @category constructors
   */
  static readonly spawn: {
    /**
     * Data-first: the command, the platform failure, then the secrets.
     *
     * **Example** (Build a spawn failure)
     *
     * ```ts
     * import * as ChildProcess from "effect/process/ChildProcess"
     *
     * import { CommandFailedError } from "@beep/commands/Run"
     * import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
     *
     * CommandFailedError.spawn(ChildProcess.make("missing", []), ScriptedSpawner.notFound("missing"), []).notFound
     * // => true
     * ```
     */
    (
      command: ChildProcess.Command,
      cause: PlatformError.PlatformError,
      secrets?: ReadonlyArray<Redacted.Redacted<string>> | undefined
    ): CommandFailedError
    /**
     * Data-last: the platform failure and the secrets first, the command after.
     *
     * **Example** (Build a spawn failure in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as ChildProcess from "effect/process/ChildProcess"
     *
     * import { CommandFailedError } from "@beep/commands/Run"
     * import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
     *
     * pipe(ChildProcess.make("missing", []), CommandFailedError.spawn(ScriptedSpawner.notFound("missing"), [])).kind
     * // => "Spawn"
     * ```
     */
    (
      cause: PlatformError.PlatformError,
      secrets?: ReadonlyArray<Redacted.Redacted<string>> | undefined
    ): (command: ChildProcess.Command) => CommandFailedError
  } = dual(
    (args) => ChildProcess.isCommand(args[0]),
    (
      command: ChildProcess.Command,
      cause: PlatformError.PlatformError,
      secrets?: ReadonlyArray<Redacted.Redacted<string>> | undefined
    ): CommandFailedError => {
      const described = describeSafely({ command, secrets })
      return CommandFailedError.make({
        kind: CommandFailureKind.Enum.Spawn,
        command: described.command,
        args: described.args,
        cause
      })
    }
  )

  /**
   * The failure of a command that outlived its timeout.
   *
   * @category constructors
   */
  static readonly timedOut: {
    /**
     * Data-first: the command, then the secrets.
     *
     * **Example** (Build a timeout failure)
     *
     * ```ts
     * import * as ChildProcess from "effect/process/ChildProcess"
     *
     * import { CommandFailedError } from "@beep/commands/Run"
     *
     * CommandFailedError.timedOut(ChildProcess.make("slow", []), []).message
     * // => 'Command "slow" failed (timed out)'
     * ```
     */
    (command: ChildProcess.Command, secrets?: ReadonlyArray<Redacted.Redacted<string>> | undefined): CommandFailedError
    /**
     * Data-last: the secrets first, the command after.
     *
     * **Example** (Build a timeout failure in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as ChildProcess from "effect/process/ChildProcess"
     *
     * import { CommandFailedError } from "@beep/commands/Run"
     *
     * pipe(ChildProcess.make("slow", []), CommandFailedError.timedOut([])).kind
     * // => "Timeout"
     * ```
     */
    (
      secrets?: ReadonlyArray<Redacted.Redacted<string>> | undefined
    ): (command: ChildProcess.Command) => CommandFailedError
  } = dual(
    (args) => ChildProcess.isCommand(args[0]),
    (
      command: ChildProcess.Command,
      secrets?: ReadonlyArray<Redacted.Redacted<string>> | undefined
    ): CommandFailedError => {
      const described = describeSafely({ command, secrets })
      return CommandFailedError.make({
        kind: CommandFailureKind.Enum.Timeout,
        command: described.command,
        args: described.args
      })
    }
  )

  /**
   * Whether the command could not be started because its executable was not found.
   *
   * **Example** (Tell a missing executable)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { CommandFailedError } from "@beep/commands/Run"
   * import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
   *
   * const error: CommandFailedError = CommandFailedError.spawn(
   *   ChildProcess.make("missing", []),
   *   ScriptedSpawner.notFound("missing")
   * )
   * error.notFound
   * // => true
   * ```
   *
   * @category predicates
   */
  get notFound(): boolean {
    return CommandFailureKind.is.Spawn(this.kind) && PlatformError.isPlatformError(this.cause) && isNotFound(this.cause)
  }

  /**
   * The failure in words: the command, a timeout, the exit code, and the end of the output that says why.
   *
   * **Example** (Read a non-zero failure)
   *
   * ```ts
   * import { CommandFailedError } from "@beep/commands/Run"
   *
   * const error: CommandFailedError = CommandFailedError.make({
   *   kind: "NonZero",
   *   command: "tool",
   *   args: ["run"],
   *   exitCode: 2,
   *   stderr: "boom\n"
   * })
   * error.message
   * // => 'Command "tool run" failed (exit 2) :\nboom'
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    const rendered = A.isReadonlyArrayEmpty(this.args) ? this.command : `${this.command} ${A.join(this.args, " ")}`
    return A.join(
      A.getSomes([
        O.some(`Command "${rendered}" failed`),
        CommandFailureKind.is.Timeout(this.kind) ? O.some("(timed out)") : O.none(),
        O.map(O.fromUndefinedOr(this.exitCode), (code) => `(exit ${code})`),
        quotedStream(this).pipe(O.map((text) => `:\n${tail(text)}`))
      ]),
      " "
    )
  }
}

export declare namespace CommandFailedError {
  /**
   * {@link CommandFailedError} as it is encoded.
   *
   * @see {@link CommandFailedError} for the schema that checks fields such as `_tag` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CommandFailedError"
    readonly kind: CommandFailureKind.Encoded
    readonly command: string
    readonly args: ReadonlyArray<string>
    readonly exitCode?: number
    readonly stderr?: string
    readonly stdout?: string
    readonly cause?: S.Json
  }
}

/** The opening words of an output failure, by its kind. */
const outputFailureWords = CommandOutputKind.match({
  NotJson: () => "did not produce JSON",
  Schema: () => "produced JSON that did not match the expected schema",
  TooLarge: () => "produced more output than the configured limit"
})

/**
 * A command ran, but its output could not be used.
 *
 * **Details**
 *
 * `kind` says which way: `NotJson`, `Schema` (JSON of the wrong shape) or `TooLarge` (more than the byte budget).
 * `cause` keeps the parse or decode failure.
 *
 * **Example** (Read an output failure)
 *
 * ```ts
 * import { CommandOutputError } from "@beep/commands/Run"
 *
 * CommandOutputError.make({ kind: "NotJson", command: "tool" }).message
 * // => 'Command "tool" did not produce JSON'
 * ```
 *
 * @see {@link CommandOutputError.Encoded} for fields such as `_tag` and `kind`
 * @category errors
 */
export class CommandOutputError extends S.TaggedError<CommandOutputError, { readonly brand: unique symbol }>(
  $I.id("CommandOutputError")
)(
  "CommandOutputError",
  {
    kind: CommandOutputKind.pipe(S.annotateKey({ description: "Which way the output was unusable." })),
    command: S.String.pipe(S.annotateKey({ description: "The executable that produced it." })),
    cause: S.optionalKey(S.Defect()).pipe(S.annotateKey({ description: "The underlying parse or decode failure." })),
    exitCode: S.optionalKey(ExitCode).pipe(
      S.annotateKey({ description: "The exit code, when the combinator parses independently of it." })
    ),
    ...capturedStreams
  },
  { description: "A command ran, but its output could not be used." }
) {
  /**
   * The failure in words: the command, what was wrong with its output, the exit code, and the end of its standard
   * error.
   *
   * **Example** (Read a schema failure)
   *
   * ```ts
   * import { CommandOutputError } from "@beep/commands/Run"
   *
   * const error: CommandOutputError = CommandOutputError.make({ kind: "Schema", command: "tool", exitCode: 0 })
   * error.message
   * // => 'Command "tool" produced JSON that did not match the expected schema (exit 0)'
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return A.join(
      A.getSomes([
        O.some(`Command "${this.command}" ${outputFailureWords(this.kind)}`),
        O.map(O.fromUndefinedOr(this.exitCode), (code) => `(exit ${code})`),
        O.fromUndefinedOr(this.stderr).pipe(
          O.filter(hasText),
          O.map((text) => `:\n${tail(text)}`)
        )
      ]),
      " "
    )
  }
}

export declare namespace CommandOutputError {
  /**
   * {@link CommandOutputError} as it is encoded.
   *
   * @see {@link CommandOutputError} for the schema that checks fields such as `_tag` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CommandOutputError"
    readonly kind: CommandOutputKind.Encoded
    readonly command: string
    readonly cause?: S.Json
    readonly exitCode?: number
    readonly stderr?: string
    readonly stdout?: string
  }
}

/** One capture: the command, its policy, and the standard streams to copy the output to, if any. */
interface Capture {
  readonly command: ChildProcess.Command
  readonly policy: RunPolicy
  readonly tee: O.Option<Stdio.Stdio>
}

/** Spawns the command and drains both pipes at once under the byte budget, the exit code beside them. */
const collectScoped = Effect.fnUntraced(function* (
  capture: Capture
): Effect.fn.Return<
  CommandOutput,
  PlatformError.PlatformError | OutputTooLarge,
  ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const { command, policy, tee } = capture
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const handle = yield* spawner.spawn(command)
  const out = O.match(tee, {
    onNone: () => handle.stdout,
    onSome: (stdio) => Stream.tapSink(handle.stdout, stdio.stdout())
  })
  const err = O.match(tee, {
    onNone: () => handle.stderr,
    onSome: (stdio) => Stream.tapSink(handle.stderr, stdio.stderr())
  })
  const [stdout, stderr, exitCode] = yield* Effect.all(
    [collectBounded(out, policy.maxOutputBytes), collectBounded(err, policy.maxOutputBytes), handle.exitCode],
    { concurrency: "unbounded" }
  )
  return CommandOutput.make({
    stdout: Redaction.apply(stdout, policy.redact),
    stderr: Redaction.apply(stderr, policy.redact),
    exitCode: Number(exitCode)
  })
})

/** A capture with every failure typed: a budget overrun, a spawn failure, or a timeout. */
const collectClassified = (
  capture: Capture
): Effect.Effect<CommandOutput, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> => {
  const { command, policy } = capture
  const named = describeCommand(command).command
  const classified = collectScoped(capture).pipe(
    Effect.scoped,
    Effect.catchTags({
      OutputTooLarge: (error) =>
        Effect.fail(CommandOutputError.make({ kind: CommandOutputKind.Enum.TooLarge, command: named, cause: error })),
      PlatformError: (error) => command.pipe(CommandFailedError.spawn(error, policy.redact), Effect.fail)
    })
  )
  return O.match(policy.timeout, {
    onNone: () => classified,
    onSome: (duration) =>
      Effect.timeoutOrElse(classified, {
        duration,
        orElse: () => command.pipe(CommandFailedError.timedOut(policy.redact), Effect.fail)
      })
  })
}

/** One run: the command and its options, if any. */
interface RunCall {
  readonly command: ChildProcess.Command
  readonly options: RunOptions.Encoded | undefined
}

/** A run whose output is kept, whatever its exit code. */
const runOutput = Effect.fnUntraced(function* (
  call: RunCall
): Effect.fn.Return<CommandOutput, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> {
  const policy = yield* policyOf(call.options)
  return yield* collectClassified({ command: call.command, policy, tee: O.none() })
})

/** A run that fails unless the process exited with code 0. */
const checkedRun = Effect.fnUntraced(function* (
  call: RunCall
): Effect.fn.Return<CommandOutput, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> {
  const policy = yield* policyOf(call.options)
  const output = yield* collectClassified({ command: call.command, policy, tee: O.none() })
  if (output.succeeded) return output
  return yield* CommandFailedError.nonZero(call.command, output, policy.redact)
})

const collectFrom = Effect.fn("Run.collect")(function* (
  call: RunCall
): Effect.fn.Return<CommandOutput, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> {
  return yield* runOutput(call)
})

const collect: {
  /**
   * Data-first: the command, then the options.
   *
   * **Example** (Collect a run's output)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.collect(ChildProcess.make("git", ["status"]), { maxOutputBytes: 1024 }))
   * // => true
   * ```
   */
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<CommandOutput, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner>
  /**
   * Data-last: the options first, the command after.
   *
   * **Example** (Collect a run's output in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(pipe(ChildProcess.make("git", ["status"]), Run.collect({ maxOutputBytes: 1024 })))
   * // => true
   * ```
   */
  (
    options?: RunOptions.Encoded
  ): (
    command: ChildProcess.Command
  ) => Effect.Effect<CommandOutput, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  (args) => ChildProcess.isCommand(args[0]),
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<CommandOutput, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> =>
    collectFrom({ command, options })
)

const collectTeeFrom = Effect.fn("Run.collectTee")(function* (
  call: RunCall
): Effect.fn.Return<
  CommandOutput,
  CommandFailedError | CommandOutputError,
  Stdio.Stdio | ChildProcessSpawner.ChildProcessSpawner
> {
  const stdio = yield* Stdio.Stdio
  const policy = yield* policyOf(call.options)
  return yield* collectClassified({ command: call.command, policy, tee: O.some(stdio) })
})

const collectTee: {
  /**
   * Data-first: the command, then the options.
   *
   * **Example** (Collect while copying to the terminal)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.collectTee(ChildProcess.make("bun", ["test"]), { maxOutputBytes: 1024 }))
   * // => true
   * ```
   */
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<
    CommandOutput,
    CommandFailedError | CommandOutputError,
    Stdio.Stdio | ChildProcessSpawner.ChildProcessSpawner
  >
  /**
   * Data-last: the options first, the command after.
   *
   * **Example** (Collect while copying to the terminal in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(pipe(ChildProcess.make("bun", ["test"]), Run.collectTee({ maxOutputBytes: 1024 })))
   * // => true
   * ```
   */
  (
    options?: RunOptions.Encoded
  ): (
    command: ChildProcess.Command
  ) => Effect.Effect<
    CommandOutput,
    CommandFailedError | CommandOutputError,
    Stdio.Stdio | ChildProcessSpawner.ChildProcessSpawner
  >
} = dual(
  (args) => ChildProcess.isCommand(args[0]),
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<
    CommandOutput,
    CommandFailedError | CommandOutputError,
    Stdio.Stdio | ChildProcessSpawner.ChildProcessSpawner
  > => collectTeeFrom({ command, options })
)

const textFrom = Effect.fn("Run.text")(function* (
  call: RunCall
): Effect.fn.Return<string, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> {
  const checked = yield* checkedRun(call)
  return stripEdges(checked.stdout)
})

const text: {
  /**
   * Data-first: the command, then the options.
   *
   * **Example** (Read a version)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.text(ChildProcess.make("node", ["--version"]), { timeout: "5 seconds" }))
   * // => true
   * ```
   */
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<string, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner>
  /**
   * Data-last: the options first, the command after.
   *
   * **Example** (Read a version in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(pipe(ChildProcess.make("node", ["--version"]), Run.text({ timeout: "5 seconds" })))
   * // => true
   * ```
   */
  (
    options?: RunOptions.Encoded
  ): (
    command: ChildProcess.Command
  ) => Effect.Effect<string, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  (args) => ChildProcess.isCommand(args[0]),
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<string, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> =>
    textFrom({ command, options })
)

/** A line break, with or without its carriage return. */
const LINE_BREAK = /\r?\n/

const linesFrom = Effect.fn("Run.lines")(function* (
  call: RunCall
): Effect.fn.Return<Array<string>, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> {
  const checked = yield* checkedRun(call)
  return pipe(Str.split(LINE_BREAK)(checked.stdout), A.map(stripEdges), A.filter(Str.isNonEmpty))
})

const lines: {
  /**
   * Data-first: the command, then the options.
   *
   * **Example** (Read the lines of a listing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.lines(ChildProcess.make("git", ["ls-files"]), { timeout: "5 seconds" }))
   * // => true
   * ```
   */
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<Array<string>, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner>
  /**
   * Data-last: the options first, the command after.
   *
   * **Example** (Read the lines of a listing in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(pipe(ChildProcess.make("git", ["ls-files"]), Run.lines({ timeout: "5 seconds" })))
   * // => true
   * ```
   */
  (
    options?: RunOptions.Encoded
  ): (
    command: ChildProcess.Command
  ) => Effect.Effect<Array<string>, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  (args) => ChildProcess.isCommand(args[0]),
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<Array<string>, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> =>
    linesFrom({ command, options })
)

/** One JSON run: the command, the schema its output is read with, and the options, if any. */
interface JsonCall<A, I> {
  readonly command: ChildProcess.Command
  readonly schema: S.Codec<A, I>
  readonly options: RunOptions.Encoded | undefined
}

const jsonFrom = Effect.fn("Run.json")(function* <A, I>(
  call: JsonCall<A, I>
): Effect.fn.Return<A, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> {
  const checked = yield* checkedRun(call)
  const command = describeCommand(call.command).command
  const parsed = yield* UnknownValue.FromJson.decodeEffect(checked.stdout).pipe(
    Effect.mapError((cause) => CommandOutputError.make({ kind: CommandOutputKind.Enum.NotJson, command, cause }))
  )
  return yield* S.decodeUnknownEffect(call.schema)(parsed).pipe(
    Effect.mapError((cause) => CommandOutputError.make({ kind: CommandOutputKind.Enum.Schema, command, cause }))
  )
})

/** What a run that reads its output with a schema gives: the value, or why the run or its output failed. */
type SchemaRead<A> = Effect.Effect<A, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner>

/** The two calling forms of a run that reads its output with a schema: `Run.json` and `Run.jsonLine`. */
interface SchemaReading {
  /**
   * Data-first: the command, the schema, then the options.
   *
   * **Example** (Read JSON output, whole or its last line)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   * import * as S from "effect/Schema"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * const command = ChildProcess.make("tool", ["--json"])
   * const schema = S.Struct({ version: S.String })
   * Effect.isEffect(Run.json(command, schema, { timeout: "5 seconds" })) &&
   *   Effect.isEffect(Run.jsonLine(command, schema, { timeout: "5 seconds" }))
   * // => true
   * ```
   */
  <A, I>(command: ChildProcess.Command, schema: S.Codec<A, I>, options?: RunOptions.Encoded): SchemaRead<A>
  /**
   * Data-last: the schema and the options first, the command after.
   *
   * **Example** (Read JSON output, whole or its last line, in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   * import * as S from "effect/Schema"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * const command = ChildProcess.make("tool", ["--json"])
   * const schema = S.Struct({ ok: S.Boolean })
   * Effect.isEffect(pipe(command, Run.json(schema, { timeout: "5 seconds" }))) &&
   *   Effect.isEffect(pipe(command, Run.jsonLine(schema, { timeout: "5 seconds" })))
   * // => true
   * ```
   */
  <A, I>(schema: S.Codec<A, I>, options?: RunOptions.Encoded): (command: ChildProcess.Command) => SchemaRead<A>
}

/** Both calling forms of a run whose output one generator reads with a schema. */
const schemaReading = (read: <A, I>(call: JsonCall<A, I>) => SchemaRead<A>): SchemaReading =>
  dual(
    (args) => ChildProcess.isCommand(args[0]),
    <A, I>(command: ChildProcess.Command, schema: S.Codec<A, I>, options?: RunOptions.Encoded): SchemaRead<A> =>
      read({ command, schema, options })
  )

const json: SchemaReading = schemaReading(jsonFrom)

/** Why one line was not the value: its kind of miss and the failure that says so. */
interface LineMiss {
  readonly kind: CommandOutputKind
  readonly cause: S.SchemaError
}

/** One line read as JSON and then with the schema. */
const readLine = <A, I>(schema: S.Codec<A, I>): ((line: string) => Effect.Effect<Result.Result<A, LineMiss>>) => {
  const decode = S.decodeUnknownEffect(schema)
  return (line) =>
    Result.match(UnknownValue.FromJson.decodeUnknownResult(line), {
      onFailure: (cause) => Effect.succeed(Result.fail({ kind: CommandOutputKind.Enum.NotJson, cause })),
      onSuccess: (parsed) =>
        Effect.result(decode(parsed)).pipe(
          Effect.map(Result.mapError((cause): LineMiss => ({ kind: CommandOutputKind.Enum.Schema, cause })))
        )
    })
}

const jsonLineFrom = Effect.fn("Run.jsonLine")(function* <A, I>(
  call: JsonCall<A, I>
): Effect.fn.Return<A, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> {
  const output = yield* runOutput(call)
  const command = describeCommand(call.command).command
  const evidence = { exitCode: output.exitCode, stderr: output.stderr, stdout: output.stdout }
  const candidates = A.reverse(A.filter(Str.split(LINE_BREAK)(output.stdout), hasText))
  const attempts = yield* Effect.forEach(candidates, readLine(call.schema), { concurrency: 1 })
  const found = A.head(A.getSuccesses(attempts))
  if (O.isSome(found)) return found.value
  const misses = A.getFailures(attempts)
  const miss = pipe(
    A.findFirst(misses, (miss) => CommandOutputKind.is.Schema(miss.kind)),
    O.orElse(() => A.head(misses))
  )
  return yield* O.match(miss, {
    onNone: () =>
      CommandOutputError.make({
        kind: CommandOutputKind.Enum.NotJson,
        command,
        cause: EmptyJsonLineError.make({ message: "stdout carried no non-empty line" }),
        ...evidence
      }),
    onSome: (miss) => CommandOutputError.make({ kind: miss.kind, command, cause: miss.cause, ...evidence })
  })
})

const jsonLine: SchemaReading = schemaReading(jsonLineFrom)

const exitCodeFrom = Effect.fn("Run.exitCode")(function* (
  call: RunCall
): Effect.fn.Return<number, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> {
  const output = yield* runOutput(call)
  return output.exitCode
})

const exitCode: {
  /**
   * Data-first: the command, then the options.
   *
   * **Example** (Read an exit code)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.exitCode(ChildProcess.make("git", ["diff", "--quiet"]), { timeout: "5 seconds" }))
   * // => true
   * ```
   */
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<number, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner>
  /**
   * Data-last: the options first, the command after.
   *
   * **Example** (Read an exit code in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(pipe(ChildProcess.make("git", ["diff", "--quiet"]), Run.exitCode({ timeout: "5 seconds" })))
   * // => true
   * ```
   */
  (
    options?: RunOptions.Encoded
  ): (
    command: ChildProcess.Command
  ) => Effect.Effect<number, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  (args) => ChildProcess.isCommand(args[0]),
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<number, CommandFailedError | CommandOutputError, ChildProcessSpawner.ChildProcessSpawner> =>
    exitCodeFrom({ command, options })
)

const succeedsFrom = Effect.fn("Run.succeeds")(function* (
  call: RunCall
): Effect.fn.Return<boolean, never, ChildProcessSpawner.ChildProcessSpawner> {
  return yield* runOutput(call).pipe(
    Effect.map((output) => output.succeeded),
    Effect.orElseSucceed(() => false)
  )
})

const succeeds: {
  /**
   * Data-first: the command, then the options.
   *
   * **Example** (Ask whether a command succeeds)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.succeeds(ChildProcess.make("git", ["rev-parse"]), { timeout: "5 seconds" }))
   * // => true
   * ```
   */
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<boolean, never, ChildProcessSpawner.ChildProcessSpawner>
  /**
   * Data-last: the options first, the command after.
   *
   * **Example** (Ask whether a command succeeds in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(pipe(ChildProcess.make("git", ["rev-parse"]), Run.succeeds({ timeout: "5 seconds" })))
   * // => true
   * ```
   */
  (
    options?: RunOptions.Encoded
  ): (command: ChildProcess.Command) => Effect.Effect<boolean, never, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  (args) => ChildProcess.isCommand(args[0]),
  (
    command: ChildProcess.Command,
    options?: RunOptions.Encoded
  ): Effect.Effect<boolean, never, ChildProcessSpawner.ChildProcessSpawner> => succeedsFrom({ command, options })
)

/** Spawns a command, lets it outlive this process, and gives its process id. */
const detachScoped = Effect.fnUntraced(function* (
  command: ChildProcess.Command
): Effect.fn.Return<
  ChildProcessSpawner.ProcessId,
  PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const handle = yield* spawner.spawn(command)
  yield* Effect.asVoid(handle.unref)
  return handle.pid
})

const detach = Effect.fn("Run.detach")(function* (
  command: ChildProcess.Command
): Effect.fn.Return<ChildProcessSpawner.ProcessId, CommandFailedError, ChildProcessSpawner.ChildProcessSpawner> {
  return yield* detachScoped(command).pipe(
    Effect.scoped,
    Effect.mapError((error) => CommandFailedError.spawn(command, error))
  )
})

/** The options of {@link Run.stream}: whether standard error is read as well. */
interface StreamOptions {
  readonly includeStderr?: boolean | undefined
}

const stream: {
  /**
   * Data-first: the command, then the options.
   *
   * **Example** (Stream a command's lines)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   * import * as Stream from "effect/Stream"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Stream.isStream(Run.stream(ChildProcess.make("tail", ["-f", "log"]), { includeStderr: true }))
   * // => true
   * ```
   */
  (
    command: ChildProcess.Command,
    options?: StreamOptions
  ): Stream.Stream<string, CommandFailedError, ChildProcessSpawner.ChildProcessSpawner>
  /**
   * Data-last: the options first, the command after.
   *
   * **Example** (Stream a command's lines in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   * import * as Stream from "effect/Stream"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Stream.isStream(pipe(ChildProcess.make("tail", ["-f", "log"]), Run.stream({ includeStderr: true })))
   * // => true
   * ```
   */
  (
    options?: StreamOptions
  ): (
    command: ChildProcess.Command
  ) => Stream.Stream<string, CommandFailedError, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  (args) => ChildProcess.isCommand(args[0]),
  (
    command: ChildProcess.Command,
    options?: StreamOptions
  ): Stream.Stream<string, CommandFailedError, ChildProcessSpawner.ChildProcessSpawner> =>
    ChildProcessSpawner.ChildProcessSpawner.pipe(
      Effect.map((spawner) => spawner.streamLines(command, { includeStderr: options?.includeStderr === true })),
      Stream.unwrap,
      Stream.mapError((error) => CommandFailedError.spawn(command, error))
    )
)

const extendEnv: {
  /**
   * Data-last: the variables first, the command after.
   *
   * **Example** (Add a variable in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * const command = pipe(ChildProcess.make("tool", []), Run.extendEnv({ CI: "1" }))
   * ChildProcess.isStandardCommand(command) && command.options.extendEnv
   * // => true
   * ```
   */
  (env: Record<string, string>): (self: ChildProcess.Command) => ChildProcess.Command
  /**
   * Data-first: the command, then the variables.
   *
   * **Example** (Add a variable)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * const command = Run.extendEnv(ChildProcess.make("tool", []), { CI: "1" })
   * ChildProcess.isStandardCommand(command) && command.options.env
   * // => { CI: "1" }
   * ```
   */
  (self: ChildProcess.Command, env: Record<string, string>): ChildProcess.Command
} = dual(2, (self: ChildProcess.Command, env: Record<string, string>): ChildProcess.Command => {
  if (ChildProcess.isStandardCommand(self)) {
    return ChildProcess.make(self.command, self.args, {
      ...self.options,
      env: { ...self.options.env, ...env },
      extendEnv: true
    })
  }
  const left = extendEnv(self.left, env)
  const right = extendEnv(self.right, env)
  return ChildProcess.pipeTo(left, right, self.options)
})

/**
 * Helpers that run a command and read its output: the captured output, its text, its lines, its JSON, its exit code,
 * a stream of its lines, or a detached process.
 *
 * **Details**
 *
 * Every helper redacts the secrets of its options and the values of known secret flags before output or arguments
 * reach an error, and caps each captured stream at its byte budget.
 *
 * **Example** (Read a version)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as ChildProcess from "effect/process/ChildProcess"
 *
 * import { Run } from "@beep/commands/Run"
 *
 * Effect.isEffect(Run.text(ChildProcess.make("node", ["--version"])))
 * // => true
 * ```
 *
 * @category programs
 */
export abstract class Run {
  /**
   * Runs the command and keeps its output whatever its exit code; only a spawn failure, a timeout or output over the
   * budget fail.
   *
   * **Example** (Collect a run's output)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.collect(ChildProcess.make("git", ["status"])))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly collect = collect

  /**
   * {@link Run.collect}, copying both streams to the process's own standard streams as they arrive.
   *
   * **Example** (Collect while copying to the terminal)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.collectTee(ChildProcess.make("bun", ["test"])))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly collectTee = collectTee

  /**
   * Runs the command, fails unless it exited with code 0, and gives its standard output without surrounding
   * whitespace.
   *
   * **Example** (Read a version)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.text(ChildProcess.make("node", ["--version"])))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly text = text

  /**
   * Runs the command, fails unless it exited with code 0, and gives the non-blank lines of its standard output, each
   * without surrounding whitespace.
   *
   * **Example** (Read the lines of a listing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.lines(ChildProcess.make("git", ["ls-files"])))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly lines = lines

  /**
   * Runs the command, fails unless it exited with code 0, and reads its whole standard output as JSON with the schema.
   *
   * **Example** (Read JSON output)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   * import * as S from "effect/Schema"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.json(ChildProcess.make("tool", ["--json"]), S.Struct({ version: S.String })))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly json = json

  /**
   * Runs the command and reads the last line of its standard output that decodes with the schema, whatever the exit
   * code.
   *
   * **Details**
   *
   * Lines are tried from the last to the first, so a tool that logs before its JSON summary is read. When no line
   * decodes, the failure is a schema failure when some line was JSON, else a JSON failure, with the exit code and the
   * output beside it.
   *
   * **Example** (Read the last JSON line)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   * import * as S from "effect/Schema"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.jsonLine(ChildProcess.make("tool", ["--report"]), S.Struct({ ok: S.Boolean })))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly jsonLine = jsonLine

  /**
   * Runs the command and gives its exit code; a non-zero code is not a failure.
   *
   * **Example** (Read an exit code)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.exitCode(ChildProcess.make("git", ["diff", "--quiet"])))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly exitCode = exitCode

  /**
   * Runs the command and answers whether it exited with code 0; every failure answers `false`.
   *
   * **Example** (Ask whether a command succeeds)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.succeeds(ChildProcess.make("git", ["rev-parse"])))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly succeeds = succeeds

  /**
   * The lines of the command's standard output as they arrive, and its standard error's too when asked.
   *
   * **Example** (Stream a command's lines)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   * import * as Stream from "effect/Stream"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Stream.isStream(Run.stream(ChildProcess.make("tail", ["-f", "log"])))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly stream = stream

  /**
   * Starts the command so that it outlives this process, and gives its process id.
   *
   * **Example** (Start a background process)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * Effect.isEffect(Run.detach(ChildProcess.make("server", ["--port", "0"])))
   * // => true
   * ```
   *
   * @category programs
   */
  static readonly detach = detach

  /**
   * The command with variables added to its environment, on top of the parent's; for a pipeline, on both sides.
   *
   * **Example** (Add a variable)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Run } from "@beep/commands/Run"
   *
   * const command = Run.extendEnv(ChildProcess.make("tool", []), { CI: "1" })
   * ChildProcess.isStandardCommand(command) && command.options.extendEnv
   * // => true
   * ```
   *
   * @category combinators
   */
  static readonly extendEnv = extendEnv

  /**
   * The per-stream output budget when the options name none; see {@link DEFAULT_MAX_OUTPUT_BYTES}.
   *
   * **Example** (Read the default budget)
   *
   * ```ts
   * import { Run } from "@beep/commands/Run"
   *
   * Run.DEFAULT_MAX_OUTPUT_BYTES
   * // => 16777216
   * ```
   *
   * @category constants
   */
  static readonly DEFAULT_MAX_OUTPUT_BYTES = DEFAULT_MAX_OUTPUT_BYTES

  /**
   * The placeholder a redaction writes in place of a secret.
   *
   * **Example** (Read the placeholder)
   *
   * ```ts
   * import { Run } from "@beep/commands/Run"
   *
   * Run.REDACTED
   * // => "***"
   * ```
   *
   * @category constants
   */
  static readonly REDACTED = REDACTED
}
