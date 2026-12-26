/**
 * The merge fence: `pr merge` goes on for the session that owns the pull request, or for the session that holds the
 * current generation of the orchestrator role, and refuses every other session, naming the owners and the holder.
 *
 * **Details**
 *
 * The footer is read first, so an owner merges its own without the role's record being read at all. A session that
 * does not own the pull request needs the record: when it cannot be read, the merge is refused rather than let through.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { RepoError } from "../../Cli.errors.ts"
import type { MergeCheck } from "../Pr/MergeCheck.service.ts"
import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { mergeThroughGate } from "../Pr/PrMerge.task.ts"
import { findFooter, readTwin } from "../Pr/Provenance.rules.ts"
import type { PrNumber } from "../Pr/Provenance.schema.ts"
import { detectSession } from "../Pr/Session.task.ts"
import type { SessionSources } from "../Pr/SessionSources.service.ts"
import { mergeLeave, ownsPull } from "./Role.rules.ts"
import { RoleStore } from "./RoleStore.service.ts"

/** A refusal of the fence, said as the gate says its own. */
const fenced = (sentence: string) => RepoError.make({ path: "pr merge", message: sentence })

/**
 * Goes on when this session owns the pull request or holds the orchestrator role, and fails naming both otherwise.
 *
 * @category programs
 */
export const mergeFence = Effect.fn("Orchestrator.mergeFence")(function* (
  number: PrNumber
): Effect.fn.Return<void, RepoError, MergeGitHub | RoleStore | SessionSources> {
  const github = yield* MergeGitHub
  const target = yield* github.target(number)
  const footer = O.flatMap(findFooter(target.body), readTwin)
  const detected = yield* detectSession
  if (ownsPull({ footer, me: detected.facts })) return
  const store = yield* RoleStore
  const tip = yield* Effect.mapError(store.read, (failed) =>
    fenced(
      `#${number} is not this session's own, and the orchestrator role's record could not be read to see whether this session holds the role: ${failed.said}`
    )
  )
  const now = yield* DateTime.now
  const leave = mergeLeave({ number, footer, me: detected.facts, current: tip.record, now })
  if (Result.isFailure(leave)) return yield* fenced(leave.failure)
  yield* Console.log(
    `pr merge: #${number} is another session's; this session holds generation ${leave.success} of the orchestrator role, so it may merge it.`
  )
})

/**
 * The fence, then the merge gate: what `pr merge` runs, and what `orchestrator ready --queue` runs for each ready pull
 * request. It answers with the gate's sentence, and fails with the fence's or the gate's refusal.
 *
 * @category programs
 */
export const fencedMerge = Effect.fn("Orchestrator.fencedMerge")(function* (request: {
  readonly number: PrNumber
  readonly wait: boolean
  readonly head: O.Option<string>
}): Effect.fn.Return<string, RepoError, MergeGitHub | MergeCheck | RoleStore | SessionSources> {
  yield* mergeFence(request.number)
  return yield* mergeThroughGate(request)
})
