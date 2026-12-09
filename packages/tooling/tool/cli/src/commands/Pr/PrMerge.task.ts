/**
 * `pr merge <n>`: the merge gate. It reads the pull request, whether its base (`main`) has a merge queue, `main`'s last
 * finished run and the pull request's own run, and asks the gate (`mergeVerdict`). Where `main` has a merge queue it
 * adds the head to it with GitHub's enqueue, naming the head it checked, and the queue checks the head merged with the
 * current `main` before it lands; where it has none, a run that tested an older `main` is checked merged with the
 * current one here first, and the head is merged directly. It reports the result GitHub confirms.
 *
 * **Details**
 *
 * The one thing not to break: nothing is submitted unless the gate said `Merge` or `Queue`, or a check of the head
 * merged with the `main` there is now passed and `main` has not moved since.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { MergeCheck } from "./MergeCheck.service.ts"
import { MergeGitHub } from "./MergeGitHub.service.ts"
import { mendsOf, mergeVerdict, notMergeable, settledByStanding } from "./PrMerge.rules.ts"
import type { MergeTarget } from "./PrMerge.schema.ts"
import { MainLanding, MergeInput, MergeSubmission, MergeVerdict, RecheckOutcome } from "./PrMerge.schema.ts"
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
 * Adds the pull request to `main`'s merge queue at the head the gate checked, unless where it stands settles it first:
 * pushed since, or in the queue already.
 */
const enqueued = Effect.fn("Pr.merge.enqueue")(function* (
  target: MergeTarget
): Effect.fn.Return<MergeSubmission, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const before = yield* github.standing(target.number)
  const settled = settledByStanding({ standing: before, head: target.head })
  if (O.isSome(settled)) return settled.value
  const asked = yield* Effect.result(github.enqueue({ number: target.number, id: target.id, head: target.head }))
  if (Result.isSuccess(asked)) return MergeSubmission.cases.Queued.make({ position: O.some(asked.success) })
  // GitHub documents no words for the enqueue's refusals: where the pull request stands now tells a push or a queueing
  // since from any other refusal, which is said in GitHub's words, also when that second read fails.
  const after = yield* Effect.option(github.standing(target.number))
  const since = O.flatMap(after, (standing) => settledByStanding({ standing, head: target.head }))
  if (O.isSome(since)) return since.value
  return yield* asked.failure
})

/** The pull request's target, refused when GitHub says it cannot merge or its head is not the one named. */
const gatedTarget = Effect.fnUntraced(function* (request: {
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

/** One more wait for the pull request's run, refused when waiting was not asked or the waits are spent. */
const waitedOnce = Effect.fnUntraced(function* (input: {
  readonly runId: number
  readonly sentence: string
  readonly wait: boolean
  readonly waits: number
}): Effect.fn.Return<number, RepoError, MergeGitHub> {
  if (!input.wait || input.waits >= WAITS) return yield* refused(input.sentence)
  const github = yield* MergeGitHub
  yield* github.watch(input.runId)
  return input.waits + 1
})

/**
 * Checks the head merged with `main` here: refused on a conflict or a red check, and true when `main` moved during
 * the check, so the gate reads it again.
 */
const movedDuringRecheck = Effect.fnUntraced(function* ({
  from,
  target,
  to
}: {
  readonly target: MergeTarget
  readonly from: O.Option<string>
  readonly to: string
}): Effect.fn.Return<boolean, RepoError, MergeCheck> {
  const check = yield* MergeCheck
  const outcome = yield* check.recheck({ number: target.number, head: target.head, from, to })
  if (RecheckOutcome.guards.Conflict(outcome))
    return yield* refused(
      `#${target.number} does not merge with main (${short(to)}): ${A.join(outcome.files, ", ")}. Merge main into the branch, push, and run this again.`
    )
  if (RecheckOutcome.guards.Red(outcome))
    return yield* refused(
      `#${target.number} merged with main (${short(to)}) fails the check here (exit ${outcome.code}); the output above names the task. Merge main into the branch, fix it, push, and run this again.`
    )
  const after = yield* check.mainNow
  if (after === to) return false
  yield* Console.log(`pr merge: main moved to ${short(after)} during the check; checking again.`)
  return true
})

/**
 * Submits the head, to the merge queue where `main` has one, which decides how it lands, and directly where it has
 * none, and says GitHub's result.
 */
const submitted = Effect.fnUntraced(function* ({
  landing,
  target
}: {
  readonly target: MergeTarget
  readonly landing: MainLanding
}): Effect.fn.Return<string, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const submit: Effect.Effect<MergeSubmission, RepoError, MergeGitHub> = MainLanding.match(landing, {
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
  const check = yield* MergeCheck
  const target = yield* gatedTarget(request)
  const mends = mendsOf(target.body)
  const landing = yield* github.landing(target.number)
  let rounds = 0
  let waits = 0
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
      waits = yield* waitedOnce({ runId: verdict.runId, sentence: verdict.sentence, wait: request.wait, waits })
      continue
    }
    if (
      MergeVerdict.guards.Recheck(verdict) &&
      (yield* movedDuringRecheck({ target, from: verdict.from, to: verdict.to }))
    ) {
      rounds += 1
      continue
    }
    // `Merge`, `Queue`, or a `Recheck` whose check here passed on the `main` there is now.
    return yield* submitted({ target, landing })
  }
  return yield* refused(
    `main moved ${ROUNDS} times while #${target.number} was being checked; run this again when merges are quieter.`
  )
})
