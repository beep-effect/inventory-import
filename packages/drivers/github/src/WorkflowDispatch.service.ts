/**
 * Workflow dispatch and run polling through GitHub's Actions REST API.
 *
 * **Details**
 *
 * Lists a repository's workflows, dispatches one, finds the run the dispatch created and polls it until it completes
 * or a timeout passes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { PageOptions } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { numericId } from "./internal/ids.ts"
import { UnstubbedTarget, unstubbedFor, withOverrides } from "./internal/testDouble.ts"

// literal-case: GitHub's workflow run status value for a finished run
const WorkflowRunCompletedStatus = LiteralKit(["completed"]).pipe(
  $I.annotate("WorkflowRunCompletedStatus", { description: "The status GitHub gives a workflow run that finished." })
)

/**
 * Where a workflow run has got to.
 *
 * **Example** (Inspect a completed workflow run)
 *
 * ```ts
 * import { WorkflowRunStatus } from "@beep/github/WorkflowDispatch"
 *
 * const run = WorkflowRunStatus.make({
 *   id: 42,
 *   status: "completed",
 *   conclusion: "success",
 *   url: "https://github.com/acme/project/actions/runs/42"
 * })
 * run.conclusion // => "success"
 * ```
 *
 * @see {@link WorkflowRunStatus.Encoded} for the `id`, `status`, `conclusion` and `url` fields
 * @category models
 */
export class WorkflowRunStatus extends S.Class<WorkflowRunStatus, { readonly brand: unique symbol }>(
  $I.id("WorkflowRunStatus")
)(
  {
    /** The run's numeric id. */
    id: S.Int.pipe(S.annotateKey({ description: "The run's numeric id." })),
    /** `queued`, `in_progress`, `completed`, … */
    status: S.String.pipe(S.annotateKey({ description: "`queued`, `in_progress`, `completed`, …" })),
    /** Set once `status` is `completed`. */
    conclusion: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Set once `status` is `completed`." })),
    /** The run's web URL. */
    url: S.String.pipe(S.annotateKey({ description: "The run's web URL." }))
  },
  { description: "Where a workflow run has got to." }
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Has the run finished, whatever the outcome?
   *
   * **Example** (Recognize a finished run with a failing conclusion)
   *
   * ```ts
   * import { WorkflowRunStatus } from "@beep/github/WorkflowDispatch"
   *
   * const run = WorkflowRunStatus.make({
   *   id: 42,
   *   status: "completed",
   *   conclusion: "failure",
   *   url: "https://github.com/acme/project/actions/runs/42"
   * })
   * run.isDone // => true
   * ```
   *
   * @category predicates
   */
  get isDone(): boolean {
    return WorkflowRunCompletedStatus.is.completed(this.status)
  }
}

