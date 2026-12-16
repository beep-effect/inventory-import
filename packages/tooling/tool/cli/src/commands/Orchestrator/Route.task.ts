/**
 * `orchestrator route <pr>`: read the pull request's body from GitHub and the role's record from `origin`, and say
 * who owns the pull request and how to reach it.
 *
 * **Details**
 *
 * The record is read even when the footer names the owner, since it is where a session's machine is known. A record
 * that cannot be read does not stop a footer's answer; it is said only when the register was needed.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import type { RepoError } from "../../Cli.errors.ts"
import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { findFooter } from "../Pr/Provenance.rules.ts"
import type { PrNumber } from "../Pr/Provenance.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"
import { routeOf } from "./Route.rules.ts"
import type { RouteFinding } from "./Route.schema.ts"

/**
 * `orchestrator route <pr>`: the owning sessions from the pull request's footer, or the register's units that name it,
 * each with the call that reaches its thread.
 *
 * @category programs
 */
export const orchestratorRoute = Effect.fn("Orchestrator.route")(function* (
  number: PrNumber
): Effect.fn.Return<ReadonlyArray<RouteFinding>, RepoError, MergeGitHub | RoleStore> {
  const github = yield* MergeGitHub
  const target = yield* github.target(number)
  const store = yield* RoleStore
  const tip = yield* Effect.result(store.read)
  const record = tip.pipe(
    Result.map((read) => read.record),
    Result.mapError((failed) => failed.said)
  )
  return routeOf({ number, place: findFooter(target.body), record })
})
