/**
 * `orchestrator route <pr>`: read the pull request's body from GitHub and the role's record from `origin`, and say
 * who owns the pull request and how to reach it.
 *
 * **Details**
 *
 * The record is read even when the footer names the owner, since it is where a session's machine is known. A record
 * that cannot be read does not stop a footer's answer; it is said only when the register was needed. A helper's thread
 * is looked up with the T3 CLI before it is named as the one to reach, since a finished helper may be gone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { RepoError } from "../../Cli.errors.ts"
import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { findFooter } from "../Pr/Provenance.rules.ts"
import type { PrNumber } from "../Pr/Provenance.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"
import { routeOf } from "./Route.rules.ts"
import { RouteFinding } from "./Route.schema.ts"
import { ThreadSend } from "./ThreadSend.service.ts"

/** One finding settled: a helper's thread that cannot be found gives way to its root thread, and says so. */
const settledFinding = Effect.fn("Orchestrator.settledFinding")(function* (
  finding: RouteFinding
): Effect.fn.Return<ReadonlyArray<RouteFinding>, never, ThreadSend> {
  if (!RouteFinding.guards.Reach(finding) || O.isNone(finding.root)) return A.of(finding)
  const root = finding.root.value
  const threads = yield* ThreadSend
  return yield* threads.find(finding.threadId).pipe(
    Effect.match({
      onSuccess: () => A.of<RouteFinding>(finding),
      onFailure: (failed) =>
        A.make<[RouteFinding, RouteFinding]>(
          RouteFinding.cases.HelperLost.make({ threadId: finding.threadId, root, said: failed.said }),
          RouteFinding.cases.Reach.make({ threadId: root })
        )
    })
  )
})

/**
 * A route whose every thread to reach is there: a helper that is deleted, archived or unreadable gives way to the root
 * thread, with a line that says so. A thread that is not a helper's is not looked up.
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
