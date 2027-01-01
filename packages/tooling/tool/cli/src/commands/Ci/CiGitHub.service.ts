/**
 * What the `ci` steps ask GitHub, through `gh`: the last passing push of CI on a branch, a pull request's comments and
 * the writing of one, the open issues with a label and the opening of one, and, for the census, the checkout's
 * repository, the completed runs of `ci.yml` made in a window, a run's jobs (an attempt's through the census's cache), a
 * job's annotations and the account's core quota. Every call a `ci` step makes to GitHub goes
 * through this one service, so a test stands in for it and no test writes to GitHub.
 *
 * **Details**
 *
 * A body goes to `gh api --input -` as a JSON document on standard input, never as `-F`, which reads `true` or a
 * number as something else. The repository is always named (`repos/<owner>/<name>`), as the steps named
 * `$GITHUB_REPOSITORY`, never left to `gh` to guess from a remote.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { jsonCollection } from "@beep/schema/Wire"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { JobAnnotation } from "../Orchestrator/Tell.schema.ts"
import { spanQuery } from "./Census.rules.ts"
import type { WorkflowJob } from "./Census.schema.ts"
import { CensusSpan, CensusWorkflow, JobsPage, RunsPage, SpanListing } from "./Census.schema.ts"
import type { AttemptRef } from "./CensusCache.service.ts"
import { CensusCache, CensusCacheLive } from "./CensusCache.service.ts"
import { CoreQuota } from "./CensusQuota.schema.ts"
import { IssueAuthor, IssueComment, OpenIssue } from "./Ci.schema.ts"
import { PullRequestLabels } from "./Hold.schema.ts"

const repository = S.String.pipe(S.annotateKey({ description: "The repository, <owner>/<name>" }))
const body = S.String.pipe(S.annotateKey({ description: "The Markdown sent to GitHub" }))

/**
 * An issue or pull request of a repository
 *
 * **Details**
 *
 * An issue or a pull request of a repository.
 *
 * @see {@link IssueRef.Encoded} for the `repository` and `number` fields
 * @category models
 */
export class IssueRef extends S.Opaque<IssueRef, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    number: S.Int.pipe(S.annotateKey({ description: "The issue's or pull request's number" }))
  }).pipe($I.annotate("IssueRef", { description: "An issue or pull request of a repository" }))
) {}

export declare namespace IssueRef {
  /**
   * `IssueRef` on the wire.
   *
   * @see {@link IssueRef} for the schema that checks the `repository` and `number` fields
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly number: number
  }
}

/**
 * A comment's new body
 *
 * @see {@link CommentEdit.Encoded} for fields such as `repository` and `id`
 * @category models
 */
export class CommentEdit extends S.Opaque<CommentEdit, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    id: S.Int.pipe(S.annotateKey({ description: "The comment's id" })),
    body
  }).pipe($I.annotate("CommentEdit", { description: "A comment's new body" }))
) {}

export declare namespace CommentEdit {
  /**
   * `CommentEdit` on the wire.
   *
   * @see {@link CommentEdit} for the schema that checks fields such as `repository` and `id`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly id: number
    readonly body: string
  }
}

/**
 * A comment to add
 *
 * **Details**
 *
 * A comment to add to an issue or a pull request.
 *
 * @see {@link NewComment.Encoded} for fields such as `repository` and `number`
 * @category models
 */
export class NewComment extends S.Opaque<NewComment, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    number: S.Int.pipe(S.annotateKey({ description: "The issue's or pull request's number" })),
    body
  }).pipe($I.annotate("NewComment", { description: "A comment to add" }))
) {}

export declare namespace NewComment {
  /**
   * `NewComment` on the wire.
   *
   * @see {@link NewComment} for the schema that checks fields such as `repository` and `number`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly number: number
    readonly body: string
  }
}

/**
 * Open issues with a label
 *
 * **Details**
 *
 * The open issues of a repository with one label.
 *
 * @see {@link LabelQuery.Encoded} for the `repository` and `label` fields
 * @category models
 */
export class LabelQuery extends S.Opaque<LabelQuery, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    label: S.String.pipe(S.annotateKey({ description: "The label the issues carry" }))
  }).pipe($I.annotate("LabelQuery", { description: "Open issues with a label" }))
) {}

