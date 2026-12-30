/**
 * What the merge gate decides, with no GitHub and no git: a job's state from what GitHub says of it, the `main` a run
 * names in its step, the jobs a body says it mends, what a pull request's standing in the merge queue settles, what the
 * checks the base requires hold back, which attempt of `main`'s runs speaks for it, whether a red job of an older run is
 * mended and whose kept turbo times say so, and the gate's answer for one pull request at one moment.
 *
 * **Details**
 *
 * The one thing not to break: `Merge` only when `main` is not red (or the pull request mends what is), every job of the
 * pull request's run passed, and that run tested the `main` there is now; `Queue` on the same terms but the last, and
 * only where `main` has a merge queue, which checks the head merged with the `main` there is then.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import type { TurboRun } from "../Check/CheckSummary.schema.ts"
import { bareJobName, checksInJob } from "../Check/CiPartition.schema.ts"
import { requiredNames } from "../Ci/Census.rules.ts"
import { planningJob } from "../Ci/Relevance.rules.ts"
import type { JobState, MergeInput, MergeTarget, QueueStanding, RunAttempt } from "./PrMerge.schema.ts"
import { CiJob, MainLanding, MainRun, MergeSubmission, MergeVerdict, PrRun, RequiredHold } from "./PrMerge.schema.ts"
import type { PrNumber } from "./Provenance.schema.ts"

/**
 * The name of the step of `ci.yml`'s `plan` job that names the `main` a pull request's run tested, before the commit.
 *
 * @category constants
 */
export const TESTED_MAIN_STEP = "The main this run tested, "

/**
 * The name of the step of `ci.yml`'s `parts` and `model` jobs that runs the turbo work of the checks a job holds.
 *
 * @category constants
 */
export const WORK_STEP = "The work the plan gives this runner"

/** The ends of a job that count as passed: a success, a skip (the change does not reach it) or a neutral end. */
const PASSING = ["success", "skipped", "neutral"]
// literal-case: GitHub's job status comes across the API in lowercase.
const CompletedJobStatus = LiteralKit(["completed"]).pipe(
  $I.annotate("CompletedJobStatus", { description: "The terminal status of a GitHub Actions job" })
)

/**
 * Whether GitHub's `status` of a job, a run or an attempt of one says it has finished.
 *
 * @category predicates
 */
export const isCompleted = (status: string): boolean => CompletedJobStatus.is.completed(status)

/**
 * A job's state from GitHub's `status` and `conclusion`: running until it is completed, then passed or red.
 *
 * **Example** (Treating a skipped job as complete)
 *
 * ```ts
 * import { jobStateOf } from "./PrMerge.rules.ts"
 *
 * jobStateOf({ status: "completed", conclusion: "skipped" }) // => "Passed"
 * ```
 *
 * @category getters
 */
export const jobStateOf = (job: { readonly status: string; readonly conclusion: string }): JobState =>
  !isCompleted(job.status) ? "Running" : A.contains(PASSING, job.conclusion) ? "Passed" : "Red"

/** The buckets of `gh pr checks` that count as passed: a pass, or a skip (the change does not reach it). */
const REQUIRED_PASSING = ["pass", "skipping"]

/**
 * A required check's state from the bucket `gh pr checks --json bucket` puts it in: running while it is pending,
 * passed on a pass or a skip, and red on a fail, a cancel or any bucket gh adds later.
 *
 * **Example** (Reading the buckets gh gives)
 *
 * ```ts
 * import { requiredStateOf } from "./PrMerge.rules.ts"
 *
 * requiredStateOf("pending") // => "Running"
 * requiredStateOf("cancel") // => "Red"
 * ```
 *
 * @category converting
 */
export const requiredStateOf = (bucket: string): JobState =>
  bucket === "pending" ? "Running" : A.contains(REQUIRED_PASSING, bucket) ? "Passed" : "Red"

/**
 * The `main` a run names, read from its steps' names: the step `TESTED_MAIN_STEP` followed by a full commit.
 *
 * **Example** (Reading a full commit ID from the checkout steps)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as O from "effect/Option"
 * import { testedMainOf } from "./PrMerge.rules.ts"
 *
 * const sha = Str.repeat(40)("a")
 * testedMainOf(["Run actions/checkout@v4", `The main this run tested, ${sha}`]) // => O.some(sha)
 * testedMainOf(["The main this run tested, abc"]) // => O.none()
 * ```
 *
 * @category getters
 */
