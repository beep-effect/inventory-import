/**
 * What the merge gate asks GitHub, through `gh`: the pull request, its own run of CI on its head with that run's jobs
 * and the `main` it tested, `main`'s last finished push run and its last finished nightly run, the turbo times kept of
 * `main`'s jobs where they decide whether a red one is mended, whether the pull request's base has a merge queue, a wait
 * for a run, where the pull request stands in the merge queue, and the merge or the enqueue. Every call the gate makes
 * to GitHub goes through this one service, so a test stands in for it and no test merges anything.
 *
 * **Details**
 *
 * Whether the base has a merge queue is read from the pull request's `isMergeQueueEnabled`. Where it has one, the gate
 * adds the pull request to it with GitHub's `enqueuePullRequest`, naming the head it checked as `expectedHeadOid`; the
 * queue's own settings decide how it lands. `gh pr merge` is not used there: on a base with a merge queue it asks for
 * auto-merge, which the repository does not allow, so GitHub refuses it whatever the checks say. Where the base has
 * none, the merge request is `gh pr merge --merge --match-head-commit`, never `--auto`.
 *
 * While a check the base requires has not passed, GitHub does not queue the pull request: it makes the enqueue an
 * auto-merge request (an `auto_merge_enabled` event in the token's name), which queues it later without the gate. The
 * service reads those checks (`gh pr checks --required`), waits for them, reads whether such a request stands, and
 * takes it back (`disablePullRequestAutoMerge`) and a queue entry with it (`dequeuePullRequest`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { PullState } from "@beep/agent-record-model/Outcome"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { collapsedLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { TurboRun } from "../Check/CheckSummary.schema.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import { timesArtifactOf } from "../Ci/Relevance.rules.ts"
import type { TimesOfJob } from "../Ci/TimesArtifacts.task.ts"
import { timesArtifactNames, timesArtifacts } from "../Ci/TimesArtifacts.task.ts"
import type { JobRef, KeptReadings, KeptTasks } from "./PrMerge.rules.ts"
import {
  earlierAttempts,
  isCompleted,
  jobKey,
  jobStateOf,
  keptTasksOf,
  mainRunOf,
  passedEveryCheck,
  readingsWanted,
  requiredStateOf,
  runsToRead,
  settled,
  sinceNight,
  speakingAttempt,
  stoppedAtWork,
  testedMainOf
} from "./PrMerge.rules.ts"
import type { MainLanding } from "./PrMerge.schema.ts"
import { CiJob, MainRun, MergeSubmission, MergeTarget, PrRun, QueueStanding, RunAttempt } from "./PrMerge.schema.ts"
import type { PrNumber } from "./Provenance.schema.ts"

/**
 * What the merge gate asks GitHub.
 *
 * @category services
 */
export interface MergeGitHubShape {
  /** The pull request: its node id, head, body, whether it is open or a draft, and its base. */
  readonly target: (number: PrNumber) => Effect.Effect<MergeTarget, RepoError>
  /** The latest run of `ci.yml` for a pull request on this head, with its jobs and the `main` it names. */
  readonly prRun: (head: string) => Effect.Effect<PrRun, RepoError>
  /**
   * `main`'s push run of `ci.yml` that speaks for it (`speakingAttempt`), read at the attempt that settled: a rerun
   * still running, or cancelled before its jobs began, speaks through the attempt before it. When that run is green, an
   * older one speaks while what failed in it has not passed since (`mainRunOf`), as far back as `RUNS_PAGE` runs or the
   * last green night (`sinceNight`). The turbo times jobs kept are read only for that: of a job red at its turbo work
   * that a later job shares a check with, then of those later jobs, each once. Times that cannot be read fail
   * nothing: they mend nothing, and the job is named in `unread`.
   */
  readonly mainRun: Effect.Effect<MainRun, RepoError>
  /**
   * `main`'s nightly run of `ci.yml` that speaks for it, the forced run of everything: of its `schedule` runs and its
   * `workflow_dispatch` runs (the night asked for again), the newer of the two that speak, read at the attempt that
   * settled, so a red night stays red while it runs again and after its rerun is cancelled.
   */
  readonly nightRun: Effect.Effect<MainRun, RepoError>
  /**
   * How the pull request's base takes its merge, from its `isMergeQueueEnabled`, which `gh pr merge` also acts on:
   * `Queue` where the base has a merge queue, `Direct` where it has none.
   */
  readonly landing: (number: PrNumber) => Effect.Effect<MainLanding, RepoError>
  /** Waits until a run has finished, whatever its end. */
  readonly watch: (runId: number) => Effect.Effect<void, RepoError>
  /**
   * Where the pull request stands now: its head as GitHub has it, its place in the merge queue when it is in it, and
   * whether GitHub holds an auto-merge request for it.
   */
  readonly standing: (number: PrNumber) => Effect.Effect<QueueStanding, RepoError>
  /**
   * The checks the pull request's base requires, as GitHub reports them on its head (`gh pr checks --required`),
   * whichever workflow runs them; none while none has reported.
   */
  readonly required: (number: PrNumber) => Effect.Effect<ReadonlyArray<CiJob>, RepoError>
  /** Waits until every check the base requires has finished on the head, whatever its end. */
  readonly watchRequired: (number: PrNumber) => Effect.Effect<void, RepoError>
  /** Takes back GitHub's auto-merge request for the pull request, by its node id (`disablePullRequestAutoMerge`). */
  readonly disableAutoMerge: (id: string) => Effect.Effect<void, RepoError>
  /** Takes the pull request out of the merge queue, by its node id (`dequeuePullRequest`). */
  readonly dequeue: (id: string) => Effect.Effect<void, RepoError>
  /**
   * Adds the pull request to its base's merge queue at the head named (`enqueuePullRequest` with `expectedHeadOid`) and
   * answers its place there; any refusal of GitHub's fails with GitHub's words.
   */
  readonly enqueue: (enqueue: {
    readonly number: PrNumber
    readonly id: string
    readonly head: string
  }) => Effect.Effect<number, RepoError>
  /**
   * Merges the head directly where the base has no merge queue (`gh pr merge --merge --match-head-commit`) and reads
   * back what GitHub made of it: merged with its commit, or still open.
   */
  readonly merge: (merge: {
    readonly number: PrNumber
    readonly head: string
  }) => Effect.Effect<MergeSubmission, RepoError>
}