export declare namespace LabelQuery {
  /**
   * `LabelQuery` on the wire.
   *
   * @see {@link LabelQuery} for the schema that checks the `repository` and `label` fields
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly label: string
  }
}

/**
 * An issue to open
 *
 * @see {@link NewIssue.Encoded} for fields such as `repository` and `title`
 * @category models
 */
export class NewIssue extends S.Opaque<NewIssue, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    title: S.String.pipe(S.annotateKey({ description: "The issue's title" })),
    body,
    label: S.String.pipe(S.annotateKey({ description: "The one label it carries" }))
  }).pipe($I.annotate("NewIssue", { description: "An issue to open" }))
) {}

export declare namespace NewIssue {
  /**
   * `NewIssue` on the wire.
   *
   * @see {@link NewIssue} for the schema that checks fields such as `repository` and `title`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly title: string
    readonly body: string
    readonly label: string
  }
}

/**
 * The completed runs of a workflow made in a window
 *
 * **Details**
 *
 * The workflow is `ci.yml` unless another is named.
 *
 * @see {@link RunsQuery.Encoded} for the `repository`, `workflow` and `span` fields
 * @see {@link CensusSpan} for the time range covered by the query
 * @category models
 */
export class RunsQuery extends S.Opaque<RunsQuery, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    workflow: CensusWorkflow.pipe(
      S.annotateKey({ description: "The workflow whose runs are read" }),
      S.withConstructorDefault(Effect.succeed(CensusWorkflow.Enum["ci.yml"]))
    ),
    span: CensusSpan
  }).pipe($I.annotate("RunsQuery", { description: "The completed runs of a workflow made in a window" }))
) {}

export declare namespace RunsQuery {
  /**
   * `RunsQuery` on the wire.
   *
   * @see {@link RunsQuery} for the schema that checks the `repository`, `workflow` and `span` fields
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly workflow: CensusWorkflow.Encoded
    readonly span: CensusSpan.Encoded
  }
}

/**
 * A run of a repository
 *
 * @see {@link RunRef.Encoded} for the `repository` and `id` fields
 * @category models
 */
export class RunRef extends S.Opaque<RunRef, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    id: S.Int.pipe(S.annotateKey({ description: "The run's id" }))
  }).pipe($I.annotate("RunRef", { description: "A run of a repository" }))
) {}

export declare namespace RunRef {
  /**
   * `RunRef` on the wire.
   *
   * @see {@link RunRef} for the schema that checks the `repository` and `id` fields
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly id: number
  }
}

/**
 * Labels to add to an issue or pull request
 *
 * @see {@link LabelChange.Encoded} for fields such as `repository` and `number`
 * @category models
 */
export class LabelChange extends S.Opaque<LabelChange, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    number: S.Int.pipe(S.annotateKey({ description: "The issue's or pull request's number" })),
    labels: S.Array(S.String).pipe(S.annotateKey({ description: "The label names to add" }))
  }).pipe($I.annotate("LabelChange", { description: "Labels to add to an issue or pull request" }))
) {}

export declare namespace LabelChange {
  /**
   * `LabelChange` on the wire.
   *
   * @see {@link LabelChange} for the schema that checks fields such as `repository` and `number`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly number: number
    readonly labels: ReadonlyArray<string>
  }
}

/**
 * A label to remove from an issue or pull request
 *
 * @see {@link LabelRemoval.Encoded} for fields such as `repository` and `number`
 * @category models
 */
export class LabelRemoval extends S.Opaque<LabelRemoval, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    number: S.Int.pipe(S.annotateKey({ description: "The issue's or pull request's number" })),
    label: S.String.pipe(S.annotateKey({ description: "The label name to remove" }))
  }).pipe($I.annotate("LabelRemoval", { description: "A label to remove from an issue or pull request" }))
) {}

