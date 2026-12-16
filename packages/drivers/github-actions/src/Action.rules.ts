/**
 * The entry point an action's `main`, `pre` and `post` scripts call.
 *
 * @packageDocumentation
 */

import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as NodeServices from "@effect/platform-node/NodeServices"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as LogLevel from "effect/LogLevel"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as References from "effect/References"
import * as Result from "effect/Result"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand"

import { ActionEnvironment } from "./ActionEnvironment.service.ts"
import { ActionInput } from "./ActionInput.rules.ts"
import { ActionLogger } from "./ActionLogger.service.ts"
import { ActionOutputs } from "./ActionOutputs.service.ts"
import { ActionState } from "./ActionState.service.ts"
import { $I } from "./internal/identity.ts"

// Whether a rendering holds nothing a person could read: empty, or whitespace only.
const isBlank = (text: string): boolean => /^\s*$/u.test(text)

/**
 * Everything {@link ActionRuntime.layer} provides.
 *
 * **Details**
 *
 * Spelled out rather than inferred so a caller can name it — a program written
 * against `ActionServices` is a program `Action.run` can run, and the compiler
 * says so before the runner does.
 *
 * @category models
 */
export type ActionServices =
  | ActionEnvironment
  | ActionLogger
  | ActionOutputs
  | ActionState
  | NodeServices.NodeServices
  | HttpClient.HttpClient

/**
 * The default runtime an action executes inside.
 *
 * **Details**
 *
 * The one place in the kit where `@effect/platform-node` is composed rather
 * than left to the consumer, and the reason is that there is no second answer:
 * a GitHub Action is a Node process on a GitHub-provided runner.
 *
 * **The cache, artifact and blob services are deliberately NOT in here.** They
 * are the only modules that import `@azure/storage-blob`, and folding them into
 * the default runtime would put a blob-storage client in the bundle of every
 * action that merely sets an output. Their requirements are all satisfied by
 * this layer, so taking one costs a caller exactly one line:
 * `Action.run(program, { layer: ActionCache.layer })`.
 *
 * **Example** (Inspect the default action runtime)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { ActionRuntime } from "@beep/github-actions/Action"
 *
 * Layer.isLayer(ActionRuntime.layer) // => true
 * ```
 *
 * @category layers
 */
export class ActionRuntime {
  private constructor() {}

  /**
   * The composed default: the runner services, the platform, an HTTP client
   * and the workflow-command `Logger`.
   *
   * **Details**
   *
   * A bound constant rather than a factory. A layer-returning function mints a
   * fresh layer per call, and layers memoize by reference — a factory here
   * would rebuild the environment snapshot for every composition site.
   *
   * **Gotchas**
   *
   * Bare flat `Config` reads try the runner's `INPUT_` derivation first and then the unchanged ambient lookup, so a plain-named read never silently falls back to its `withDefault`. A caller-supplied provider in `Action.run`'s `layer` option still wins: its context merges last.
   *
   * **Example** (Compose the default runner services)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ActionRuntime } from "@beep/github-actions/Action"
   *
   * const runtime = ActionRuntime.layer
   * Layer.isLayer(runtime) // => true
   * ```
   * @category layers
   */
  static readonly layer: Layer.Layer<ActionServices> = Layer.mergeAll(
    ActionLogger.layer,
    // The named constant, not a second spelling of it: two `Logger.layer([...])`
    // values with the same contents are different layers and memoize separately.
    ActionLogger.layerLogger,
    ActionState.layer,
    ActionInput.layerDefault
  ).pipe(
    Layer.provideMerge(ActionOutputs.layer),
    Layer.provideMerge(ActionEnvironment.layer),
    Layer.provideMerge(Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer))
  )
}

/**
 * How to run an action.
 *
 * @category models
 */
