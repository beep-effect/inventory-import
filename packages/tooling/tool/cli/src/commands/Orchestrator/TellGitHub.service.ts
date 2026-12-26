/**
 * What `orchestrator tell` asks GitHub: the jobs that ended red on every open pull request's head, with each pull
 * request's body, over one GraphQL query; one job's log; one job's annotations; and the account's core quota, which costs no call. Every call
 * the tell makes goes through this one service, so a test stands in for it and no test reaches GitHub.
 *
 * **Details**
 *
 * Must not break: one query a pass finds every red job, whether its run has ended or not, since a job's check run
 * ends red when the job does. The query asks only for check runs that ended red at their latest attempt
 * (`checkType: LATEST`), and only those of a workflow run have a log; a check another app made is left out.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { ghAgain } from "../Ci/Census.task.ts"
import type { CoreQuota } from "../Ci/CensusQuota.schema.ts"
import { coreQuotaOf } from "../Ci/CiGitHub.service.ts"
import { PrNumber } from "../Pr/Provenance.schema.ts"
import { openPullNodes, openPullsAnswer } from "./SweepGitHub.service.ts"
import { FailedJob, JobAnnotation, TellPull } from "./Tell.schema.ts"

/**
 * What `orchestrator tell` asks GitHub.
 *
 * @category services
 */
export interface TellGitHubShape {
  /** Every open pull request with its body and the jobs that ended red on its head: one GraphQL query, paged. */
  readonly failedJobs: Effect.Effect<ReadonlyArray<TellPull>, RepoError>
  /**
   * One job's log, as plain text: one REST call. Its colour codes are let through (`gh` refuses a body that holds them
   * otherwise), and the rules take them off.
   */
  readonly jobLog: (jobId: number) => Effect.Effect<string, RepoError>
  /**
   * One job's annotations, from its check run, which has the job's id: one REST call. The log holds an annotation's
   * words but not its file.
   */
  readonly jobAnnotations: (jobId: number) => Effect.Effect<ReadonlyArray<JobAnnotation>, RepoError>
  /** The account's core quota, from `gh api rate_limit`, which costs no call of it. */
  readonly coreQuota: Effect.Effect<CoreQuota, RepoError>
}

/**
 * What `orchestrator tell` asks GitHub.
 *
 * @category services
 */
export class TellGitHub extends Context.Service<TellGitHub, TellGitHubShape>()($I.id("TellGitHub")) {}

/**
 * The open pull requests, twenty-five a page, each with its body and the red check runs of its head's GitHub Actions
 * suites (app 15368; other apps' suites, which have no workflow run, are not asked for): twenty suites a head and fifty
 * runs a suite. No steps are asked for: they cost GraphQL points on every pass, and the log names the failing step's
 * command. The checks still running are counted by GitHub over the head's whole roll-up, other apps' checks too, which
 * adds no points. A page costs 6 points, about 360 an hour a page at one pass a minute.
 */
const FAILED_QUERY = `query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, first: 25, after: $endCursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        body
        commits(last: 1) { nodes { commit { oid
          statusCheckRollup { contexts(first: 1) { checkRunCountsByState { state count } } }
          checkSuites(first: 20, filterBy: { appId: 15368 }) { nodes {
          workflowRun { databaseId file { path } workflow { name } }
          checkRuns(first: 50, filterBy: { checkType: LATEST, conclusions: [FAILURE, TIMED_OUT, STARTUP_FAILURE] }) {
            nodes { databaseId name completedAt }
          }
        } } } } }
      }
    }
  }
}`

/** A check run that ended red. */
class CheckRunOnWire extends S.Opaque<CheckRunOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    databaseId: S.Int.pipe(S.annotateKey({ description: "The check run's id, which is its job's id" })),
    name: S.String.pipe(S.annotateKey({ description: "The job's name" })),
    completedAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When it ended; null while it has not" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("CheckRunOnWire", { description: "A red check run, as the tell's query gives it" }))
) {}

/**
 * The workflow run behind a check suite
 *
 * @see {@link WorkflowRunOnWire.Encoded} for fields such as `file` and `workflow`
 * @category models
 */
