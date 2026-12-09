/**
 * `pr merge <n>`: the merge gate. It reads the pull request, whether its base (`main`) has a merge queue, `main`'s last
 * finished push run and its last finished nightly run of everything, and the pull request's own run, and asks the gate (`mergeVerdict`). Where `main` has a merge queue it
 * adds the head to it with GitHub's enqueue, naming the head it checked, and the queue checks the head merged with the
 * current `main` before it lands; where it has none, a run that tested an older `main` is checked merged with the
 * current one here first, and the head is merged directly. It reports the result GitHub confirms.
 *
 * **Details**
 *
 * The one thing not to break: nothing is submitted unless the gate said `Merge` or `Queue`, or a check of the head
 * merged with the `main` there is now passed and `main` has not moved since, and every check the base requires has
 * passed on the head. An enqueue that does not end with the pull request in the merge queue (refused, failed or
 * interrupted) leaves nothing behind: the gate takes back GitHub's auto-merge request and the queue entry, and says so.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { MergeCheck } from "./MergeCheck.service.ts"
import { MergeGitHub } from "./MergeGitHub.service.ts"
import { mainRedFor, mendsOf, mergeVerdict, notMergeable, requiredHold, settledByStanding } from "./PrMerge.rules.ts"
import type { MergeTarget } from "./PrMerge.schema.ts"
import {
  MainLanding,
  MergeInput,
  MergeSubmission,
  MergeVerdict,
  RecheckOutcome,
  RequiredHold
} from "./PrMerge.schema.ts"
import type { PrNumber } from "./Provenance.schema.ts"

/** How many times `main` may move under the gate before it stops and says so. */
const ROUNDS = 3

/** How many times the gate waits for the pull request's run before it stops and says so. */
const WAITS = 6

const refused = (sentence: string) => RepoError.make({ path: "pr merge", message: sentence })

const short = (sha: string) => Str.slice(0, 8)(sha)

/** The refusal for a pull request whose head GitHub has is not the one named. */
const pushedSince = (heads: { readonly number: PrNumber; readonly now: string; readonly named: string }) =>
  refused(
    `#${heads.number}'s head is ${short(heads.now)}, not ${short(heads.named)}: it was pushed since. Read it again, then run this with its new head.`
  )

/**
 * Takes back what an enqueue the gate sent left behind when it did not end with the pull request in the merge queue:
 * GitHub's auto-merge request, which would queue it later without the gate, and the queue entry, and says what it took
 * back.
 */
const takenBack = Effect.fn("Pr.merge.takeBack")(function* (
  target: MergeTarget
): Effect.fn.Return<void, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const standing = yield* github.standing(target.number)
  if (standing.autoMerge) {
    yield* github.disableAutoMerge(target.id)
    yield* Console.log(
      `pr merge: took back the auto-merge request GitHub made of the enqueue of #${target.number}: nothing queues it without the gate.`
    )
  }
  if (O.isSome(standing.position)) {
    yield* github.dequeue(target.id)
    yield* Console.log(`pr merge: took #${target.number} out of the merge queue (place ${standing.position.value}).`)
  }
  if (!standing.autoMerge && O.isNone(standing.position))
    yield* Console.log(
      `pr merge: the enqueue of #${target.number} left nothing behind: no auto-merge request, and not in the merge queue.`
    )
})

/** Asks GitHub to queue the head, and reads where the pull request stands when GitHub turns the request down. */
const requested = Effect.fn("Pr.merge.ask")(function* (
  target: MergeTarget
): Effect.fn.Return<MergeSubmission, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const asked = yield* Effect.result(github.enqueue({ number: target.number, id: target.id, head: target.head }))
  if (Result.isSuccess(asked)) return MergeSubmission.cases.Queued.make({ position: O.some(asked.success) })
  // GitHub documents no words for the enqueue's refusals: where the pull request stands now tells a push or a queueing
  // since from any other refusal, which is said in GitHub's words, also when that second read fails.
  const after = yield* Effect.option(github.standing(target.number))
  const since = O.flatMap(after, (standing) => settledByStanding({ standing, head: target.head }))
  if (O.isSome(since)) return since.value
  return yield* asked.failure
})

/**
 * Adds the pull request to `main`'s merge queue at the head the gate checked, unless where it stands settles it first:
 * pushed since, or in the queue already. Once it has asked, any end but the pull request in the queue (a refusal, a
 * push since, a failure or an interrupt) takes back what the enqueue left (`takenBack`); when that fails too, it says
 * so with GitHub's words and the original end stands.
 */