export interface ActionRunOptions<R> {
  /**
   * Services the program needs beyond {@link ActionServices}.
   *
   * **Details**
   *
   * It may require anything {@link ActionRuntime.layer} provides — which is
   * what makes `{ layer: ActionCache.layer }` compile with no further wiring.
   */
  readonly layer?: Layer.Layer<R, never, ActionServices> | undefined
  /**
   * Whether step debugging lowers the minimum log level to `Debug`.
   *
   * **Details**
   *
   * Defaults to `true`. With step debugging on (`RUNNER_DEBUG=1`, read through
   * `ActionEnvironmentShape.isDebug`), `Action.run` lowers core's
   * `References.MinimumLogLevel` — `Info` by default — to `Debug` for the whole
   * program, so `Effect.logDebug` calls reach the runner as `::debug::` lines
   * instead of being filtered before any logger sees them. It only ever
   * **lowers**: a level already at `Debug` or below, from the `layer` option,
   * is left alone.
   *
   * Pass `false` to keep the ambient level regardless of step debugging — an
   * action whose debug output is too heavy to show even to someone who asked
   * for it. A program can still provide its own `MinimumLogLevel` either way;
   * the innermost provision wins.
   */
  readonly stepDebugLogLevel?: boolean | undefined
  /**
   * The teardown {@link Action.run} hands to `NodeRuntime.runMain`.
   *
   * **Details**
   *
   * Defaults to `Runtime.defaultTeardown`, which maps the `Exit` of
   * {@link Action.main} to `0`, `1`, or `130` for an interruption. Supply one
   * to map exit codes differently or to observe the verdict without exiting
   * the process. `Action.main` ignores it: whoever runs that effect owns the
   * teardown.
   */
  readonly teardown?: Runtime.Teardown | undefined
}

const withStepDebugLogLevel = Effect.fn("Action.withStepDebugLogLevel")(function* <A, E, R>(
  program: Effect.Effect<A, E, R>
): Effect.fn.Return<A, E, R | ActionEnvironment> {
  const env = yield* ActionEnvironment
  const stepDebug = yield* env.isDebug
  const minimum = yield* References.MinimumLogLevel
  return yield* Bool.match(stepDebug && LogLevel.isGreaterThan(minimum, "Debug"), {
    onFalse: () => program,
    onTrue: () => Effect.provideService(program, References.MinimumLogLevel, "Debug")
  })
})

/**
 * A readable one-line summary of why an action failed.
 *
 * **Details**
 *
 * `[Tag]: message` because a workflow log is read by a human scanning for the
 * first red line, and every error in this kit carries both. The `_tag` is what
 * makes two failures with the same wording distinguishable, and the `message`
 * getter is what makes the line worth reading.
 *
 * An interruption has neither, and `Cause.pretty` is the honest answer for it.
 *
 * **Example** (Render a tagged action failure)
 *
 * ```ts
 * import * as Cause from "effect/Cause"
 *
 * import { ActionFailedError, describeCause } from "@beep/github-actions/Action"
 *
 * const cause = Cause.fail(ActionFailedError.make({ summary: "build failed" }))
 * describeCause(cause)
 * // => "[ActionFailedError]: Action failed: build failed"
 * ```
 *
 * @category formatting
 */
export const describeCause = (cause: Cause.Cause<unknown>): string => {
  const failure = Cause.findErrorOption(cause)
  if (O.isSome(failure)) {
    return describeError(failure.value)
  }
  const defect = Cause.findDefect(cause)
  if (Result.isSuccess(defect)) {
    return `[defect] ${describeError(defect.success)}`
  }
  const pretty = Cause.pretty(cause)
  return isBlank(pretty) ? "the action failed with no diagnostic information" : pretty
}

const describeError = (error: unknown): string => {
  if (P.isObjectOrArray(error) && "_tag" in error) {
    const tagged = error
    const detail =
      P.hasProperty(tagged, "message") && P.isString(tagged.message) && Str.isNonEmpty(tagged.message)
        ? `: ${tagged.message}`
        : ""
    return `[${tagged._tag}]${detail}`
  }
  return P.isError(error) ? `[${error.name}]: ${error.message}` : `[unknown]: ${String(error)}`
}