export const testedMainOf = (stepNames: ReadonlyArray<string>): O.Option<string> =>
  A.findFirst(stepNames, Str.startsWith(TESTED_MAIN_STEP)).pipe(
    O.map((name) => Str.trim(Str.slice(TESTED_MAIN_STEP.length)(name))),
    O.filter((sha) => /^[0-9a-f]{40}$/.test(sha))
  )

/**
 * The jobs of `main` a pull request's body says it mends: each line `Mends main: <job>`, the job's name as the run
 * shows it.
 *
 * **Example** (Reading the named repairs from a PR description)
 *
 * ```ts
 * import { mendsOf } from "./PrMerge.rules.ts"
 *
 * mendsOf("Fixes the fold.\nMends main: The model's proofs") // => ["The model's proofs"]
 * ```
 *
 * @category getters
 */
export const mendsOf = (body: string): ReadonlyArray<string> =>
  A.flatMap(Str.split(/\r?\n/)(body), (line) => A.fromNullishOr(/^\s*Mends main:\s*(.+?)\s*$/.exec(line)?.[1]))

/**
 * What a pull request's standing settles, read before the gate asks GitHub to queue it and again after GitHub turns
 * the request down: a head other than the one submitted is `HeadMoved`, a place in the merge queue is `Queued`
 * whoever queued it, and neither settles nothing, so the gate asks, or says GitHub's refusal. GitHub documents the
 * pull request's `mergeQueueEntry`, not the words of the enqueue's refusals, so the standing decides, never a sentence.
 *
 * @category converting
 */
export const settledByStanding = (read: {
  readonly standing: QueueStanding
  readonly head: string
}): O.Option<MergeSubmission> =>
  read.standing.head !== read.head
    ? O.some(MergeSubmission.cases.HeadMoved.make({ head: read.standing.head }))
    : O.map(read.standing.position, (position) => MergeSubmission.cases.Queued.make({ position: O.some(position) }))

/** The ends of an attempt that say nothing of `main`: it was cancelled, or skipped, before its jobs could. */
const NO_VERDICT = ["cancelled", "skipped"]

/**
 * Whether an attempt of a run of `main` settled: it finished and was not cancelled or skipped, so its jobs say how
 * `main` stands. One still running, or one cancelled before its jobs began, did not. One cancelled with a job stopped at
 * its work did, and that job is red: GitHub ends a run so when a job runs out of its time. So did one cancelled after a
 * job of it failed.
 *
 * @category predicates
 */
export const settled = (attempt: RunAttempt): boolean =>
  attempt.finished &&
  (attempt.cutOff || O.exists(attempt.conclusion, (conclusion) => !A.contains(NO_VERDICT, conclusion)))

/** A job as a run ends it: its name, its state and end in GitHub's words, and the steps it reached. */
interface EndedJob {
  readonly name: string
  readonly status: string
  readonly conclusion: string
  readonly steps: ReadonlyArray<{ readonly name: string; readonly conclusion: string }>
}

/** How the names of the night's jobs that only report begin. No merge waits for one, however it ends. */
const REPORTING = [
  "Reading for the weekly CI relevance report",
  "Weekly CI relevance",
  "Report the night on main",
  "Fallow similar code, part"
]

const reports = (job: EndedJob): boolean => A.some(REPORTING, (start) => Str.startsWith(start)(bareJobName(job.name)))
const addsUp = (job: EndedJob): boolean => A.contains(requiredNames, bareJobName(job.name))

/**
 * Whether a cancelled attempt says all the same that `main` is red: a job of it was stopped at its work, or had failed
 * before the rest was cancelled. A job cancelled while it waited for a runner reached no step.
 *
 * **Gotchas**
 *
 * The two required names only add up the other jobs and run whatever became of those, so their failure in a run
 * cancelled while it waited says nothing. Nor does a job of the night that only reports.
 *
 * @category predicates
 */
export const stoppedAtWork = (jobs: ReadonlyArray<EndedJob>): boolean =>
  A.some(jobs, (job) => {
    if (addsUp(job) || reports(job)) return false
    return job.conclusion === "cancelled" ? A.isReadonlyArrayNonEmpty(job.steps) : jobStateOf(job) === "Red"
  })

const verificationJob = "Domain verification"

/**
 * The laws every change runs, documents included, as the plan's table names them. When documents alone changed they are
 * a step of the plan job under the same name, and no job of their own.
 */
const everyLaws = "The root laws"

/** The laws of the documentation, which the plan job has a step for, under the name of their check. No plan asks for that step today. */
const documentationLaws = "The documentation laws"

