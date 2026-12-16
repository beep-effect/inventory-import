/**
 * Everything an action publishes: step outputs, exported variables, `PATH` additions, the job summary, log masks and
 * failure annotations.
 *
 * **Details**
 *
 * Outputs and variables go to the runner's files; masks and annotations go to stdout as workflow commands. Every
 * construction of the service applies the same name check before a named write, so a name that would corrupt the
 * runner file's block structure fails typed under the real layer and every double alike.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as S from "effect/Schema"

import { CommandNeutralizer } from "@beep/github-commands/CommandNeutralizer"
import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { ActionEnvironment } from "./ActionEnvironment.service.ts"
import { $I } from "./internal/identity.ts"
import { isWindowsRunner } from "./internal/runner.ts"
import type { LineEnding } from "./internal/runnerFile.ts"
import { heredocBlock, isUsableName } from "./internal/runnerFile.ts"
import { unstubbed } from "./internal/testDouble.ts"

/**
 * Raised when an action cannot publish an output.
 *
 * **Details**
 *
 * An action could not publish an output: the runner file's variable is not set.
 *
 * **Example** (Read the failure message)
 *
 * ```ts
 * import { RunnerFileUnavailableError } from "@beep/github-actions/ActionOutputs"
 *
 * RunnerFileUnavailableError.make({ file: "GITHUB_OUTPUT" }).message
 * // => "Runner file \"GITHUB_OUTPUT\" is not available; is this running on a GitHub runner?"
 * ```
 *
 * @see {@link RunnerFileUnavailableError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class RunnerFileUnavailableError extends S.TaggedError<
  RunnerFileUnavailableError,
  { readonly brand: unique symbol }
>($I.id("RunnerFileUnavailableError"))(
  "RunnerFileUnavailableError",
  {
    file: S.String.pipe(S.annotateKey({ description: "The runner file involved, by environment variable name." })),
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when an action cannot publish an output." }
) {
  /**
   * Describes the failure using the affected runner file.
   *
   * **Example** (Name the missing runner file)
   *
   * ```ts
   * import * as Str from "effect/String"
   *
   * import { RunnerFileUnavailableError } from "@beep/github-actions/ActionOutputs"
   *
   * const { message } = RunnerFileUnavailableError.make({ file: "GITHUB_ENV" })
   * Str.startsWith("Runner file \"GITHUB_ENV\"")(message) // => true
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Runner file "${this.file}" is not available; is this running on a GitHub runner?`
  }
}

export declare namespace RunnerFileUnavailableError {
  /**
   * {@link RunnerFileUnavailableError} as it is encoded.
   *
   * @see {@link RunnerFileUnavailableError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RunnerFileUnavailableError"
    readonly file: string
    readonly cause?: S.Json
  }
}

/**
 * Raised when a runner file exists but could not be appended to.
 *
 * **Example** (Read the failure message)
 *
 * ```ts
 * import { RunnerFileWriteError } from "@beep/github-actions/ActionOutputs"
 *
 * RunnerFileWriteError.make({ file: "GITHUB_ENV" }).message // => "Failed to write to runner file \"GITHUB_ENV\""
 * ```
 *
 * @see {@link RunnerFileWriteError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class RunnerFileWriteError extends S.TaggedError<RunnerFileWriteError, { readonly brand: unique symbol }>(
  $I.id("RunnerFileWriteError")
)(
  "RunnerFileWriteError",
  {
    file: S.String.pipe(S.annotateKey({ description: "The runner file involved, by environment variable name." })),
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when a runner file exists but could not be appended to." }
) {
  /**
   * Describes the failure using the affected runner file.
   *
   * **Example** (Name the unwritable runner file)
   *
   * ```ts
   * import { RunnerFileWriteError } from "@beep/github-actions/ActionOutputs"
   *
   * RunnerFileWriteError.make({ file: "GITHUB_PATH" }).message // => "Failed to write to runner file \"GITHUB_PATH\""
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Failed to write to runner file "${this.file}"`
  }
}

export declare namespace RunnerFileWriteError {
  /**
   * {@link RunnerFileWriteError} as it is encoded.
   *
   * @see {@link RunnerFileWriteError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RunnerFileWriteError"
    readonly file: string
    readonly cause?: S.Json
  }
}

/**
 * Raised when a name would corrupt the runner file's block structure.
 *
 * **Example** (Read the failure message)
 *
 * ```ts
 * import { InvalidOutputNameError } from "@beep/github-actions/ActionOutputs"
 *
 * InvalidOutputNameError.make({ outputName: "bad=name" }).message // => "\"bad=name\" is not a usable output name"
 * ```
 *
 * @see {@link InvalidOutputNameError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class InvalidOutputNameError extends S.TaggedError<InvalidOutputNameError, { readonly brand: unique symbol }>(
  $I.id("InvalidOutputNameError")
)(
  "InvalidOutputNameError",
  {
    outputName: S.String.pipe(S.annotateKey({ description: "The offending name." })),
    file: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The runner file involved, by environment variable name." })
    ),
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when a name would corrupt the runner file's block structure." }
) {
  /**
   * Describes the failure using the affected name.
   *
   * **Example** (Name the refused output)
   *
   * ```ts
   * import { InvalidOutputNameError } from "@beep/github-actions/ActionOutputs"
   *
   * InvalidOutputNameError.make({ outputName: "a<<b", file: "GITHUB_OUTPUT" }).message
   * // => "\"a<<b\" is not a usable output name"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `"${this.outputName}" is not a usable output name`
  }
}

export declare namespace InvalidOutputNameError {
  /**
   * {@link InvalidOutputNameError} as it is encoded.
   *
   * @see {@link InvalidOutputNameError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidOutputNameError"
    readonly outputName: string
    readonly file?: string
    readonly cause?: S.Json
  }
}

/**
 * Raised when a value did not satisfy its schema.
 *
 * **Details**
 *
 * A value did not satisfy the schema it was published through.
 *
 * **Example** (Read the failure message)
 *
 * ```ts
 * import { OutputEncodeError } from "@beep/github-actions/ActionOutputs"
 *
 * OutputEncodeError.make({ outputName: "packages" }).message // => "Failed to encode the value for \"packages\""
 * ```
 *
 * @see {@link OutputEncodeError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class OutputEncodeError extends S.TaggedError<OutputEncodeError, { readonly brand: unique symbol }>(
  $I.id("OutputEncodeError")
)(
  "OutputEncodeError",
  {
    outputName: S.String.pipe(
      S.annotateKey({ description: "The output or variable name whose value would not encode." })
    ),
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when a value did not satisfy its schema." }
) {
  /**
   * Describes the failure using the affected name.
   *
   * **Example** (Name the output that would not encode)
   *
   * ```ts
   * import { OutputEncodeError } from "@beep/github-actions/ActionOutputs"
   *
   * OutputEncodeError.make({ outputName: "count" }).message // => "Failed to encode the value for \"count\""
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Failed to encode the value for "${this.outputName}"`
  }
}

export declare namespace OutputEncodeError {
  /**
   * {@link OutputEncodeError} as it is encoded.
   *
   * @see {@link OutputEncodeError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OutputEncodeError"
    readonly outputName: string
    readonly cause?: S.Json
  }
}

/**
 * Raised when an output member was called under ActionOutputs.layerDetached.
 *
 * **Details**
 *
 * An output member was called under {@link ActionOutputs.layerDetached}.
 *
 * **Example** (Explain why a worker cannot publish)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { DetachedOutputError } from "@beep/github-actions/ActionOutputs"
 *
 * const { message } = DetachedOutputError.make({ file: "GITHUB_OUTPUT" })
 * Str.includes("Publish this from the parent process instead.")(message) // => true
 * ```
 *
 * @see {@link DetachedOutputError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class DetachedOutputError extends S.TaggedError<DetachedOutputError, { readonly brand: unique symbol }>(
  $I.id("DetachedOutputError")
)(
  "DetachedOutputError",
  {
    file: S.String.pipe(S.annotateKey({ description: "The runner file involved, by environment variable name." })),
    outputName: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The output or variable name, when one is involved." })
    ),
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when an output member was called under ActionOutputs.layerDetached." }
) {
  /**
   * Explains why publishing must happen in the parent process.
   *
   * **Example** (Name the file a worker tried to reach)
   *
   * ```ts
   * import * as Str from "effect/String"
   *
   * import { DetachedOutputError } from "@beep/github-actions/ActionOutputs"
   *
   * const { message } = DetachedOutputError.make({ file: "GITHUB_ENV" })
   * Str.startsWith("Runner file \"GITHUB_ENV\"")(message) // => true
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Runner file "${this.file}" cannot be reached from a detached worker — it configures the parent job's later steps, and a worker has none and may outlive the job. Publish this from the parent process instead.`
  }
}

export declare namespace DetachedOutputError {
  /**
   * {@link DetachedOutputError} as it is encoded.
   *
   * @see {@link DetachedOutputError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DetachedOutputError"
    readonly file: string
    readonly outputName?: string
    readonly cause?: S.Json
  }
}

/**
 * Anything that can go wrong publishing an output, variable or summary.
 *
 * **Details**
 *
 * **One class per failure, rather than one class with a `reason` field.** The runner file is required on the members
 * that name one and the output name on the members that name one, so a value short a field is a compile error rather
 * than a message reading `"undefined"`.
 *
 * @category errors
 */
