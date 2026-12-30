/**
 * What the merge gate decides, with no GitHub and no git: a job's state from what GitHub says of it, the `main` a run
 * names in its step, the jobs a body says it mends, what a pull request's standing in the merge queue settles, what the
 * checks the base requires hold back, which attempt of `main`'s runs speaks for it, and the gate's answer for one pull
 * request at one moment.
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
import * as O from "effect/Option"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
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

/** Whether a plan job ran the laws itself, as it does when documents alone changed. */
const ranLaws = (job: EndedJob): boolean =>
  A.some(job.steps, (step) => step.name === everyLaws && A.contains(["success", "failure"], step.conclusion))

/** The checks a job that passed proves: those its name holds, or, for a plan job, the laws it ran, if it ran any. */
const provedBy = (job: EndedJob): ReadonlyArray<string> => {
  if (job.conclusion !== "success") return []
  if (bareJobName(job.name) !== planningJob) return checksInJob(job.name)
  return ranLaws(job) ? [everyLaws] : []
}

/**
 * The checks that must pass in a later run before a red job stops counting: those its name holds. A plan that failed
 * at its laws waits for those laws; one that failed before them started no other job, so it waits for the domains.
 */
const owedBy = (job: EndedJob): ReadonlyArray<string> => {
  if (bareJobName(job.name) !== planningJob) return checksInJob(job.name)
  return [ranLaws(job) ? everyLaws : verificationJob]
}

/** An attempt that speaks for `main`, with its jobs. */
interface SpokenAttempt {
  readonly attempt: RunAttempt
  readonly jobs: ReadonlyArray<EndedJob>
}

/** A run's jobs that no later run has cleared: red, not only adding up, and with a check the later ones never passed. */
const stillRed = (input: {
  readonly jobs: ReadonlyArray<EndedJob>
  readonly since: ReadonlyArray<SpokenAttempt>
}): ReadonlyArray<EndedJob> => {
  const proved = A.flatMap(input.since, ({ jobs }) => A.flatMap(jobs, provedBy))
  return A.filter(
    input.jobs,
    (job) => jobStateOf(job) === "Red" && !addsUp(job) && !A.every(owedBy(job), (check) => A.contains(proved, check))
  )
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
 * `main`'s push runs that still say something once its last night is known, newest first: the newest, and those made
 * after the night when that ended green. A night runs every check on the `main` of its start, so a green one says that
 * whatever failed in a push before it passes since.
 *
 * @category getters
 */
export const sinceNight = (input: {
  readonly attempts: ReadonlyArray<RunAttempt>
  readonly night: O.Option<RunAttempt>
}): ReadonlyArray<RunAttempt> =>
  input.night.pipe(
    O.filter((night) => O.contains(night.conclusion, "success")),
    O.match({
      onNone: () => input.attempts,
      onSome: (green) => A.filter(input.attempts, (attempt, index) => index === 0 || attempt.runId > green.runId)
    })
  )

/**
 * How `main` stands from its push runs, newest first: the newest run, or, when that one is green, the newest older run
 * with a red job whose checks have not all passed since, holding those jobs alone.
 *
 * **Details**
 *
 * A push starts only the jobs its change reaches, and one of documents alone starts next to none, so a green run does
 * not say that what failed before it was mended. A check counts as passed since when a later run passed it, in whichever
 * job the plan packed it.
 *
 * **Gotchas**
 *
 * - A check renamed while it is red, or held by a job with another one no later push reaches, is never seen to pass here.
 *   A green night clears it (`sinceNight`), and `gh workflow run ci.yml --ref main` asks for one. A rerun of the red run
 *   checks the same commit, so it clears a flake alone.
 * - The plan can give a check fewer of its tasks and keep its name, so a later pass may be of fewer tasks than failed.
 *
 * @category getters
 */
export const mainRunOf = (spoken: ReadonlyArray<SpokenAttempt>): MainRun => {
  const read = ({ attempt, jobs }: SpokenAttempt) =>
    MainRun.cases.Found.make({
      runId: attempt.runId,
      head: attempt.head,
      jobs: A.flatMap(jobs, (job) =>
        reports(job) ? A.empty<CiJob>() : [CiJob.make({ name: job.name, state: jobStateOf(job) })]
      )
    })
  const older = A.map(spoken, ({ attempt, jobs }, index) => ({
    attempt,
    jobs: stillRed({ jobs, since: A.take(spoken, index) })
  }))
  const unmended = A.findFirst(older, ({ jobs }) => A.isReadonlyArrayNonEmpty(jobs))
  return A.head(spoken).pipe(
    O.map(read),
    O.match({
      onNone: () => MainRun.cases.None.make({}),
      onSome: (newest) =>
        A.isReadonlyArrayNonEmpty(inState("Red")(newest.jobs))
          ? newest
          : O.match(unmended, { onNone: () => newest, onSome: read })
    })
  )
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

/**
 * The refusal one run of `main` gives, the run called by `words` (its push run is "main"): none when it is green, or
 * when the pull request says it mends one of its red jobs.
 */
const redOn = (input: {
  readonly run: MainRun
  readonly words: string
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
            `${input.words} is red on ${named(red)} (run ${main.runId}, on ${short(main.head)}): a merge now lands on a red main. ` +
              `Merge the pull request that mends it first; if #${input.number} is that one, add a line ` +
              `"Mends main: <the job's name>" to its body, then run this again.`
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
  return redOn({ run: input.main, words: "main", number, mends }).pipe(
    O.orElse(() => redOn({ run: input.night, words: "main's nightly run of everything", number, mends }))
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