const enqueued = Effect.fn("Pr.merge.enqueue")(function* (
  target: MergeTarget
): Effect.fn.Return<MergeSubmission, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const before = yield* github.standing(target.number)
  const settled = settledByStanding({ standing: before, head: target.head })
  if (O.isSome(settled)) return settled.value
  return yield* requested(target).pipe(
    Effect.onExit((exit) =>
      Exit.isSuccess(exit) && MergeSubmission.guards.Queued(exit.value)
        ? Effect.void
        : takenBack(target).pipe(
            Effect.catch((failure) =>
              Console.error(
                `pr merge: could not take back what the enqueue of #${target.number} left (${failure.message}). Check its auto-merge request and the merge queue by hand.`
              )
            )
          )
    )
  )
})

/**
 * `main`'s push run and its nightly run read again after the check here, which can take minutes: why `main` went red
 * meanwhile, unless the pull request mends it, or none.
 */
const redSince = Effect.fn("Pr.merge.redSince")(function* (input: {
  readonly number: number
  readonly mends: ReadonlyArray<string>
}): Effect.fn.Return<O.Option<string>, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const main = yield* github.mainRun
  const night = yield* github.nightRun
  return mainRedFor({ main, night, number: input.number, mends: input.mends })
})

/** The pull request, read and admitted: open, not a draft, into `main`, and at the head named when one is. */
const admitted = Effect.fn("Pr.merge.admitted")(function* (request: {
  readonly number: PrNumber
  readonly head: O.Option<string>
}): Effect.fn.Return<MergeTarget, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const target = yield* github.target(request.number)
  const why = notMergeable(target)
  if (O.isSome(why)) return yield* refused(why.value)
  if (O.isSome(request.head) && request.head.value !== target.head)
    return yield* pushedSince({ number: target.number, now: target.head, named: request.head.value })
  return target
})

/** The gate's verdict now: `main` as it is, its push run and its night, and the pull request's own run. */
const verdictNow = Effect.fn("Pr.merge.verdictNow")(function* (input: {
  readonly target: MergeTarget
  readonly mends: ReadonlyArray<string>
  readonly landing: MainLanding
}): Effect.fn.Return<MergeVerdict, RepoError, MergeGitHub | MergeCheck> {
  const github = yield* MergeGitHub
  const check = yield* MergeCheck
  const { target, mends, landing } = input
  const mainNow = yield* check.mainNow
  const main = yield* github.mainRun
  const night = yield* github.nightRun
  const run = yield* github.prRun(target.head)
  const verdict = mergeVerdict(
    MergeInput.make({ number: target.number, head: target.head, mends, run, main, night, mainNow, landing })
  )
  yield* Console.log(`pr merge: ${verdict.sentence}`)
  return verdict
})

/** Waits for the pull request's run to finish, or refuses when `--wait` was not given or the waits are spent. */
const waitedFor = Effect.fn("Pr.merge.waitedFor")(function* (input: {
  readonly verdict: MergeVerdict.Wait
  readonly wait: boolean
  readonly waits: number
}): Effect.fn.Return<void, RepoError, MergeGitHub> {
  if (!input.wait || input.waits >= WAITS) return yield* refused(input.verdict.sentence)
  const github = yield* MergeGitHub
  yield* github.watch(input.verdict.runId)
})

/**
 * The checks the base requires, whichever workflow runs them: GitHub makes an enqueue an auto-merge request while one
 * has not passed, so the gate submits nothing until all have. Refused on a red one, and on a running one when waiting
 * was not asked or the waits are spent; after one more wait for a running one, the waits so far; none once all passed.
 */
const waitedForRequired = Effect.fnUntraced(function* (input: {
  readonly target: MergeTarget
  readonly wait: boolean
  readonly waits: number
}): Effect.fn.Return<O.Option<number>, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const checks = yield* github.required(input.target.number)
  const hold = requiredHold({ number: input.target.number, head: input.target.head, checks })
  if (O.isNone(hold)) return O.none()
  yield* Console.log(`pr merge: ${hold.value.sentence}`)
  if (RequiredHold.guards.Red(hold.value) || !input.wait || input.waits >= WAITS)
    return yield* refused(hold.value.sentence)
  yield* github.watchRequired(input.target.number)
  return O.some(input.waits + 1)
})

