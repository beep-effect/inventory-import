/**
 * The runner environment an action executes inside, with fiber-local overrides.
 *
 * **Details**
 *
 * The one reader of `process.env` in this package: inputs, outputs, state and the token bridge all read the
 * environment through this service, which is what keeps them testable without mutating the test process.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "./internal/identity.ts"
import { detailText } from "./internal/messageText.ts"

/**
 * Why the runner environment could not answer: the variable is missing, or present but unusable.
 *
 * **Details**
 *
 * `Missing` means the variable is absent or empty (the workflow did not grant something, or the action is running
 * outside Actions); `Malformed` means it is present but unusable (a non-numeric run id, an unparseable event
 * payload). The first is usually a workflow fix, the second usually a bug report.
 *
 * **Example** (Recognise a missing variable)
 *
 * ```ts
 * import { ActionEnvironmentErrorReason } from "@beep/github-actions/ActionEnvironment"
 *
 * ActionEnvironmentErrorReason.is.Missing("Missing") // => true
 * ```
 *
 * @see {@link ActionEnvironmentErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ActionEnvironmentErrorReason = LiteralKit(["Missing", "Malformed"]).pipe(
  $I.annotate("ActionEnvironmentErrorReason", {
    description: "Why the runner environment could not answer: the variable is missing, or present but unusable."
  })
)

export type ActionEnvironmentErrorReason = typeof ActionEnvironmentErrorReason.Type

export declare namespace ActionEnvironmentErrorReason {
  /**
   * {@link ActionEnvironmentErrorReason} as it is encoded.
   *
   * @see {@link ActionEnvironmentErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Missing" | "Malformed"
}

/**
 * Raised when the runner environment does not say what an action needs.
 *
 * **Details**
 *
 * The `reason` ({@link ActionEnvironmentErrorReason}) tells a workflow fix (`Missing`) from a bug report
 * (`Malformed`), and `detail` says what was wrong with a malformed value.
 *
 * **Example** (Explain a missing runner variable)
 *
 * ```ts
 * import { ActionEnvironmentError } from "@beep/github-actions/ActionEnvironment"
 *
 * ActionEnvironmentError.make({ reason: "Missing", variable: "GITHUB_REPOSITORY" }).message
 * // => "Required environment variable \"GITHUB_REPOSITORY\" is not set"
 * ```
 *
 * @see {@link ActionEnvironmentError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class ActionEnvironmentError extends S.TaggedError<ActionEnvironmentError, { readonly brand: unique symbol }>(
  $I.id("ActionEnvironmentError")
)(
  "ActionEnvironmentError",
  {
    reason: ActionEnvironmentErrorReason.pipe(
      S.annotateKey({ description: "`Missing`: absent or empty; `Malformed`: present but unusable." })
    ),
    variable: S.String.pipe(S.annotateKey({ description: "The environment variable involved." })),
    detail: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "What was wrong, when the reason is `Malformed`." })
    )
  },
  { description: "Raised when the runner environment does not say what an action needs." }
) {
  /**
   * Guards whether an unknown value is a {@link ActionEnvironmentError}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Explains the failure reason with the available diagnostic fields.
   *
   * **Example** (Explain a malformed runner variable)
   *
   * ```ts
   * import { ActionEnvironmentError } from "@beep/github-actions/ActionEnvironment"
   *
   * ActionEnvironmentError.make({ reason: "Malformed", variable: "GITHUB_RUN_ID", detail: "not a number" }).message
   * // => "Environment variable \"GITHUB_RUN_ID\" is malformed: not a number"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return ActionEnvironmentErrorReason.match(this.reason, {
      Missing: () => `Required environment variable "${this.variable}" is not set`,
      Malformed: () => `Environment variable "${this.variable}" is malformed${detailText(this.detail)}`
    })
  }
}

export declare namespace ActionEnvironmentError {
  /**
   * {@link ActionEnvironmentError} as it is encoded.
   *
   * @see {@link ActionEnvironmentError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ActionEnvironmentError"
    readonly reason: ActionEnvironmentErrorReason.Encoded
    readonly variable: string
    readonly detail?: string
  }
}

/**
 * The workflow's GitHub context, projected from the `GITHUB_*` variables.
 *
 * **Example** (Read a seeded workflow context)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
 *
 * const program = Effect.flatMap(ActionEnvironment, (env) => env.github)
 * Effect.runSync(program.pipe(Effect.provide(ActionEnvironment.layerTest()))).repository // => "acme/example"
 * ```
 *
 * @see {@link GitHubContext.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GitHubContext extends S.Class<GitHubContext, { readonly brand: unique symbol }>($I.id("GitHubContext"))(
  {
    repository: S.String.pipe(S.annotateKey({ description: "`owner/repo`." })),
    repositoryOwner: S.String.pipe(S.annotateKey({ description: "The repository owner's login." })),
    ref: S.String.pipe(S.annotateKey({ description: "The full ref, e.g. `refs/heads/main`." })),
    refName: S.String.pipe(S.annotateKey({ description: "The short ref, e.g. `main`." })),
    /**
     * The source branch of the pull request, when the event has one.
     *
     * **Gotchas**
     *
     * `GITHUB_HEAD_REF` is only set for `pull_request` events, and on every other event the runner may write the
     * **empty string**, which a raw environment read reports as present. Absent and `""` both decode to
     * `Option.none()`, so a consumer cannot build a cache key segment out of an empty branch name by accident. For "the
     * branch a human means", use {@link GitHubContext.branch}, which owns the fallback to `refName`.
     *
     * The encoded form is `string | null` rather than a serialized `Option`, so an encoded context stays plain JSON.
     */
    headRef: S.OptionFromNullOr(S.String).pipe(
      S.annotateKey({ description: "The source branch of the pull request, when the event has one." })
    ),
    sha: S.String.pipe(S.annotateKey({ description: "The commit SHA that triggered the workflow." })),
    workflow: S.String.pipe(S.annotateKey({ description: "The workflow's name." })),
    job: S.String.pipe(S.annotateKey({ description: "The current job's id." })),
    runId: S.Finite.pipe(S.annotateKey({ description: "The run's unique number, decoded from `GITHUB_RUN_ID`." })),
    runAttempt: S.Finite.pipe(S.annotateKey({ description: "The attempt number of this run, starting at 1." })),
    eventName: S.String.pipe(
      S.annotateKey({ description: "The name of the event that triggered the workflow, e.g. `push`." })
    ),
    actor: S.String.pipe(S.annotateKey({ description: "The login of the user that triggered the run." })),
    serverUrl: S.String.pipe(S.annotateKey({ description: "The GitHub server URL, e.g. `https://github.com`." })),
    apiUrl: S.String.pipe(S.annotateKey({ description: "The REST API URL, e.g. `https://api.github.com`." })),
    graphqlUrl: S.String.pipe(S.annotateKey({ description: "The GraphQL API URL." })),
    workspace: S.String.pipe(S.annotateKey({ description: "The default working directory on the runner for steps." }))
  },
  { description: "The workflow's GitHub context, projected from the `GITHUB_*` variables." }
) {
  /**
   * The branch a human means: `headRef` when present (a pull request, where `refName` is the useless `123/merge`),
   * otherwise `refName`.
   *
   * **Details**
   *
   * The branch-scoped cache key's fallback chain, written once. On a `push` or any other non-PR event `headRef` is
   * `Option.none()`, including when the runner wrote it as the empty string, so the answer is the short ref. On a tag
   * push `refName` names the tag, not a branch; a consumer that must tell them apart still has the full `ref`.
   *
   * **Example** (Use the source branch on a pull request)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
   *
   * const program = Effect.flatMap(ActionEnvironment, (env) => env.github)
   * const testLayer = ActionEnvironment.layerTest({ GITHUB_HEAD_REF: "feature", GITHUB_REF_NAME: "123/merge" })
   * Effect.runSync(program.pipe(Effect.provide(testLayer))).branch // => "feature"
   * ```
   *
   * @category getters
   */
  get branch(): string {
    return O.isSome(this.headRef) ? this.headRef.value : this.refName
  }
}