export declare namespace LabelRemoval {
  /**
   * `LabelRemoval` on the wire.
   *
   * @see {@link LabelRemoval} for the schema that checks fields such as `repository` and `number`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly number: number
    readonly label: string
  }
}

interface PassingPushQuery {
  readonly branch: string
  readonly limit: number
}

/**
 * What the `ci` steps ask GitHub.
 *
 * @category services
 */
export interface CiGitHubShape {
  /** Recent successful push commits for `ci.yml` on `branch`, newest push first. */
  readonly passingPushHeads: (query: PassingPushQuery) => Effect.Effect<ReadonlyArray<string>, RepoError>
  /**
   * The commit of the last green nightly run of everything (`ci.yml` on `schedule`, or on `workflow_dispatch` when the
   * night was asked for again) on `branch`, when there is one.
   */
  readonly greenNightHead: (branch: string) => Effect.Effect<O.Option<string>, RepoError>
  /** The current labels on a pull request. A missing pull request fails the lookup. */
  readonly pullRequestLabels: (pull: IssueRef) => Effect.Effect<PullRequestLabels, RepoError>
  /** Adds labels to an issue or pull request, creating any missing label. */
  readonly addLabels: (change: LabelChange) => Effect.Effect<void, RepoError>
  /** Removes one label from an issue or pull request. */
  readonly removeLabel: (removal: LabelRemoval) => Effect.Effect<void, RepoError>
  /** Every comment on an issue or a pull request, oldest first, every page. */
  readonly comments: (issue: IssueRef) => Effect.Effect<ReadonlyArray<IssueComment>, RepoError>
  /** Writes a comment's new body. */
  readonly editComment: (edit: CommentEdit) => Effect.Effect<void, RepoError>
  /** Adds a comment to an issue or a pull request. */
  readonly addComment: (comment: NewComment) => Effect.Effect<void, RepoError>
  /** Every page of open issues and pull requests with a label, in the order GitHub returns them. */
  readonly openWithLabel: (query: LabelQuery) => Effect.Effect<ReadonlyArray<OpenIssue>, RepoError>
  /** Closes an issue after recording its passing run. */
  readonly closeIssue: (issue: IssueRef) => Effect.Effect<void, RepoError>
  /** Opens an issue with one label. */
  readonly openIssue: (issue: NewIssue) => Effect.Effect<void, RepoError>
  /** The checkout's repository, `<owner>/<name>`, as `gh repo view` names it. */
  readonly repository: Effect.Effect<string, RepoError>
  /** The completed runs of a workflow made in a window, every page, with the count GitHub gives for the query. */
  readonly runsIn: (query: RunsQuery) => Effect.Effect<SpanListing, RepoError>
  /**
   * The commits the pushes to `main` in a window were checked at: those of every push run of a workflow, one still
   * running or being run again too.
   */
  readonly pushedCommits: (query: RunsQuery) => Effect.Effect<ReadonlyArray<string>, RepoError>
  /** A run's jobs, every page of a hundred, for its latest attempt, always read fresh. */
  readonly jobsOf: (run: RunRef) => Effect.Effect<ReadonlyArray<WorkflowJob>, RepoError>
  /** How many completed runs of a workflow GitHub says were made in a window: one call, a page of one run. */
  readonly runsCount: (query: RunsQuery) => Effect.Effect<number, RepoError>
  /**
   * The jobs of an attempt of a completed run, every page of a hundred, through the census's cache: the kept ones
   * when there are, else read and kept.
   */
  readonly attemptJobs: (attempt: AttemptRef) => Effect.Effect<ReadonlyArray<WorkflowJob>, RepoError>
  /** The first hundred annotations of a job's check run, whose id is the job's: one call. */
  readonly jobAnnotations: (job: {
    readonly repository: string
    readonly jobId: number
  }) => Effect.Effect<ReadonlyArray<JobAnnotation>, RepoError>
  /** The account's core quota, from `gh api rate_limit`, which costs no call of it. */
  readonly coreQuota: Effect.Effect<CoreQuota, RepoError>
}

/**
 * What the `ci` steps ask GitHub.
 *
 * @category services
 */
export class CiGitHub extends Context.Service<CiGitHub, CiGitHubShape>()($I.id("CiGitHub")) {}

/** One run as `gh run list --json headSha` gives it. */
class RunOnWire extends S.Opaque<RunOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    databaseId: S.Int.pipe(S.annotateKey({ description: "The run's id, which grows with each run made" })),
    headSha: S.String.pipe(S.annotateKey({ description: "The commit the run checked" }))
  }).pipe($I.annotate("RunOnWire", { description: "A workflow run as gh lists it" }))
) {
  static readonly Collection = jsonCollection(RunOnWire)
}