export class WorkflowRunOnWire extends S.Opaque<WorkflowRunOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    databaseId: S.Int.pipe(S.annotateKey({ description: "The workflow run's id" })),
    file: S.Struct({ path: S.String.pipe(S.annotateKey({ description: "The workflow's file" })) }).pipe(
      S.annotateKey({ description: "The workflow file it ran; null when GitHub does not name it" }),
      S.OptionFromNullOr
    ),
    workflow: S.Struct({ name: S.String.pipe(S.annotateKey({ description: "The workflow's name" })) }).pipe(
      S.annotateKey({ description: "The workflow it is a run of" })
    )
  }).pipe($I.annotate("WorkflowRunOnWire", { description: "The workflow run behind a check suite" }))
) {}

export declare namespace WorkflowRunOnWire {
  /**
   * `WorkflowRunOnWire` on the wire.
   *
   * @see {@link WorkflowRunOnWire} for the schema that checks fields such as `file` and `workflow`
   * @category models
   */
  export interface Encoded {
    readonly databaseId: number
    readonly file: { readonly path: string } | null
    readonly workflow: { readonly name: string }
  }
}

/** A check suite of a head: its workflow run, when an Actions workflow made it, and its red check runs. */
class SuiteOnWire extends S.Opaque<SuiteOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    workflowRun: WorkflowRunOnWire.pipe(
      S.annotateKey({ description: "Its workflow run; null for a suite another app made" }),
      S.OptionFromNullOr
    ),
    checkRuns: S.Struct({
      nodes: S.Array(CheckRunOnWire).pipe(S.annotateKey({ description: "Its first twenty red check runs" }))
    }).pipe(S.annotateKey({ description: "Its check runs that ended red" }))
  }).pipe($I.annotate("SuiteOnWire", { description: "A check suite of a head, as the tell's query gives it" }))
) {}

/** How many of a head's check runs stand in one state. */
class StateCountOnWire extends S.Opaque<StateCountOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.String.pipe(S.annotateKey({ description: "GitHub's `CheckRunState`" })),
    count: S.Int.pipe(S.annotateKey({ description: "How many check runs stand in it" }))
  }).pipe($I.annotate("StateCountOnWire", { description: "How many of a head's check runs stand in one state" }))
) {}

/** The head commit of a pull request, with its suites. */
class HeadOnWire extends S.Opaque<HeadOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.Struct({
      oid: S.NonEmptyString.annotateKey({ description: "The commit whose suites contain these runs" }),
      statusCheckRollup: S.Struct({
        contexts: S.Struct({
          checkRunCountsByState: S.Array(StateCountOnWire).pipe(
            S.annotateKey({ description: "Its check runs counted by state" })
          )
        }).pipe(S.annotateKey({ description: "Its checks" }))
      }).pipe(S.annotateKey({ description: "The roll-up of its checks; null when it has none" }), S.OptionFromNullOr),
      checkSuites: S.Struct({
        nodes: S.Array(SuiteOnWire).pipe(S.annotateKey({ description: "Its first ten suites" }))
      }).pipe(S.annotateKey({ description: "Its check suites" }))
    }).pipe(S.annotateKey({ description: "The head commit" }))
  }).pipe($I.annotate("HeadOnWire", { description: "A pull request's head commit, with its suites" }))
) {}

/** An open pull request, as the tell's query gives it. */
class PullOnWire extends S.Opaque<PullOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    body: S.String.pipe(S.annotateKey({ description: "Its body" })),
    commits: S.Struct({
      nodes: S.Array(HeadOnWire).pipe(S.annotateKey({ description: "Its head commit, alone" }))
    }).pipe(S.annotateKey({ description: "Its last commit" }))
  }).pipe($I.annotate("PullOnWire", { description: "An open pull request, as the tell's query gives it" }))
) {}