/** The checks of laws a plan job ran itself and that ended so, as it runs them when documents alone changed. */
const lawsEnded = (input: {
  readonly job: EndedJob
  readonly conclusions: ReadonlyArray<string>
}): ReadonlyArray<string> =>
  A.filter([everyLaws, documentationLaws], (laws) =>
    A.some(input.job.steps, (step) => step.name === laws && A.contains(input.conclusions, step.conclusion))
  )

/** The checks a job that passed proves: those its name holds, or, for a plan job, the laws it ran, if it ran any. */
const provedBy = (job: EndedJob): ReadonlyArray<string> => {
  if (job.conclusion !== "success") return []
  if (bareJobName(job.name) !== planningJob) return checksInJob(job.name)
  return lawsEnded({ job, conclusions: ["success"] })
}

/**
 * The checks that must pass in a later run before a red job stops counting: those its name holds. A plan that failed
 * at its laws waits for the laws that failed; one that failed before them started no other job, so it waits for the
 * domains. One that failed at a step after its laws, which passed, waits for all it ran.
 */
const owedBy = (job: EndedJob): ReadonlyArray<string> => {
  if (bareJobName(job.name) !== planningJob) return checksInJob(job.name)
  const failed = lawsEnded({ job, conclusions: ["failure"] })
  const passed = lawsEnded({ job, conclusions: ["success"] })
  const owing = A.isReadonlyArrayNonEmpty(failed) ? failed : passed
  return A.isReadonlyArrayNonEmpty(owing) ? owing : [verificationJob]
}

/** An attempt that speaks for `main`, with its jobs. */
interface SpokenAttempt {
  readonly attempt: RunAttempt
  readonly jobs: ReadonlyArray<EndedJob>
}

/**
 * The tasks a job's kept turbo summaries name, by turbo's id: those that failed, and those that passed, run or replayed.
 *
 * @category models
 */
export interface KeptTasks {
  readonly failed: ReadonlyArray<string>
  readonly passed: ReadonlyArray<string>
}

/**
 * The tasks of a job's turbo runs that failed, and those that passed in each of the runs that held them. A task turbo
 * replayed passed. One turbo could not start has no exit code and failed; one it never came to is in neither list.
 *
 * @category converting
 */
export const keptTasksOf = (runs: ReadonlyArray<TurboRun>): KeptTasks => {
  const tasks = A.flatMap(runs, (run) => run.tasks)
  const endedSo = (passed: boolean) =>
    A.dedupe(
      A.map(
        A.filter(tasks, ({ execution }) => O.exists(execution, ({ exitCode }) => O.contains(exitCode, 0) === passed)),
        ({ taskId }) => taskId
      )
    )
  const failed = endedSo(false)
  return { failed, passed: A.difference(endedSo(true), failed) }
}

/**
 * A job of an attempt of a run, by the name GitHub shows.
 *
 * @category models
 */
export interface JobRef {
  readonly runId: number
  readonly attempt: number
  readonly name: string
}

/**
 * A job's key in `KeptReadings`.
 *
 * @category converting
 */
export const jobKey = (job: JobRef): string => `${job.runId}-${job.attempt} ${job.name}`

/**
 * What was read of the turbo times jobs kept, by `jobKey`: none for a job whose times could not be read.
 *
 * @category models
 */
export type KeptReadings = HashMap.HashMap<string, O.Option<KeptTasks>>

/** A job with the attempt it belongs to. */
interface AttemptJob {
  readonly attempt: RunAttempt
  readonly job: EndedJob
}

const refOf = ({ attempt, job }: AttemptJob): JobRef => ({
  runId: attempt.runId,
  attempt: attempt.attempt,
  name: job.name
})

/** What was read of a job's kept times: none when they could not be read, and when nobody asked. */
const readingOf = (input: { readonly at: AttemptJob; readonly kept: KeptReadings }): O.Option<KeptTasks> =>
  input.kept.pipe(HashMap.get(jobKey(refOf(input.at))), O.flatten)

/**
 * How a job's step of turbo work ended, in GitHub's words. None for a job that never came to it, and for one that has no
 * such step: the plan, the laws, the domains.
 */
const workEnd = (job: EndedJob): O.Option<string> =>
  A.findFirst(job.steps, (step) => step.name === WORK_STEP).pipe(
    O.map((step) => step.conclusion),
    O.filter((conclusion) => conclusion !== "skipped")
  )

/** Whether a step was stopped before it ended: cancelled with its job, or left with no end by a lost runner. */
const isStopped = ({ conclusion }: { readonly conclusion: string }): boolean =>
  conclusion === "cancelled" || Str.isEmpty(conclusion)

