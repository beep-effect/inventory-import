/**
 * What `orchestrator tell` asks GitHub: the jobs that ended red on every open pull request's head, with each pull
 * request's body, over one GraphQL query; one job's log; and the account's core quota, which costs no call. Every call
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
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { ghAgain } from "../Ci/Census.task.ts"
import type { CoreQuota } from "../Ci/CensusQuota.schema.ts"
import { coreQuotaOf } from "../Ci/CiGitHub.service.ts"
import { PrNumber } from "../Pr/Provenance.schema.ts"
import { pageLines } from "./SweepGitHub.service.ts"
import { FailedJob, TellPull } from "./Tell.schema.ts"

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
 * The open pull requests, twenty-five a page, each with its body and the red check runs of its head's suites: ten
 * suites a head, twenty runs a suite and fifty steps a run, under GitHub's limit on the nodes one query may ask for.
 */
const FAILED_QUERY = `query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, first: 25, after: $endCursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        body
        commits(last: 1) { nodes { commit { checkSuites(first: 10) { nodes {
          workflowRun { databaseId file { path } workflow { name } }
          checkRuns(first: 20, filterBy: { checkType: LATEST, conclusions: [FAILURE, TIMED_OUT, STARTUP_FAILURE] }) {
            nodes { databaseId name completedAt steps(first: 50) { nodes { name conclusion } } }
          }
        } } } } }
      }
    }
  }
}`

/** A step of a check run. */
class StepOnWire extends S.Opaque<StepOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The step's name" })),
    conclusion: S.String.pipe(S.annotateKey({ description: "How it ended; null while it has not" }), S.OptionFromNullOr)
  }).pipe($I.annotate("TellStepOnWire", { description: "A step of a check run, as the tell's query gives it" }))
) {}

/** A check run that ended red. */
class CheckRunOnWire extends S.Opaque<CheckRunOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    databaseId: S.Int.pipe(S.annotateKey({ description: "The check run's id, which is its job's id" })),
    name: S.String.pipe(S.annotateKey({ description: "The job's name" })),
    completedAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When it ended; null while it has not" }),
      S.OptionFromNullOr
    ),
    steps: S.Struct({ nodes: S.Array(StepOnWire).pipe(S.annotateKey({ description: "Its first fifty steps" })) }).pipe(
      S.annotateKey({ description: "Its steps" })
    )
  }).pipe($I.annotate("TellCheckRunOnWire", { description: "A red check run, as the tell's query gives it" }))
) {}

/** The workflow run behind a check suite. */
class WorkflowRunOnWire extends S.Opaque<WorkflowRunOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    databaseId: S.Int.pipe(S.annotateKey({ description: "The workflow run's id" })),
    file: S.Struct({ path: S.String.pipe(S.annotateKey({ description: "The workflow's file" })) }).pipe(
      S.annotateKey({ description: "The workflow file it ran; null when GitHub does not name it" }),
      S.OptionFromNullOr
    ),
    workflow: S.Struct({ name: S.String.pipe(S.annotateKey({ description: "The workflow's name" })) }).pipe(
      S.annotateKey({ description: "The workflow it is a run of" })
    )
  }).pipe($I.annotate("TellWorkflowRunOnWire", { description: "The workflow run behind a check suite" }))
) {}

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
  }).pipe($I.annotate("TellSuiteOnWire", { description: "A check suite of a head, as the tell's query gives it" }))
) {}

/** The head commit of a pull request, with its suites. */
class HeadOnWire extends S.Opaque<HeadOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.Struct({
      checkSuites: S.Struct({
        nodes: S.Array(SuiteOnWire).pipe(S.annotateKey({ description: "Its first ten suites" }))
      }).pipe(S.annotateKey({ description: "Its check suites" }))
    }).pipe(S.annotateKey({ description: "The head commit" }))
  }).pipe($I.annotate("TellHeadOnWire", { description: "A pull request's head commit, with its suites" }))
) {}

/** An open pull request, as the tell's query gives it. */
class PullOnWire extends S.Opaque<PullOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    body: S.String.pipe(S.annotateKey({ description: "Its body" })),
    commits: S.Struct({
      nodes: S.Array(HeadOnWire).pipe(S.annotateKey({ description: "Its head commit, alone" }))
    }).pipe(S.annotateKey({ description: "Its last commit" }))
  }).pipe($I.annotate("TellPullOnWire", { description: "An open pull request, as the tell's query gives it" }))
) {}

/** A page of the tell's GraphQL answer. */
class FailedAnswerOnWire extends S.Opaque<FailedAnswerOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Struct({
      repository: S.Struct({
        pullRequests: S.Struct({
          nodes: S.Array(PullOnWire).pipe(S.annotateKey({ description: "The pull requests on this page" }))
        }).pipe(S.annotateKey({ description: "The page of open pull requests" }))
      }).pipe(S.annotateKey({ description: "The repository asked about" }))
    }).pipe(S.annotateKey({ description: "What the query answered" }))
  }).pipe($I.annotate("TellFailedAnswerOnWire", { description: "A page of the tell's GraphQL answer" }))
) {}

/** Whether a step ended red, as GraphQL writes a conclusion. */
const stepIsRed = (step: StepOnWire): boolean =>
  O.exists(step.conclusion, (ended) => A.contains(["FAILURE", "TIMED_OUT", "STARTUP_FAILURE"], ended))

/** The ended red check runs of a suite of an Actions workflow, as failed jobs of the pull request. */
const suiteJobs = (ask: { readonly pull: PrNumber; readonly suite: SuiteOnWire }): ReadonlyArray<FailedJob> =>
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
                workflow: run.workflow.name,
                file: O.getOrElse(
                  O.map(run.file, (file) => file.path),
                  () => ""
                ),
                runId: run.databaseId,
                jobId: check.databaseId,
                job: check.name,
                step: O.map(A.findFirst(check.steps.nodes, stepIsRed), (step) => step.name),
                endedAt
              })
            )
        })
      )
  })

/** A pull request of the answer, with its failed jobs. */
const pullOf = (node: PullOnWire): TellPull =>
  TellPull.make({
    number: node.number,
    body: node.body,
    failed: A.flatMap(node.commits.nodes, (head) =>
      A.flatMap(head.commit.checkSuites.nodes, (suite) => suiteJobs({ pull: node.number, suite }))
    )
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
      const step = "Reading the red jobs of the open pull requests through GraphQL"
      const said = yield* gh({
        step,
        args: [
          "api",
          "graphql",
          "--paginate",
          "-F",
          "owner={owner}",
          "-F",
          "name={repo}",
          "-f",
          `query=${FAILED_QUERY}`,
          "--jq",
          "tojson"
        ],
        stdin: ""
      }).pipe(ghAgain)
      const pages = yield* Effect.forEach(
        pageLines(said),
        (line) =>
          S.decodeEffect(S.fromJsonString(FailedAnswerOnWire))(line).pipe(
            Effect.mapError(RepoError.fromGhCodecError(step))
          ),
        { concurrency: 1 }
      )
      return A.map(
        A.flatMap(pages, (page) => page.data.repository.pullRequests.nodes),
        pullOf
      )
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

    const coreQuota: TellGitHubShape["coreQuota"] = coreQuotaOf(gh)

    return TellGitHub.of({ failedJobs, jobLog, coreQuota })
  })
)
