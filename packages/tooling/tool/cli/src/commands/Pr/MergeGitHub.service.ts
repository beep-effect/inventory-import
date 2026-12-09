/**
 * What the merge gate asks GitHub, through `gh`: the pull request, its own run of CI on its head with that run's jobs
 * and the `main` it tested, `main`'s last finished push run, whether the pull request's base has a merge queue, a wait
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
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { collapsedLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { jobStateOf, requiredStateOf, testedMainOf } from "./PrMerge.rules.ts"
import type { MainLanding } from "./PrMerge.schema.ts"
import { CiJob, MainRun, MergeSubmission, MergeTarget, PrRun, QueueStanding } from "./PrMerge.schema.ts"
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
  /** `main`'s last finished push run of `ci.yml`, a cancelled one passed over. */
  readonly mainRun: Effect.Effect<MainRun, RepoError>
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
    state: S.String.pipe(S.annotateKey({ description: "OPEN, CLOSED or MERGED" })),
    isDraft: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a draft" })),
    baseRefName: S.String.pipe(S.annotateKey({ description: "The branch it merges into" }))
  }).pipe($I.annotate("TargetOnWire", { description: "A pull request as gh views it" }))
) {}

/** What GitHub reports after a merge request. */
class MergeReadback extends S.Opaque<MergeReadback, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.String.annotateKey({ description: "GitHub's pull request state after submission" }),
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

/** A step of a job, by name. */
class StepOnWire extends S.Opaque<StepOnWire, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String.pipe(S.annotateKey({ description: "The step's name, as the run shows it" })) }).pipe(
    $I.annotate("StepOnWire", { description: "A step of a job as gh views it" })
  )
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
export const MergeGitHubLive: Layer.Layer<MergeGitHub, never, Repo> = Layer.effect(
  MergeGitHub,
  Effect.gen(function* () {
    const repo = yield* Repo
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
        open: wire.state === "OPEN",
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

    const mainRun: MergeGitHubShape["mainRun"] = Effect.gen(function* () {
      const runs = yield* listed({
        step: "Listing main's finished push runs",
        filters: ["--branch", "main", "--event", "push", "--status", "completed", "--limit", "20"]
      })
      const last = A.findFirst(runs, (run) => run.conclusion !== "cancelled" && run.conclusion !== "skipped")
      if (O.isNone(last)) return MainRun.cases.None.make({})
      const jobs = yield* jobsOf(last.value.databaseId)
      return MainRun.cases.Found.make({
        runId: last.value.databaseId,
        head: last.value.headSha,
        jobs: jobsAsRead(jobs)
      })
    }).pipe(Effect.withSpan("MergeGitHub.mainRun"))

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
      if (readback.state === "OPEN") return MergeSubmission.cases.Queued.make({})
      if (readback.state === "MERGED" && O.isSome(readback.mergeCommit))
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