/** The steps beside a job's turbo work that failed. */
const failedSteps = (job: EndedJob): ReadonlyArray<string> =>
  A.map(
    A.filter(job.steps, (step) => step.name !== WORK_STEP && !isStopped(step) && !A.contains(PASSING, step.conclusion)),
    (step) => step.name
  )

/** What later runs must show before a red job stops counting. */
interface Owed {
  /** The checks some later job must pass, by name. */
  readonly checks: ReadonlyArray<string>
  /** The steps that must succeed in a later job of the same check. */
  readonly steps: ReadonlyArray<string>
  /** The turbo tasks that must pass in a later job of the same check; none when nobody can tell what else is owed. */
  readonly tasks: O.Option<ReadonlyArray<string>>
}

/**
 * The turbo tasks that failed in a job whose work ended so: none known when the step was stopped or its times could not
 * be read, and when the times name no failure though the step failed.
 */
const failedTasks = (input: {
  readonly end: string
  readonly reading: O.Option<KeptTasks>
}): O.Option<ReadonlyArray<string>> => {
  if (input.end === "success") return O.some([])
  if (input.end !== "failure") return O.none()
  return input.reading.pipe(
    O.map(({ failed }) => failed),
    O.filter(A.isReadonlyArrayNonEmpty)
  )
}

/**
 * What a red job owes: its checks by name, or, once it came to its turbo work, the tasks and steps that failed. The
 * steps after one that was stopped never ran, and GitHub shows them as it shows the steps the plan left out, so nobody
 * can tell what a stopped job owes.
 */
const owed = (input: { readonly at: AttemptJob; readonly kept: KeptReadings }): Owed => {
  const { job } = input.at
  const byName: Owed = { checks: owedBy(job), steps: [], tasks: O.some([]) }
  return O.match(workEnd(job), {
    onNone: () => byName,
    onSome: (end) => {
      const steps = failedSteps(job)
      const tasks =
        job.conclusion === "cancelled" || A.some(job.steps, isStopped)
          ? O.none<ReadonlyArray<string>>()
          : failedTasks({ end, reading: readingOf(input) })
      const nothing = A.isReadonlyArrayEmpty(steps) && O.exists(tasks, A.isReadonlyArrayEmpty)
      return nothing ? byName : { checks: [], steps, tasks }
    }
  })
}

/**
 * The later jobs that came to their work and hold one of a red job's checks, in whichever job the plan packed it. A red
 * one counts too: the push that mended one task may have broken another, and the next may run that other alone.
 */
const laterJobs = (input: {
  readonly job: EndedJob
  readonly since: ReadonlyArray<SpokenAttempt>
}): ReadonlyArray<AttemptJob> => {
  const checks = checksInJob(input.job.name)
  return A.flatMap(input.since, ({ attempt, jobs }) =>
    A.map(
      A.filter(
        jobs,
        (job) => O.isSome(workEnd(job)) && A.some(checksInJob(job.name), (check) => A.contains(checks, check))
      ),
      (job) => ({ attempt, job })
    )
  )
}

/** Whether each of the names owed is among those that passed. */
const allIn =
  (passed: ReadonlyArray<string>) =>
  (names: ReadonlyArray<string>): boolean =>
    A.every(names, (name) => A.contains(passed, name))

/** A red job no later run has cleared, and whether kept times that could not be read are why. */
interface Unmended {
  readonly job: EndedJob
  readonly unread: boolean
}

/** Where a red job stands after the runs since: none once they show all it owes. */
const unmendedBy = (input: {
  readonly at: AttemptJob
  readonly since: ReadonlyArray<SpokenAttempt>
  readonly kept: KeptReadings
}): O.Option<Unmended> => {
  const { at, since, kept } = input
  const { checks, steps, tasks } = owed({ at, kept })
  const later = laterJobs({ job: at.job, since })
  const readings = A.map(later, (one) => readingOf({ at: one, kept }))
  const tasksPassed = O.exists(tasks, allIn(A.flatMap(A.getSomes(readings), ({ passed }) => passed)))
  const stepsPassed = allIn(
    A.flatMap(later, ({ job }) =>
      A.map(
        A.filter(job.steps, (step) => step.conclusion === "success"),
        (step) => step.name
      )
    )
  )(steps)
  const checksPassed = allIn(A.flatMap(since, ({ jobs }) => A.flatMap(jobs, provedBy)))(checks)
  if (checksPassed && stepsPassed && tasksPassed) return O.none()
  const unknown = O.isNone(tasks) || A.some(readings, O.isNone)
  return O.some({ job: at.job, unread: !tasksPassed && unknown && A.isReadonlyArrayNonEmpty(later) })
}