/** A page of the tell's GraphQL answer, as one line of JSON. */
const FailedAnswerOnWire = openPullsAnswer(PullOnWire).pipe(
  S.fromJsonString,
  $I.annotate("FailedAnswerOnWire", { description: "A page of the tell's GraphQL answer" }),
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

/** The ended red check runs of a suite of an Actions workflow, as failed jobs of the pull request. */
const suiteJobs = (ask: {
  readonly pull: PrNumber
  readonly head: string
  readonly suite: SuiteOnWire
}): ReadonlyArray<FailedJob> =>
  O.match(ask.suite.workflowRun, {
    onNone: () => A.empty<FailedJob>(),
    onSome: (run) =>
      A.flatMap(ask.suite.checkRuns.nodes, (check) =>
        O.match(check.completedAt, {
          onNone: () => A.empty<FailedJob>(),
          onSome: (endedAt) =>
            A.of(
              FailedJob.make({
                pull: ask.pull,
                head: ask.head,
                workflow: run.workflow.name,
                file: run.file.pipe(
                  O.map((file) => file.path),
                  O.getOrElse(() => "")
                ),
                runId: run.databaseId,
                jobId: check.databaseId,
                job: check.name,
                endedAt
              })
            )
        })
      )
  })

/** The states of a check run that has not ended. */
const unended = HashSet.make("IN_PROGRESS", "PENDING", "QUEUED", "WAITING")

/** How many of a head's check runs have not ended. */
const runningOn = (head: HeadOnWire): number =>
  O.match(head.commit.statusCheckRollup, {
    onNone: () => 0,
    onSome: (rollup) =>
      Num.sumAll(
        A.map(
          A.filter(rollup.contexts.checkRunCountsByState, (row) => HashSet.has(unended, row.state)),
          (row) => row.count
        )
      )
  })

/** A pull request of the answer, with its failed jobs and how many checks still run. */
const pullOf = (node: PullOnWire): TellPull =>
  TellPull.make({
    number: node.number,
    body: node.body,
    failed: A.flatMap(node.commits.nodes, (head) =>
      A.flatMap(head.commit.checkSuites.nodes, (suite) =>
        suiteJobs({ pull: node.number, head: head.commit.oid, suite })
      )
    ),
    running: Num.sumAll(A.map(node.commits.nodes, runningOn))
  })

/**
 * The real GitHub: `gh` started from the repository's root, with the workstation's own sign-in, each call tried again
 * twice on a failure.
 *
 * @category layers
 */
export const TellGitHubLive: Layer.Layer<TellGitHub, never, Repo> = Layer.effect(
  TellGitHub,
  Effect.gen(function* () {
    const repo = yield* Repo
    const gh = ghOf(repo)

    const failedJobs: TellGitHubShape["failedJobs"] = Effect.gen(function* () {
      const nodes = yield* openPullNodes({
        gh,
        step: "Reading the red jobs of the open pull requests through GraphQL",
        query: FAILED_QUERY,
        page: FailedAnswerOnWire
      })
      return A.map(nodes, pullOf)
    }).pipe(Effect.withSpan("TellGitHub.failedJobs"))

    const jobLog: TellGitHubShape["jobLog"] = Effect.fn("TellGitHub.jobLog")(function* (
      jobId: number
    ): Effect.fn.Return<string, RepoError> {
      return yield* gh({
        step: `Reading the log of job ${jobId}`,
        args: ["api", "--allow-escape-sequences", `repos/{owner}/{repo}/actions/jobs/${jobId}/logs`],
        stdin: ""
      }).pipe(ghAgain)
    })

    const jobAnnotations: TellGitHubShape["jobAnnotations"] = Effect.fn("TellGitHub.jobAnnotations")(function* (
      jobId: number
    ): Effect.fn.Return<ReadonlyArray<JobAnnotation>, RepoError> {
      const step = `Reading the annotations of job ${jobId}`
      const text = yield* gh({
        step,
        args: ["api", `repos/{owner}/{repo}/check-runs/${jobId}/annotations?per_page=50`],
        stdin: ""
      }).pipe(ghAgain)
      return yield* JobAnnotation.ListFromJson.decodeEffect(text).pipe(
        Effect.mapError((cause) => RepoError.make({ path: step, message: cause.message }))
      )
    })

    const coreQuota: TellGitHubShape["coreQuota"] = coreQuotaOf(gh)

    return TellGitHub.of({ failedJobs, jobLog, jobAnnotations, coreQuota })
  })
)