export declare namespace WorkflowRunStatus {
  /**
   * {@link WorkflowRunStatus} as it is encoded.
   *
   * @see {@link WorkflowRunStatus} for the schema that checks the `id`, `status`, `conclusion` and `url` fields
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly status: string
    readonly conclusion?: string
    readonly url: string
  }
}

/**
 * One workflow defined in the repository.
 *
 * **Details**
 *
 * `state` is GitHub's own value (`active`, `disabled_manually`, `disabled_inactivity`, and so on). It is reported
 * rather than interpreted: whether a disabled workflow counts for a given GitHub feature is that feature's rule, not
 * this package's. Callers that care filter on it themselves.
 *
 * **Example** (Describe a workflow definition)
 *
 * ```ts
 * import { WorkflowInfo } from "@beep/github/WorkflowDispatch"
 *
 * const workflow = WorkflowInfo.make({ id: 1, name: "CI", path: ".github/workflows/ci.yml", state: "active" })
 * workflow.state // => "active"
 * ```
 *
 * @see {@link WorkflowInfo.Encoded} for the `id`, `name`, `path` and `state` fields
 * @category models
 */
export class WorkflowInfo extends S.Opaque<WorkflowInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The workflow's numeric id, usable as `workflow_id` on other routes. */
    id: S.Finite.pipe(
      S.annotateKey({ description: "The workflow's numeric id, usable as workflow_id on other routes." })
    ),
    /** The workflow's display name. */
    name: S.String.pipe(S.annotateKey({ description: "The workflow's display name." })),
    /** The workflow file's path, relative to the repository root. */
    path: S.String.pipe(S.annotateKey({ description: "Repository-relative workflow path." })),
    /** GitHub's state string; see the Details above before branching on it. */
    state: S.String.pipe(S.annotateKey({ description: "GitHub's uninterpreted workflow state string." }))
  }).pipe($I.annotate("WorkflowInfo", { description: "One workflow defined in the repository." }))
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace WorkflowInfo {
  /**
   * {@link WorkflowInfo} as it is encoded.
   *
   * @see {@link WorkflowInfo} for the schema that checks the `id`, `name`, `path` and `state` fields
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly name: string
    readonly path: string
    readonly state: string
  }
}

/**
 * How often to poll for a dispatched run, and how long to keep polling.
 *
 * **Details**
 *
 * A service option record rather than wire data: both fields are `Duration` values, whose encoded side equals their
 * decoded side, so callers pass them as they are. `interval` defaults to ten seconds and `timeout` to five minutes.
 *
 * **Example** (Poll every fifteen seconds for twenty minutes)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 *
 * import { PollOptions } from "@beep/github/WorkflowDispatch"
 *
 * const poll = PollOptions.make({ interval: Duration.seconds(15), timeout: Duration.minutes(20) })
 * Duration.isDuration(poll.interval) // => true
 * ```
 *
 * @see {@link PollOptions.Encoded} for the `interval` and `timeout` fields
 * @category models
 */
export class PollOptions extends S.Opaque<PollOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** How often to check. Defaults to ten seconds. */
    interval: S.optionalKey(S.Duration).pipe(
      S.annotateKey({ description: "How often to check; defaults to ten seconds." })
    ),
    /** How long to keep checking. Defaults to five minutes. */
    timeout: S.optionalKey(S.Duration).pipe(
      S.annotateKey({ description: "How long to keep checking; defaults to five minutes." })
    )
  }).pipe(
    $I.annotate("PollOptions", {
      description: "How often to poll for a dispatched run, and how long to keep polling."
    })
  )
) {}

export declare namespace PollOptions {
  /**
   * The plain {@link PollOptions} object accepted by {@link WorkflowDispatch}.
   *
   * @see {@link PollOptions} for the schema that checks the `interval` and `timeout` fields
   * @category models
   */
  export interface Encoded {
    readonly interval?: Duration.Duration
    readonly timeout?: Duration.Duration
  }
}

/**
 * What a workflow dispatch sends besides the ref: the workflow's inputs, when it takes any.
 *
 * **Example** (Dispatch with an input)
 *
 * ```ts
 * import { WorkflowDispatchOptions } from "@beep/github/WorkflowDispatch"
 *
 * WorkflowDispatchOptions.make({ inputs: { dryRun: "true" } }).inputs // => { dryRun: "true" }
 * ```
 *
 * @see {@link WorkflowDispatchOptions.Encoded} for the `inputs` field
 * @category models
 */
export class WorkflowDispatchOptions extends S.Opaque<WorkflowDispatchOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    inputs: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({ description: "The workflow_dispatch inputs; omitted when the workflow takes none." })
    )
  }).pipe(
    $I.annotate("WorkflowDispatchOptions", {
      description: "What a workflow dispatch sends besides the ref: the workflow's inputs, when it takes any."
    })
  )
) {}

export declare namespace WorkflowDispatchOptions {
  /**
   * {@link WorkflowDispatchOptions} as it is encoded: the plain object `dispatch` accepts.
   *
   * @see {@link WorkflowDispatchOptions} for the schema that checks the `inputs` field
   * @category models
   */
  export interface Encoded {
    readonly inputs?: { readonly [x: string]: string }
  }
}

/**
 * What `dispatchAndWait` is given besides the workflow and the ref: the inputs, and how to poll.
 *
 * **Example** (Dispatch and poll every fifteen seconds)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 *
 * import { WorkflowDispatchAndWaitOptions } from "@beep/github/WorkflowDispatch"
 *
 * const options = WorkflowDispatchAndWaitOptions.make({ poll: { interval: Duration.seconds(15) } })
 * Duration.isDuration(options.poll?.interval) // => true
 * ```
 *
 * @see {@link WorkflowDispatchAndWaitOptions.Encoded} for the `inputs` and `poll` fields
 * @see {@link PollOptions} for the polling interval and timeout
 * @category models
 */
