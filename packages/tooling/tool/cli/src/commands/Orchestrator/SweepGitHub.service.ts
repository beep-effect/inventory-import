/**
 * What `orchestrator sweep` asks GitHub beyond `main`'s runs, which the merge gate's `MergeGitHub` reads: the open pull
 * requests over one REST list, their mergeability and review threads over one GraphQL query, the workflow runs on one
 * head, and one run's jobs. Every call the sweep makes goes through this one service, so a test stands in for it and no
 * test reaches GitHub.
 *
 * **Details**
 *
 * Must not break: the account's quota is shared by every agent on it, so a sweep asks for each thing once. The list
 * and the GraphQL query page through `--paginate`, one JSON page a line (`--jq tojson`); a head's runs are one page of
 * a hundred; a run's jobs are one page of a hundred, its latest attempt's. The repository is the checkout's, as `gh`
 * fills `{owner}` and `{repo}` in.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import type { WorkflowJob } from "../Ci/Census.schema.ts"
import { JobsPage } from "../Ci/Census.schema.ts"
import { ghAgain } from "../Ci/Census.task.ts"
import { PrNumber } from "../Pr/Provenance.schema.ts"
import type { SweepRun } from "./Sweep.schema.ts"
import { SweepMergeable, SweepPull, SweepRunsPage, SweepThreads } from "./Sweep.schema.ts"

/**
 * What `orchestrator sweep` asks GitHub.
 *
 * @category services
 */
export interface SweepGitHubShape {
  /** Every open pull request of the checkout's repository, with its head, body and labels: one REST list. */
  readonly openPulls: Effect.Effect<ReadonlyArray<SweepPull>, RepoError>
  /** Every open pull request's mergeability and unresolved review threads: one GraphQL query, paged. */
  readonly pullThreads: Effect.Effect<ReadonlyArray<SweepThreads>, RepoError>
  /** The workflow runs on one head commit, newest first, each at its latest attempt: one page of a hundred. */
  readonly headRuns: (head: string) => Effect.Effect<ReadonlyArray<SweepRun>, RepoError>
  /** One run's jobs at its latest attempt: one page of a hundred. */
  readonly runJobs: (runId: number) => Effect.Effect<ReadonlyArray<WorkflowJob>, RepoError>
}

/**
 * What `orchestrator sweep` asks GitHub.
 *
 * @category services
 */
export class SweepGitHub extends Context.Service<SweepGitHub, SweepGitHubShape>()($I.id("SweepGitHub")) {}

/** The open pull requests with their review threads, fifty a page; the first hundred threads of each. */
const THREADS_QUERY = `query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, first: 50, after: $endCursor) {
      pageInfo { hasNextPage endCursor }
      nodes { number mergeable reviewThreads(first: 100) { nodes { isResolved } } }
    }
  }
}`

/** A review thread, resolved or not. */
class SweepThreadOnWire extends S.Opaque<SweepThreadOnWire, { readonly brand: unique symbol }>()(
  S.Struct({ isResolved: S.Boolean.pipe(S.annotateKey({ description: "Whether the thread is resolved" })) }).pipe(
    $I.annotate("SweepThreadOnWire", { description: "A review thread as GitHub's GraphQL API gives it" })
  )
) {}

/** An open pull request's mergeability and threads, as the GraphQL answer holds it. */
class SweepPullNodeOnWire extends S.Opaque<SweepPullNodeOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    mergeable: SweepMergeable.pipe(S.annotateKey({ description: "Whether GitHub can merge it" })),
    reviewThreads: S.Struct({
      nodes: S.Array(SweepThreadOnWire).pipe(S.annotateKey({ description: "Its first hundred threads" }))
    }).pipe(S.annotateKey({ description: "Its review threads" }))
  }).pipe($I.annotate("SweepPullNodeOnWire", { description: "An open pull request as the sweep's query gives it" }))
) {}

/**
 * The lines `gh api --paginate --jq tojson` prints, one page of JSON each.
 *
 * @category getters
 */
export const pageLines = (said: string): ReadonlyArray<string> => pipe(said, Str.split("\n"), A.filter(Str.isNonEmpty))

/** A page of the REST list of open pull requests, as one line of JSON. */
const PullsPageFromJson = SweepPull.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

/** One pull request's threads: how many are not resolved. */
const threadsOf = (node: SweepPullNodeOnWire): SweepThreads =>
  SweepThreads.make({
    number: node.number,
    mergeable: node.mergeable,
    unresolved: A.length(A.filter(node.reviewThreads.nodes, (thread) => !thread.isResolved))
  })

/**
 * The shape of a GraphQL answer over the open pull requests, with each node read by `node`. A caller names it and
 * reads one line of JSON with it.
 *
 * @category constructors
 */
