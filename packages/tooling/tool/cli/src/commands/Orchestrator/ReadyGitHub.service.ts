/**
 * What `orchestrator ready` asks GitHub beyond `main`'s runs, which the merge gate's `MergeGitHub` reads: every open
 * pull request with all that decides whether it is ready, over one paged GraphQL query, and one pull request read again
 * the same way just before it is submitted. Every call goes through this one service, so a test stands in for it and
 * no test reaches GitHub.
 *
 * **Details**
 *
 * Must not break: a part GitHub gave short is said in the pull request's `unread`, never passed over. A page of a
 * connection says how many nodes there are in all, so one that holds fewer is known to be short. The changed files are
 * read over REST only where GraphQL does not give them whole: more than a hundred, or a renamed file, whose old name
 * GraphQL does not say.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { Conclusion } from "../Ci/Census.schema.ts"
import { ghAgain } from "../Ci/Census.task.ts"
import { PrNumber } from "../Pr/Provenance.schema.ts"
import { ReadyCheck, ReadyPull, ReadyQueueState, ReadySuite } from "./Ready.schema.ts"
import { runStateOf } from "./Sweep.rules.ts"
import type { SweepRunState } from "./Sweep.schema.ts"
import { SweepMergeable } from "./Sweep.schema.ts"
import { openPullNodes, openPullsAnswer, pageLines } from "./SweepGitHub.service.ts"
import { WorkflowRunOnWire } from "./TellGitHub.service.ts"

/**
 * What `orchestrator ready` asks GitHub.
 *
 * @category services
 */
export interface ReadyGitHubShape {
  /** Every open pull request with what decides whether it is ready: one GraphQL query, ten a page. */
  readonly openPulls: Effect.Effect<ReadonlyArray<ReadyPull>, RepoError>
  /** One pull request as it is now, read as the list reads it. */
  readonly pull: (number: PrNumber) => Effect.Effect<ReadyPull, RepoError>
}

/**
 * What `orchestrator ready` asks GitHub.
 *
 * @category services
 */
export class ReadyGitHub extends Context.Service<ReadyGitHub, ReadyGitHubShape>()($I.id("ReadyGitHub")) {}

/** What both queries ask of a pull request. */
const PULL_FIELDS = `
  number title body closed isDraft isCrossRepository baseRefName headRefOid mergeable changedFiles
  labels(first: 20) { totalCount nodes { name } }
  mergeQueueEntry { position state }
  timelineItems(last: 1, itemTypes: [ADDED_TO_MERGE_QUEUE_EVENT, REMOVED_FROM_MERGE_QUEUE_EVENT, PULL_REQUEST_COMMIT]) {
    nodes { _tag: __typename ... on RemovedFromMergeQueueEvent { createdAt reason } }
  }
  reviewThreads(first: 100) { totalCount nodes { isResolved } }
  files(first: 100) { totalCount nodes { path changeType } }
  commits(last: 1) { nodes { commit {
    oid
    status { contexts { context state } }
    checkSuites(first: 40) { totalCount nodes {
      status conclusion
      workflowRun { databaseId file { path } workflow { name } }
      checkRuns(first: 100, filterBy: { checkType: LATEST }) { totalCount nodes { name status conclusion } }
    } }
  } } }`

/** The open pull requests, ten a page: a larger page comes near the time GitHub gives one query. A page costs 5
 * points of the account's GraphQL quota. */
const LIST_QUERY = `query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, first: 10, after: $endCursor) {
      pageInfo { hasNextPage endCursor }
      nodes { ${PULL_FIELDS} }
    }
  }
}`