const isRed = (job: EndedJob): boolean => jobStateOf(job) === "Red" && !reports(job)

/** The red jobs of an attempt that say something of `main`: those that only add up the others are left out. */
const redJobs = ({ attempt, jobs }: SpokenAttempt): ReadonlyArray<AttemptJob> =>
  A.map(
    A.filter(jobs, (job) => isRed(job) && !addsUp(job)),
    (job) => ({ attempt, job })
  )

/** Whether an attempt holds a red job, one that only adds up the others too. */
const holdsRed = ({ jobs }: SpokenAttempt): boolean => A.some(jobs, isRed)

/** Whether an attempt ended red and lists no red job to say why, as when GitHub could not read the workflow. */
const isUnexplained = ({ attempt, jobs }: SpokenAttempt): boolean =>
  O.exists(attempt.conclusion, (conclusion) => !A.contains([...PASSING, ...NO_VERDICT], conclusion)) &&
  !A.some(jobs, (job) => jobStateOf(job) === "Red")

/** What the gate names where a run ended red and lists no red job. */
const unexplainedJob = CiJob.make({ name: "the run itself, which lists no red job", state: "Red" })

/** The jobs whose kept times decide whether one red job is mended: its own first, then the later ones of its checks. */
const readingsFor = (input: {
  readonly at: AttemptJob
  readonly since: ReadonlyArray<SpokenAttempt>
  readonly kept: KeptReadings
}): ReadonlyArray<AttemptJob> => {
  const later = laterJobs({ job: input.at.job, since: input.since })
  if (!O.contains(workEnd(input.at.job), "failure") || A.isReadonlyArrayEmpty(later)) return []
  if (!HashMap.has(input.kept, jobKey(refOf(input.at)))) return [input.at]
  return O.isSome(owed(input).tasks) ? later : []
}

/**
 * The jobs whose kept turbo times are still to be read before `mainRunOf` can answer, given those read so far: ask,
 * read, and ask again until it names none.
 *
 * **Details**
 *
 * None while the newest run is red, which speaks for itself, and none of an older red job no later job shares a check
 * with. The later jobs are named once the red job's own times say which tasks failed.
 *
 * @category getters
 */
export const readingsWanted = (input: {
  readonly spoken: ReadonlyArray<SpokenAttempt>
  readonly kept: KeptReadings
}): ReadonlyArray<JobRef> => {
  const { spoken, kept } = input
  if (O.exists(A.head(spoken), (newest) => holdsRed(newest) || isUnexplained(newest))) return []
  const wanted = A.flatMap(spoken, (one, index) =>
    A.flatMap(redJobs(one), (at) => readingsFor({ at, since: A.take(spoken, index), kept }))
  )
  const refs = A.filter(A.map(wanted, refOf), (ref) => !HashMap.has(kept, jobKey(ref)))
  return A.dedupeWith(refs, (one, other) => jobKey(one) === jobKey(other))
}

/**
 * The runs whose jobs say how `main` stands, of its push runs newest first: back to the oldest that ended red, or the
 * newest alone when none did.
 *
 * @category getters
 */
export const runsToRead = (attempts: ReadonlyArray<RunAttempt>): ReadonlyArray<RunAttempt> =>
  A.findLastIndex(
    attempts,
    (attempt) => attempt.cutOff || !O.exists(attempt.conclusion, (conclusion) => A.contains(PASSING, conclusion))
  ).pipe(
    O.getOrElse(() => 0),
    (oldest) => A.take(attempts, oldest + 1)
  )

/**
 * Whether every check passed in a night that ended. A cancelled one never says so: the jobs it did not come to are shown
 * as those the plan left out are. Nor does one that failed and lists no red job, not even one that only reports.
 *
 * @category predicates
 */
export const passedEveryCheck = (night: SpokenAttempt): boolean =>
  O.exists(
    night.attempt.conclusion,
    (conclusion) => conclusion === "success" || (conclusion === "failure" && !holdsRed(night) && !isUnexplained(night))
  )

/**
 * `main`'s push runs that still say something once its nights are known, newest first: the newest, and those made
 * after the last night in which every check passed. A night runs every check on the `main` of its start, so such a one
 * says that whatever failed in a push before it passes since, and a later night that is red for another reason does not
 * take that back. One that failed only in a job that reports and refuses nothing is such a night, as it is for the gate
 * that reads the night itself.
 *
 * @category getters
 */
