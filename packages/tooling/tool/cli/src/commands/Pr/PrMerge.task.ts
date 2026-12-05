/**
 * `pr merge <n>`: the merge gate. It reads the pull request, whether its base (`main`) has a merge queue, `main`'s last
 * finished run and the pull request's own run, and asks the gate (`mergeVerdict`). When the run tested an older `main`,
 * it submits the head to the merge queue where `main` has one, which checks the head merged with the current `main`
 * before it lands, and checks that merge here first where it has none. It reports the result GitHub confirms, and with
 * `--wait` asks again, a minute apart, while GitHub turns the request down only because the pull request is not ready
 * for the merge queue yet (most often a check of it has not reported).
 *
 * The one thing not to break: nothing is submitted unless the gate said `Merge` or `Queue`, or a check of the head
 * merged with the `main` there is now passed and `main` has not moved since.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { MergeCheck } from "./MergeCheck.service.ts"
import { MergeGitHub } from "./MergeGitHub.service.ts"
import { mendsOf, mergeVerdict, notMergeable } from "./PrMerge.rules.ts"
import { MergeInput, MergeSubmission, MergeVerdict, RecheckOutcome } from "./PrMerge.schema.ts"
import type { PrNumber } from "./Provenance.schema.ts"

/** How many times `main` may move under the gate before it stops and says so. */
const ROUNDS = 3

/** How many times the gate waits for the pull request's run before it stops and says so. */
const WAITS = 6

/**
 * How many times the gate asks GitHub to merge while GitHub turns the request down only because the pull request is not
 * ready for the merge queue yet, and how long it waits before asking again: the same request a few minutes later goes
 * through.
 */
const SUBMITS = 5
const SUBMIT_SPACING = Duration.minutes(1)

const refused = (sentence: string) => RepoError.make({ path: "pr merge", message: sentence })

/**
 * Submits a pull request through the gate and reports GitHub's result, or says why it stopped.
 *
 * @category programs
 */
export const mergeThroughGate = Effect.fn("Pr.merge")(function* (request: {
  readonly number: PrNumber
  readonly wait: boolean
  readonly head: O.Option<string>
}): Effect.fn.Return<string, RepoError, MergeGitHub | MergeCheck> {
  const github = yield* MergeGitHub
  const check = yield* MergeCheck
  const target = yield* github.target(request.number)
  const why = notMergeable(target)
  if (O.isSome(why)) return yield* refused(why.value)
  if (O.isSome(request.head) && request.head.value !== target.head)
    return yield* refused(
      `#${target.number}'s head is ${Str.slice(0, 8)(target.head)}, not ${Str.slice(0, 8)(request.head.value)}: it was pushed since. Read it again, then run this with its new head.`
    )
  const mends = mendsOf(target.body)
  const landing = yield* github.landing(target.number)
  let rounds = 0
  let waits = 0
  let submits = 0
  let checkedOn = O.none<string>()
  while (rounds < ROUNDS) {
    const mainNow = yield* check.mainNow
    const main = yield* github.mainRun
    const run = yield* github.prRun(target.head)
    const verdict = mergeVerdict(
      MergeInput.make({ number: target.number, head: target.head, mends, run, main, mainNow, landing })
    )
    yield* Console.log(`pr merge: ${verdict.sentence}`)
    if (MergeVerdict.guards.Refuse(verdict)) return yield* refused(verdict.sentence)
    if (MergeVerdict.guards.Wait(verdict)) {
      if (!request.wait || waits >= WAITS) return yield* refused(verdict.sentence)
      waits += 1
      yield* github.watch(verdict.runId)
      continue
    }
    // A check here that passed on this `main` is not run again when the gate asks GitHub again.
    if (MergeVerdict.guards.Recheck(verdict) && !O.contains(checkedOn, verdict.to)) {
      const outcome = yield* check.recheck({
        number: target.number,
        head: target.head,
        from: verdict.from,
        to: verdict.to
      })
      if (RecheckOutcome.guards.Conflict(outcome))
        return yield* refused(
          `#${target.number} does not merge with main (${Str.slice(0, 8)(verdict.to)}): ${A.join(outcome.files, ", ")}. Merge main into the branch, push, and run this again.`
        )
      if (RecheckOutcome.guards.Red(outcome))
        return yield* refused(
          `#${target.number} merged with main (${Str.slice(0, 8)(verdict.to)}) fails the check here (exit ${outcome.code}); the output above names the task. Merge main into the branch, fix it, push, and run this again.`
        )
      const after = yield* check.mainNow
      if (after !== verdict.to) {
        rounds += 1
        yield* Console.log(`pr merge: main moved to ${Str.slice(0, 8)(after)} during the check; checking again.`)
        continue
      }
      checkedOn = O.some(verdict.to)
    }
    // `Merge`, `Queue`, or a `Recheck` whose check here passed on the `main` there is now: submit the head.
    const submission = yield* github.merge({ number: target.number, head: target.head })
    submits += 1
    // A `Queue` answer skipped the check here, so a merge that did not go through the queue is said as unchecked.
    if (MergeSubmission.guards.Merged(submission))
      return MergeVerdict.guards.Queue(verdict)
        ? `pr merge: #${target.number} merged at ${Str.slice(0, 8)(submission.commit)}, but directly, not through the merge queue: nothing checked ${Str.slice(0, 8)(target.head)} merged with main (${Str.slice(0, 8)(verdict.to)}) before it landed. Watch main's next run.`
        : `pr merge: #${target.number} merged at ${Str.slice(0, 8)(submission.commit)}.`
    if (MergeSubmission.guards.Queued(submission))
      return `pr merge: Submitted #${target.number} at head ${Str.slice(0, 8)(target.head)}. GitHub still shows it open. Check the merge queue for the result.`
    const pending = `GitHub did not take #${target.number}'s merge request yet: it is not ready for the merge queue, most often because a check of it has not reported (gh: ${submission.said}).`
    if (!request.wait)
      return yield* refused(`${pending} Run this again in a few minutes, or pass --wait to have it ask again.`)
    if (submits >= SUBMITS)
      return yield* refused(
        `${pending} It asked ${SUBMITS} times, a minute apart; look at the pull request's checks, then run this again.`
      )
    yield* Console.log(`pr merge: ${pending} Asking again in a minute.`)
    yield* Effect.sleep(SUBMIT_SPACING)
  }
  return yield* refused(
    `main moved ${ROUNDS} times while #${target.number} was being checked; run this again when merges are quieter.`
  )
})
