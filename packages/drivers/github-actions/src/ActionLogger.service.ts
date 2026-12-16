/**
 * Workflow-command logging: groups, buffered step transcripts, notices and the `Logger` that renders `Effect.log*` as
 * workflow commands.
 *
 * **Details**
 *
 * Every line this module writes to stdout is either a workflow command it rendered on purpose or text neutralized
 * against the runner's command parsers: an `Info` line that reads `::add-mask::` must never become a command.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual, pipe } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as Layer from "effect/Layer"
import * as LogLevel from "effect/LogLevel"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as References from "effect/References"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CommandNeutralizer } from "@beep/github-commands/CommandNeutralizer"
import type { AnnotationProperties } from "@beep/github-commands/WorkflowCommand"
import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand"
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import { ActionEnvironment } from "./ActionEnvironment.service.ts"
import { $I } from "./internal/identity.ts"

const formatMessage = (message: unknown): string =>
  pipe(
    A.isArray(message) ? message : [message],
    A.map((part) => Inspectable.toStringUnknown(part, 0)),
    A.join(" ")
  )

const finite = (value: number): O.Option<number> => O.liftPredicate(value, Number.isFinite)

const textAnnotation: {
  (record: Readonly<Record<string, unknown>>, key: string): O.Option<string>
  (key: string): (record: Readonly<Record<string, unknown>>) => O.Option<string>
} = dual(2, (record: Readonly<Record<string, unknown>>, key: string): O.Option<string> =>
  O.filter(R.get(record, key), P.isString)
)

const numericAnnotation: {
  (record: Readonly<Record<string, unknown>>, key: string): O.Option<number>
  (key: string): (record: Readonly<Record<string, unknown>>) => O.Option<number>
} = dual(2, (record: Readonly<Record<string, unknown>>, key: string): O.Option<number> =>
  O.flatMap(R.get(record, key), (value) => {
    if (P.isNumber(value)) return finite(value)
    return P.isString(value) && Str.isNonEmpty(value) ? finite(Number(value)) : O.none()
  })
)

// Annotation inputs use the readable AnnotationProperties names; only WorkflowCommand abbreviates them. A missing or
// non-string, non-number value is left out, so an empty annotation set stays a bare command.
const readAnnotations = (record: Readonly<Record<string, unknown>>): AnnotationProperties.Encoded =>
  O.getSomesStruct({
    title: textAnnotation(record, "title"),
    file: textAnnotation(record, "file"),
    startLine: numericAnnotation(record, "startLine"),
    endLine: numericAnnotation(record, "endLine"),
    startColumn: numericAnnotation(record, "startColumn"),
    endColumn: numericAnnotation(record, "endColumn")
  })

// Messages are rendered without pretty-print indentation, because workflow commands escape newlines. Info is plain step
// output rather than an annotation, so it is neutralized against injected commands; the command-rendered levels
// escape their data instead.
const renderEntry: {
  (level: LogLevel.LogLevel, message: unknown, annotations: Readonly<Record<string, unknown>>): string
  (message: unknown, annotations: Readonly<Record<string, unknown>>): (level: LogLevel.LogLevel) => string
} = dual(3, (level: LogLevel.LogLevel, message: unknown, annotations: Readonly<Record<string, unknown>>): string => {
  const text = formatMessage(message)
  if (LogLevel.isGreaterThanOrEqualTo(level, "Warn")) {
    const properties = readAnnotations(annotations)
    return LogLevel.isGreaterThanOrEqualTo(level, "Error")
      ? WorkflowCommand.error(text, properties)
      : WorkflowCommand.warning(text, properties)
  }
  return LogLevel.isGreaterThanOrEqualTo(level, "Info") ? CommandNeutralizer.text(text) : WorkflowCommand.debug(text)
})

/**
 * The source fields {@link ActionLoggerShape.annotated} put on the current fiber's log lines.
 *
 * A `Context.Reference` rather than log annotations: the fields are GitHub's annotation names (`file`, `startLine`),
 * not keys of the log-key registry, so they travel beside the log annotations and are merged in when a line is
 * rendered.
 */
