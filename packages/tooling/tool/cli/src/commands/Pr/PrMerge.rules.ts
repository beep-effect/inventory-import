/**
 * What the merge gate decides, with no GitHub and no git: a job's state from what GitHub says of it, the `main` a run
 * names in its step, the jobs a body says it mends, what a pull request's standing in the merge queue settles, what the
 * checks the base requires hold back, and the gate's answer for one pull request at one moment.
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
import type { CiJob, JobState, MergeInput, MergeTarget, QueueStanding } from "./PrMerge.schema.ts"
import { MainLanding, MainRun, MergeSubmission, MergeVerdict, PrRun, RequiredHold } from "./PrMerge.schema.ts"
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
  !CompletedJobStatus.is.completed(job.status) ? "Running" : A.contains(PASSING, job.conclusion) ? "Passed" : "Red"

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
 * @category getters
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
 * The gate's answer for one pull request at one moment. `main` red refuses unless the pull request mends one of its red
 * jobs; then the pull request's own run: none or red refuses, running waits; then the `main` it tested: the current one
 * merges; any other (or none named) goes to the merge queue where `main` has one, which checks the head merged with
 * the current `main` before it lands, and is checked merged with the current `main` here first where it has none.
 *
 * @category getters
 */
export const mergeVerdict = (input: MergeInput): MergeVerdict => {
  const { number, head, mends, mainNow } = input
  const mainRed = MainRun.match(input.main, {
    None: () => O.none<string>(),
    Found: (main) => {
      const red = inState("Red")(main.jobs)
      return A.isReadonlyArrayNonEmpty(red) && !A.some(red, (job) => A.contains(mends, job.name))
        ? O.some(
            `main is red on ${named(red)} (run ${main.runId}, on ${short(main.head)}): a merge now lands on a red main. ` +
              `Merge the pull request that mends it first; if #${number} is that one, add a line ` +
              `"Mends main: <the job's name>" to its body, then run this again.`
          )
        : O.none()
    }
  })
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