export declare namespace GitHubContext {
  /**
   * {@link GitHubContext} as it is encoded.
   *
   * @see {@link GitHubContext} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly repositoryOwner: string
    readonly ref: string
    readonly refName: string
    readonly headRef: string | null
    readonly sha: string
    readonly workflow: string
    readonly job: string
    readonly runId: number
    readonly runAttempt: number
    readonly eventName: string
    readonly actor: string
    readonly serverUrl: string
    readonly apiUrl: string
    readonly graphqlUrl: string
    readonly workspace: string
  }
}

/**
 * The runner's own context, projected from the `RUNNER_*` variables.
 *
 * **Example** (Construct a runner context)
 *
 * ```ts
 * import { RunnerContext } from "@beep/github-actions/ActionEnvironment"
 *
 * const runner = RunnerContext.make({
 *   os: "Linux",
 *   arch: "X64",
 *   name: "runner",
 *   temp: "/tmp",
 *   toolCache: "/opt/hostedtoolcache"
 * })
 * runner.os // => "Linux"
 * ```
 *
 * @see {@link RunnerContext.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RunnerContext extends S.Opaque<RunnerContext, { readonly brand: unique symbol }>()(
  S.Struct({
    os: S.String.pipe(S.annotateKey({ description: "The runner's operating system: `Linux`, `Windows` or `macOS`." })),
    arch: S.String.pipe(S.annotateKey({ description: "The runner's architecture, e.g. `X64` or `ARM64`." })),
    name: S.String.pipe(S.annotateKey({ description: "The runner's name." })),
    temp: S.String.pipe(S.annotateKey({ description: "A scratch directory emptied between jobs." })),
    toolCache: S.String.pipe(S.annotateKey({ description: "Where `ToolInstaller` caches toolchains." }))
  }).pipe(
    $I.annotate("RunnerContext", { description: "The runner's own context, projected from the `RUNNER_*` variables." })
  )
) {}

export declare namespace RunnerContext {
  /**
   * {@link RunnerContext} as it is encoded.
   *
   * @see {@link RunnerContext} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly os: string
    readonly arch: string
    readonly name: string
    readonly temp: string
    readonly toolCache: string
  }
}

/**
 * Environment overrides layered on top of the seeded snapshot.
 *
 * A `Context.Reference` rather than a mutable global: overrides are fiber-local, so two concurrent fibers can override
 * the same variable without seeing each other, and nothing needs restoring afterwards. This is what makes
 * {@link ActionEnvironmentShape.withEnv} parallel-safe.
 */
const EnvOverrides = Context.Reference<Readonly<Record<string, string>>>($I.id("EnvOverrides"), {
  defaultValue: () => ({})
})

/**
 * The members of the {@link ActionEnvironment} service: variable lookup, the `GITHUB_*` and `RUNNER_*` contexts, the
 * event payload and scoped overrides.
 *
 * @category services
 */
export interface ActionEnvironmentShape {
  /** A required variable. Absent or empty fails typed. */
  readonly get: (name: string) => Effect.Effect<string, ActionEnvironmentError>
  /** An optional variable. Empty reads as absent, as the runner treats it. */
  readonly getOptional: (name: string) => Effect.Effect<O.Option<string>>
  /** The `GITHUB_*` context. */
  readonly github: Effect.Effect<GitHubContext, ActionEnvironmentError>
  /** Whether the runner is in step-debug mode. */
  readonly isDebug: Effect.Effect<boolean>
  /**
   * The webhook event payload.
   *
   * **Details**
   *
   * `R` is `never`: the layer resolves `FileSystem` once at construction, so a caller never re-injects one to keep its
   * own requirements clean.
   */
  readonly payload: Effect.Effect<unknown, ActionEnvironmentError>
  /** The `RUNNER_*` context. */
  readonly runner: Effect.Effect<RunnerContext, ActionEnvironmentError>
  /**
   * Run an effect with environment overrides applied.
   *
   * **Details**
   *
   * Fiber-local and parallel-safe: `process.env` is never mutated, so concurrent callers cannot corrupt each other and
   * there is nothing to restore. Overrides **merge** with any enclosing `withEnv`.
   *
   * The trade, stated: a variable exported mid-run by `ActionOutputs.exportVariable` is not observed here, because the
   * snapshot is taken once. That matches GitHub's own model, where `exportVariable` targets *subsequent* steps rather
   * than the running one.
   */
  readonly withEnv: {
    /**
     * Data-first: the overrides, then the effect they apply to.
     *
     * **Example** (Run an effect with one variable overridden)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionEnvironmentShape } from "@beep/github-actions/ActionEnvironment"
     * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
     *
     * const program = Effect.flatMap(ActionEnvironment, (env: ActionEnvironmentShape) =>
     *   env.withEnv({ RUNNER_DEBUG: "1" }, env.isDebug)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, E, R>(self: Readonly<Record<string, string>>, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R>
    /**
     * Data-last: the effect first, for a pipe over the overrides.
     *
     * **Example** (Apply overrides in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionEnvironmentShape } from "@beep/github-actions/ActionEnvironment"
     * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
     *
     * const program = Effect.flatMap(ActionEnvironment, (env: ActionEnvironmentShape) =>
     *   env.withEnv(env.isDebug)({ RUNNER_DEBUG: "1" })
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, E, R>(effect: Effect.Effect<A, E, R>): (self: Readonly<Record<string, string>>) => Effect.Effect<A, E, R>
  }
}

const numeric: {
  (raw: string, name: string): Effect.Effect<number, ActionEnvironmentError>
  (name: string): (raw: string) => Effect.Effect<number, ActionEnvironmentError>
} = dual(2, (raw: string, name: string): Effect.Effect<number, ActionEnvironmentError> => {
  const parsed = Number(raw)
  return Number.isFinite(parsed)
    ? Effect.succeed(parsed)
    : Effect.fail(
        ActionEnvironmentError.make({ reason: "Malformed", variable: name, detail: `expected a number, got "${raw}"` })
      )
})

const make = Effect.fn("ActionEnvironment.make")(function* (
  base: Readonly<Record<string, string | undefined>>
): Effect.fn.Return<ActionEnvironmentShape, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem

  // The runner sets absent inputs to the empty string; treating "" as present would make every unset optional input
  // look supplied. An override, even an empty one, hides the seeded value.
  const getOptional: ActionEnvironmentShape["getOptional"] = (name) =>
    Effect.map(EnvOverrides, (overrides) =>
      pipe(
        R.get(overrides, name),
        O.orElse(() => O.flatMap(R.get(base, name), O.fromUndefinedOr)),
        O.filter(Str.isNonEmpty)
      )
    )

  const get: ActionEnvironmentShape["get"] = (name) =>
    Effect.flatMap(getOptional(name), (found) =>
      Effect.fromOption(found, () => ActionEnvironmentError.make({ reason: "Missing", variable: name }))
    )

  const isDebug: ActionEnvironmentShape["isDebug"] = Effect.map(getOptional("RUNNER_DEBUG"), O.contains("1"))

  const github: ActionEnvironmentShape["github"] = Effect.map(
    Effect.all(
      {
        repository: get("GITHUB_REPOSITORY"),
        repositoryOwner: get("GITHUB_REPOSITORY_OWNER"),
        ref: get("GITHUB_REF"),
        refName: get("GITHUB_REF_NAME"),
        // GITHUB_HEAD_REF is absent outside pull requests, and the runner may write it as the empty string, which
        // `getOptional` already reads as absent.
        headRef: getOptional("GITHUB_HEAD_REF"),
        sha: get("GITHUB_SHA"),
        workflow: get("GITHUB_WORKFLOW"),
        job: get("GITHUB_JOB"),
        runId: Effect.flatMap(get("GITHUB_RUN_ID"), numeric("GITHUB_RUN_ID")),
        runAttempt: Effect.flatMap(get("GITHUB_RUN_ATTEMPT"), numeric("GITHUB_RUN_ATTEMPT")),
        eventName: get("GITHUB_EVENT_NAME"),
        actor: get("GITHUB_ACTOR"),
        serverUrl: get("GITHUB_SERVER_URL"),
        apiUrl: get("GITHUB_API_URL"),
        graphqlUrl: get("GITHUB_GRAPHQL_URL"),
        workspace: get("GITHUB_WORKSPACE")
      },
      { concurrency: 1 }
    ),
    (fields) => GitHubContext.make(fields)
  )

  const runner: ActionEnvironmentShape["runner"] = Effect.map(
    Effect.all(
      {
        os: get("RUNNER_OS"),
        arch: get("RUNNER_ARCH"),
        name: get("RUNNER_NAME"),
        temp: get("RUNNER_TEMP"),
        toolCache: get("RUNNER_TOOL_CACHE")
      },
      { concurrency: 1 }
    ),
    (fields) => RunnerContext.make(fields)
  )

  const payload: ActionEnvironmentShape["payload"] = Effect.gen(function* () {
    const path = yield* get("GITHUB_EVENT_PATH")
    const raw = yield* fs.readFileString(path).pipe(
      Effect.mapError((cause) =>
        ActionEnvironmentError.make({
          reason: "Malformed",
          variable: "GITHUB_EVENT_PATH",
          detail: `could not read "${path}": ${Formatter.format(cause)}`
        })
      )
    )
    return yield* UnknownValue.FromJson.decodeEffect(raw).pipe(
      Effect.mapError((cause) =>
        ActionEnvironmentError.make({
          reason: "Malformed",
          variable: "GITHUB_EVENT_PATH",
          detail: `not valid JSON: ${cause.message}`
        })
      )
    )
  })

  const withEnv: ActionEnvironmentShape["withEnv"] = dual(
    2,
    <A, E, R>(self: Readonly<Record<string, string>>, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
      Effect.flatMap(EnvOverrides, (current) =>
        Effect.provideService(
          effect,
          EnvOverrides,
          R.union(current, self, (_, override) => override)
        )
      )
  )

  return { get, getOptional, github, isDebug, payload, runner, withEnv }
})

/**
 * The `GITHUB_*` / `RUNNER_*` block a test double seeds so suites do not restate it.
 */
const TEST_DEFAULTS: Readonly<Record<string, string>> = {
  GITHUB_REPOSITORY: "acme/example",
  GITHUB_REPOSITORY_OWNER: "acme",
  GITHUB_REF: "refs/heads/main",
  GITHUB_REF_NAME: "main",
  GITHUB_SHA: "0000000000000000000000000000000000000000",
  GITHUB_WORKFLOW: "test",
  GITHUB_JOB: "test",
  GITHUB_RUN_ID: "1",
  GITHUB_RUN_ATTEMPT: "1",
  GITHUB_EVENT_NAME: "push",
  GITHUB_ACTOR: "tester",
  GITHUB_SERVER_URL: "https://github.com",
  GITHUB_API_URL: "https://api.github.com",
  GITHUB_GRAPHQL_URL: "https://api.github.com/graphql",
  GITHUB_WORKSPACE: "/workspace",
  RUNNER_OS: "Linux",
  RUNNER_ARCH: "X64",
  RUNNER_NAME: "test-runner",
  RUNNER_TEMP: "/tmp",
  RUNNER_TOOL_CACHE: "/opt/hostedtoolcache"
}

const seeded = (overrides: Readonly<Record<string, string>> | undefined): Readonly<Record<string, string>> =>
  P.isUndefined(overrides) ? TEST_DEFAULTS : R.union(TEST_DEFAULTS, overrides, (_, override) => override)

/**
 * What {@link ActionEnvironment.makeTestWithPayload} seeds: the variables over the test defaults, and the event
 * payload it serves.
 *
 * **Details**
 *
 * `env` merges over the complete `GITHUB_*` / `RUNNER_*` block {@link ActionEnvironment.makeTest} seeds. `payload` is
 * served by {@link ActionEnvironmentShape.payload} directly, in place of the `GITHUB_EVENT_PATH` read.
 *
 * @category models
 */
export interface TestPayload {
  /** Variables merged over the test defaults. */
  readonly env: Readonly<Record<string, string>>
  /** The webhook payload the double serves. */
  readonly payload: unknown
}

/**
 * The runner environment an action is executing inside.
 *
 * **Details**
 *
 * The single reader of `process.env` in this package. Everything else (inputs, outputs, state, the token bridge) goes
 * through a service rather than reaching for a global, which is what makes them all testable without mutating the test
 * process.
 *
 * **Example** (Identify a workflow run by repository and run ID)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
 *
 * const program = Effect.flatMap(ActionEnvironment, (env) => env.github).pipe(
 *   Effect.map(({ repository, runId }) => `${repository}#${runId}`)
 * )
 * Effect.runSync(program.pipe(Effect.provide(ActionEnvironment.layerTest()))) // => "acme/example#1"
 * ```
 *
 * @category services
 */
export class ActionEnvironment extends Context.Service<ActionEnvironment, ActionEnvironmentShape>()(
  $I.id("ActionEnvironment")
) {
  /**
   * Seeded from `process.env`, once, at layer construction.
   *
   * **Example** (Select the runner environment snapshot layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
   *
   * Layer.isLayer(ActionEnvironment.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ActionEnvironment, never, FileSystem.FileSystem> = Layer.effect(
    this,
    Effect.sync(() => ({ ...process.env })).pipe(Effect.flatMap(make))
  )

  /**
   * Seeded from an explicit record.
   *
   * **Gotchas**
   *
   * A parameterized layer factory mints a fresh reference per call and layers memoize by reference: bind it to a
   * `const` rather than calling it at each composition site.
   *
   * **Example** (Bind an explicit environment snapshot)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
   *
   * const environmentLayer = ActionEnvironment.layerFrom({ GITHUB_REPOSITORY: "acme/example" })
   * Layer.isLayer(environmentLayer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerFrom = (
    env: Readonly<Record<string, string>>
  ): Layer.Layer<ActionEnvironment, never, FileSystem.FileSystem> => Layer.effect(ActionEnvironment, make(env))

  /**
   * A test double seeded with a complete `GITHUB_*` / `RUNNER_*` block, with `overrides` merged on top.
   *
   * **Details**
   *
   * **An exception to the die-on-unstubbed rule.** Every other service in this package dies when a suite calls
   * something it did not stub, because a plausible default hides a real gap. Here the opposite is true: the context
   * variables have one obviously correct shape, and requiring each suite to restate them would duplicate one block in
   * every suite.
   *
   * The defaults omit `GITHUB_EVENT_PATH`, so an unserved payload fails typed and names the variable. To serve one,
   * use {@link ActionEnvironment.makeTestWithPayload}. When a suite wants the **real read path** (the actual
   * `GITHUB_EVENT_PATH` read and parse), this member is the seam: it leaves `FileSystem` in `R` so the suite chooses
   * the filesystem. Compose it with `@beep/memory-file-system`'s seeded in-memory volume rather than a hand-rolled
   * stub: the volume honours the whole `FileSystem` contract, and an unseeded path fails typed `NotFound`.
   *
   * **Example** (Read an event payload from an in-memory filesystem)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
   * import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
   *
   * const environmentLayer = Layer.effect(
   *   ActionEnvironment,
   *   ActionEnvironment.makeTest({ GITHUB_EVENT_PATH: "/event.json" })
   * ).pipe(Layer.provide(MemoryFileSystem.layerWith({ "/event.json": "{\"action\":\"opened\"}" })))
   * const program = Effect.flatMap(ActionEnvironment, (env) => env.payload)
   * Effect.runSync(program.pipe(Effect.provide(environmentLayer))) // => { action: "opened" }
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (
    overrides?: Readonly<Record<string, string>>
  ): Effect.Effect<ActionEnvironmentShape, never, FileSystem.FileSystem> => make(seeded(overrides))

  /**
   * A test double like {@link ActionEnvironment.makeTest} that serves `payload` directly.
   *
   * **Details**
   *
   * {@link ActionEnvironmentShape.payload} answers the given value, replacing the `GITHUB_EVENT_PATH` read rather than
   * seeding a path and a file behind it; every other member reads `env` merged over the test defaults.
   *
   * **Example** (Serve a pull request payload)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   *
   * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
   *
   * const program = Effect.flatMap(
   *   ActionEnvironment.makeTestWithPayload({ env: {}, payload: { number: 42 } }),
   *   (env) => env.payload
   * )
   * Effect.runSync(program.pipe(Effect.provide(FileSystem.layerNoop({})))) // => { number: 42 }
   * ```
   *
   * @category constructors
   */
  static readonly makeTestWithPayload = (
    served: TestPayload
  ): Effect.Effect<ActionEnvironmentShape, never, FileSystem.FileSystem> =>
    Effect.map(make(seeded(served.env)), (shape) => {
      const { get, getOptional, github, isDebug, runner, withEnv } = shape
      const payload: ActionEnvironmentShape["payload"] = Effect.succeed(served.payload)
      return { get, getOptional, github, isDebug, payload, runner, withEnv }
    })

  /**
   * {@link ActionEnvironment.makeTest} behind a layer, with `FileSystem` stubbed out.
   *
   * **Gotchas**
   *
   * The stub is why a payload has to be served rather than read: `make` captures the filesystem at construction, so
   * seeding `GITHUB_EVENT_PATH` through `overrides` would send the read to a no-op filesystem and fail. Use
   * {@link ActionEnvironment.layerTestWithPayload} instead, or, for a suite that wants the real read path over a full
   * filesystem, compose {@link ActionEnvironment.makeTest} with a seeded in-memory volume; the recipe is on that member.
   *
   * **Example** (Seed a pull request environment)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
   *
   * const testLayer = ActionEnvironment.layerTest({ GITHUB_EVENT_NAME: "pull_request" })
   * const program = Effect.flatMap(ActionEnvironment, (env) => env.get("GITHUB_EVENT_NAME"))
   * Effect.runSync(program.pipe(Effect.provide(testLayer))) // => "pull_request"
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Readonly<Record<string, string>>): Layer.Layer<ActionEnvironment> =>
    Layer.effect(ActionEnvironment, ActionEnvironment.makeTest(overrides)).pipe(Layer.provide(FileSystem.layerNoop({})))

  /**
   * {@link ActionEnvironment.makeTestWithPayload} behind a layer, with `FileSystem` stubbed out.
   *
   * **Example** (Seed a pull request environment and payload)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
   *
   * const testLayer = ActionEnvironment.layerTestWithPayload({
   *   env: { GITHUB_EVENT_NAME: "pull_request" },
   *   payload: { pull_request: { number: 42 } }
   * })
   * const program = Effect.flatMap(ActionEnvironment, (env) => env.payload)
   * Effect.runSync(program.pipe(Effect.provide(testLayer))) // => { pull_request: { number: 42 } }
   * ```
   *
   * @category layers
   */
  static readonly layerTestWithPayload = (served: TestPayload): Layer.Layer<ActionEnvironment> =>
    Layer.effect(ActionEnvironment, ActionEnvironment.makeTestWithPayload(served)).pipe(
      Layer.provide(FileSystem.layerNoop({}))
    )
}