const ActiveSource = Context.Reference<AnnotationProperties.Encoded>($I.id("ActiveSource"), {
  defaultValue: () => ({})
})

const renderLogger: Logger.Logger<unknown, string> = Logger.make((options) =>
  renderEntry(options.logLevel, options.message, {
    ...options.fiber.getRef(References.CurrentLogAnnotations),
    ...options.fiber.getRef(ActiveSource)
  })
)

const commandLogger: Logger.Logger<unknown, void> = Logger.withConsoleLog(renderLogger)

/** A step's captured transcript. The lines sit in a `MutableRef`, because a logger callback is synchronous. */
interface BufferState {
  readonly entries: MutableRef.MutableRef<ReadonlyArray<string>>
  readonly label: string
}

/**
 * The buffer the current fiber is writing into, when it is buffering.
 *
 * A `Context.Reference` rather than a module-level "current buffer": two steps running concurrently each keep their
 * own transcript, and neither has to restore anything. A save-and-restore global is correct only while the two buffers
 * nest, which concurrent steps do not.
 */
const ActiveBuffer = Context.Reference<O.Option<BufferState>>($I.id("ActiveBuffer"), {
  defaultValue: () => O.none()
})

const discard = (state: BufferState): Effect.Effect<void> =>
  Effect.sync(() => {
    MutableRef.set(state.entries, [])
  })

const flush = (state: BufferState): Effect.Effect<void> =>
  Effect.suspend(() => {
    const entries = MutableRef.get(state.entries)
    if (A.isReadonlyArrayEmpty(entries)) {
      return Effect.void
    }
    const body = [
      `--- Buffered output for "${state.label}" ---`,
      ...entries,
      `--- End buffered output for "${state.label}" ---`
    ]
    MutableRef.set(state.entries, [])
    return Effect.forEach(body, (line) => Console.log(CommandNeutralizer.text(line)), {
      concurrency: 1,
      discard: true
    })
  })

/**
 * Whether to replay or discard a successful step's buffered transcript.
 *
 * **Details**
 *
 * What happens to a step's buffered transcript when the step succeeds: `Flush` replays it, `Discard` drops it.
 *
 * **Example** (Recognise the quiet policy)
 *
 * ```ts
 * import { BufferSuccessPolicy } from "@beep/github-actions/ActionLogger"
 *
 * BufferSuccessPolicy.is.Discard("Discard") // => true
 * ```
 *
 * @see {@link BufferSuccessPolicy.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const BufferSuccessPolicy = LiteralKit(["Flush", "Discard"]).pipe(
  $I.annotate("BufferSuccessPolicy", {
    description: "Whether to replay or discard a successful step's buffered transcript."
  })
)

export type BufferSuccessPolicy = typeof BufferSuccessPolicy.Type

export declare namespace BufferSuccessPolicy {
  /**
   * {@link BufferSuccessPolicy} as it is encoded.
   *
   * @see {@link BufferSuccessPolicy} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Flush" | "Discard"
}

/**
 * Plain-object options controlling successful buffered step transcripts.
 *
 * **Details**
 *
 * The options of {@link ActionLoggerShape.withBuffer}.
 *
 * `onSuccess` says what happens to the captured transcript when the step **succeeds**. `Flush`, the default, replays
 * it, so a clean run still prints what it did. `Discard` drops it, which keeps a green release log to one line per
 * step: the transcript exists only as the failure report. A failure, a defect or an interruption flushes under either
 * setting; the choice is only about what a success is worth in the log.
 *
 * **Example** (Discard successful transcripts)
 *
 * ```ts
 * import { WithBufferOptions } from "@beep/github-actions/ActionLogger"
 *
 * WithBufferOptions.make({}).onSuccess // => "Flush"
 * WithBufferOptions.make({ onSuccess: "Discard" }).onSuccess // => "Discard"
 * ```
 *
 * @see {@link WithBufferOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WithBufferOptions extends S.Opaque<WithBufferOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    onSuccess: BufferSuccessPolicy.pipe(
      S.annotateKey({ description: "Replay or discard successful transcripts; omitted means flush." }),
      S.withDecodingDefaultKey(Effect.succeed(BufferSuccessPolicy.Enum.Flush)),
      S.withConstructorDefault(Effect.succeed(BufferSuccessPolicy.Enum.Flush))
    )
  }).pipe(
    $I.annotate("WithBufferOptions", {
      description: "Plain-object options controlling successful buffered step transcripts."
    })
  )
) {}

export declare namespace WithBufferOptions {
  /**
   * {@link WithBufferOptions} as it is encoded: the plain object {@link ActionLoggerShape.withBuffer} accepts.
   *
   * @see {@link WithBufferOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly onSuccess?: BufferSuccessPolicy.Encoded
  }
}

/**
 * Plain-object options customizing a successful action step's summary.
 *
 * **Details**
 *
 * The options of {@link ActionLoggerShape.withStep}.
 *
 * `summary` is the info line emitted when the step **succeeds**, `✅ <name>` when it is left out. This is the line the
 * buffered transcript is traded for: a green step reports that it happened and nothing else.
 *
 * **Example** (Customize the success summary)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { WithStepOptions } from "@beep/github-actions/ActionLogger"
 *
 * O.isNone(WithStepOptions.make({}).summary) // => true
 * WithStepOptions.make({ summary: O.some("Published") }).summary // => O.some("Published")
 * ```
 *
 * @see {@link WithStepOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WithStepOptions extends S.Opaque<WithStepOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    summary: S.String.pipe(
      S.annotateKey({
        description: "The success summary; omitted means the default check-mark line naming the step."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("WithStepOptions", {
      description: "Plain-object options customizing a successful action step's summary."
    })
  )
) {}

export declare namespace WithStepOptions {
  /**
   * {@link WithStepOptions} as it is encoded: the plain object {@link ActionLoggerShape.withStep} accepts.
   *
   * @see {@link WithStepOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly summary?: string
  }
}

/**
 * The members of the {@link ActionLogger} service: log groups, buffered steps, notices and source annotations.
 *
 * @category services
 */