export class WorkflowDispatchAndWaitOptions extends S.Opaque<
  WorkflowDispatchAndWaitOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    inputs: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({ description: "The workflow_dispatch inputs; omitted when the workflow takes none." })
    ),
    poll: S.optionalKey(PollOptions).pipe(
      S.annotateKey({ description: "How often to poll and for how long; ten seconds and five minutes by default." })
    )
  }).pipe(
    $I.annotate("WorkflowDispatchAndWaitOptions", {
      description: "What `dispatchAndWait` is given besides the workflow and the ref: the inputs, and how to poll."
    })
  )
) {}

export declare namespace WorkflowDispatchAndWaitOptions {
  /**
   * {@link WorkflowDispatchAndWaitOptions} as it is encoded: the plain object `dispatchAndWait` accepts.
   *
   * @see {@link WorkflowDispatchAndWaitOptions} for the schema that checks the `inputs` and `poll` fields
   * @category models
   */
  export interface Encoded {
    readonly inputs?: { readonly [x: string]: string }
    readonly poll?: PollOptions.Encoded
  }
}

const DEFAULT_INTERVAL = Duration.seconds(10)
const DEFAULT_TIMEOUT = Duration.minutes(5)
const DISPATCH_AND_WAIT = "WorkflowDispatch.dispatchAndWait"

/**
 * Dispatch workflows, wait for the run they start, and list the repository's workflows.
 *
 * @category services
 */