/**
 * What the merge gate asks GitHub.
 *
 * @category services
 */
export class MergeGitHub extends Context.Service<MergeGitHub, MergeGitHubShape>()($I.id("MergeGitHub")) {}

/** A pull request as `gh pr view --json number,id,headRefOid,body,state,isDraft,baseRefName` gives it. */
class TargetOnWire extends S.Opaque<TargetOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int.pipe(S.annotateKey({ description: "Its number" })),
    id: S.String.pipe(S.annotateKey({ description: "Its node id" })),
    headRefOid: S.String.pipe(S.annotateKey({ description: "Its head commit" })),
    body: S.String.pipe(S.annotateKey({ description: "Its body" })),
    state: PullState.pipe(S.annotateKey({ description: "OPEN, CLOSED or MERGED" })),
    isDraft: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a draft" })),
    baseRefName: S.String.pipe(S.annotateKey({ description: "The branch it merges into" }))
  }).pipe($I.annotate("TargetOnWire", { description: "A pull request as gh views it" }))
) {}

/** What GitHub reports after a merge request. */
class MergeReadback extends S.Opaque<MergeReadback, { readonly brand: unique symbol }>()(
  S.Struct({
    state: PullState.pipe(S.annotateKey({ description: "GitHub's pull request state after submission" })),
    mergeCommit: S.OptionFromNullOr(S.Struct({ oid: S.String.annotateKey({ description: "The actual merge commit" }) }))
  }).pipe($I.annotate("MergeReadback", { description: "The pull request's state and merge commit after submission" }))
) {}

/** GraphQL's answer about one pull request of a repository, its fields `fields`. */
const pullRequestAnswer = <Fields extends S.Struct.Fields>(fields: Fields) =>
  S.Struct({
    data: S.Struct({
      repository: S.Struct({
        pullRequest: S.Struct(fields).pipe(S.annotateKey({ description: "The pull request" }))
      }).pipe(S.annotateKey({ description: "The repository" }))
    }).pipe(S.annotateKey({ description: "GraphQL's answer" }))
  })

/** Whether a pull request's base has a merge queue, as `gh api graphql` gives it. */
class MergeQueueOnWire extends S.Opaque<MergeQueueOnWire, { readonly brand: unique symbol }>()(
  pullRequestAnswer({
    isMergeQueueEnabled: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the pull request's base has a merge queue" })
    )
  }).pipe(
    $I.annotate("MergeQueueOnWire", {
      description: "Whether a pull request's base has a merge queue, as gh api graphql gives it"
    })
  )
) {}

/**
 * The question whether a pull request's base has a merge queue, for `gh api graphql`: its owner and name filled in by
 * gh, its number passed as `number`.
 */
const MERGE_QUEUE_QUERY =
  "query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { isMergeQueueEnabled } } }"

/** A place in the merge queue as GitHub counts it, the first being 1. */
const queuePlace = S.Int.check(S.isGreaterThanOrEqualTo(1))

/** Where a pull request stands, as `gh api graphql` gives it: its head, and its merge queue entry or null. */
class StandingOnWire extends S.Opaque<StandingOnWire, { readonly brand: unique symbol }>()(
  pullRequestAnswer({
    headRefOid: S.String.pipe(S.annotateKey({ description: "Its head commit" })),
    mergeQueueEntry: S.OptionFromNullOr(
      S.Struct({
        position: queuePlace.pipe(S.annotateKey({ description: "Its place in the merge queue" }))
      }).pipe(S.annotateKey({ description: "Its entry in the merge queue" }))
    ).pipe(S.annotateKey({ description: "Its entry in the merge queue, null when it is not in it" })),
    autoMergeRequest: S.OptionFromNullOr(
      S.Struct({
        mergeMethod: S.String.pipe(S.annotateKey({ description: "How the request would merge it" }))
      }).pipe(S.annotateKey({ description: "GitHub's auto-merge request for it" }))
    ).pipe(S.annotateKey({ description: "GitHub's auto-merge request for it, null when there is none" }))
  }).pipe(
    $I.annotate("StandingOnWire", {
      description: "Where a pull request stands, as gh api graphql gives it"
    })
  )
) {}