const PULL_QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) { pullRequest(number: $number) { ${PULL_FIELDS} } }
}`

/** A word GraphQL writes in capitals and REST in small letters, read as REST writes it. */
const SmallLetters = S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toLowerCase()))

const statusKey = SmallLetters.pipe(S.annotateKey({ description: "Where it is: queued, in_progress, completed" }))
const conclusionKey = SmallLetters.pipe(
  S.decodeTo(Conclusion, SchemaTransformation.passthrough({ strict: false })),
  S.annotateKey({ description: "How it ended; null while it has not" }),
  S.OptionFromNullOr
)

/** One page of a GraphQL connection, with the count of all its nodes. */
const connection = <Node extends S.Top>(node: Node) =>
  S.Struct({
    totalCount: S.Int.pipe(S.annotateKey({ description: "How many nodes there are in all" })),
    nodes: S.Array(node).pipe(S.annotateKey({ description: "The nodes this page holds" }))
  })

// literal-case: GitHub's GraphQL `StatusState`, as its API writes it
const StatusState = LiteralKit(["SUCCESS", "PENDING", "EXPECTED", "FAILURE", "ERROR"]).pipe(
  $I.annotate("StatusState", { description: "Where a commit status stands" })
)

const statusRunState = StatusState.match({
  SUCCESS: (): SweepRunState => "Passed",
  PENDING: (): SweepRunState => "Running",
  EXPECTED: (): SweepRunState => "Running",
  FAILURE: (): SweepRunState => "Red",
  ERROR: (): SweepRunState => "Red"
})

/** One check run of a suite. */
class ReadyCheckOnWire extends S.Opaque<ReadyCheckOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The check's name" })),
    status: statusKey,
    conclusion: conclusionKey
  }).pipe($I.annotate("ReadyCheckOnWire", { description: "A check run, as the ready query gives it" }))
) {}

/** One check suite of a head, with the workflow run behind it. */
class ReadySuiteOnWire extends S.Opaque<ReadySuiteOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    status: statusKey,
    conclusion: conclusionKey,
    workflowRun: WorkflowRunOnWire.pipe(
      S.annotateKey({ description: "Its workflow run; null for another app's suite" }),
      S.OptionFromNullOr
    ),
    checkRuns: connection(ReadyCheckOnWire).pipe(
      S.annotateKey({ description: "Its check runs, null when GitHub gives none" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("ReadySuiteOnWire", { description: "A check suite of a head, as the ready query gives it" }))
) {}

/** The head commit of a pull request, with its statuses and suites. */
class ReadyCommitOnWire extends S.Opaque<ReadyCommitOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    oid: S.NonEmptyString.annotateKey({ description: "The commit these checks are of" }),
    status: S.Struct({
      contexts: S.Array(
        S.Struct({
          context: S.String.pipe(S.annotateKey({ description: "The status's name" })),
          state: StatusState.pipe(S.annotateKey({ description: "Where it stands" }))
        })
      ).pipe(S.annotateKey({ description: "Each status, at its latest" }))
    }).pipe(S.annotateKey({ description: "The commit statuses; null when there is none" }), S.OptionFromNullOr),
    checkSuites: connection(ReadySuiteOnWire).pipe(
      S.annotateKey({ description: "The check suites, null when GitHub gives none" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("ReadyCommitOnWire", { description: "A pull request's head commit, with its checks" }))
) {}

/** One commit of a pull request, as its list of commits holds it. */
class ReadyHeadOnWire extends S.Opaque<ReadyHeadOnWire, { readonly brand: unique symbol }>()(
  S.Struct({ commit: ReadyCommitOnWire }).pipe(
    $I.annotate("ReadyHeadOnWire", { description: "One commit of a pull request, as its list of commits holds it" })
  )
) {}

/** The newest of a pull request's commits, its entries in the merge queue and its removals from it. */
const ReadyTurnOnWire = S.TaggedUnion({
  PullRequestCommit: {},
  AddedToMergeQueueEvent: {},
  RemovedFromMergeQueueEvent: {
    createdAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it left the queue" })),
    reason: S.String.pipe(
      S.annotateKey({ description: "Why: merged, manual, failed_checks and so on; null when GitHub does not say" }),
      S.OptionFromNullOr
    )
  }
}).pipe(
  $I.annotate("ReadyTurnOnWire", {
    description: "The newest commit of a pull request, or its newest entry in the merge queue or removal from it"
  })
)

/** A pull request as both queries give it. */
class ReadyPullOnWire extends S.Opaque<ReadyPullOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber,
    title: S.String.pipe(S.annotateKey({ description: "Its title" })),
    body: S.String.pipe(S.annotateKey({ description: "Its body" })),
    closed: S.Boolean.pipe(S.annotateKey({ description: "Whether it is closed or merged" })),
    isDraft: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a draft" })),
    isCrossRepository: S.Boolean.pipe(S.annotateKey({ description: "Whether its branch is in another repository" })),
    baseRefName: S.String.pipe(S.annotateKey({ description: "The branch it merges into" })),
    headRefOid: S.NonEmptyString.annotateKey({ description: "Its head commit" }),
    mergeable: SweepMergeable.pipe(S.annotateKey({ description: "Whether GitHub can merge it" })),
    changedFiles: S.Int.pipe(S.annotateKey({ description: "How many files it changes" })),
    labels: connection(S.Struct({ name: S.String.pipe(S.annotateKey({ description: "The label's name" })) })).pipe(
      S.annotateKey({ description: "Its labels, null when it has none" }),
      S.OptionFromNullOr
    ),
    mergeQueueEntry: S.Struct({
      position: S.Int.pipe(S.annotateKey({ description: "Its place" })),
      state: ReadyQueueState.pipe(S.annotateKey({ description: "Where the entry stands" }))
    }).pipe(S.annotateKey({ description: "Its entry in the merge queue; null when it has none" }), S.OptionFromNullOr),
    timelineItems: S.Struct({
      nodes: ReadyTurnOnWire.pipe(
        S.OptionFromNullOr,
        S.Array,
        S.annotateKey({ description: "The newest one alone, null when GitHub could not give it" })
      )
    }).pipe(
      S.annotateKey({ description: "Its commits and its turns in the merge queue, null when GitHub gives none" }),
      S.OptionFromNullOr
    ),
    reviewThreads: connection(
      S.Struct({ isResolved: S.Boolean.pipe(S.annotateKey({ description: "Whether the thread is resolved" })) })
    ).pipe(S.annotateKey({ description: "Its review threads" })),
    files: connection(
      S.Struct({
        path: S.String.pipe(S.annotateKey({ description: "The file's path at the head" })),
        changeType: S.String.pipe(S.annotateKey({ description: "How it changed: ADDED, RENAMED and so on" }))
      })
    ).pipe(S.annotateKey({ description: "The files it changes, null when GitHub gives none" }), S.OptionFromNullOr),
    commits: S.Struct({
      nodes: S.Array(ReadyHeadOnWire).pipe(S.annotateKey({ description: "Its head commit, alone" }))
    }).pipe(S.annotateKey({ description: "Its last commit" }))
  }).pipe($I.annotate("ReadyPullOnWire", { description: "A pull request, as the ready query gives it" }))
) {}

/** A page of the list's GraphQL answer, as one line of JSON. */
const ReadyListOnWire = openPullsAnswer(ReadyPullOnWire).pipe(
  S.fromJsonString,
  $I.annotate("ReadyListOnWire", { description: "A page of the ready list's GraphQL answer" }),
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

/** The answer about one pull request, as JSON. */
class ReadyOneOnWire extends S.Opaque<ReadyOneOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Struct({
      repository: S.Struct({ pullRequest: ReadyPullOnWire }).pipe(
        S.annotateKey({ description: "The repository asked about" })
      )
    }).pipe(S.annotateKey({ description: "What the query answered" }))
  }).pipe($I.annotate("ReadyOneOnWire", { description: "The GraphQL answer about one pull request" }))
) {
  static readonly FromJson = ReadyOneOnWire.pipe(
    S.fromJsonString,
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

/** One changed file's names, its old one after its new one when it was renamed. */
const FileNamesFromJson = S.String.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

/** A page of a connection, whatever its nodes. */
type Page<Node> = { readonly totalCount: number; readonly nodes: ReadonlyArray<Node> }

/** The nodes of a connection GitHub may leave out. */
const nodesOf = <Node>(page: O.Option<Page<Node>>): ReadonlyArray<Node> =>
  O.match(page, { onNone: () => A.empty<Node>(), onSome: (found) => found.nodes })

/** One sentence when a page holds fewer nodes than there are. */
const shortPage = (ask: { readonly what: string; readonly page: Page<unknown> }): ReadonlyArray<string> =>
  ask.page.totalCount > A.length(ask.page.nodes)
    ? A.of(`GitHub gave ${A.length(ask.page.nodes)} of its ${ask.page.totalCount} ${ask.what}`)
    : A.empty()

/** The head commit the checks are of, when it is the pull request's head. */
const commitOf = (node: ReadyPullOnWire): O.Option<ReadyCommitOnWire> =>
  A.findFirst(
    A.map(node.commits.nodes, (found) => found.commit),
    (commit) => commit.oid === node.headRefOid
  )

/** The newest of its commits and its turns in the merge queue. Every pull request has a commit, so none is a gap. */
const turnOf = (node: ReadyPullOnWire) =>
  node.timelineItems.pipe(
    O.flatMap((items) => A.last(items.nodes)),
    O.flatten
  )

/** How its head left the merge queue, when that is the newest thing that happened to it and it was not a merge. */
const leftQueueOf = (node: ReadyPullOnWire): ReadyPull["leftQueue"] =>
  turnOf(node).pipe(
    O.filter(ReadyTurnOnWire.guards.RemovedFromMergeQueueEvent),
    O.map(({ createdAt, reason }) => ({ at: createdAt, reason: O.getOrElse(reason, () => "no reason given") })),
    O.filter(({ reason }) => Str.toLowerCase(reason) !== "merged")
  )

/** What the answer holds only in part, one sentence each. */
const unreadOf = (node: ReadyPullOnWire): ReadonlyArray<string> => {
  const commit = commitOf(node)
  const suites = O.flatMap(commit, (found) => found.checkSuites)
  return A.flatten([
    O.isNone(commit) ? A.of("GitHub did not give the checks of its head") : A.empty<string>(),
    O.isNone(turnOf(node)) ? A.of("GitHub did not say whether its head left the merge queue") : A.empty<string>(),
    A.flatMap(A.fromOption(node.labels), (page) => shortPage({ what: "labels", page })),
    shortPage({ what: "review threads", page: node.reviewThreads }),
    A.flatMap(A.fromOption(suites), (page) => shortPage({ what: "check suites", page })),
    A.flatMap(nodesOf(suites), (suite) =>
      suite.checkRuns.pipe(
        A.fromOption,
        A.flatMap((page) => shortPage({ what: "checks of one suite", page }))
      )
    )
  ])
}

const suiteOf = (suite: ReadySuiteOnWire): ReadySuite =>
  ReadySuite.make({
    run: O.map(suite.workflowRun, (run) => ({
      id: run.databaseId,
      name: run.workflow.name,
      path: O.match(run.file, { onNone: () => "", onSome: (file) => file.path })
    })),
    status: suite.status,
    conclusion: suite.conclusion,
    checks: suite.checkRuns.pipe(
      nodesOf,
      A.map((check) => ReadyCheck.make({ name: check.name, state: runStateOf(check) }))
    )
  })

const statusesOf = (commit: O.Option<ReadyCommitOnWire>): ReadonlyArray<ReadyCheck> =>
  commit.pipe(
    O.flatMap((found) => found.status),
    A.fromOption,
    A.flatMap((status) => status.contexts),
    A.map((one) => ReadyCheck.make({ name: one.context, state: statusRunState(one.state) }))
  )

/** The changed files when GraphQL gave them whole: every one, and none renamed. */
const filesWhole = (node: ReadyPullOnWire): O.Option<ReadonlyArray<string>> => {
  const files = nodesOf(node.files)
  return A.length(files) === node.changedFiles && !A.some(files, (file) => file.changeType === "RENAMED")
    ? O.some(A.map(files, (file) => file.path))
    : O.none()
}

/** The facts of one pull request, with its files as they were read. */
const pullOf = (ask: {
  readonly node: ReadyPullOnWire
  readonly files: Result.Result<ReadonlyArray<string>, string>
}): ReadyPull => {
  const { node } = ask
  const commit = commitOf(node)
  return ReadyPull.make({
    number: node.number,
    title: node.title,
    body: node.body,
    closed: node.closed,
    draft: node.isDraft,
    fork: node.isCrossRepository,
    base: node.baseRefName,
    head: node.headRefOid,
    labels: node.labels.pipe(
      nodesOf,
      A.map((label) => label.name)
    ),
    mergeable: node.mergeable,
    queue: node.mergeQueueEntry,
    leftQueue: leftQueueOf(node),
    unresolved: A.length(A.filter(node.reviewThreads.nodes, (thread) => !thread.isResolved)),
    suites: commit.pipe(
      O.flatMap((found) => found.checkSuites),
      nodesOf,
      A.map(suiteOf)
    ),
    statuses: statusesOf(commit),
    files: Result.getOrElse(ask.files, () => A.empty<string>()),
    unread: ask.files.pipe(Result.getFailure, A.fromOption, A.appendAll(unreadOf(node)))
  })
}

/**
 * The real GitHub: `gh` started from the repository's root, with the workstation's own sign-in, each call tried again
 * twice on a failure.
 *
 * @category layers
 */
export const ReadyGitHubLive: Layer.Layer<ReadyGitHub, never, Repo> = Layer.effect(
  ReadyGitHub,
  Effect.gen(function* () {
    const repo = yield* Repo
    const gh = ghOf(repo)

    /** Every changed file over REST, which names a renamed file's old path and pages past a hundred. */
    const filesOverRest = Effect.fn("ReadyGitHub.filesOverRest")(function* (
      node: ReadyPullOnWire
    ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
      const step = `Listing the files #${node.number} changes`
      const said = yield* gh({
        step,
        args: [
          "api",
          `repos/{owner}/{repo}/pulls/${node.number}/files?per_page=100`,
          "--paginate",
          "--jq",
          ".[] | [.filename, .previous_filename // empty] | tojson"
        ],
        stdin: ""
      }).pipe(ghAgain)
      const files = yield* Effect.forEach(
        pageLines(said),
        (line) => FileNamesFromJson.decodeEffect(line).pipe(Effect.mapError(RepoError.fromGhCodecError(step))),
        { concurrency: 1 }
      )
      if (A.length(files) < node.changedFiles)
        return yield* RepoError.make({
          path: "gh",
          message: `GitHub gave ${A.length(files)} of its ${node.changedFiles} changed files`
        })
      return A.flatten(files)
    })

    const withFiles = Effect.fn("ReadyGitHub.withFiles")(function* (
      node: ReadyPullOnWire
    ): Effect.fn.Return<ReadyPull> {
      const read = O.match(filesWhole(node), { onNone: () => filesOverRest(node), onSome: Effect.succeed })
      const files = yield* Effect.result(read)
      return pullOf({ node, files: Result.mapError(files, (failed) => failed.message) })
    })

    const openPulls: ReadyGitHubShape["openPulls"] = Effect.gen(function* () {
      const nodes = yield* openPullNodes({
        gh,
        step: "Reading what decides whether each open pull request is ready through GraphQL",
        query: LIST_QUERY,
        page: ReadyListOnWire
      })
      return yield* Effect.forEach(nodes, withFiles, { concurrency: 1 })
    }).pipe(Effect.withSpan("ReadyGitHub.openPulls"))

    const pull: ReadyGitHubShape["pull"] = Effect.fn("ReadyGitHub.pull")(function* (
      number: PrNumber
    ): Effect.fn.Return<ReadyPull, RepoError> {
      const step = `Reading #${number} again through GraphQL`
      const asked = ["-F", "owner={owner}", "-F", "name={repo}", "-F", `number=${number}`, "-f", `query=${PULL_QUERY}`]
      const said = yield* gh({ step, args: ["api", "graphql", ...asked], stdin: "" }).pipe(ghAgain)
      const answer = yield* ReadyOneOnWire.FromJson.decodeEffect(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
      return yield* withFiles(answer.data.repository.pullRequest)
    })

    return ReadyGitHub.of({ openPulls, pull })
  })
)