/**
 * The verdict Action.main fails with once it has reported a failed program.
 *
 * **Details**
 *
 * It carries the two `effect/Runtime` markers a `runMain` reads off the
 * squashed failure: `Runtime.errorExitCode` is `1`, so `Runtime.defaultTeardown`
 * maps it to a failed step, and `Runtime.errorReported` is `false`, because the
 * `::error::` annotation already went out and a second rendering of the same
 * cause would only bury it. `summary` is the `[Tag]: message` text of that
 * annotation.
 *
 * **Example** (Read the exit code a failed action maps to)
 *
 * ```ts
 * import * as Runtime from "effect/Runtime"
 *
 * import { ActionFailedError } from "@beep/github-actions/Action"
 *
 * const error = ActionFailedError.make({ summary: "[BuildError]: build failed" })
 * Runtime.getErrorExitCode(error) // => 1
 * Runtime.getErrorReported(error) // => false
 * ```
 *
 * @see {@link ActionFailedError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class ActionFailedError extends S.TaggedError<ActionFailedError, { readonly brand: unique symbol }>(
  $I.id("ActionFailedError")
)(
  "ActionFailedError",
  {
    /** The `[Tag]: message` summary the `::error::` annotation carried. */
    summary: S.String.pipe(
      S.annotateKey({
        description: "The `[Tag]: message` summary the `::error::` annotation carried."
      })
    )
  },
  { description: "The verdict Action.main fails with once it has reported a failed program." }
) {
  static readonly is = S.is(this)

  /**
   * The process exit code a `runMain` teardown maps this failure to.
   *
   * **Example** (Read the exit-code marker)
   *
   * ```ts
   * import * as Runtime from "effect/Runtime"
   *
   * import { ActionFailedError } from "@beep/github-actions/Action"
   *
   * ActionFailedError.make({ summary: "x" })[Runtime.errorExitCode] // => 1
   * ```
   */
  override get [Runtime.errorExitCode](): number {
    return 1
  }

  /**
   * `false`: the failure was rendered before this error existed.
   *
   * **Example** (Read the already-reported marker)
   *
   * ```ts
   * import * as Runtime from "effect/Runtime"
   *
   * import { ActionFailedError } from "@beep/github-actions/Action"
   *
   * ActionFailedError.make({ summary: "x" })[Runtime.errorReported] // => false
   * ```
   */
  override get [Runtime.errorReported](): boolean {
    return false
  }

  /**
   * The annotation line, without the workflow-command framing.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { ActionFailedError } from "@beep/github-actions/Action"
   *
   * ActionFailedError.make({ summary: "[BuildError]: build failed" }).message
   * // => "Action failed: [BuildError]: build failed"
   * ```
   */
  override get message(): string {
    return `Action failed: ${this.summary}`
  }
}