/**
 * The question where a pull request stands, for `gh api graphql`: its owner and name filled in by gh, its number passed
 * as `number`. `mergeQueueEntry` is the field GitHub documents for a pull request's place in its base's merge queue,
 * and `autoMergeRequest` the one for its auto-merge request, null when there is none.
 */
const STANDING_QUERY =
  "query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { headRefOid mergeQueueEntry { position } autoMergeRequest { mergeMethod } } } }"

/**
 * GitHub's answer to `enqueuePullRequest`, as `gh api graphql` prints it on standard output: the entry, or null with
 * GraphQL's `errors` beside it (gh then exits 1). A refusal before the mutation ran leaves `data` out.
 */
class EnqueueOnWire extends S.Opaque<EnqueueOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.OptionFromNullOr(
      S.Struct({
        enqueuePullRequest: S.OptionFromNullOr(
          S.Struct({
            mergeQueueEntry: S.OptionFromNullOr(
              S.Struct({
                position: queuePlace.pipe(S.annotateKey({ description: "Its place in the merge queue" })),
                state: S.String.pipe(
                  S.annotateKey({ description: "QUEUED, AWAITING_CHECKS, MERGEABLE, UNMERGEABLE or LOCKED" })
                )
              }).pipe(S.annotateKey({ description: "The merge queue entry the enqueue answers" }))
            ).pipe(S.annotateKey({ description: "The entry, null when none was made" }))
          }).pipe(S.annotateKey({ description: "The mutation's payload" }))
        ).pipe(S.annotateKey({ description: "The mutation's payload, null when it was refused" }))
      }).pipe(S.annotateKey({ description: "GraphQL's data" }))
    ).pipe(
      S.annotateKey({ description: "GraphQL's data, null or left out when nothing ran" }),
      S.withDecodingDefaultKey(Effect.succeed(null))
    ),
    errors: S.Array(
      S.Struct({
        message: S.String.pipe(S.annotateKey({ description: "GitHub's words" }))
      }).pipe(S.annotateKey({ description: "One error GraphQL answers" }))
    ).pipe(
      S.annotateKey({ description: "GraphQL's errors, left out when there are none" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  }).pipe($I.annotate("EnqueueOnWire", { description: "GitHub's answer to enqueuePullRequest" }))
) {}

/**
 * The enqueue, for `gh api graphql`: the pull request's node id passed as `id`, the head the gate checked as `oid`, so
 * GitHub refuses it when the pull request was pushed since.
 */
const ENQUEUE_MUTATION =
  "mutation($id: ID!, $oid: GitObjectID!) { enqueuePullRequest(input: { pullRequestId: $id, expectedHeadOid: $oid }) { mergeQueueEntry { position state } } }"

/** Takes back a pull request's auto-merge request, for `gh api graphql`: its node id passed as `id`. */
const DISABLE_AUTO_MERGE_MUTATION =
  "mutation($id: ID!) { disablePullRequestAutoMerge(input: { pullRequestId: $id }) { clientMutationId } }"

/** Takes a pull request out of its base's merge queue, for `gh api graphql`: its node id passed as `id`. */
const DEQUEUE_MUTATION = "mutation($id: ID!) { dequeuePullRequest(input: { id: $id }) { clientMutationId } }"

/** A required check as `gh pr checks --required --json name,bucket` gives it. */
class RequiredCheckOnWire extends S.Opaque<RequiredCheckOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The check's name" })),
    bucket: S.String.pipe(S.annotateKey({ description: "pass, fail, pending, skipping or cancel" }))
  }).pipe($I.annotate("RequiredCheckOnWire", { description: "A required check as gh pr checks gives it" }))
) {}

/** A run as `gh run list --json databaseId,headSha,conclusion` gives it. */
class RunOnWire extends S.Opaque<RunOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    databaseId: S.Int.pipe(S.annotateKey({ description: "The run's id" })),
    headSha: S.String.pipe(S.annotateKey({ description: "The commit the run checked" })),
    conclusion: S.String.pipe(S.annotateKey({ description: "How it ended, empty while it runs" }))
  }).pipe($I.annotate("MergeRunOnWire", { description: "A workflow run as gh lists it" }))
) {}

/** The runs one page of `main`'s finished runs asks for. */
const RUNS_PAGE = 20

/** What starts a night: the schedule, and a person or an agent who asks for one. */
const NIGHT_EVENTS = ["schedule", "workflow_dispatch"]