export const sinceNight = (input: {
  readonly attempts: ReadonlyArray<RunAttempt>
  readonly nights: ReadonlyArray<SpokenAttempt>
}): ReadonlyArray<RunAttempt> => {
  const green = A.filter(input.nights, passedEveryCheck)
  return A.filter(
    input.attempts,
    ({ runId }, index) => index === 0 || !A.some(green, (night) => night.attempt.runId > runId)
  )
}

/**
 * How `main` stands from its push runs, newest first: the newest run, or, when that one is green, the newest older run
 * with a red job that no later run has mended, holding those jobs alone.
 *
 * **Details**
 *
 * A push starts only the jobs its change reaches, and one of documents alone starts next to none, so a green run does
 * not say that what failed before it was mended. Nor does a later green job of the same check: the plan may have given
 * it fewer of the check's tasks. A task fails until one of its inputs changes, and the push that changes one runs it, so
 * a job red at its turbo work is mended once each task that failed there has passed in a later job of the same check,
 * run or replayed, whatever else is red in it. A step beside that work is mended where a step of its name succeeds in
 * such a job. The laws,
 * the plan and the domains are never given fewer tasks, and are mended where their check passes by name; so is a job that
 * failed before it came to its work.
 *
 * **Gotchas**
 *
 * - Nobody can tell what a job owes that was stopped at its turbo work or at a step after it, and times GitHub no longer
 *   holds or did not give mend nothing. Such a job stays red here and is named in `unread`.
 * - A check, task or step renamed while it is red, a task moved to another check, or a workspace removed, is never seen
 *   to pass here, and nor is a flake whose task no later push reaches. A green night clears each, as it does an unread
 *   one (`sinceNight`). A rerun of the red run checks the same commit, so it clears a flake alone. The refusal names
 *   both, since the pull request that mends the job may have landed already (`older`).
 * - A run that ended red and lists no red job, as when GitHub cannot read the workflow, is red by a name of its own.
 *   Nobody can tell what it would have checked, so no later push mends it: a green night does, or its own rerun.
 * - A job that failed before its work ran none of its tasks, so nothing is known of them: one that would have failed is
 *   not seen until a push or a night runs it.
 * - Where a job held several checks and one of them failed with no summary of turbo's, `ci work` left a file that says so,
 *   and the job's times count as ones nobody could read.
 *
 * @category getters
 */
export const mainRunOf = (input: {
  readonly spoken: ReadonlyArray<SpokenAttempt>
  readonly kept: KeptReadings
}): MainRun => {
  const { spoken, kept } = input
  const read = ({
    attempt,
    jobs,
    unread,
    older: passed
  }: SpokenAttempt & { readonly unread: ReadonlyArray<string>; readonly older: boolean }) =>
    MainRun.cases.Found.make({
      runId: attempt.runId,
      head: attempt.head,
      jobs: A.flatMap(jobs, (job) =>
        reports(job) ? A.empty<CiJob>() : [CiJob.make({ name: job.name, state: jobStateOf(job) })]
      ),
      unread,
      older: passed
    })
  /** Each run's red jobs that no later one mended, and a run that lists none though it ended red, whole. */
  const standing = A.map(spoken, (one, index) => {
    const isOlder = index > 0
    if (isUnexplained(one)) {
      const { head, runId } = one.attempt
      return O.some(MainRun.cases.Found.make({ runId, head, jobs: [unexplainedJob], unread: [], older: isOlder }))
    }
    const since = A.take(spoken, index)
    const left = A.flatMap(redJobs(one), (at) => O.toArray(unmendedBy({ at, since, kept })))
    if (!A.isReadonlyArrayNonEmpty(left)) return O.none()
    const unread = A.map(
      A.filter(left, (red) => red.unread),
      ({ job }) => job.name
    )
    return O.some(read({ attempt: one.attempt, jobs: A.map(left, ({ job }) => job), unread, older: isOlder }))
  })
  return O.match(A.head(spoken), {
    onNone: () => MainRun.cases.None.make({}),
    onSome: (newest) => {
      const alone = read({ ...newest, unread: [], older: false })
      return holdsRed(newest) ? alone : O.getOrElse(A.head(A.getSomes(standing)), () => alone)
    }
  })
}

/**
 * The attempts of an attempt's run before it, latest first: where the run stood before it ran again. None for a
 * first attempt.
 *
 * @category getters
 */
export const earlierAttempts = (attempt: RunAttempt): ReadonlyArray<number> =>
  attempt.attempt > 1 ? A.reverse(A.range(1, attempt.attempt - 1)) : A.empty()

