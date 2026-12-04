/**
 * `pr merge <n>`: the merge gate. It reads the pull request, `main`'s last finished run and the pull request's own run,
 * asks the gate (`mergeVerdict`), checks the head merged with the current `main` here when the run tested an older one,
 * and submits the checked head, reading `main` again first. It reports the result GitHub confirms.
 *
 * The one thing not to break: nothing merges unless the gate said `Merge`, or a check of the head merged with the
 * `main` there is now passed and `main` has not moved since.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { MergeCheck } from "./MergeCheck.service.ts"
import { MergeGitHub } from "./MergeGitHub.service.ts"
import { mendsOf, mergeVerdict, notMergeable } from "./PrMerge.rules.ts"
import { MergeInput, MergeVerdict, RecheckOutcome } from "./PrMerge.schema.ts"
import type { PrNumber } from "./Provenance.schema.ts"

/** How many times `main` may move under the gate before it stops and says so. */
const ROUNDS = 3

/** How many times the gate waits for the pull request's run before it stops and says so. */
const WAITS = 6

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
  let rounds = 0
  let waits = 0
  while (rounds < ROUNDS) {
    const mainNow = yield* check.mainNow
    const main = yield* github.mainRun
    const run = yield* github.prRun(target.head)
    const verdict = mergeVerdict(
      MergeInput.make({ number: target.number, head: target.head, mends, run, main, mainNow })
    )
    yield* Console.log(`pr merge: ${verdict.sentence}`)
    if (MergeVerdict.guards.Refuse(verdict)) return yield* refused(verdict.sentence)
    if (MergeVerdict.guards.Wait(verdict)) {
      if (!request.wait || waits >= WAITS) return yield* refused(verdict.sentence)
      waits += 1
      yield* github.watch(verdict.runId)
      continue
    }
    if (MergeVerdict.guards.Recheck(verdict)) {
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
    }
    const commit = yield* github.merge({ number: target.number, head: target.head })
    return O.match(commit, {
      onNone: () =>
        `pr merge: Submitted #${target.number} at head ${Str.slice(0, 8)(target.head)}. GitHub still shows it open. Check the merge queue for the result.`,
      onSome: (sha) => `pr merge: #${target.number} merged at ${Str.slice(0, 8)(sha)}.`
    })
  }
  return yield* refused(
    `main moved ${ROUNDS} times while #${target.number} was being checked; run this again when merges are quieter.`
  )
})