/** A workflow run as GitHub's REST list gives it. */
class MergeRestRunOnWire extends S.Opaque<MergeRestRunOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(S.annotateKey({ description: "The run's id" })),
    head_sha: S.String.pipe(S.annotateKey({ description: "The commit the run checked" })),
    run_attempt: S.Int.pipe(S.annotateKey({ description: "Which attempt of the run this is, the first being 1" })),
    status: S.String.pipe(
      S.annotateKey({ description: "Where the attempt is: queued, in progress, completed and so on" })
    ),
    conclusion: S.String.pipe(S.annotateKey({ description: "How it ended; null while it runs" }), S.OptionFromNullOr)
  }).pipe($I.annotate("MergeRestRunOnWire", { description: "A workflow run as GitHub's REST API gives it" }))
) {}

/** One page of a workflow's runs as GitHub's REST list gives it. */
class MergeRunsPageOnWire extends S.Opaque<MergeRunsPageOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    workflow_runs: S.Array(MergeRestRunOnWire).pipe(S.annotateKey({ description: "The page's runs, newest first" }))
  }).pipe($I.annotate("MergeRunsPageOnWire", { description: "One page of a workflow's runs" }))
) {}

/** A step of a job, by name, and how it ended. */
class StepOnWire extends S.Opaque<StepOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The step's name, as the run shows it" })),
    conclusion: S.String.pipe(S.annotateKey({ description: "How it ended, empty while it runs" }))
  }).pipe($I.annotate("StepOnWire", { description: "A step of a job as gh views it" }))
) {}

/** A job as `gh run view --json jobs` gives it. */
class JobOnWire extends S.Opaque<JobOnWire, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The job's name" })),
    status: S.String.pipe(S.annotateKey({ description: "queued, in_progress or completed" })),
    conclusion: S.String.pipe(S.annotateKey({ description: "How it ended, empty while it runs" })),
    steps: S.Array(StepOnWire).pipe(S.annotateKey({ description: "Its steps" }))
  }).pipe($I.annotate("JobOnWire", { description: "A job of a run as gh views it" }))
) {}

/** A run's jobs, as `gh run view --json jobs` gives them. */
class JobsOnWire extends S.Opaque<JobsOnWire, { readonly brand: unique symbol }>()(
  S.Struct({ jobs: S.Array(JobOnWire).pipe(S.annotateKey({ description: "The run's jobs" })) }).pipe(
    $I.annotate("JobsOnWire", { description: "A run's jobs as gh views them" })
  )
) {}

/** What reading `gh`'s answer through a schema gives: the decoded value, or the step `gh` said it at. */
type Decoded<Sch extends S.Decoder<unknown>> = Effect.Effect<Sch["Type"], RepoError, Sch["DecodingServices"]>

/**
 * The real GitHub: `gh` started from the repository's root, with the workstation's own sign-in.
 *
 * @category layers
 */