export const openPullsAnswer = <Node extends S.Top>(node: Node) =>
  S.Struct({
    data: S.Struct({
      repository: S.Struct({
        pullRequests: S.Struct({
          nodes: S.Array(node).pipe(S.annotateKey({ description: "The pull requests on this page" }))
        }).pipe(S.annotateKey({ description: "The page of open pull requests" }))
      }).pipe(S.annotateKey({ description: "The repository asked about" }))
    }).pipe(S.annotateKey({ description: "What the query answered" }))
  })

/** A page of the sweep's GraphQL answer, as one line of JSON. */
const SweepThreadsAnswerOnWire = openPullsAnswer(SweepPullNodeOnWire).pipe(
  S.fromJsonString,
  $I.annotate("SweepThreadsAnswerOnWire", { description: "A page of the sweep's GraphQL answer" }),
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

/**
 * Every open pull request's node of a GraphQL query, paged with `--paginate` (one JSON page a line), each page read
 * with the caller's own `page` schema. The sweep's threads and the tell's red jobs both read the open pull requests
 * this way.
 *
 * @category programs
 */
export const openPullNodes = Effect.fn("SweepGitHub.openPullNodes")(function* <Node>(ask: {
  readonly gh: ReturnType<typeof ghOf>
  readonly step: string
  readonly query: string
  readonly page: {
    readonly decodeEffect: (
      line: string
    ) => Effect.Effect<
      { readonly data: { readonly repository: { readonly pullRequests: { readonly nodes: ReadonlyArray<Node> } } } },
      S.SchemaError
    >
  }
}): Effect.fn.Return<ReadonlyArray<Node>, RepoError> {
  const said = yield* ask
    .gh({
      step: ask.step,
      args: [
        "api",
        "graphql",
        "--paginate",
        "-F",
        "owner={owner}",
        "-F",
        "name={repo}",
        "-f",
        `query=${ask.query}`,
        "--jq",
        "tojson"
      ],
      stdin: ""
    })
    .pipe(ghAgain)
  const pages = yield* Effect.forEach(
    pageLines(said),
    (line) => ask.page.decodeEffect(line).pipe(Effect.mapError(RepoError.fromGhCodecError(ask.step))),
    { concurrency: 1 }
  )
  return A.flatMap(pages, (found) => found.data.repository.pullRequests.nodes)
})

/**
 * The real GitHub: `gh` started from the repository's root, with the workstation's own sign-in, each call tried again
 * twice on a failure.
 *
 * @category layers
 */
export const SweepGitHubLive: Layer.Layer<SweepGitHub, never, Repo> = Layer.effect(
  SweepGitHub,
  Effect.gen(function* () {
    const repo = yield* Repo
    const gh = ghOf(repo)

    const openPulls: SweepGitHubShape["openPulls"] = Effect.gen(function* () {
      const step = "Listing the open pull requests"
      const said = yield* gh({
        step,
        args: ["api", "repos/{owner}/{repo}/pulls?state=open&per_page=100", "--paginate", "--jq", "tojson"],
        stdin: ""
      }).pipe(ghAgain)
      const pages = yield* Effect.forEach(
        pageLines(said),
        (line) => PullsPageFromJson.decodeEffect(line).pipe(Effect.mapError(RepoError.fromGhCodecError(step))),
        { concurrency: 1 }
      )
      return A.flatten(pages)
    }).pipe(Effect.withSpan("SweepGitHub.openPulls"))

    const pullThreads: SweepGitHubShape["pullThreads"] = Effect.gen(function* () {
      const nodes = yield* openPullNodes({
        gh,
        step: "Reading the open pull requests' review threads through GraphQL",
        query: THREADS_QUERY,
        page: SweepThreadsAnswerOnWire
      })
      return A.map(nodes, threadsOf)
    }).pipe(Effect.withSpan("SweepGitHub.pullThreads"))

    const headRuns: SweepGitHubShape["headRuns"] = Effect.fn("SweepGitHub.headRuns")(function* (
      head: string
    ): Effect.fn.Return<ReadonlyArray<SweepRun>, RepoError> {
      const step = `Listing the workflow runs on ${head}`
      const said = yield* gh({
        step,
        args: ["api", `repos/{owner}/{repo}/actions/runs?head_sha=${head}&per_page=100`],
        stdin: ""
      }).pipe(ghAgain)
      const page = yield* S.decodeEffect(S.fromJsonString(SweepRunsPage))(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
      return page.workflow_runs
    })

    const runJobs: SweepGitHubShape["runJobs"] = Effect.fn("SweepGitHub.runJobs")(function* (
      runId: number
    ): Effect.fn.Return<ReadonlyArray<WorkflowJob>, RepoError> {
      const step = `Reading the jobs of run ${runId}`
      const said = yield* gh({
        step,
        args: ["api", `repos/{owner}/{repo}/actions/runs/${runId}/jobs?per_page=100`],
        stdin: ""
      }).pipe(ghAgain)
      const page = yield* JobsPage.FromJson.decodeEffect(said).pipe(Effect.mapError(RepoError.fromGhCodecError(step)))
      return page.jobs
    })

    return SweepGitHub.of({ openPulls, pullThreads, headRuns, runJobs })
  })
)