export interface ActionLoggerShape {
  /**
   * Attach source annotations to every `Effect.log*` inside an effect.
   *
   * **Details**
   *
   * A caller never spells an annotation key: the fields go in as `AnnotationProperties.Encoded` (from
   * `@beep/github-commands`) and come out as `file=`/`line=` on the rendered command.
   */
  readonly annotated: {
    /**
     * Data-first: the source fields, then the effect whose log lines carry them.
     *
     * **Example** (Attach source fields to an effect)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.runSync(logger.annotated({ file: "src/index.ts", startLine: 1 }, Effect.succeed(42))) // => 42
     * ```
     */
    <A, E, R>(self: AnnotationProperties.Encoded, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R>
    /**
     * Data-last: the effect first, for a pipe over the source fields.
     *
     * **Example** (Attach source fields in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.runSync(logger.annotated(Effect.succeed(42))({ file: "src/index.ts" })) // => 42
     * ```
     */
    <A, E, R>(effect: Effect.Effect<A, E, R>): (self: AnnotationProperties.Encoded) => Effect.Effect<A, E, R>
  }
  /**
   * Run an effect inside a collapsible log group.
   *
   * **Gotchas**
   *
   * A failure inside the group flushes an enclosing buffered step before the group closes, so its transcript stays
   * inside the collapsed section.
   */
  readonly group: {
    /**
     * Data-first: the group's name, then the effect it wraps.
     *
     * **Example** (Preserve a grouped result)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.runSync(logger.group("install", Effect.succeed(42))) // => 42
     * ```
     */
    <A, E, R>(self: string, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R>
    /**
     * Data-last: the effect first, for a pipe over the group's name.
     *
     * **Example** (Group an effect in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.runSync(logger.group(Effect.succeed(42))("install")) // => 42
     * ```
     */
    <A, E, R>(effect: Effect.Effect<A, E, R>): (self: string) => Effect.Effect<A, E, R>
  }
  /**
   * Emit a `::notice::` annotation.
   *
   * **Details**
   *
   * A member of its own rather than a log level, because Effect has no level between `Info` and `Warn` to map onto
   * notices.
   */
  readonly notice: {
    /**
     * Data-first: the message, then its source fields.
     *
     * **Example** (Construct a notice effect)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.isEffect(logger.notice("Published", { title: "Release" })) // => true
     * ```
     */
    (self: string, properties?: AnnotationProperties.Encoded): Effect.Effect<void>
    /**
     * Data-last: the source fields first, for a pipe over the message.
     *
     * **Example** (Construct a notice in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.isEffect(logger.notice({ title: "Release" })("Published")) // => true
     * ```
     */
    (properties?: AnnotationProperties.Encoded): (self: string) => Effect.Effect<void>
  }
  /**
   * Run an effect with its verbose output captured and replayed on exit.
   *
   * **Details**
   *
   * Warnings and errors are **not** buffered: they go out as they happen, so a long step still reports trouble while
   * it is running. Everything at `Info` and below is held and flushed on every exit path, including a defect or an
   * interruption, so a clean run still prints its transcript. A step that should be **quiet** when it succeeds passes
   * `{ onSuccess: "Discard" }` ({@link WithBufferOptions}); failure still spills the transcript either way.
   *
   * Buffering is skipped entirely when the runner has step debugging enabled or the ambient minimum log level is
   * already `Debug` or lower: someone asking for verbose output wants it live, and that overrides `Discard` too. Under
   * `Action.run` the two conditions coincide, because step debugging is what lowers the ambient level to `Debug`; the
   * step-debug check still stands on its own for a program that opted out with `stepDebugLogLevel: false` or runs
   * outside `Action.run`.
   *
   * **Gotchas**
   *
   * The buffer captures at minimum level `All`, so debug lines survive in a failed step's transcript, and a flushed
   * transcript and its label are neutralized like live lines.
   */
  readonly withBuffer: {
    /**
     * Data-first: the step's label, the effect and the options.
     *
     * **Example** (Discard a successful buffer in a test)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.runSync(logger.withBuffer("install", Effect.succeed(42), { onSuccess: "Discard" })) // => 42
     * ```
     */
    <A, E, R>(self: string, effect: Effect.Effect<A, E, R>, options?: WithBufferOptions.Encoded): Effect.Effect<A, E, R>
    /**
     * Data-last: the effect and the options first, for a pipe over the label.
     *
     * **Example** (Buffer a step in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.runSync(logger.withBuffer(Effect.succeed(42), { onSuccess: "Discard" })("install")) // => 42
     * ```
     */
    <A, E, R>(
      effect: Effect.Effect<A, E, R>,
      options?: WithBufferOptions.Encoded
    ): (self: string) => Effect.Effect<A, E, R>
  }
  /**
   * Run a named step: quiet when it succeeds, its full transcript when it does not.
   *
   * **Details**
   *
   * The composition a release log wants, and the one {@link ActionLoggerShape.withBuffer} alone does not reach.
   * Buffering with `{ onSuccess: "Discard" }` gets a green step to *zero* lines; this trades that transcript for
   * exactly one:
   *
   * 1. verbose output is captured rather than printed live,
   * 2. on success the transcript is dropped and a single info line, `summary` or `✅ <name>`
   *    ({@link WithStepOptions}), goes out in its place,
   * 3. on failure a `❌ <name>` header lands **first**, then the transcript spills beneath it.
   *
   * The ordering in (3) is a property of the **buffered** path. With step debugging on, nothing is buffered: verbose
   * output has already gone out live by the time the failure fires, so the header lands *after* the transcript it would
   * otherwise introduce. That is the honest trade of asking for live output, and both orderings are pinned by test.
   *
   * The summary survives step debugging: buffering is skipped when the runner asks for verbose output, but the line
   * naming what succeeded is still the cheapest thing in the log.
   *
   * **Gotchas**
   *
   * A failed step prints its header ahead of the flushed transcript and adds no second `::error::` beside the one
   * `Action.run` renders for the failure.
   */
  readonly withStep: {
    /**
     * Data-first: the step's name, the effect and the options.
     *
     * **Example** (Preserve a named step result)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.runSync(logger.withStep("install", Effect.succeed(42), { summary: "Installed" })) // => 42
     * ```
     */
    <A, E, R>(self: string, effect: Effect.Effect<A, E, R>, options?: WithStepOptions.Encoded): Effect.Effect<A, E, R>
    /**
     * Data-last: the effect and the options first, for a pipe over the name.
     *
     * **Example** (Run a named step in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionLoggerShape } from "@beep/github-actions/ActionLogger"
     * import { ActionLogger } from "@beep/github-actions/ActionLogger"
     *
     * const logger: ActionLoggerShape = ActionLogger.makeTest()
     * Effect.runSync(logger.withStep(Effect.succeed(42), { summary: "Installed" })("install")) // => 42
     * ```
     */
    <A, E, R>(
      effect: Effect.Effect<A, E, R>,
      options?: WithStepOptions.Encoded
    ): (self: string) => Effect.Effect<A, E, R>
  }
}

const isDataFirst = (args: IArguments): boolean => P.isString(args[0])

const discardsOnSuccess = (options: WithBufferOptions.Encoded | undefined): boolean =>
  options?.onSuccess === BufferSuccessPolicy.Enum.Discard

const make = Effect.gen(function* () {
  const env = yield* ActionEnvironment

  const flushActive = Effect.flatMap(ActiveBuffer, O.match({ onNone: () => Effect.void, onSome: flush }))

  const withBuffer: ActionLoggerShape["withBuffer"] = dual(
    isDataFirst,
    Effect.fn("ActionLogger.withBuffer")(function* <A, E, R>(
      label: string,
      effect: Effect.Effect<A, E, R>,
      options: WithBufferOptions.Encoded | undefined
    ): Effect.fn.Return<A, E, R> {
      const minimum = yield* References.MinimumLogLevel
      const stepDebug = yield* env.isDebug
      if (stepDebug || LogLevel.isLessThanOrEqualTo(minimum, "Debug")) {
        return yield* effect
      }
      const state: BufferState = { label, entries: MutableRef.make<ReadonlyArray<string>>([]) }
      const buffering = Logger.make<unknown, void>((entry) => {
        if (LogLevel.isGreaterThanOrEqualTo(entry.logLevel, "Warn")) {
          commandLogger.log(entry)
          return
        }
        MutableRef.update(state.entries, A.append(formatMessage(entry.message)))
      })
      return yield* Effect.scopedWith((scope) =>
        Logger.layer([buffering, Logger.tracerLogger]).pipe(
          Layer.buildWithScope(scope),
          Effect.flatMap((context) =>
            effect.pipe(
              Effect.provideService(References.MinimumLogLevel, "All"),
              Effect.provideContext(context),
              Effect.provideService(ActiveBuffer, O.some(state)),
              Effect.onExit((exit) =>
                Exit.isSuccess(exit) && discardsOnSuccess(options) ? discard(state) : flush(state)
              )
            )
          )
        )
      )
    })
  )

  const group: ActionLoggerShape["group"] = dual(
    2,
    <A, E, R>(name: string, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
      Effect.acquireUseRelease(
        Console.log(WorkflowCommand.group(name)),
        () => Effect.tapCause(effect, () => flushActive),
        () => Console.log(WorkflowCommand.endGroup())
      )
  )

  const withStep: ActionLoggerShape["withStep"] = dual(
    isDataFirst,
    <A, E, R>(
      name: string,
      effect: Effect.Effect<A, E, R>,
      options?: WithStepOptions.Encoded
    ): Effect.Effect<A, E, R> => {
      const summary = options?.summary
      const line: string = P.isString(summary) ? summary : `✅ ${name}`
      return withBuffer(
        name,
        // Written through `Console` rather than `Effect.logError`, so it lands ahead of the flush instead of into the
        // buffer it is announcing, and so a failed step does not mint a second `::error::` beside the one `Action.run`
        // already renders for the failure itself.
        Effect.tapCause(effect, () => Console.log(CommandNeutralizer.text(`❌ ${name}`))),
        { onSuccess: BufferSuccessPolicy.Enum.Discard }
      ).pipe(
        // Outside the buffered region on purpose: a line emitted inside it is discarded with the transcript it was
        // meant to replace.
        Effect.tap(() => Effect.logInfo(line))
      )
    }
  )

  const notice: ActionLoggerShape["notice"] = dual(
    isDataFirst,
    (message: string, properties?: AnnotationProperties.Encoded): Effect.Effect<void> =>
      Console.log(WorkflowCommand.notice(message, properties))
  )

  const annotated: ActionLoggerShape["annotated"] = dual(
    2,
    <A, E, R>(properties: AnnotationProperties.Encoded, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
      Effect.flatMap(ActiveSource, (current) =>
        effect.pipe(Effect.provideService(ActiveSource, { ...current, ...properties }))
      )
  )

  return ActionLogger.of({ annotated, group, notice, withBuffer, withStep })
})

const silentAnnotated: ActionLoggerShape["annotated"] = dual(
  2,
  <A, E, R>(_properties: AnnotationProperties.Encoded, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => effect
)

const silentGroup: ActionLoggerShape["group"] = dual(
  2,
  <A, E, R>(_name: string, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => effect
)

const silentNotice: ActionLoggerShape["notice"] = dual(
  isDataFirst,
  (_message: string, _properties?: AnnotationProperties.Encoded): Effect.Effect<void> => Effect.void
)

const silentWithBuffer: ActionLoggerShape["withBuffer"] = dual(
  isDataFirst,
  <A, E, R>(
    _label: string,
    effect: Effect.Effect<A, E, R>,
    _options?: WithBufferOptions.Encoded
  ): Effect.Effect<A, E, R> => effect
)

const silentWithStep: ActionLoggerShape["withStep"] = dual(
  isDataFirst,
  <A, E, R>(
    _name: string,
    effect: Effect.Effect<A, E, R>,
    _options?: WithStepOptions.Encoded
  ): Effect.Effect<A, E, R> => effect
)

const silentMembers: ActionLoggerShape = {
  annotated: silentAnnotated,
  group: silentGroup,
  notice: silentNotice,
  withBuffer: silentWithBuffer,
  withStep: silentWithStep
}

/**
 * Groups, buffered step transcripts, notices, and the `Logger` that renders every `Effect.log*` in the kit as a
 * workflow command.
 *
 * **Details**
 *
 * The `Logger` is the seam that keeps every other package telemetry-agnostic: libraries call `Effect.logWarning`, and
 * exactly one logger, installed at the edge by an action, turns those into `::warning::` annotations. No library needs
 * to know it is running inside Actions.
 *
 * **Example** (Group and buffer installation logs)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ActionLogger } from "@beep/github-actions/ActionLogger"
 *
 * const program = Effect.flatMap(ActionLogger, (logger) =>
 *   logger.group("install", logger.withBuffer("pnpm", Effect.logInfo("resolving")))
 * )
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class ActionLogger extends Context.Service<ActionLogger, ActionLoggerShape>()($I.id("ActionLogger")) {
  /**
   * The service: groups, the buffered step renderer, notices and annotations.
   *
   * **Gotchas**
   *
   * This installs no `Logger`. Without {@link ActionLogger.layerLogger} (or `Action.run`, which installs it) Effect's
   * default logger writes `Effect.log*` text raw, so a message carrying `::add-mask::` or `##[` is a workflow command to
   * the runner. Install both: the service for its structure, the logger for its neutralizing of every log line.
   *
   * **Example** (Construct the live logger service)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { ActionLogger } from "@beep/github-actions/ActionLogger"
   *
   * const notice = Effect.flatMap(ActionLogger, (logger) => logger.notice("Published"))
   * const program = Effect.gen(function* () {
   *   const services = yield* Layer.build(ActionLogger.layer)
   *   return yield* notice.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.isEffect(program) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ActionLogger, never, ActionEnvironment> = Layer.effect(this, make)

  /**
   * The `Logger` that maps Effect log levels onto workflow commands.
   *
   * **Details**
   *
   * `Error` and `Fatal` render `::error::`, `Warn` renders `::warning::`, `Debug` and `Trace` render `::debug::`, and
   * `Info` renders as plain text. Annotations set by `annotated` travel with the entry.
   *
   * It writes through core `Console`, which is what makes its output observable in a test without a runner.
   *
   * **Example** (Inspect the workflow logger)
   *
   * ```ts
   * import * as Logger from "effect/Logger"
   *
   * import { ActionLogger } from "@beep/github-actions/ActionLogger"
   *
   * Logger.isLogger(ActionLogger.logger) // => true
   * ```
   *
   * @category constants
   */
  static readonly logger: Logger.Logger<unknown, void> = commandLogger

  /**
   * {@link ActionLogger.logger} installed in place of Effect's default logger, beside the tracer logger that records
   * each line as an event on its span.
   *
   * **Details**
   *
   * Bound to a constant so every composition site shares one layer; `ActionRuntime.layer` already includes it.
   *
   * **Example** (Construct logging with workflow rendering)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { ActionLogger } from "@beep/github-actions/ActionLogger"
   *
   * const program = Effect.gen(function* () {
   *   const services = yield* Layer.build(ActionLogger.layerLogger)
   *   return yield* Effect.logWarning("Check the release").pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.isEffect(program) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerLogger: Layer.Layer<never> = Logger.layer([ActionLogger.logger, Logger.tracerLogger])

  /**
   * A silent double, with the members of `overrides` in place of the silent ones.
   *
   * **Details**
   *
   * **An exception to the die-on-unstubbed rule**, alongside `ActionEnvironment.makeTest`. A logger that dies when a
   * suite logs would make every double unusable, and silence is the honest default for a service whose whole job is
   * output. Group and buffer wrappers pass their effect through unchanged.
   *
   * **Example** (Pass a grouped test effect through unchanged)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionLogger } from "@beep/github-actions/ActionLogger"
   *
   * Effect.runSync(ActionLogger.makeTest().group("test", Effect.succeed(42))) // => 42
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<ActionLoggerShape>): ActionLoggerShape => {
    const members: ActionLoggerShape = { ...silentMembers, ...overrides }
    const annotated: ActionLoggerShape["annotated"] = members.annotated
    const group: ActionLoggerShape["group"] = members.group
    const notice: ActionLoggerShape["notice"] = members.notice
    const withBuffer: ActionLoggerShape["withBuffer"] = members.withBuffer
    const withStep: ActionLoggerShape["withStep"] = members.withStep
    return { annotated, group, notice, withBuffer, withStep }
  }

  /**
   * {@link ActionLogger.makeTest} behind a layer.
   *
   * **Example** (Provide a silent service double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionLogger } from "@beep/github-actions/ActionLogger"
   *
   * const program = Effect.flatMap(ActionLogger, (logger) => logger.withStep("test", Effect.succeed(42)))
   * Effect.runSync(program.pipe(Effect.provide(ActionLogger.layerTest()))) // => 42
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<ActionLoggerShape>): Layer.Layer<ActionLogger> =>
    Layer.sync(ActionLogger, () => {
      const shape = ActionLogger.makeTest(overrides)
      const annotated: ActionLoggerShape["annotated"] = shape.annotated
      const group: ActionLoggerShape["group"] = shape.group
      const notice: ActionLoggerShape["notice"] = shape.notice
      const withBuffer: ActionLoggerShape["withBuffer"] = shape.withBuffer
      const withStep: ActionLoggerShape["withStep"] = shape.withStep
      return ActionLogger.of({ annotated, group, notice, withBuffer, withStep })
    })

  /**
   * A silent service **and** a silent `Effect.log*`.
   *
   * **Details**
   *
   * This one layer stands in for a bare silent `Logger.layer` repeated in every suite just to keep test output quiet.
   * Bound to a constant rather than exposed as a factory, so composing it twice is free. Only the tracer logger stays,
   * which writes nothing to the console.
   *
   * **Example** (Silence the service and Effect logging)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionLogger } from "@beep/github-actions/ActionLogger"
   *
   * const program = Effect.flatMap(ActionLogger, (logger) => logger.notice("Hidden notice")).pipe(
   *   Effect.andThen(Effect.logInfo("Hidden log")),
   *   Effect.as(42)
   * )
   * Effect.runSync(program.pipe(Effect.provide(ActionLogger.layerSilent))) // => 42
   * ```
   *
   * @category layers
   */
  static readonly layerSilent: Layer.Layer<ActionLogger> = Layer.mergeAll(
    ActionLogger.layerTest(),
    Logger.layer([Logger.tracerLogger])
  )
}
