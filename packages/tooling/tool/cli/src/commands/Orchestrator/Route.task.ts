/**
 * `orchestrator route <pr>`: read the pull request's body from GitHub and the role's record from `origin`, and say
 * who owns the pull request and how to reach it.
 *
 * **Details**
 *
 * The record is read even when the footer names the owner, since it is where a session's machine is known. A record
 * that cannot be read does not stop a footer's answer; it is said only when the register was needed. Every thread is
 * looked up with the T3 CLI before it is named as one to reach, since a finished session may be gone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { RepoError } from "../../Cli.errors.ts"
import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { findFooter } from "../Pr/Provenance.rules.ts"
import type { PrNumber } from "../Pr/Provenance.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"
import { routeOf } from "./Route.rules.ts"
import { RouteFinding } from "./Route.schema.ts"
import { ThreadSend } from "./ThreadSend.service.ts"
import { ThreadGone } from "./Wake.errors.ts"

/** A thread with nothing in its place: gone is said, and one that could not be read stays, since it may answer later. */
const settledThread = Effect.fn("Orchestrator.settledThread")(function* (
  threadId: string
): Effect.fn.Return<RouteFinding, never, ThreadSend> {
  const threads = yield* ThreadSend
  const reach = RouteFinding.cases.Reach.make({ threadId })
  return yield* threads.find(threadId).pipe(
    Effect.as<RouteFinding>(reach),
    Effect.catchTags({
      ThreadGone: (gone) =>
        Effect.succeed<RouteFinding>(RouteFinding.cases.ThreadLost.make({ threadId, said: gone.said })),
      ThreadSendFailed: () => Effect.succeed<RouteFinding>(reach)
    })
  )
})

/**
 * One finding settled: a helper that cannot be found gives way to its root, and a thread that is gone is said to be. A
 * helper that only could not be read stays when its root is gone, since it may answer later and nobody else would.
 */
const settledFinding = Effect.fn("Orchestrator.settledFinding")(function* (
  finding: RouteFinding
): Effect.fn.Return<ReadonlyArray<RouteFinding>, never, ThreadSend> {
  if (!RouteFinding.guards.Reach(finding)) return A.of(finding)
  if (O.isNone(finding.root)) return yield* settledThread(finding.threadId).pipe(Effect.map(A.of))
  const root = finding.root.value
  const threads = yield* ThreadSend
  const helper = yield* Effect.result(threads.find(finding.threadId))
  if (Result.isSuccess(helper)) return A.of(finding)
  const lost = { threadId: finding.threadId, said: helper.failure.said }
  const instead = yield* settledThread(root)
  if (RouteFinding.guards.Reach(instead)) return [RouteFinding.cases.HelperLost.make({ ...lost, root }), instead]
  return S.is(ThreadGone)(helper.failure)
    ? [RouteFinding.cases.ThreadLost.make(lost), instead]
    : [RouteFinding.cases.Reach.make({ threadId: finding.threadId }), instead]
})

/**
 * A route whose every thread to reach is there: a helper that is deleted, archived or unreadable gives way to the root
 * thread, with a line that says so, and any other thread that is deleted or archived gives way to a line that says it
 * is gone. A thread that could not be read for another reason stays one to reach, and so does such a helper when its
 * root is gone.
 *
 * @category programs
 */
export const settledRoute = Effect.fn("Orchestrator.settledRoute")(function* (
  findings: ReadonlyArray<RouteFinding>
): Effect.fn.Return<ReadonlyArray<RouteFinding>, never, ThreadSend> {
  const settled = yield* Effect.forEach(findings, settledFinding, { concurrency: 1 })
  return A.flatten(settled)
})

/**
 * `orchestrator route <pr>`: the owning sessions from the pull request's footer, or the register's units that name it,
 * each with the call that reaches its thread.
 *
 * @category programs
 */
export const orchestratorRoute = Effect.fn("Orchestrator.route")(function* (
  number: PrNumber
): Effect.fn.Return<ReadonlyArray<RouteFinding>, RepoError, MergeGitHub | RoleStore | ThreadSend> {
  const github = yield* MergeGitHub
  const target = yield* github.target(number)
  const store = yield* RoleStore
  const tip = yield* Effect.result(store.read)
  const record = tip.pipe(
    Result.map((read) => read.record),
    Result.mapError((failed) => failed.said)
  )
  return yield* settledRoute(routeOf({ number, place: findFooter(target.body), record }))
})