/**
 * The check here of the head merged with the current `main`: refuses a conflict or a red task, then reads `main`'s
 * push run and its night again, which can have turned red during it, and `main` itself last. True when `main` moved,
 * so the gate checks again.
 */
const movedDuringCheck = Effect.fn("Pr.merge.movedDuringCheck")(function* (input: {
  readonly target: MergeTarget
  readonly mends: ReadonlyArray<string>
  readonly verdict: MergeVerdict.Recheck
}): Effect.fn.Return<boolean, RepoError, MergeGitHub | MergeCheck> {
  const check = yield* MergeCheck
  const { target, verdict } = input
  const outcome = yield* check.recheck({ number: target.number, head: target.head, from: verdict.from, to: verdict.to })
  if (RecheckOutcome.guards.Conflict(outcome))
    return yield* refused(
      `#${target.number} does not merge with main (${short(verdict.to)}): ${A.join(outcome.files, ", ")}. Merge main into the branch, push, and run this again.`
    )
  if (RecheckOutcome.guards.Red(outcome))
    return yield* refused(
      `#${target.number} merged with main (${short(verdict.to)}) fails the check here (exit ${outcome.code}); the output above names the task. Merge main into the branch, fix it, push, and run this again.`
    )
  // `main`'s runs are read before `main` itself, so `main` moving during those reads is seen too.
  const red = yield* redSince({ number: target.number, mends: input.mends })
  if (O.isSome(red)) return yield* refused(red.value)
  const after = yield* check.mainNow
  if (after !== verdict.to) {
    yield* Console.log(`pr merge: main moved to ${short(after)} during the check; checking again.`)
    return true
  }
  return false
})

/**
 * Submits the head, to the merge queue where `main` has one, which decides how it lands, and directly where it has
 * none, and says GitHub's result.
 */
const submitted = Effect.fn("Pr.merge.submitted")(function* (input: {
  readonly target: MergeTarget
  readonly landing: MainLanding
}): Effect.fn.Return<string, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const { target } = input
  const submit: Effect.Effect<MergeSubmission, RepoError, MergeGitHub> = MainLanding.match(input.landing, {
    Queue: () => enqueued(target),
    Direct: () => github.merge({ number: target.number, head: target.head })
  })
  const submission = yield* submit
  return yield* MergeSubmission.match(submission, {
    Merged: (merged): Effect.Effect<string, RepoError> =>
      Effect.succeed(`pr merge: #${target.number} merged at ${short(merged.commit)}.`),
    Queued: (queued): Effect.Effect<string, RepoError> =>
      queued.position.pipe(
        O.match({
          onNone: () =>
            `pr merge: Submitted #${target.number} at head ${short(target.head)}. GitHub still shows it open. Check the merge queue for the result.`,
          onSome: (position) =>
            `pr merge: #${target.number} is in the merge queue at place ${position}, at head ${short(target.head)}: the queue checks it merged with main before it lands. Check the merge queue for the result.`
        }),
        Effect.succeed
      ),
    HeadMoved: (moved): Effect.Effect<string, RepoError> =>
      Effect.fail(pushedSince({ number: target.number, now: moved.head, named: target.head }))
  })
})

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
  const target = yield* admitted(request)
  const mends = mendsOf(target.body)
  const landing = yield* github.landing(target.number)
  let rounds = 0
  let waits = 0
  while (rounds < ROUNDS) {
    const verdict = yield* verdictNow({ target, mends, landing })
    if (MergeVerdict.guards.Refuse(verdict)) return yield* refused(verdict.sentence)
    if (MergeVerdict.guards.Wait(verdict)) {
      yield* waitedFor({ verdict, wait: request.wait, waits })
      waits += 1
      continue
    }
    const heldWaits = yield* waitedForRequired({ target, wait: request.wait, waits })
    if (O.isSome(heldWaits)) {
      waits = heldWaits.value
      continue
    }
    // A `Recheck` goes round again when `main` moved during the check here; otherwise it is submitted, as `Merge`
    // and `Queue` are.
    if (MergeVerdict.guards.Recheck(verdict) && (yield* movedDuringCheck({ target, mends, verdict }))) {
      rounds += 1
      continue
    }
    return yield* submitted({ target, landing })
  }
  return yield* refused(
    `main moved ${ROUNDS} times while #${target.number} was being checked; run this again when merges are quieter.`
  )
})