/**
 * The attempt that speaks for `main`: of its runs, newest first, and of each run's attempts, latest first, the first
 * that settled. A red run that is running again, or whose rerun was cancelled, still speaks through the red attempt
 * before it, so only a run that settled green after it clears it; a first run still running speaks for nothing, and
 * the run before it does.
 *
 * @category getters
 */
export const speakingAttempt = (attempts: ReadonlyArray<RunAttempt>): O.Option<RunAttempt> =>
  A.findFirst(attempts, settled)

/**
 * Why a pull request is not one the gate merges, before any run is read.
 *
 * @category getters
 */
export const notMergeable = (target: MergeTarget): O.Option<string> =>
  !target.open
    ? O.some(`#${target.number} is not open.`)
    : target.draft
      ? O.some(`#${target.number} is a draft: mark it ready for review first (gh pr ready ${target.number}).`)
      : target.base !== "main"
        ? O.some(`#${target.number} merges into ${target.base}; the gate merges only into main.`)
        : O.none()

const short = (sha: string) => Str.slice(0, 8)(sha)
const named = (jobs: ReadonlyArray<CiJob>) =>
  A.join(
    A.map(jobs, (job) => `"${job.name}"`),
    ", "
  )
const inState = (state: JobState) => (jobs: ReadonlyArray<CiJob>) => A.filter(jobs, (job) => job.state === state)

/** Which red jobs nobody could tell mended or not, for want of the times turbo kept or because they were stopped. */
const unreadWords = (names: ReadonlyArray<string>): string =>
  A.isReadonlyArrayNonEmpty(names)
    ? ` What ${A.join(
        A.map(names, (name) => `"${name}"`),
        ", "
      )} still owes cannot be told in full: it was stopped, or it or a later run of its check kept no times of turbo's to read.`
    : ""

/**
 * How a red run is cleared when what failed in it was a flake, and an older one or a night, which no later push takes
 * the place of, when its mend has landed already.
 */
const clearedWords = ({ run, isNight }: { readonly run: MainRun.Found; readonly isNight: boolean }): string => {
  const flake = ` If it was a flake, \`gh run rerun ${run.runId} --failed\` clears it.`
  if (isNight) {
    return `${flake} If its mend has landed, \`gh workflow run ci.yml --ref main\` asks for a night of main as it is now.`
  }
  return run.older
    ? " A newer run is green, but what failed in this one has not been seen to pass since: a push runs only what its " +
        "change reaches. If its mend has landed, a green night clears it, and `gh workflow run ci.yml --ref main` asks " +
        `for one now; if it was a flake, \`gh run rerun ${run.runId} --failed\` does.`
    : flake
}

/**
 * The refusal one run of `main` gives, its nightly run of everything or its push run, which is called "main": none when it is green, or
 * when the pull request says it mends one of its red jobs.
 */
const redOn = (input: {
  readonly run: MainRun
  readonly isNight: boolean
  readonly number: number
  readonly mends: ReadonlyArray<string>
}): O.Option<string> =>
  MainRun.match(input.run, {
    None: () => O.none<string>(),
    Found: (main) => {
      const red = inState("Red")(main.jobs)
      return A.isReadonlyArrayNonEmpty(red) &&
        !A.some(red, (job) => A.some(input.mends, (mended) => bareJobName(mended) === bareJobName(job.name)))
        ? O.some(
            `${input.isNight ? "main's nightly run of everything" : "main"} is red on ${named(red)} (run ${main.runId}, on ${short(main.head)}): a merge now lands on a red main. ` +
              `Merge the pull request that mends it first; if #${input.number} is that one, add a line ` +
              `"Mends main: <the job's name>" to its body, then run this again.` +
              clearedWords({ run: main, isNight: input.isNight }) +
              unreadWords(main.unread)
          )
        : O.none()
    }
  })

/**
 * Why `main` is red for a pull request: its push run, then its nightly run of everything (a red night is `main` red),
 * each passed over when the pull request mends one of its red jobs. None when both are green or mended.
 *
 * @category getters
 */
export const mainRedFor = (input: {
  readonly main: MainRun
  readonly night: MainRun
  readonly number: number
  readonly mends: ReadonlyArray<string>
}): O.Option<string> => {
  const { number, mends } = input
  return redOn({ run: input.main, isNight: false, number, mends }).pipe(
    O.orElse(() => redOn({ run: input.night, isNight: true, number, mends }))
  )
}