/** One issue as GitHub's list gives it: a pull request carries `pull_request`. */
class IssueOnWire extends S.Opaque<IssueOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int.pipe(S.annotateKey({ description: "The issue's number" })),
    body: S.OptionFromOptionalNullOr(body),
    user: IssueAuthor.pipe(S.annotateKey({ description: "The issue author" }), S.OptionFromOptionalNullOr),
    pull_request: S.Unknown.pipe(
      S.annotateKey({ description: "Present only on a pull request" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("IssueOnWire", { description: "An issue as GitHub lists it" }))
) {}

/** An open item read from GitHub's list: a pull request is one that carries `pull_request`. */
const OpenIssueFromWire = IssueOnWire.pipe(
  S.decodeTo(
    S.toType(OpenIssue),
    SchemaTransformation.transform({
      decode: (item: IssueOnWire) =>
        OpenIssue.make({
          number: item.number,
          body: item.body,
          user: item.user,
          pullRequest: O.isSome(item.pull_request)
        }),
      encode: (open: OpenIssue) =>
        IssueOnWire.make({
          number: open.number,
          body: open.body,
          user: open.user,
          pull_request: open.pullRequest ? O.some({}) : O.none()
        })
    })
  ),
  withStatics((schema) => ({
    Collection: jsonCollection(schema)
  }))
)

/** What `gh repo view --json nameWithOwner` prints. */
class RepositoryName extends S.Opaque<RepositoryName, { readonly brand: unique symbol }>()(
  S.Struct({ nameWithOwner: repository }).pipe(
    $I.annotate("RepositoryName", { description: "The repository gh repo view names" })
  )
) {
  static readonly FromJson = S.fromJsonString(RepositoryName).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

/** The core quota as `gh api rate_limit` gives it: `reset` in seconds since the epoch. */
class CoreOnWire extends S.Opaque<CoreOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    limit: S.Int.pipe(S.annotateKey({ description: "The calls the account may make in the hour" })),
    remaining: S.Int.pipe(S.annotateKey({ description: "The calls left until the reset" })),
    reset: S.Int.pipe(S.annotateKey({ description: "When the count starts again, in seconds since the epoch" }))
  }).pipe($I.annotate("CoreOnWire", { description: "The core quota as gh api rate_limit gives it" }))
) {}

