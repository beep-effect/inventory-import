/**
 * The authority of a member and the limits of a delegated run.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { Actor } from "../Actor/Actor.context.ts"
import type { Published } from "./WorkItem.state.ts"
import { Proposer } from "./values/Proposer.value.ts"

/**
 * Both the member and any delegated run must be able to edit.
 *
 * @category predicates
 */
export const mayPropose = (actor: Actor) =>
  actor.role !== "viewer" && !O.exists(actor.agent, (run) => run.maxRole === "viewer")

/**
 * Only an administrator acting in person can sign a ruling.
 *
 * @category predicates
 */
export const mayRule = (actor: Actor) => actor.role === "admin" && O.isNone(actor.agent)

/**
 * A human reviewer accepted their own submission.
 *
 * @category predicates
 */
export const isSelfAccepted = (version: Published["versions"][number]) =>
  Proposer.guards.Person(version.proposer) && version.proposer.memberId === version.ruledBy