/**
 * The gate's answer for one pull request at one moment. `main` red refuses unless the pull request mends one of its red
 * jobs, and so does `main`'s nightly run of everything when it is red (a red night is `main` red); then the pull
 * request's own run: none or red refuses, running waits; then the `main` it tested: the current one merges; any other
 * (or none named) goes to the merge queue where `main` has one, which checks the head merged with the current `main`
 * before it lands, and is checked merged with the current `main` here first where it has none.
 *
 * @category getters
 */
export const mergeVerdict = (input: MergeInput): MergeVerdict => {
  const { number, head, mends, mainNow } = input
  const mainRed = mainRedFor({ main: input.main, night: input.night, number, mends })
  if (O.isSome(mainRed)) return MergeVerdict.cases.Refuse.make({ sentence: mainRed.value })
  return PrRun.match(input.run, {
    None: () =>
      MergeVerdict.cases.Refuse.make({
        sentence: `#${number} has no CI run on its head ${short(head)} yet: push it, or wait for the run to start, then run this again.`
      }),
    Found: (run) => {
      const red = inState("Red")(run.jobs)
      if (A.isReadonlyArrayNonEmpty(red))
        return MergeVerdict.cases.Refuse.make({
          sentence: `#${number}'s run ${run.runId} on ${short(head)} is red on ${named(red)}: fix it and push. Every job counts, not only the two the rule on main requires.`
        })
      const running = inState("Running")(run.jobs)
      if (A.isReadonlyArrayNonEmpty(running) || A.isReadonlyArrayEmpty(run.jobs))
        return MergeVerdict.cases.Wait.make({
          runId: run.runId,
          sentence: `#${number}'s run ${run.runId} on ${short(head)} is still running${A.isReadonlyArrayNonEmpty(running) ? ` (${named(running)})` : ""}: pass --wait to wait for it, or run this again when it has finished.`
        })
      if (O.contains(run.testedMain, mainNow))
        return MergeVerdict.cases.Merge.make({
          sentence: `#${number}'s run ${run.runId} passed on ${short(head)} merged with main as it is now (${short(mainNow)}).`
        })
      return MainLanding.match(input.landing, {
        Queue: () =>
          MergeVerdict.cases.Queue.make({
            from: run.testedMain,
            to: mainNow,
            sentence: O.match(run.testedMain, {
              onNone: () =>
                `#${number}'s run ${run.runId} passed, but it does not name the main it tested: the merge queue checks ${short(head)} merged with main (${short(mainNow)}) before it lands.`,
              onSome: (tested) =>
                `#${number}'s run ${run.runId} passed on main as it was (${short(tested)}); main is at ${short(mainNow)} now, and the merge queue checks ${short(head)} merged with it before it lands.`
            })
          }),
        Direct: () =>
          MergeVerdict.cases.Recheck.make({
            from: run.testedMain,
            to: mainNow,
            sentence: O.match(run.testedMain, {
              onNone: () =>
                `#${number}'s run ${run.runId} passed, but it does not name the main it tested: checking ${short(head)} merged with main (${short(mainNow)}) here first.`,
              onSome: (tested) =>
                `#${number}'s run ${run.runId} passed on main as it was (${short(tested)}); main is at ${short(mainNow)} now: checking ${short(head)} merged with it here first.`
            })
          })
      })
    }
  })
}

/**
 * What the checks `main` requires say of the head before the gate submits it: red refuses, running waits, and every
 * one passed (or none reported) holds nothing back. GitHub turns an enqueue into an auto-merge request while one of them
 * has not passed, and that request queues the pull request later without the gate, so the gate submits only once all
 * have passed.
 *
 * @category getters
 */
export const requiredHold = (input: {
  readonly number: PrNumber
  readonly head: string
  readonly checks: ReadonlyArray<CiJob>
}): O.Option<RequiredHold> => {
  const { number, head, checks } = input
  const red = inState("Red")(checks)
  if (A.isReadonlyArrayNonEmpty(red))
    return O.some(
      RequiredHold.cases.Red.make({
        sentence: `#${number}'s required check ${named(red)} on ${short(head)} is red: GitHub would not queue it, and would keep the request to queue it later. Fix it or run it again, then run this again.`
      })
    )
  const running = inState("Running")(checks)
  if (A.isReadonlyArrayNonEmpty(running))
    return O.some(
      RequiredHold.cases.Running.make({
        sentence: `#${number}'s required check ${named(running)} on ${short(head)} is still running: an enqueue now would leave GitHub's request to queue it later, without the gate. Pass --wait to wait for it, or run this again when it has finished.`
      })
    )
  return O.none()
}