/** The part of `gh api rate_limit`'s document the census reads. */
class RateLimitOnWire extends S.Opaque<RateLimitOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    resources: S.Struct({ core: CoreOnWire }).pipe(S.annotateKey({ description: "The quota of each API" }))
  }).pipe($I.annotate("RateLimitOnWire", { description: "The document gh api rate_limit prints" }))
) {
  static readonly FromJson = S.fromJsonString(RateLimitOnWire).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

/**
 * The account's core quota, read with `gh api rate_limit`, which costs no call of it.
 *
 * **Details**
 *
 * Shared by every reader that guards its calls on the quota: the census, and the orchestrator's tell.
 *
 * @category programs
 */
export const coreQuotaOf = Effect.fn("CiGitHub.coreQuotaOf")(function* (
  gh: ReturnType<typeof ghOf>
): Effect.fn.Return<CoreQuota, RepoError> {
  const step = "Reading the account's core quota"
  const said = yield* gh({ step, args: ["api", "rate_limit"], stdin: "" })
  const limits = yield* RateLimitOnWire.FromJson.decodeEffect(said).pipe(
    Effect.mapError(RepoError.fromGhCodecError(step))
  )
  const core = limits.resources.core
  return CoreQuota.make({
    limit: core.limit,
    remaining: core.remaining,
    resetsAt: DateTime.makeUnsafe(core.reset * 1000)
  })
})

/**
 * The first hundred annotations of a job's check run, read through the `gh` given: one call, never tried again here.
 *
 * @category programs
 */
export const jobAnnotationsOf = Effect.fn("CiGitHub.jobAnnotationsOf")(function* (input: {
  readonly gh: ReturnType<typeof ghOf>
  readonly repository: string
  readonly jobId: number
}): Effect.fn.Return<ReadonlyArray<JobAnnotation>, RepoError> {
  const step = `Reading the annotations of job ${input.jobId}`
  const said = yield* input.gh({
    step,
    args: ["api", `repos/${input.repository}/check-runs/${input.jobId}/annotations?per_page=100`],
    stdin: ""
  })
  return yield* JobAnnotation.ListFromJson.decodeEffect(said).pipe(Effect.mapError(RepoError.fromGhCodecError(step)))
})

/**
 * The lines `gh api --paginate --jq tojson` prints, one page of JSON each. Pages are read so, not with `--slurp`,
 * since an older `gh` (2.46 on one of the machines) does not have it.
 */
const pageLines = (said: string): ReadonlyArray<string> => pipe(said, Str.split("\n"), A.filter(Str.isNonEmpty))

/** `gh api`'s arguments for a page of the completed runs of `ci.yml` made in a window. */
const completedRunsArgs = (asked: { readonly query: RunsQuery; readonly perPage: number }): ReadonlyArray<string> => [
  "api",
  "-X",
  "GET",
  `repos/${asked.query.repository}/actions/workflows/${asked.query.workflow}/runs`,
  "-f",
  `created=${spanQuery(asked.query.span)}`,
  "-f",
  "status=completed",
  "-f",
  `per_page=${asked.perPage}`
]

/** The document that sets a comment's body. */
class CommentDocument extends S.Opaque<CommentDocument, { readonly brand: unique symbol }>()(
  S.Struct({ body }).pipe($I.annotate("CommentDocument", { description: "The JSON a comment is written with" }))
) {
  static readonly FromJson = S.fromJsonString(CommentDocument).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

/** The document that opens an issue. */
class IssueDocument extends S.Opaque<IssueDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    title: S.String.pipe(S.annotateKey({ description: "The issue's title" })),
    body,
    labels: S.Array(S.String).pipe(S.annotateKey({ description: "The labels it carries" }))
  }).pipe($I.annotate("IssueDocument", { description: "The JSON an issue is opened with" }))
) {
  static readonly FromJson = S.fromJsonString(IssueDocument).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

/** The document that adds labels to an issue or pull request. */
class LabelsDocument extends S.Opaque<LabelsDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    labels: S.Array(S.String).pipe(S.annotateKey({ description: "The label names to add" }))
  }).pipe($I.annotate("LabelsDocument", { description: "The JSON labels are added with" }))
) {
  static readonly FromJson = S.fromJsonString(LabelsDocument).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

/**
 * A page of jobs as one line of JSON, each job with whether a step of it began in place of a list to read. A job without
 * a list of steps is left without an answer.
 */
const jobsPageQuery =
  ".jobs |= map(if .steps == null then . else .began_step = any(.steps[]; .started_at != null) end) | tojson"

/** The real GitHub over a cache of attempts' jobs given to it. */
const CiGitHubOverCache: Layer.Layer<CiGitHub, never, Repo | CensusCache> = Layer.effect(
  CiGitHub,
  Effect.gen(function* () {
    const repo = yield* Repo
    const cache = yield* CensusCache

    const gh = ghOf(repo)

    /** A run's or an attempt's jobs, every page of a hundred, read one page a line. */
    const jobPages = Effect.fn("CiGitHub.jobPages")(function* (read: {
      readonly step: string
      readonly path: string
    }): Effect.fn.Return<ReadonlyArray<WorkflowJob>, RepoError> {
      const said = yield* gh({
        step: read.step,
        args: ["api", "-X", "GET", read.path, "-f", "per_page=100", "--paginate", "--jq", jobsPageQuery],
        stdin: ""
      })
      const pages = yield* Effect.forEach(
        pageLines(said),
        (line) => JobsPage.FromJson.decodeEffect(line).pipe(Effect.mapError(RepoError.fromGhCodecError(read.step))),
        { concurrency: 1 }
      )
      return A.flatMap(pages, (page) => page.jobs)
    })

    /** Sends a JSON document to a path of GitHub's API. */
    const send = Effect.fn("CiGitHub.send")(function* (call: {
      readonly step: string
      // literal-case: GitHub REST API's HTTP methods
      readonly method: "PATCH" | "POST"
      readonly path: string
      readonly document: string
    }): Effect.fn.Return<void, RepoError> {
      yield* gh({
        step: call.step,
        args: ["api", "-X", call.method, call.path, "--input", "-", "--silent"],
        stdin: call.document
      })
    })

    /** The successful runs of `ci.yml` one event made on a branch, newest first. */
    const passingRuns = Effect.fn("CiGitHub.passingRuns")(function* (query: {
      readonly branch: string
      readonly event: string
      readonly limit: number
    }): Effect.fn.Return<ReadonlyArray<RunOnWire>, RepoError> {
      const step = `Listing the passing ${query.event} runs of ${query.branch}`
      const said = yield* gh({
        step,
        args: [
          "run",
          "list",
          "--workflow",
          "ci.yml",
          "--branch",
          query.branch,
          "--event",
          query.event,
          "--status",
          "success",
          "--limit",
          `${query.limit}`,
          "--json",
          "databaseId,headSha"
        ],
        stdin: ""
      })
      return yield* RunOnWire.Collection.FromJson.decodeEffect(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
    })

    const passingPushHeads: CiGitHubShape["passingPushHeads"] = Effect.fn("CiGitHub.passingPushHeads")(function* (
      query: PassingPushQuery
    ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
      const runs = yield* passingRuns({ branch: query.branch, event: "push", limit: query.limit })
      return A.map(runs, (run) => run.headSha)
    })

    // A run's id grows with each run made, so the larger is the later night.
    const greenNightHead: CiGitHubShape["greenNightHead"] = Effect.fn("CiGitHub.greenNightHead")(function* (
      branch: string
    ): Effect.fn.Return<O.Option<string>, RepoError> {
      const scheduled = yield* passingRuns({ branch, event: "schedule", limit: 1 })
      const asked = yield* passingRuns({ branch, event: "workflow_dispatch", limit: 1 })
      const latest = A.last(
        A.sort(
          A.appendAll(scheduled, asked),
          Order.mapInput(Order.Number, (run: RunOnWire) => run.databaseId)
        )
      )
      return O.map(latest, (run) => run.headSha)
    })

    const pullRequestLabels: CiGitHubShape["pullRequestLabels"] = Effect.fn("CiGitHub.pullRequestLabels")(function* (
      pull: IssueRef
    ): Effect.fn.Return<PullRequestLabels, RepoError> {
      const step = `Reading the current labels of pull request #${pull.number}`
      const said = yield* gh({ step, args: ["api", `repos/${pull.repository}/pulls/${pull.number}`], stdin: "" })
      return yield* PullRequestLabels.FromJson.decodeEffect(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
    })

    const addLabels: CiGitHubShape["addLabels"] = Effect.fn("CiGitHub.addLabels")(function* (
      change: LabelChange
    ): Effect.fn.Return<void, RepoError> {
      if (A.isReadonlyArrayEmpty(change.labels)) return
      const step = `Adding labels to #${change.number}`
      const document = yield* LabelsDocument.FromJson.encodeEffect(LabelsDocument.make({ labels: change.labels })).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
      yield* send({
        step,
        method: "POST",
        path: `repos/${change.repository}/issues/${change.number}/labels`,
        document
      })
    })

    const removeLabel: CiGitHubShape["removeLabel"] = Effect.fn("CiGitHub.removeLabel")(function* (
      removal: LabelRemoval
    ): Effect.fn.Return<void, RepoError> {
      const step = `Removing label "${removal.label}" from #${removal.number}`
      yield* gh({
        step,
        args: [
          "api",
          "-X",
          "DELETE",
          `repos/${removal.repository}/issues/${removal.number}/labels/${encodeURIComponent(removal.label)}`,
          "--silent"
        ],
        stdin: ""
      })
    })

    const comments: CiGitHubShape["comments"] = Effect.fn("CiGitHub.comments")(function* (
      issue: IssueRef
    ): Effect.fn.Return<ReadonlyArray<IssueComment>, RepoError> {
      const step = `Reading the comments of #${issue.number}`
      const said = yield* gh({
        step,
        args: ["api", `repos/${issue.repository}/issues/${issue.number}/comments`, "--paginate", "--slurp"],
        stdin: ""
      })
      const pages = yield* IssueComment.PagesFromJson.decodeEffect(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
      return A.flatten(pages)
    })

    const commentText = (step: string) => (text: string) =>
      CommentDocument.FromJson.encodeEffect(CommentDocument.make({ body: text })).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )

    const editComment: CiGitHubShape["editComment"] = Effect.fn("CiGitHub.editComment")(function* (
      edit: CommentEdit
    ): Effect.fn.Return<void, RepoError> {
      const step = `Writing comment ${edit.id}`
      const document = yield* commentText(step)(edit.body)
      yield* send({ step, method: "PATCH", path: `repos/${edit.repository}/issues/comments/${edit.id}`, document })
    })

    const addComment: CiGitHubShape["addComment"] = Effect.fn("CiGitHub.addComment")(function* (
      comment: NewComment
    ): Effect.fn.Return<void, RepoError> {
      const step = `Commenting on #${comment.number}`
      const document = yield* commentText(step)(comment.body)
      yield* send({
        step,
        method: "POST",
        path: `repos/${comment.repository}/issues/${comment.number}/comments`,
        document
      })
    })

    const openWithLabel: CiGitHubShape["openWithLabel"] = Effect.fn("CiGitHub.openWithLabel")(function* (
      query: LabelQuery
    ): Effect.fn.Return<ReadonlyArray<OpenIssue>, RepoError> {
      const step = `Listing the open issues labelled ${query.label}`
      const said = yield* gh({
        step,
        args: [
          "api",
          "-X",
          "GET",
          `repos/${query.repository}/issues`,
          "-f",
          `labels=${query.label}`,
          "-f",
          "state=open",
          "-f",
          "per_page=100",
          "--paginate",
          "--jq",
          "tojson"
        ],
        stdin: ""
      })
      const pages = yield* Effect.forEach(
        pageLines(said),
        (line) =>
          OpenIssueFromWire.Collection.FromJson.decodeEffect(line).pipe(
            Effect.mapError(RepoError.fromGhCodecError(step))
          ),
        { concurrency: 1 }
      )
      return A.flatten(pages)
    })

    const closeIssue: CiGitHubShape["closeIssue"] = Effect.fn("CiGitHub.closeIssue")(function* (
      issue: IssueRef
    ): Effect.fn.Return<void, RepoError> {
      yield* send({
        step: `Closing #${issue.number}`,
        method: "PATCH",
        path: `repos/${issue.repository}/issues/${issue.number}`,
        document: '{"state":"closed"}'
      })
    })

    const openIssue: CiGitHubShape["openIssue"] = Effect.fn("CiGitHub.openIssue")(function* (
      issue: NewIssue
    ): Effect.fn.Return<void, RepoError> {
      const step = `Opening the issue "${issue.title}"`
      const document = yield* IssueDocument.FromJson.encodeEffect(
        IssueDocument.make({ title: issue.title, body: issue.body, labels: A.of(issue.label) })
      ).pipe(Effect.mapError(RepoError.fromGhCodecError(step)))
      yield* send({ step, method: "POST", path: `repos/${issue.repository}/issues`, document })
    })

    const repository: CiGitHubShape["repository"] = Effect.gen(function* () {
      const step = "Naming the checkout's repository"
      const said = yield* gh({ step, args: ["repo", "view", "--json", "nameWithOwner"], stdin: "" })
      const named = yield* RepositoryName.FromJson.decodeEffect(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
      return named.nameWithOwner
    }).pipe(Effect.withSpan("CiGitHub.repository"))

    const runsIn: CiGitHubShape["runsIn"] = Effect.fn("CiGitHub.runsIn")(function* (
      query: RunsQuery
    ): Effect.fn.Return<SpanListing, RepoError> {
      const step = `Listing the completed runs of ${query.workflow} made ${spanQuery(query.span)}`
      const said = yield* gh({
        step,
        args: A.appendAll(completedRunsArgs({ query, perPage: 100 }), ["--paginate", "--jq", "tojson"]),
        stdin: ""
      })
      const pages = yield* Effect.forEach(
        pageLines(said),
        (line) => RunsPage.FromJson.decodeEffect(line).pipe(Effect.mapError(RepoError.fromGhCodecError(step))),
        { concurrency: 1 }
      )
      return SpanListing.make({
        span: query.span,
        total: A.reduce(pages, 0, (most, page) => Math.max(most, page.total_count)),
        runs: A.flatMap(pages, (page) => page.workflow_runs)
      })
    })

    const runsCount: CiGitHubShape["runsCount"] = Effect.fn("CiGitHub.runsCount")(function* (
      query: RunsQuery
    ): Effect.fn.Return<number, RepoError> {
      const step = `Counting the completed runs of ${query.workflow} made ${spanQuery(query.span)}`
      const said = yield* gh({
        step,
        args: A.appendAll(completedRunsArgs({ query, perPage: 1 }), ["--jq", "tojson"]),
        stdin: ""
      })
      const page = yield* RunsPage.FromJson.decodeEffect(said).pipe(Effect.mapError(RepoError.fromGhCodecError(step)))
      return page.total_count
    })

    const pushedCommits: CiGitHubShape["pushedCommits"] = Effect.fn("CiGitHub.pushedCommits")(function* (
      query: RunsQuery
    ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
      const said = yield* gh({
        step: `Listing the pushes to main ${query.workflow} checked, made ${spanQuery(query.span)}`,
        args: [
          ...["api", "-X", "GET", `repos/${query.repository}/actions/workflows/${query.workflow}/runs`],
          ...["-f", `created=${spanQuery(query.span)}`, "-f", "event=push", "-f", "branch=main", "-f", "per_page=100"],
          ...["--paginate", "--jq", ".workflow_runs[].head_sha"]
        ],
        stdin: ""
      })
      return pageLines(said)
    })

    const jobsOf: CiGitHubShape["jobsOf"] = Effect.fn("CiGitHub.jobsOf")(function* (
      run: RunRef
    ): Effect.fn.Return<ReadonlyArray<WorkflowJob>, RepoError> {
      return yield* jobPages({
        step: `Reading the jobs of run ${run.id}`,
        path: `repos/${run.repository}/actions/runs/${run.id}/jobs`
      })
    })

    const attemptJobs: CiGitHubShape["attemptJobs"] = Effect.fn("CiGitHub.attemptJobs")(function* (
      attempt: AttemptRef
    ): Effect.fn.Return<ReadonlyArray<WorkflowJob>, RepoError> {
      const fresh = jobPages({
        step: `Reading the jobs of run ${attempt.id}, attempt ${attempt.attempt}`,
        path: `repos/${attempt.repository}/actions/runs/${attempt.id}/attempts/${attempt.attempt}/jobs`
      })
      return yield* cache.through({ attempt, fresh })
    })

    const jobAnnotations: CiGitHubShape["jobAnnotations"] = ({ repository, jobId }) =>
      jobAnnotationsOf({ gh, repository, jobId })

    const coreQuota: CiGitHubShape["coreQuota"] = coreQuotaOf(gh)

    return CiGitHub.of({
      passingPushHeads,
      greenNightHead,
      pullRequestLabels,
      addLabels,
      removeLabel,
      comments,
      editComment,
      addComment,
      openWithLabel,
      openIssue,
      closeIssue,
      repository,
      runsIn,
      pushedCommits,
      runsCount,
      jobsOf,
      attemptJobs,
      jobAnnotations,
      coreQuota
    })
  })
)

/**
 * The real GitHub: `gh` started from the repository's root, with the token the step's `GH_TOKEN` gives it, and the
 * census's cache on disk beside it.
 *
 * @category layers
 */
export const CiGitHubLive: Layer.Layer<CiGitHub | CensusCache, never, Repo | FileSystem.FileSystem | Path.Path> =
  CiGitHubOverCache.pipe(Layer.provideMerge(CensusCacheLive))