export interface WorkflowDispatchShape {
  /**
   * Fire a `workflow_dispatch` event. GitHub answers 204 with no run id.
   *
   * **Details**
   *
   * Data-first `dispatch(workflow, ref, options)`; data-last `dispatch(ref, options)(workflow)`. `options.inputs` is
   * sent only when it is given.
   */
  readonly dispatch: {
    /**
     * Data-last: the ref and the options first, then the workflow.
     *
     * **Example** (Dispatch a workflow, workflow given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { WorkflowDispatchShape } from "@beep/github/WorkflowDispatch"
     * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
     *
     * const program = Effect.gen(function* () {
     *   const workflows: WorkflowDispatchShape = yield* WorkflowDispatch
     *   return yield* workflows.dispatch("main", {})("ci.yml")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (ref: string, options: WorkflowDispatchOptions.Encoded): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the workflow, the ref and the options in one call.
     *
     * **Example** (Dispatch a workflow with an input)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { WorkflowDispatchShape } from "@beep/github/WorkflowDispatch"
     * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
     *
     * const program = Effect.gen(function* () {
     *   const workflows: WorkflowDispatchShape = yield* WorkflowDispatch
     *   return yield* workflows.dispatch("ci.yml", "main", { inputs: { dryRun: "true" } })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, ref: string, options: WorkflowDispatchOptions.Encoded): Effect.Effect<void, GitHubError, Repo>
  }

  /**
   * Dispatch, find the run it created, and wait for it to finish.
   *
   * **Details**
   *
   * Data-first `dispatchAndWait(workflow, ref, options)`; data-last `dispatchAndWait(ref, options)(workflow)`.
   *
   * "Not finished yet" is never an error. If the run is not found finished within `poll.timeout`, it fails with a
   * `Rejected` `GitHubError` (status 408), including time spent inside requests. A non-positive polling interval fails
   * with a `Rejected` `GitHubError` (status 422) before dispatching. Discovery filters by workflow, event, branch and
   * creation time, then retains one run id. Concurrent dispatches of the same workflow on the same ref can still be
   * confused because GitHub's dispatch response supplies no run id. The creation-time filter starts at a timestamp
   * read before dispatching, so a run created in the same second is still found.
   */
  readonly dispatchAndWait: {
    /**
     * Data-last: the ref and the options first, then the workflow.
     *
     * **Example** (Dispatch and wait, workflow given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { WorkflowDispatchShape } from "@beep/github/WorkflowDispatch"
     * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
     *
     * const program = Effect.gen(function* () {
     *   const workflows: WorkflowDispatchShape = yield* WorkflowDispatch
     *   const run = yield* workflows.dispatchAndWait("main", {})("release.yml")
     *   return run.conclusion
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ref: string,
      options: WorkflowDispatchAndWaitOptions.Encoded
    ): (self: string) => Effect.Effect<WorkflowRunStatus, GitHubError, Repo>
    /**
     * Data-first: the workflow, the ref and the options in one call.
     *
     * **Example** (Dispatch a release workflow and await its conclusion)
     *
     * ```ts
     * import * as Duration from "effect/Duration"
     * import * as Effect from "effect/Effect"
     *
     * import type { WorkflowDispatchShape } from "@beep/github/WorkflowDispatch"
     * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
     *
     * const program = Effect.gen(function* () {
     *   const workflows: WorkflowDispatchShape = yield* WorkflowDispatch
     *   const run = yield* workflows.dispatchAndWait("release.yml", "main", {
     *     inputs: { dryRun: "false" },
     *     poll: { interval: Duration.seconds(15), timeout: Duration.minutes(20) }
     *   })
     *   return run.conclusion
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ref: string,
      options: WorkflowDispatchAndWaitOptions.Encoded
    ): Effect.Effect<WorkflowRunStatus, GitHubError, Repo>
  }

  /**
   * Every workflow defined in the repository.
   *
   * **Details**
   *
   * The question this answers is "does this repository have workflows at all", which nothing else in the package
   * could ask: repository languages come from linguist and can never report `actions`, while GitHub validates that
   * language against workflow files. An empty array is the honest answer for a repository with no workflows, not an
   * error.
   *
   * **Example** (Count the repository's workflows)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { WorkflowDispatchShape } from "@beep/github/WorkflowDispatch"
   * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
   *
   * const program = Effect.gen(function* () {
   *   const workflows: WorkflowDispatchShape = yield* WorkflowDispatch
   *   const all = yield* workflows.list
   *   return all.length
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly list: Effect.Effect<ReadonlyArray<WorkflowInfo>, GitHubError, Repo>

  /**
   * Read one workflow run's status.
   *
   * **Example** (Read a run's status)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { WorkflowDispatchShape } from "@beep/github/WorkflowDispatch"
   * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
   *
   * const program = Effect.gen(function* () {
   *   const workflows: WorkflowDispatchShape = yield* WorkflowDispatch
   *   const run = yield* workflows.runStatus(42)
   *   return run.isDone
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly runStatus: (runId: number) => Effect.Effect<WorkflowRunStatus, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "WorkflowDispatch" }))

const unstubbedMembers: WorkflowDispatchShape = {
  dispatch: dual(3, (_self: string, _ref: string, _options: WorkflowDispatchOptions.Encoded) =>
    Effect.die(unstubbed("dispatch"))
  ),
  dispatchAndWait: dual(3, (_self: string, _ref: string, _options: WorkflowDispatchAndWaitOptions.Encoded) =>
    Effect.die(unstubbed("dispatchAndWait"))
  ),
  list: Effect.die(unstubbed("list")),
  runStatus: () => Effect.die(unstubbed("runStatus"))
}

/**
 * Dispatch workflows, wait for the run they start, and list the repository's workflows.
 *
 * **Details**
 *
 * Provide it with {@link WorkflowDispatch.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in
 * `R`. `list` is an `Effect` value, not a function.
 *
 * **Example** (Dispatch a release workflow and await its conclusion)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import * as Effect from "effect/Effect"
 *
 * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
 *
 * const release = Effect.gen(function* () {
 *   const workflows = yield* WorkflowDispatch
 *   const run = yield* workflows.dispatchAndWait("release.yml", "main", {
 *     inputs: { dryRun: "false" },
 *     poll: { interval: Duration.seconds(15), timeout: Duration.minutes(20) }
 *   })
 *   return run.conclusion
 * })
 * Effect.isEffect(release) // => true
 * ```
 *
 * @category services
 */
export class WorkflowDispatch extends Context.Service<WorkflowDispatch, WorkflowDispatchShape>()(
  $I.id("WorkflowDispatch")
) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Construct the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
   *
   * Layer.isLayer(WorkflowDispatch.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<WorkflowDispatch, never, GitHubClient> = Layer.effect(
    this,
    GitHubClient.pipe(Effect.map((client) => make(client)))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Gotchas**
   *
   * An unstubbed `list` dies when it is run, not when the double is built, so a test that provides the double but
   * never reads `list` is unaffected.
   *
   * **Example** (Stub the workflow list)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Repo, RepoRef } from "@beep/github/Repo"
   * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
   *
   * const workflows = WorkflowDispatch.makeTest({ list: Effect.succeed([]) })
   * const repo = RepoRef.make({ owner: "acme", repo: "app" })
   * workflows.list.pipe(Effect.provideService(Repo, repo), Effect.runSync).length // => 0
   * ```
   *
   * @category constructors
   */
  static readonly makeTest: (overrides?: Partial<WorkflowDispatchShape>) => WorkflowDispatchShape = (overrides) =>
    withOverrides(unstubbedMembers, overrides)

  /**
   * {@link WorkflowDispatch.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a workflow list through a test layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { Repo, RepoRef } from "@beep/github/Repo"
   * import { WorkflowDispatch } from "@beep/github/WorkflowDispatch"
   *
   * const count = Effect.flatMap(WorkflowDispatch, (workflows) => workflows.list).pipe(
   *   Effect.map((all) => all.length)
   * )
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(WorkflowDispatch.layerTest({ list: Effect.succeed([]) }))
   *   return yield* count.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped, Effect.provideService(Repo, RepoRef.make({ owner: "acme", repo: "app" })))
   * Effect.runSync(task) // => 0
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<WorkflowDispatchShape>): Layer.Layer<WorkflowDispatch> =>
    Layer.sync(WorkflowDispatch, () => {
      const shape = WorkflowDispatch.makeTest(overrides)
      const dispatch: WorkflowDispatchShape["dispatch"] = shape.dispatch
      const dispatchAndWait: WorkflowDispatchShape["dispatchAndWait"] = shape.dispatchAndWait
      const list: WorkflowDispatchShape["list"] = shape.list
      const runStatus: WorkflowDispatchShape["runStatus"] = shape.runStatus
      return WorkflowDispatch.of({ dispatch, dispatchAndWait, list, runStatus })
    })
}

/** A workflow run as GitHub's run routes answer it, reduced to the fields a status reads. */
interface RawRun {
  readonly id: number | bigint
  readonly status?: string | null
  readonly conclusion?: string | null
  readonly html_url: string
}

/** What a poll looks for: the dispatched workflow and ref, when it was dispatched, and the run already chosen. */
interface RunSearch {
  readonly workflow: string
  readonly ref: string
  readonly dispatchedAt: string
  readonly interval: Duration.Duration
  readonly selected: O.Option<number>
}

const statusOf: {
  (operation: string, raw: RawRun): Effect.Effect<WorkflowRunStatus, GitHubError>
  (raw: RawRun): (operation: string) => Effect.Effect<WorkflowRunStatus, GitHubError>
} = dual(2, (operation: string, raw: RawRun): Effect.Effect<WorkflowRunStatus, GitHubError> =>
  WorkflowRunStatus.decodeEffect({
    id: numericId(raw.id),
    status: P.isNullish(raw.status) ? "unknown" : raw.status,
    ...O.getSomesStruct({ conclusion: O.fromNullishOr(raw.conclusion) }),
    url: raw.html_url
  }).pipe(
    Effect.mapError((cause) =>
      GitHubError.decode(operation, { reason: "GitHub returned an unexpected workflow run", cause })
    )
  )
)

const intervalOf = (poll: PollOptions.Encoded | undefined): Duration.Duration =>
  P.isUndefined(poll?.interval) ? DEFAULT_INTERVAL : poll.interval

const timeoutOf = (poll: PollOptions.Encoded | undefined): Duration.Duration =>
  P.isUndefined(poll?.timeout) ? DEFAULT_TIMEOUT : poll.timeout

const make = (client: GitHubClientShape): WorkflowDispatchShape => {
  const dispatch: WorkflowDispatchShape["dispatch"] = dual(
    3,
    Effect.fn("WorkflowDispatch.dispatch")(function* (
      workflow: string,
      ref: string,
      options: WorkflowDispatchOptions.Encoded
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      yield* client.request("POST /repos/{owner}/{repo}/actions/workflows/{workflow_id}/dispatches", {
        owner,
        repo,
        workflow_id: workflow,
        ref,
        ...O.getSomesStruct({ inputs: O.fromUndefinedOr(options.inputs) })
      })
    })
  )

  const runStatus: WorkflowDispatchShape["runStatus"] = Effect.fn("WorkflowDispatch.runStatus")(function* (
    runId: number
  ): Effect.fn.Return<WorkflowRunStatus, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const raw = yield* client.request("GET /repos/{owner}/{repo}/actions/runs/{run_id}", { owner, repo, run_id: runId })
    return yield* statusOf("WorkflowDispatch.runStatus", raw)
  })

  const list: WorkflowDispatchShape["list"] = Effect.gen(function* () {
    const { owner, repo } = yield* Repo
    const workflows = yield* client.paginate(
      "GET /repos/{owner}/{repo}/actions/workflows",
      { owner, repo },
      PageOptions.all
    )
    return yield* Effect.forEach(
      workflows,
      (workflow) =>
        WorkflowInfo.decodeEffect({
          id: workflow.id,
          name: workflow.name,
          path: workflow.path,
          state: workflow.state
        }).pipe(
          Effect.mapError((cause) =>
            GitHubError.decode("WorkflowDispatch.list", { reason: "GitHub returned an unexpected workflow", cause })
          )
        ),
      { concurrency: 1 }
    )
  }).pipe(Effect.withSpan("WorkflowDispatch.list"))

  const discover = Effect.fnUntraced(function* (
    search: RunSearch
  ): Effect.fn.Return<O.Option<WorkflowRunStatus>, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const runs = yield* client.paginate(
      "GET /repos/{owner}/{repo}/actions/workflows/{workflow_id}/runs",
      {
        owner,
        repo,
        workflow_id: search.workflow,
        // literal-case: GitHub's event name for a manual dispatch
        event: "workflow_dispatch",
        created: `>=${search.dispatchedAt}`,
        branch: search.ref
      },
      PageOptions.make({ perPage: 10, maxPages: 1 })
    )
    return yield* A.head(runs).pipe(
      O.match({
        onNone: () => Effect.succeedNone,
        onSome: (run) => Effect.asSome(statusOf(DISPATCH_AND_WAIT, run))
      })
    )
  })

  const pollOnce = (search: RunSearch): Effect.Effect<O.Option<WorkflowRunStatus>, GitHubError, Repo> =>
    search.selected.pipe(
      O.match({
        onNone: () => discover(search),
        onSome: (runId) => Effect.asSome(runStatus(runId))
      })
    )

  const awaitRun = (search: RunSearch): Effect.Effect<WorkflowRunStatus, GitHubError, Repo> =>
    pollOnce(search).pipe(
      Effect.flatMap((found) =>
        O.filter(found, (run) => run.isDone).pipe(
          O.match({
            onNone: () =>
              Effect.sleep(search.interval).pipe(
                Effect.andThen(() => awaitRun({ ...search, selected: O.map(found, (run) => run.id) }))
              ),
            onSome: (run) => Effect.succeed(run)
          })
        )
      )
    )

  const dispatchAndWait: WorkflowDispatchShape["dispatchAndWait"] = dual(
    3,
    Effect.fn("WorkflowDispatch.dispatchAndWait")(function* (
      workflow: string,
      ref: string,
      options: WorkflowDispatchAndWaitOptions.Encoded
    ): Effect.fn.Return<WorkflowRunStatus, GitHubError, Repo> {
      const interval = intervalOf(options.poll)
      const timeout = timeoutOf(options.poll)
      if (!Duration.isPositive(interval)) {
        return yield* GitHubError.rejected(DISPATCH_AND_WAIT, 422, "polling interval must be positive")
      }
      const expired = GitHubError.rejected(
        DISPATCH_AND_WAIT,
        408,
        `workflow ${workflow} did not finish within ${Duration.format(timeout)}`
      )
      const run = Effect.fnUntraced(function* (): Effect.fn.Return<WorkflowRunStatus, GitHubError, Repo> {
        const now = yield* DateTime.now
        const dispatchedAt = DateTime.formatIso(now)
        yield* dispatch(workflow, ref, options)
        return yield* awaitRun({ workflow, ref, dispatchedAt, interval, selected: O.none() })
      })
      return yield* run().pipe(Effect.timeoutOrElse({ duration: timeout, orElse: () => Effect.fail(expired) }))
    })
  )

  return { dispatch, dispatchAndWait, list, runStatus }
}