export type ActionOutputError =
  | RunnerFileUnavailableError
  | RunnerFileWriteError
  | InvalidOutputNameError
  | OutputEncodeError
  | DetachedOutputError

/**
 * The runner file each member appends to, spelled once, so the real layer, the detached layer and the recording
 * double cannot disagree about which file a member's failure names.
 */
const RUNNER_FILE: {
  readonly set: string
  readonly setJson: string
  readonly exportVariable: string
  readonly summary: string
  readonly addPath: string
} = {
  set: "GITHUB_OUTPUT",
  setJson: "GITHUB_OUTPUT",
  exportVariable: "GITHUB_ENV",
  summary: "GITHUB_STEP_SUMMARY",
  addPath: "GITHUB_PATH"
}

/**
 * Run `effect` only if `name` can head a heredoc block; otherwise fail typed, naming the file. The one name check
 * every construction of the service applies before a named write.
 */
const withUsableName: {
  <A, E, R>(file: string, name: string, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E | InvalidOutputNameError, R>
  <A, E, R>(
    name: string,
    effect: Effect.Effect<A, E, R>
  ): (file: string) => Effect.Effect<A, E | InvalidOutputNameError, R>
} = dual(
  3,
  <A, E, R>(
    file: string,
    name: string,
    effect: Effect.Effect<A, E, R>
  ): Effect.Effect<A, E | InvalidOutputNameError, R> =>
    isUsableName(name) ? effect : Effect.fail(InvalidOutputNameError.make({ file, outputName: name }))
)

const SingleLinePath = S.String.check(S.isPattern(/^[^\r\n]*$/u)).pipe(
  $I.annotate("SingleLinePath", { description: "A runner PATH entry without carriage returns or line feeds." })
)
const isSingleLinePath = S.is(SingleLinePath)

const withUsablePath: {
  <A, E, R>(path: string, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E | InvalidOutputNameError, R>
  <A, E, R>(effect: Effect.Effect<A, E, R>): (path: string) => Effect.Effect<A, E | InvalidOutputNameError, R>
} = dual(2, <A, E, R>(path: string, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E | InvalidOutputNameError, R> =>
  isSingleLinePath(path)
    ? effect
    : Effect.fail(InvalidOutputNameError.make({ file: RUNNER_FILE.addPath, outputName: path }))
)

/**
 * The JSON text `setJson` publishes for `value`: encoded through `schema`, then stringified. The one step of `setJson`
 * that can fail, shared by the real layer and both test doubles so that none of them can skip it.
 */
const encodeJson: {
  <A, I>(name: string, value: A, schema: S.Codec<A, I>): Effect.Effect<string, OutputEncodeError>
  <A, I>(value: A, schema: S.Codec<A, I>): (name: string) => Effect.Effect<string, OutputEncodeError>
} = dual(3, <A, I>(name: string, value: A, schema: S.Codec<A, I>): Effect.Effect<string, OutputEncodeError> =>
  S.encodeUnknownEffect(S.fromJsonString(schema))(value).pipe(
    Effect.mapError((cause) => OutputEncodeError.make({ outputName: name, cause }))
  )
)

/**
 * Which ActionOutputsShape member was called.
 *
 * **Details**
 *
 * Which {@link ActionOutputsShape} member a {@link RecordedOutput} records.
 *
 * **Example** (Recognise a recorded step output)
 *
 * ```ts
 * import { RecordedOutputMember } from "@beep/github-actions/ActionOutputs"
 *
 * RecordedOutputMember.is.setJson("setJson") // => true
 * ```
 *
 * @see {@link RecordedOutputMember.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: each word is the name of the ActionOutputsShape member the call used
export const RecordedOutputMember = LiteralKit([
  "set",
  "setJson",
  "summary",
  "exportVariable",
  "addPath",
  "setFailed",
  "setSecret"
]).pipe($I.annotate("RecordedOutputMember", { description: "Which ActionOutputsShape member was called." }))

export type RecordedOutputMember = typeof RecordedOutputMember.Type

export declare namespace RecordedOutputMember {
  /**
   * {@link RecordedOutputMember} as it is encoded.
   *
   * @see {@link RecordedOutputMember} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "set" | "setJson" | "summary" | "exportVariable" | "addPath" | "setFailed" | "setSecret"
}

/**
 * One call an ActionOutputs.recording double observed.
 *
 * **Details**
 *
 * `value` is always the string the runner would have seen: for `setJson` that is the **encoded** JSON text, after the
 * same schema encode the real layer performs, so a test asserting on it reads exactly what a later step's
 * `steps.<id>.outputs.<name>` expression would. `name` is present for the members that take one (`set`, `setJson`,
 * `exportVariable`) and absent otherwise.
 *
 * **Example** (Inspect a recorded step output)
 *
 * ```ts
 * import { RecordedOutput } from "@beep/github-actions/ActionOutputs"
 *
 * RecordedOutput.make({ member: "set", name: "version", value: "1.2.3" }).value // => "1.2.3"
 * ```
 *
 * @see {@link RecordedOutput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RecordedOutput extends S.Opaque<RecordedOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    member: RecordedOutputMember.pipe(S.annotateKey({ description: "Which ActionOutputsShape member was called." })),
    name: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The output or variable name, for the members that take one." })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description: "What was published — value, message, path, content or secret — as the runner would have read it."
      })
    )
  }).pipe($I.annotate("RecordedOutput", { description: "One call an ActionOutputs.recording double observed." }))
) {}

export declare namespace RecordedOutput {
  /**
   * {@link RecordedOutput} as it is encoded.
   *
   * @see {@link RecordedOutput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly member: RecordedOutputMember.Encoded
    readonly name?: string
    readonly value: string
  }
}

/**
 * What {@link ActionOutputs.recording} returns: the layer to provide and the journal it fills.
 *
 * @category models
 */
export interface RecordingOutputs {
  /** A snapshot of every recorded call so far, in call order. */
  readonly entries: () => ReadonlyArray<RecordedOutput>
  /** An {@link ActionOutputs} whose every member records into this journal. */
  readonly layer: Layer.Layer<ActionOutputs>
}

/**
 * The members of the {@link ActionOutputs} service: step outputs, exported variables, `PATH` additions, the job
 * summary, masking and failure annotations.
 *
 * @category services
 */
export interface ActionOutputsShape {
  /**
   * Prepend a directory to `PATH` for **subsequent** steps.
   *
   * **Gotchas**
   *
   * This appends to the `GITHUB_PATH` runner file and does **nothing else**: unlike `@actions/core`, it does NOT
   * mutate the live `PATH` of the current process. A same-process probe of a tool that was just added (`pnpm
   * --version`, a shim, a binary) will not find it by name; probe by absolute path instead. The runner applies the
   * addition when the next step starts, exactly as it does for {@link ActionOutputsShape.exportVariable}.
   */
  readonly addPath: (path: string) => Effect.Effect<void, ActionOutputError>
  /** Export an environment variable to **subsequent** steps. */
  readonly exportVariable: {
    /**
     * Data-first: the variable's name, then its value.
     *
     * **Example** (Export a variable)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionOutputsShape } from "@beep/github-actions/ActionOutputs"
     * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
     *
     * const program = Effect.flatMap(ActionOutputs, (outputs: ActionOutputsShape) =>
     *   outputs.exportVariable("NODE_ENV", "production")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, value: string): Effect.Effect<void, ActionOutputError>
    /**
     * Data-last: the value first, for a pipe over the name.
     *
     * **Example** (Export a variable in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionOutputsShape } from "@beep/github-actions/ActionOutputs"
     * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
     *
     * const program = Effect.flatMap(ActionOutputs, (outputs: ActionOutputsShape) =>
     *   outputs.exportVariable("production")("NODE_ENV")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (value: string): (self: string) => Effect.Effect<void, ActionOutputError>
  }
  /** Publish a step output. */
  readonly set: {
    /**
     * Data-first: the output's name, then its value.
     *
     * **Example** (Publish a step output)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionOutputsShape } from "@beep/github-actions/ActionOutputs"
     * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
     *
     * const program = Effect.flatMap(ActionOutputs, (outputs: ActionOutputsShape) =>
     *   outputs.set("version", "1.2.3")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, value: string): Effect.Effect<void, ActionOutputError>
    /**
     * Data-last: the value first, for a pipe over the name.
     *
     * **Example** (Publish a step output in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionOutputsShape } from "@beep/github-actions/ActionOutputs"
     * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
     *
     * const program = Effect.flatMap(ActionOutputs, (outputs: ActionOutputsShape) =>
     *   outputs.set("1.2.3")("version")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (value: string): (self: string) => Effect.Effect<void, ActionOutputError>
  }
  /** Emit an error annotation. Does not itself set the exit code. */
  readonly setFailed: (message: string) => Effect.Effect<void>
  /** Publish a step output as JSON, encoded through a schema. */
  readonly setJson: {
    /**
     * Data-first: the output's name, the value and the schema it encodes through.
     *
     * **Example** (Publish a JSON step output)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import type { ActionOutputsShape } from "@beep/github-actions/ActionOutputs"
     * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
     *
     * const program = Effect.flatMap(ActionOutputs, (outputs: ActionOutputsShape) =>
     *   outputs.setJson("packages", ["a", "b"], S.Array(S.String))
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(self: string, value: A, schema: S.Codec<A, I>): Effect.Effect<void, ActionOutputError>
    /**
     * Data-last: the value and the schema first, for a pipe over the name.
     *
     * **Example** (Publish a JSON step output in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import type { ActionOutputsShape } from "@beep/github-actions/ActionOutputs"
     * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
     *
     * const program = Effect.flatMap(ActionOutputs, (outputs: ActionOutputsShape) =>
     *   outputs.setJson(["a", "b"], S.Array(S.String))("packages")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(value: A, schema: S.Codec<A, I>): (self: string) => Effect.Effect<void, ActionOutputError>
  }
  /** Register a value for redaction in the runner log. */
  readonly setSecret: (value: string) => Effect.Effect<void>
  /** Append to the job summary. */
  readonly summary: (content: string) => Effect.Effect<void, ActionOutputError>
}

const make = Effect.gen(function* () {
  const env = yield* ActionEnvironment
  const fs = yield* FileSystem.FileSystem
  const lineEnding: LineEnding = (yield* isWindowsRunner(env)) ? "\r\n" : "\n"

  const append: {
    (file: string, content: string): Effect.Effect<void, RunnerFileUnavailableError | RunnerFileWriteError>
    (content: string): (file: string) => Effect.Effect<void, RunnerFileUnavailableError | RunnerFileWriteError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      file: string,
      content: string
    ): Effect.fn.Return<void, RunnerFileUnavailableError | RunnerFileWriteError> {
      const path = yield* env.get(file).pipe(Effect.mapError(() => RunnerFileUnavailableError.make({ file })))
      yield* fs
        .writeFileString(path, content, { flag: "a" })
        .pipe(Effect.mapError((cause) => RunnerFileWriteError.make({ file, cause })))
    })
  )

  const appendBlock: {
    (file: string, name: string, value: string): Effect.Effect<void, ActionOutputError>
    (name: string, value: string): (file: string) => Effect.Effect<void, ActionOutputError>
  } = dual(3, (file: string, name: string, value: string): Effect.Effect<void, ActionOutputError> =>
    withUsableName(file, name, append(file, heredocBlock({ name, value, lineEnding })))
  )

  const set: ActionOutputsShape["set"] = dual(
    2,
    (name: string, value: string): Effect.Effect<void, ActionOutputError> => appendBlock(RUNNER_FILE.set, name, value)
  )

  const setJson: ActionOutputsShape["setJson"] = dual(
    3,
    <A, I>(name: string, value: A, schema: S.Codec<A, I>): Effect.Effect<void, ActionOutputError> =>
      encodeJson(name, value, schema).pipe(Effect.flatMap((json) => set(name, json)))
  )

  const summary: ActionOutputsShape["summary"] = (content) => append(RUNNER_FILE.summary, content)

  const exportVariable: ActionOutputsShape["exportVariable"] = dual(
    2,
    (name: string, value: string): Effect.Effect<void, ActionOutputError> =>
      appendBlock(RUNNER_FILE.exportVariable, name, value)
  )

  const addPath: ActionOutputsShape["addPath"] = (path) =>
    withUsablePath(path, append(RUNNER_FILE.addPath, `${path}\n`))

  const setFailed: ActionOutputsShape["setFailed"] = (message) => Console.log(WorkflowCommand.error(message))

  const setSecret: ActionOutputsShape["setSecret"] = (value) => Console.log(WorkflowCommand.addMask(value))

  return ActionOutputs.of({ addPath, exportVariable, set, setFailed, setJson, setSecret, summary })
})

const dies = unstubbed("ActionOutputs.makeTest")

const dyingMembers: ActionOutputsShape = {
  addPath: () => dies("addPath"),
  exportVariable: dual(2, (_name: string, _value: string): Effect.Effect<void, ActionOutputError> =>
    dies("exportVariable")
  ),
  set: dual(2, (_name: string, _value: string): Effect.Effect<void, ActionOutputError> => dies("set")),
  setFailed: () => dies("setFailed"),
  setJson: dual(3, <A, I>(_name: string, _value: A, _schema: S.Codec<A, I>): Effect.Effect<void, ActionOutputError> =>
    dies("setJson")
  ),
  setSecret: () => dies("setSecret"),
  summary: () => dies("summary")
}

/**
 * Everything an action publishes: step outputs, exported variables, `PATH` additions, the job summary, log masking and
 * failure annotations.
 *
 * **Details**
 *
 * Outputs and variables go to the runner's **files** (`GITHUB_OUTPUT` and the rest); masking and annotations go to
 * stdout as workflow commands, through core `Console` so a test can observe them without a runner.
 *
 * `setFailed` emits the annotation but does **not** set the process exit code: that is `Action.run`'s job, so that an
 * action which reports a failure and then recovers is not doomed by a side effect it cannot undo.
 *
 * Members that write a runner file fail with {@link ActionOutputError}.
 *
 * **Example** (Publish string and schema-encoded JSON outputs)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
 *
 * const program = Effect.flatMap(ActionOutputs, (outputs) =>
 *   outputs.set("version", "1.2.3").pipe(
 *     Effect.andThen(outputs.setJson("packages", ["a", "b"], S.Array(S.String)))
 *   )
 * )
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class ActionOutputs extends Context.Service<ActionOutputs, ActionOutputsShape>()($I.id("ActionOutputs")) {
  /**
   * The live service, appending to the runner's `GITHUB_OUTPUT`, `GITHUB_ENV`, `GITHUB_PATH` and `GITHUB_STEP_SUMMARY`
   * files.
   *
   * **Details**
   *
   * `ActionRuntime.layer` already provides every requirement.
   *
   * **Example** (Construct a live output layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
   *
   * Layer.isLayer(ActionOutputs.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ActionOutputs, never, ActionEnvironment | FileSystem.FileSystem> = Layer.effect(
    this,
    make
  )

  /**
   * The outputs surface that is correct inside a **detached worker**.
   *
   * **Details**
   *
   * The layer needs no environment and no filesystem (its `R` is `never`), so a worker composing it structurally
   * *cannot* write a runner file. Per member:
   *
   * - **`setSecret`: silent no-op.** The value must not be written *anywhere*: there is no runner on this channel to
   *   hand it to, and any spelling of it in the log IS the leak. Masking is the parent's job, before the worker exists.
   * - **`set`, `setJson`, `exportVariable`, `addPath`, `summary`: fail typed** with {@link DetachedOutputError}, naming
   *   the file. Each writes a runner file that configures the parent job's *later steps* (`GITHUB_OUTPUT`,
   *   `GITHUB_ENV`, `GITHUB_PATH`) or is collected when the step completes (`GITHUB_STEP_SUMMARY`). A detached worker
   *   has no later steps and may outlive the job entirely, so a worker calling one of these is a program error worth
   *   surfacing, not a write to degrade silently.
   * - **`setFailed`: degrades to a plain log line** (`Console.error`, without the `::error::` syntax nothing here would
   *   parse). Unlike the file members it is log-like: "record that something failed" still means something in a
   *   worker's log, and its signature carries no error channel to fail through.
   *
   * **Gotchas**
   *
   * The masking model assumes the runner parses stdout. A detached worker's stdout is a **log file no runner parses**,
   * so under the real layer `setSecret` emits `::add-mask::<plaintext>` into that file: a command that is at once
   * **inert** (nothing reads it, so nothing is masked) and a **secret leak** (the plaintext now sits verbatim in a log).
   * This layer is the worker-side guard; the parent-side rule is that every secret a worker will hold is masked
   * **before** the spawn, by `Secret.forChildEnv` under the real layer.
   *
   * **Example** (Reject a detached worker output)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
   *
   * const program = Effect.flatMap(ActionOutputs, (outputs) => outputs.set("version", "1.2.3"))
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(ActionOutputs.layerDetached)
   *   return yield* program.pipe(Effect.provideContext(services), Effect.flip)
   * }).pipe(Effect.scoped)
   * Effect.runSync(task)._tag // => "DetachedOutputError"
   * ```
   *
   * @category layers
   */
  static readonly layerDetached: Layer.Layer<ActionOutputs> = Layer.sync(ActionOutputs, () => {
    const set: ActionOutputsShape["set"] = dual(
      2,
      (name: string, _value: string): Effect.Effect<void, ActionOutputError> =>
        Effect.fail(DetachedOutputError.make({ file: RUNNER_FILE.set, outputName: name }))
    )
    const setJson: ActionOutputsShape["setJson"] = dual(
      3,
      <A, I>(name: string, _value: A, _schema: S.Codec<A, I>): Effect.Effect<void, ActionOutputError> =>
        Effect.fail(DetachedOutputError.make({ file: RUNNER_FILE.setJson, outputName: name }))
    )
    const summary: ActionOutputsShape["summary"] = () =>
      Effect.fail(DetachedOutputError.make({ file: RUNNER_FILE.summary }))
    const exportVariable: ActionOutputsShape["exportVariable"] = dual(
      2,
      (name: string, _value: string): Effect.Effect<void, ActionOutputError> =>
        Effect.fail(DetachedOutputError.make({ file: RUNNER_FILE.exportVariable, outputName: name }))
    )
    const addPath: ActionOutputsShape["addPath"] = () =>
      Effect.fail(DetachedOutputError.make({ file: RUNNER_FILE.addPath }))
    const setFailed: ActionOutputsShape["setFailed"] = (message) => Console.error(CommandNeutralizer.text(message))
    const setSecret: ActionOutputsShape["setSecret"] = () => Effect.void
    return ActionOutputs.of({ addPath, exportVariable, set, setFailed, setJson, setSecret, summary })
  })

  /**
   * A test double. Unstubbed members die rather than silently succeeding.
   *
   * **Details**
   *
   * **`setJson` always encodes first.** The value is encoded through its schema exactly as the real layer does,
   * failing typed with {@link OutputEncodeError}, and only then is a supplied `setJson` override called, with the
   * original `(name, value, schema)`. An override that accepts `schema` and ignores it therefore **cannot disable
   * output-schema checking**: a value and schema that drift apart are a typed failure under this double whether or not
   * the override looks at the schema. Without an override, a valid value still dies unimplemented as every other
   * unstubbed member does. Most tests want neither: reach for {@link ActionOutputs.recording} instead.
   *
   * **Example** (Stub a summary write)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
   *
   * const outputs = ActionOutputs.makeTest({ summary: () => Effect.void })
   * Effect.runSync(outputs.summary("Build succeeded").pipe(Effect.as("published"))) // => "published"
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<ActionOutputsShape>): ActionOutputsShape => {
    const members: ActionOutputsShape = { ...dyingMembers, ...overrides }
    const addPath: ActionOutputsShape["addPath"] = members.addPath
    const exportVariable: ActionOutputsShape["exportVariable"] = members.exportVariable
    const set: ActionOutputsShape["set"] = members.set
    const setFailed: ActionOutputsShape["setFailed"] = members.setFailed
    const setSecret: ActionOutputsShape["setSecret"] = members.setSecret
    const summary: ActionOutputsShape["summary"] = members.summary
    const setJson: ActionOutputsShape["setJson"] = dual(
      3,
      <A, I>(name: string, value: A, schema: S.Codec<A, I>): Effect.Effect<void, ActionOutputError> =>
        encodeJson(name, value, schema).pipe(Effect.flatMap(() => members.setJson(name, value, schema)))
    )
    return { addPath, exportVariable, set, setFailed, setJson, setSecret, summary }
  }

  /**
   * {@link ActionOutputs.makeTest} behind a layer.
   *
   * **Example** (Provide a stubbed output service)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
   *
   * const program = Effect.flatMap(ActionOutputs, (outputs) => outputs.summary("Build succeeded")).pipe(
   *   Effect.as("published")
   * )
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(ActionOutputs.layerTest({ summary: () => Effect.void }))
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task) // => "published"
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<ActionOutputsShape>): Layer.Layer<ActionOutputs> =>
    Layer.sync(ActionOutputs, () => {
      const shape = ActionOutputs.makeTest(overrides)
      const addPath: ActionOutputsShape["addPath"] = shape.addPath
      const exportVariable: ActionOutputsShape["exportVariable"] = shape.exportVariable
      const set: ActionOutputsShape["set"] = shape.set
      const setFailed: ActionOutputsShape["setFailed"] = shape.setFailed
      const setJson: ActionOutputsShape["setJson"] = shape.setJson
      const setSecret: ActionOutputsShape["setSecret"] = shape.setSecret
      const summary: ActionOutputsShape["summary"] = shape.summary
      return ActionOutputs.of({ addPath, exportVariable, set, setFailed, setJson, setSecret, summary })
    })

  /**
   * A recording double: every member appends a {@link RecordedOutput} to a journal the test reads back, in call order.
   *
   * **Details**
   *
   * This is the double most tests of an action want ("what did it publish?"), shipped so that nobody hand-writes a
   * `setJson` override that drops the schema encode (a trap `makeTest` closes too). `setJson` encodes through its schema
   * exactly as the real layer does, failing typed with {@link OutputEncodeError} and recording nothing on a drift, and
   * records the **encoded JSON text** (what the runner would have read), not the decoded value. `set`,
   * `exportVariable` and `setJson` refuse an unusable name with {@link InvalidOutputNameError}, as the real layer does,
   * rather than recording it.
   *
   * `setSecret` records the secret's **plaintext** under `member: "setSecret"`. That is deliberate for a recording
   * double: the journal never leaves the test, and a test asserting that a value *was* masked needs to see which one.
   * Do not hand this journal to anything that logs.
   *
   * Each call returns a fresh, independent journal: no state is shared between two `recording()` calls.
   *
   * **Example** (Read schema-encoded JSON from the journal)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import * as S from "effect/Schema"
   *
   * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
   *
   * const recording = ActionOutputs.recording()
   * const program = Effect.flatMap(ActionOutputs, (outputs) =>
   *   outputs.setJson("packages", ["a", "b"], S.Array(S.String))
   * )
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(recording.layer)
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   *
   * Effect.runSync(task)
   * recording.entries()[0]?.value // => "[\"a\",\"b\"]"
   * ```
   *
   * @category constructors
   */
  static readonly recording = (): RecordingOutputs => {
    const journal = MutableRef.make<ReadonlyArray<RecordedOutput>>([])
    const record = (entry: RecordedOutput): Effect.Effect<void> =>
      Effect.sync(() => {
        MutableRef.update(journal, A.append(entry))
      })
    const layer = Layer.sync(ActionOutputs, () => {
      const set: ActionOutputsShape["set"] = dual(
        2,
        (name: string, value: string): Effect.Effect<void, ActionOutputError> =>
          withUsableName(RUNNER_FILE.set, name, record(RecordedOutput.make({ member: "set", name, value })))
      )
      const setJson: ActionOutputsShape["setJson"] = dual(
        3,
        <A, I>(name: string, value: A, schema: S.Codec<A, I>): Effect.Effect<void, ActionOutputError> =>
          withUsableName(
            RUNNER_FILE.setJson,
            name,
            encodeJson(name, value, schema).pipe(
              Effect.flatMap((json) => record(RecordedOutput.make({ member: "setJson", name, value: json })))
            )
          )
      )
      const summary: ActionOutputsShape["summary"] = (content) =>
        record(RecordedOutput.make({ member: "summary", value: content }))
      const exportVariable: ActionOutputsShape["exportVariable"] = dual(
        2,
        (name: string, value: string): Effect.Effect<void, ActionOutputError> =>
          withUsableName(
            RUNNER_FILE.exportVariable,
            name,
            record(RecordedOutput.make({ member: "exportVariable", name, value }))
          )
      )
      const addPath: ActionOutputsShape["addPath"] = (path) =>
        withUsablePath(path, record(RecordedOutput.make({ member: "addPath", value: path })))
      const setFailed: ActionOutputsShape["setFailed"] = (message) =>
        record(RecordedOutput.make({ member: "setFailed", value: message }))
      const setSecret: ActionOutputsShape["setSecret"] = (value) =>
        record(RecordedOutput.make({ member: "setSecret", value }))
      return ActionOutputs.of({ addPath, exportVariable, set, setFailed, setJson, setSecret, summary })
    })
    const entries = (): ReadonlyArray<RecordedOutput> => MutableRef.get(journal)
    return { entries, layer }
  }
}