export declare namespace ActionFailedError {
  /**
   * {@link ActionFailedError} as it is encoded.
   *
   * @see {@link ActionFailedError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ActionFailedError"
    readonly summary: string
  }
}

const UNRENDERED_FAILURE = "the failure could not be rendered"

const reportFailure = Effect.fn("Action.reportFailure")(function* (
  cause: Cause.Cause<unknown>
): Effect.fn.Return<string> {
  const detail = Cause.pretty(cause)
  if (!isBlank(detail)) {
    yield* Console.log(WorkflowCommand.render("debug", {}, detail))
  }
  const summary = describeCause(cause)
  yield* Console.log(WorkflowCommand.render("error", {}, `Action failed: ${summary}`))
  return summary
})

/**
 * The entry point an action's `main`, `pre` and `post` scripts call.
 *
 * **Details**
 *
 * Everything an action entry point does that is not the action, split along
 * the process boundary:
 *
 * - {@link Action.main} is the effectful part: compose the runtime, run the
 *   program, render a failure as a `::error::` annotation, and fail with an
 *   {@link ActionFailedError} that carries exit code `1`.
 * - {@link Action.run} is the process boundary: it hands `Action.main` to
 *   `NodeRuntime.runMain`, whose teardown turns the `Exit` into the process
 *   exit code. Nothing in this module writes `process.exitCode`.
 *
 * Setting the exit code is the piece `ActionOutputs.setFailed` deliberately
 * leaves alone, so an action that reports a failure and then recovers is not
 * doomed by a side effect it cannot undo.
 *
 * It also honours **step debugging**: when the runner sets `RUNNER_DEBUG=1`, it
 * lowers core's `References.MinimumLogLevel` from its `Info` default to
 * `Debug`, so `Effect.logDebug` anywhere in the program — or in any
 * `@effected` library it calls — reaches the runner as a `::debug::` line
 * rather than being filtered before a logger sees it. It only ever lowers the
 * level, and `{ stepDebugLogLevel: false }` ({@link ActionRunOptions}) opts
 * out.
 *
 * Two things it deliberately does **not** do:
 *
 * - **It does not wrap the program in a log buffer.** A buffer that swallowed
 *   the transcript on an unhandled defect would leave a run that failed and
 *   printed nothing. `ActionLogger.withBuffer` is opt-in and flushes on every
 *   exit path including a defect, so the buffering is where the caller can
 *   see it.
 * - **It does not let the renderer decide the verdict.** The failure rendering
 *   runs uninterruptibly, and a renderer that breaks is caught, so the `Exit`
 *   is still a failure: a green step for a crashed action is the worst outcome
 *   available here.
 *
 * The rendering depth is deliberate too: one `::error::` line carrying
 * `[Tag]: message`, and the fiddly diagnostics — the full `Cause.pretty` render
 * with its span trace and stack — behind `::debug::`, which the runner shows
 * only when someone turns step debugging on. No JS stack is spliced into the
 * visible error, because in a bundled action it points at one line of the
 * bundled entry file.
 *
 * **Example** (Run an action with the cache layer)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Action } from "@beep/github-actions/Action"
 * import { ActionCache } from "@beep/github-actions/ActionCache"
 *
 * const program = Effect.gen(function* () {
 *   const cache = yield* ActionCache
 *   yield* cache.save(["dist"], "build-v1")
 * })
 * const run = () => Action.run(program, { layer: ActionCache.layer })
 * Effect.isEffect(program) && typeof run === "function" // => true
 * ```
 *
 * @category programs
 */
export class Action {
  private constructor() {}

  /**
   * {@link describeCause}, so an action can render its own failures the same way.
   *
   * **Example** (Render a failure through the action entry point)
   *
   * ```ts
   * import * as Cause from "effect/Cause"
   *
   * import { Action } from "@beep/github-actions/Action"
   *
   * Action.describeCause(Cause.fail("build failed")) // => "[unknown]: build failed"
   * ```
   * @category formatting
   */
  static readonly describeCause = describeCause