export const MergeGitHubLive: Layer.Layer<MergeGitHub, never, Repo | FileSystem.FileSystem | Path.Path> = Layer.effect(
  MergeGitHub,
  Effect.gen(function* () {
    const repo = yield* Repo
    const services = yield* Effect.context<Repo | FileSystem.FileSystem | Path.Path>()
    const remembered = yield* Ref.make<KeptReadings>(HashMap.empty())
    const gh = ghOf(repo)

    const decoded: {
      (step: string): <Sch extends S.Decoder<unknown>>(schema: Sch) => (said: string) => Decoded<Sch>
      <Sch extends S.Decoder<unknown>>(schema: Sch, step: string): (said: string) => Decoded<Sch>
    } = dual(
      2,
      <Sch extends S.Decoder<unknown>>(schema: Sch, step: string) =>
        (said: string): Decoded<Sch> =>
          S.decodeEffect(S.fromJsonString(schema))(said).pipe(Effect.mapError(RepoError.fromGhCodecError(step)))
    )

    const target: MergeGitHubShape["target"] = Effect.fn("MergeGitHub.target")(function* (
      number: PrNumber
    ): Effect.fn.Return<MergeTarget, RepoError> {
      const step = `Reading pull request #${number}`
      const said = yield* gh({
        step,
        args: ["pr", "view", `${number}`, "--json", "number,id,headRefOid,body,state,isDraft,baseRefName"],
        stdin: ""
      })
      const wire = yield* decoded(TargetOnWire, step)(said)
      return MergeTarget.make({
        number,
        id: wire.id,
        head: wire.headRefOid,
        body: wire.body,
        open: PullState.is.OPEN(wire.state),
        draft: wire.isDraft,
        base: wire.baseRefName
      })
    })

    /** A run's jobs and the names of their steps. */
    const jobsOf = Effect.fn("MergeGitHub.jobsOf")(function* (
      runId: number
    ): Effect.fn.Return<ReadonlyArray<JobOnWire>, RepoError> {
      const step = `Reading the jobs of run ${runId}`
      const said = yield* gh({ step, args: ["run", "view", `${runId}`, "--json", "jobs"], stdin: "" })
      const wire = yield* decoded(JobsOnWire, step)(said)
      return wire.jobs
    })

    const jobsAsRead = (jobs: ReadonlyArray<JobOnWire>) =>
      A.map(jobs, (job) => CiJob.make({ name: job.name, state: jobStateOf(job) }))

    const listed = Effect.fn("MergeGitHub.listed")(function* (query: {
      readonly step: string
      readonly filters: ReadonlyArray<string>
    }): Effect.fn.Return<ReadonlyArray<RunOnWire>, RepoError> {
      const { step, filters } = query
      const said = yield* gh({
        step,
        args: ["run", "list", "--workflow", "ci.yml", ...filters, "--json", "databaseId,headSha,conclusion"],
        stdin: ""
      })
      return yield* decoded(S.Array(RunOnWire), step)(said)
    })

    const prRun: MergeGitHubShape["prRun"] = Effect.fn("MergeGitHub.prRun")(function* (
      head: string
    ): Effect.fn.Return<PrRun, RepoError> {
      const runs = yield* listed({
        step: `Listing the CI runs on ${head}`,
        filters: ["--event", "pull_request", "--commit", head, "--limit", "1"]
      })
      const latest = A.head(runs)
      if (O.isNone(latest)) return PrRun.cases.None.make({})
      const jobs = yield* jobsOf(latest.value.databaseId)
      return PrRun.cases.Found.make({
        runId: latest.value.databaseId,
        jobs: jobsAsRead(jobs),
        testedMain: testedMainOf(A.flatMap(jobs, (job) => A.map(job.steps, (one) => one.name)))
      })
    })

    /** A run, or one attempt of it, as the gate weighs it. */
    const attemptOf = (run: MergeRestRunOnWire): RunAttempt =>
      RunAttempt.make({
        runId: run.id,
        head: run.head_sha,
        attempt: run.run_attempt,
        finished: isCompleted(run.status),
        cutOff: false,
        conclusion: run.conclusion
      })

    /** The jobs of one attempt of a run. */
    const jobsAt = Effect.fn("MergeGitHub.jobsAt")(function* (
      asked: Pick<RunAttempt, "runId" | "attempt">
    ): Effect.fn.Return<ReadonlyArray<JobOnWire>, RepoError> {
      const { runId, attempt } = asked
      const step = `Reading the jobs of attempt ${attempt} of run ${runId}`
      const said = yield* gh({
        step,
        args: ["run", "view", `${runId}`, "--attempt", `${attempt}`, "--json", "jobs"],
        stdin: ""
      })
      const wire = yield* decoded(JobsOnWire, step)(said)
      return wire.jobs
    })

    /** An attempt with whether a job of it was stopped at its work, which only a cancelled one is asked. */
    const weighed = (attempt: RunAttempt): Effect.Effect<RunAttempt, RepoError> =>
      O.contains(attempt.conclusion, "cancelled")
        ? Effect.map(jobsAt(attempt), (jobs) =>
            RunAttempt.make(Struct.assign(attempt, { cutOff: stoppedAtWork(jobs) }))
          )
        : Effect.succeed(attempt)

    /** A page of `main`'s runs of `ci.yml` made by one event, newest first, at their latest attempts, in any state. */
    const runsPage = Effect.fn("MergeGitHub.runsPage")(function* (query: {
      readonly event: string
      readonly page: number
    }): Effect.fn.Return<ReadonlyArray<RunAttempt>, RepoError> {
      const step = `Listing main's ${query.event} runs, page ${query.page}`
      const path =
        `repos/{owner}/{repo}/actions/workflows/ci.yml/runs?branch=main&event=${query.event}` +
        `&per_page=${RUNS_PAGE}&page=${query.page}`
      const said = yield* gh({ step, args: ["api", path], stdin: "" })
      const wire = yield* decoded(MergeRunsPageOnWire, step)(said)
      return A.map(wire.workflow_runs, attemptOf)
    })

    /** One earlier attempt of a run. */
    const earlier = Effect.fn("MergeGitHub.earlier")(function* (asked: {
      readonly runId: number
      readonly attempt: number
    }): Effect.fn.Return<RunAttempt, RepoError> {
      const step = `Reading attempt ${asked.attempt} of run ${asked.runId}`
      const path = `repos/{owner}/{repo}/actions/runs/${asked.runId}/attempts/${asked.attempt}`
      const said = yield* gh({ step, args: ["api", path], stdin: "" })
      const run = yield* decoded(MergeRestRunOnWire, step)(said)
      return attemptOf(run)
    })

    /** A run's attempts, latest first: its latest alone when that settled, else every one, read one at a time. */
    const attemptsOf = Effect.fn("MergeGitHub.attemptsOf")(function* (
      listed: RunAttempt
    ): Effect.fn.Return<ReadonlyArray<RunAttempt>, RepoError> {
      const latest = yield* weighed(listed)
      if (settled(latest)) return [latest]
      const before = yield* Effect.forEach(
        earlierAttempts(latest),
        (attempt) => Effect.flatMap(earlier({ runId: latest.runId, attempt }), weighed),
        { concurrency: 1 }
      )
      return A.prepend(before, latest)
    })

    /**
     * Of `main`'s runs made by one event, newest first, each run's attempt that speaks (`speakingAttempt`). Pages, runs
     * and earlier attempts are read only as they are asked for.
     */
    const spokenOn = (event: string): Stream.Stream<RunAttempt, RepoError> =>
      Stream.paginate(1, (page) =>
        Effect.map(runsPage({ event, page }), (runs) => [
          runs,
          A.isReadonlyArrayNonEmpty(runs) ? O.some(page + 1) : O.none()
        ])
      ).pipe(
        Stream.mapEffect((run) => Effect.map(attemptsOf(run), speakingAttempt)),
        Stream.flatMap((speaking) => speaking.pipe(O.toArray, Stream.fromIterable))
      )

    /** An attempt that speaks, with its jobs. */
    const withJobs = (attempt: RunAttempt) => Effect.map(jobsAt(attempt), (jobs) => ({ attempt, jobs }))

    // A run's id grows with each run made, so the larger of the two is the later night.
    const speakingNight: Effect.Effect<O.Option<RunAttempt>, RepoError> = Effect.forEach(
      NIGHT_EVENTS,
      (event) => Stream.runHead(spokenOn(event)),
      { concurrency: 1 }
    ).pipe(
      Effect.map((nights) =>
        A.last(
          A.sort(
            A.getSomes(nights),
            Order.mapInput(Order.Number, (run: RunAttempt) => run.runId)
          )
        )
      )
    )

    /**
     * The nights made after a push run, each with its jobs, back to the last in which every check passed: one before
     * that push cannot say that what failed in it passes, and one before a green night adds nothing.
     */
    const nightsAfter = (oldest: RunAttempt) =>
      Effect.forEach(
        NIGHT_EVENTS,
        (event) =>
          spokenOn(event).pipe(
            Stream.takeWhile((night) => night.runId > oldest.runId),
            Stream.mapEffect(withJobs),
            Stream.takeUntil(passedEveryCheck),
            Stream.runCollect
          ),
        { concurrency: 1 }
      ).pipe(Effect.map(A.flatten))

    /** The push runs to read: the nights are asked for only when a run before the newest ended red. */
    const pushesToRead = Effect.fnUntraced(function* (
      attempts: ReadonlyArray<RunAttempt>
    ): Effect.fn.Return<ReadonlyArray<RunAttempt>, RepoError> {
      const back = runsToRead(attempts)
      const oldest = A.last(back)
      if (back.length < 2 || O.isNone(oldest)) return back
      const nights = yield* nightsAfter(oldest.value)
      return runsToRead(sinceNight({ attempts: back, nights }))
    })

    /** What jobs of one run kept of their turbo times, by artifact; nothing when the download fails, which is said. */
    const downloaded = (ask: { readonly runId: number; readonly artifacts: A.NonEmptyReadonlyArray<string> }) =>
      timesArtifacts({
        run: ask.runId,
        repository: O.none(),
        artifacts: ask.artifacts,
        summary: (text) => Effect.option(TurboRun.FromJson.decodeEffect(text))
      }).pipe(
        Effect.map(
          A.map(({ artifact, summaries, partial }) => ({
            artifact,
            tasks: partial ? O.none<KeptTasks>() : O.map(O.all(summaries), keptTasksOf)
          }))
        ),
        Effect.catch((cause) => Effect.as(Console.error(cause.message), [])),
        Effect.provideContext(services)
      )

    /** The artifacts the jobs named uploaded, in one attempt of a run; none for each when that cannot be read. */
    const uploaded = (ask: {
      readonly attempt: Pick<JobRef, "runId" | "attempt">
      readonly jobs: ReadonlyArray<TimesOfJob>
    }) =>
      timesArtifactNames({
        run: ask.attempt.runId,
        attempt: ask.attempt.attempt,
        repository: O.none(),
        jobs: ask.jobs
      }).pipe(
        Effect.catch((cause) => Effect.as(Console.error(cause.message), A.empty<TimesOfJob>())),
        Effect.provideContext(services)
      )

    /**
     * What was read of the kept times of the jobs named, all of one attempt, in one download. A job that keeps no times,
     * as one of browser journeys alone, passed no task that anyone could owe.
     */
    const readRun = Effect.fnUntraced(function* (
      jobs: A.NonEmptyReadonlyArray<JobRef>
    ): Effect.fn.Return<KeptReadings> {
      const [first] = jobs
      const named = A.map(jobs, (job) => ({
        job,
        artifact: timesArtifactOf({ name: job.name, table: partitions })
      }))
      const wanted = A.flatMap(named, ({ job, artifact }) =>
        artifact.pipe(
          O.map((name) => ({ job: job.name, artifact: name })),
          O.toArray
        )
      )
      const names = yield* uploaded({ attempt: first, jobs: wanted })
      const artifacts = A.dedupe(A.map(names, ({ artifact }) => artifact))
      const held = A.isReadonlyArrayNonEmpty(artifacts) ? yield* downloaded({ runId: first.runId, artifacts }) : []
      const readingOf = (job: string) =>
        A.findFirst(names, (one) => one.job === job).pipe(
          O.flatMap(({ artifact }) => A.findFirst(held, (one) => one.artifact === artifact)),
          O.flatMap(({ tasks }) => tasks)
        )
      return HashMap.fromIterable(
        A.map(named, ({ job, artifact }) => {
          const reading = artifact.pipe(
            O.match({
              onNone: () => O.some<KeptTasks>({ failed: [], passed: [] }),
              onSome: () => readingOf(job.name)
            })
          )
          return [jobKey(job), reading] as const
        })
      )
    })

    /**
     * The kept times `mainRunOf` needs, read until it needs no more: the red jobs' first, then the later ones'.
     * Those that could be read are remembered, so the gate asked again reads no artifact twice.
     */
    const keptFor = Effect.fnUntraced(function* (
      spoken: Parameters<typeof mainRunOf>[0]["spoken"]
    ): Effect.fn.Return<KeptReadings> {
      let kept = yield* Ref.get(remembered)
      let wanted = readingsWanted({ spoken, kept })
      while (A.isReadonlyArrayNonEmpty(wanted)) {
        const byRun = R.values(A.groupBy(wanted, ({ runId, attempt }) => `${runId}-${attempt}`))
        const readings = yield* Effect.forEach(byRun, readRun, { concurrency: 4 })
        kept = A.reduce(readings, kept, (all, some) => HashMap.union(all, some))
        wanted = readingsWanted({ spoken, kept })
      }
      yield* Ref.update(remembered, HashMap.union(HashMap.filter(kept, O.isSome)))
      return kept
    })

    const mainRun: MergeGitHubShape["mainRun"] = spokenOn("push").pipe(
      Stream.take(RUNS_PAGE),
      Stream.runCollect,
      Effect.flatMap(pushesToRead),
      Effect.flatMap(Effect.forEach(withJobs, { concurrency: 4 })),
      Effect.flatMap((spoken) => Effect.map(keptFor(spoken), (kept) => mainRunOf({ spoken, kept }))),
      Effect.withSpan("MergeGitHub.mainRun")
    )

    const nightRun: MergeGitHubShape["nightRun"] = speakingNight.pipe(
      Effect.flatMap((night) => night.pipe(O.toArray, Effect.forEach(withJobs, { concurrency: 1 }))),
      Effect.map((spoken) => mainRunOf({ spoken, kept: HashMap.empty() })),
      Effect.withSpan("MergeGitHub.nightRun")
    )

    const landing: MergeGitHubShape["landing"] = Effect.fn("MergeGitHub.landing")(function* (
      number: PrNumber
    ): Effect.fn.Return<MainLanding, RepoError> {
      const step = `Asking whether #${number}'s base has a merge queue`
      const said = yield* gh({
        step,
        args: [
          "api",
          "graphql",
          "-F",
          "owner={owner}",
          "-F",
          "name={repo}",
          "-F",
          `number=${number}`,
          "-f",
          `query=${MERGE_QUEUE_QUERY}`
        ],
        stdin: ""
      })
      const wire = yield* decoded(MergeQueueOnWire, step)(said)
      const how: MainLanding = wire.data.repository.pullRequest.isMergeQueueEnabled ? "Queue" : "Direct"
      return how
    })

    const standing: MergeGitHubShape["standing"] = Effect.fn("MergeGitHub.standing")(function* (
      number: PrNumber
    ): Effect.fn.Return<QueueStanding, RepoError> {
      const step = `Reading where #${number} stands in the merge queue`
      const said = yield* gh({
        step,
        args: [
          "api",
          "graphql",
          "-F",
          "owner={owner}",
          "-F",
          "name={repo}",
          "-F",
          `number=${number}`,
          "-f",
          `query=${STANDING_QUERY}`
        ],
        stdin: ""
      })
      const wire = yield* decoded(StandingOnWire, step)(said)
      const pullRequest = wire.data.repository.pullRequest
      return QueueStanding.make({
        head: pullRequest.headRefOid,
        position: O.map(pullRequest.mergeQueueEntry, (entry) => entry.position),
        autoMerge: O.isSome(pullRequest.autoMergeRequest)
      })
    })

    const required: MergeGitHubShape["required"] = Effect.fn("MergeGitHub.required")(function* (
      number: PrNumber
    ): Effect.fn.Return<ReadonlyArray<CiJob>, RepoError> {
      const step = `Reading the checks #${number}'s base requires`
      // gh exits 0 with `--json` whatever the checks say, and fails with words on standard error when none has reported.
      const asked = yield* repo.run("gh", ["pr", "checks", `${number}`, "--required", "--json", "name,bucket"], {
        stdin: ""
      })
      const stderr = collapsedLine(asked.stderr)
      if (asked.code !== 0) {
        if (Str.includes("no required checks")(stderr) || Str.includes("no checks reported")(stderr)) return []
        return yield* RepoError.make({ path: "gh", message: `${step} failed (gh exited ${asked.code}): ${stderr}` })
      }
      const checks = yield* decoded(S.Array(RequiredCheckOnWire), step)(asked.stdout)
      return A.map(checks, (check) => CiJob.make({ name: check.name, state: requiredStateOf(check.bucket) }))
    })

    const watchRequired: MergeGitHubShape["watchRequired"] = Effect.fn("MergeGitHub.watchRequired")(function* (
      number: PrNumber
    ): Effect.fn.Return<void, RepoError> {
      // `gh pr checks --watch` exits non-zero when a check fails; what they ended as is read again by the gate.
      yield* repo.run("gh", ["pr", "checks", `${number}`, "--required", "--watch", "--interval", "30"], { stdin: "" })
    })

    /** Sends a mutation that names the pull request by its node id, and fails with gh's words when GitHub refuses it. */
    const mutated = Effect.fn("MergeGitHub.mutated")(function* (request: {
      readonly step: string
      readonly id: string
      readonly mutation: string
    }): Effect.fn.Return<void, RepoError> {
      yield* gh({
        step: request.step,
        args: ["api", "graphql", "-f", `id=${request.id}`, "-f", `query=${request.mutation}`],
        stdin: ""
      })
    })

    const disableAutoMerge: MergeGitHubShape["disableAutoMerge"] = (id) =>
      mutated({ step: "Taking back GitHub's auto-merge request", id, mutation: DISABLE_AUTO_MERGE_MUTATION })

    const dequeue: MergeGitHubShape["dequeue"] = (id) =>
      mutated({ step: "Taking the pull request out of the merge queue", id, mutation: DEQUEUE_MUTATION })

    const enqueue: MergeGitHubShape["enqueue"] = Effect.fn("MergeGitHub.enqueue")(function* (request: {
      readonly number: PrNumber
      readonly id: string
      readonly head: string
    }): Effect.fn.Return<number, RepoError> {
      const step = `Adding #${request.number} to the merge queue at ${Str.slice(0, 8)(request.head)}`
      // `-f`, not `-F`: a head of digits alone stays text. gh prints GraphQL's errors on standard output and exits 1.
      const asked = yield* repo.run(
        "gh",
        ["api", "graphql", "-f", `id=${request.id}`, "-f", `oid=${request.head}`, "-f", `query=${ENQUEUE_MUTATION}`],
        { stdin: "" }
      )
      const stderr = collapsedLine(asked.stderr)
      const read = yield* Effect.result(decoded(EnqueueOnWire, step)(asked.stdout))
      if (Result.isFailure(read)) {
        if (asked.code === 0) return yield* read.failure
        return yield* RepoError.make({ path: "gh", message: `${step} failed (gh exited ${asked.code}): ${stderr}` })
      }
      const answer = read.success
      const entry = O.flatMap(answer.data, (data) =>
        O.flatMap(data.enqueuePullRequest, (payload) => payload.mergeQueueEntry)
      )
      if (O.isSome(entry)) return entry.value.position
      const errors = A.join(
        A.map(answer.errors, (error) => collapsedLine(error.message)),
        "; "
      )
      const said = Str.isNonEmpty(errors)
        ? errors
        : Str.isNonEmpty(stderr)
          ? stderr
          : "no merge queue entry, and no error"
      return yield* RepoError.make({ path: "gh", message: `${step} failed (gh exited ${asked.code}): ${said}` })
    })

    const watch: MergeGitHubShape["watch"] = Effect.fn("MergeGitHub.watch")(function* (
      runId: number
    ): Effect.fn.Return<void, RepoError> {
      // `gh run watch` exits non-zero when the run fails; what it ended as is read again by the gate.
      yield* repo.run("gh", ["run", "watch", `${runId}`, "--interval", "30"], { stdin: "" })
    })

    const merge: MergeGitHubShape["merge"] = Effect.fn("MergeGitHub.merge")(function* (request: {
      readonly number: PrNumber
      readonly head: string
    }): Effect.fn.Return<MergeSubmission, RepoError> {
      const asked = yield* repo.run(
        "gh",
        ["pr", "merge", `${request.number}`, "--merge", "--match-head-commit", request.head],
        { stdin: "" }
      )
      if (asked.code !== 0) {
        const said = collapsedLine(asked.stderr)
        return yield* RepoError.make({
          path: "gh",
          message: `Merging #${request.number} failed (gh exited ${asked.code}): ${said}`
        })
      }
      const step = `Reading #${request.number} after submitting its merge request`
      const said = yield* gh({
        step,
        args: ["pr", "view", `${request.number}`, "--json", "state,mergeCommit"],
        stdin: ""
      })
      const readback = yield* decoded(MergeReadback, step)(said)
      if (PullState.is.OPEN(readback.state)) return MergeSubmission.cases.Queued.make({})
      if (PullState.is.MERGED(readback.state) && O.isSome(readback.mergeCommit))
        return MergeSubmission.cases.Merged.make({ commit: readback.mergeCommit.value.oid })
      return yield* RepoError.make({
        path: "pr merge",
        message: `GitHub returned ${readback.state} without confirming a merge commit for #${request.number}. Check the pull request before retrying.`
      })
    })

    return MergeGitHub.of({
      target,
      prRun,
      mainRun,
      nightRun,
      landing,
      watch,
      standing,
      required,
      watchRequired,
      disableAutoMerge,
      dequeue,
      enqueue,
      merge
    })
  })
)