  /**
   * Run an action program inside the composed runtime, as an Effect.
   *
   * **Details**
   *
   * Succeeds when the program does. When it fails — a typed failure, a defect,
   * a layer that would not build, an interruption from inside — the cause is
   * rendered as `::debug::` and `::error::` workflow commands and the effect
   * fails with an {@link ActionFailedError}, which `Runtime.defaultTeardown`
   * maps to exit code `1`. Requirements beyond {@link ActionServices} come from
   * `options.layer`; `options.teardown` is ignored here.
   *
   * Use it to run an action under a `runMain` of your own choosing, or to test
   * an action's verdict without exiting the process: {@link Action.run} is this
   * effect handed to `NodeRuntime.runMain`.
   *
   * **Gotchas**
   *
   * Failure reporting writes workflow commands directly after the program exits, bypassing a Logger that may itself have failed. A broken renderer is caught independently of the failed verdict.
   *
   * The caller is trusted to provide the remaining R through its layer; an omitted service still defects at use.
   *
   * @category programs
   */
  static readonly main: {
    /**
     * Data-last: the options first, then the program.
     *
     * **Example** (Run a program through a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { Action } from "@beep/github-actions/Action"
     *
     * const verdict = Effect.void.pipe(Action.main({ stepDebugLogLevel: false }))
     * Effect.isEffect(verdict) // => true
     * ```
     */
    <R = never>(
      options: ActionRunOptions<R>
    ): <E>(program: Effect.Effect<void, E, ActionServices | R>) => Effect.Effect<void, ActionFailedError>
    /**
     * Data-first: the program and the options in one call.
     *
     * **Example** (Run a program as an effect)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { Action } from "@beep/github-actions/Action"
     *
     * Effect.isEffect(Action.main(Effect.fail("boom"), {})) // => true
     * ```
     */
    <E, R = never>(
      program: Effect.Effect<void, E, ActionServices | R>,
      options: ActionRunOptions<R>
    ): Effect.Effect<void, ActionFailedError>
  } = dual(
    2,
    <E, R = never>(
      program: Effect.Effect<void, E, ActionServices | R>,
      options: ActionRunOptions<R>
    ): Effect.Effect<void, ActionFailedError> => {
      // A layer's output is contravariant, so the runtime alone and the runtime with the extra layer both read as a
      // layer of the action services; the context it builds holds the extra services too.
      const composed: Layer.Layer<ActionServices> = O.match(O.fromUndefinedOr(options.layer), {
        onNone: () => ActionRuntime.layer,
        onSome: (extra) => Layer.mergeAll(ActionRuntime.layer, Layer.provide(extra, ActionRuntime.layer))
      })

      const leveled = options.stepDebugLogLevel === false ? program : withStepDebugLogLevel(program)

      return Effect.scopedWith((scope) =>
        composed.pipe(
          Layer.buildWithScope(scope),
          Effect.flatMap((context) =>
            Effect.provideContext(leveled, Context.makeUnsafe<ActionServices | R>(context.mapUnsafe))
          )
        )
      ).pipe(
        Effect.catchCause((cause) =>
          reportFailure(cause).pipe(
            Effect.catchCause(() => Effect.succeed(UNRENDERED_FAILURE)),
            Effect.flatMap((summary) => Effect.fail(ActionFailedError.make({ summary }))),
            Effect.uninterruptible
          )
        )
      )
    }
  )

  /**
   * Run an action program as the process's main entry point.
   *
   * **Details**
   *
   * Hands {@link Action.main} to `NodeRuntime.runMain` with
   * `disableErrorReporting` on, because `Action.main` has already rendered the
   * failure. The runtime's teardown sets the verdict: a success lets the
   * process exit `0` on its own, a failure calls `process.exit(1)`, and a
   * `SIGINT`/`SIGTERM` from a cancelled job interrupts the program and exits
   * `130`. Returns as soon as the program is forked; there is no promise to
   * await or to reject. Requirements beyond {@link ActionServices} come from
   * `options.layer`, and `options.teardown` replaces the runtime's teardown.
   *
   * @category programs
   */
  static readonly run: {
    /**
     * Data-last: the options first, then the program.
     *
     * **Example** (Run an action program from a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { Action } from "@beep/github-actions/Action"
     *
     * Effect.log("hello from the runner").pipe(Action.run({ teardown: (_exit, onExit) => onExit(0) }))
     * ```
     */
    <R = never>(options: ActionRunOptions<R>): <E>(program: Effect.Effect<void, E, ActionServices | R>) => void
    /**
     * Data-first: the program and the options in one call.
     *
     * **Example** (Run an action program as a script's entry point)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { Action } from "@beep/github-actions/Action"
     *
     * Action.run(Effect.log("hello from the runner"), { teardown: (_exit, onExit) => onExit(0) })
     * ```
     */
    <E, R = never>(program: Effect.Effect<void, E, ActionServices | R>, options: ActionRunOptions<R>): void
  } = dual(2, <E, R = never>(program: Effect.Effect<void, E, ActionServices | R>, options: ActionRunOptions<R>): void =>
    NodeRuntime.runMain(Action.main(program, options), {
      disableErrorReporting: true,
      teardown: options.teardown
    })
  )
}
