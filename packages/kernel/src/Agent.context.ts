/**
 * Agents act for a person. Server code that acts as an agent runs inside `asAgent(run)`: the request's `CurrentActor`
 * stays the signed-in person, `requireRole` checks both that person's role and the run's `maxRole`, and every audit
 * line written inside names the agent beside the person. Nothing an agent sends can change who it acts for.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import * as Span from "@beep/observability/Span"

import { AgentRun } from "./AgentRun.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * What `CurrentAgent` holds: the agent run, every field of `AgentRun` as it is.
 *
 * @category services
 */
export interface CurrentAgentShape extends AgentRun {}

/**
 * The agent acting in this request, when one is. Read with `Effect.serviceOption(CurrentAgent)`.
 *
 * @category services
 */
export class CurrentAgent extends Context.Service<CurrentAgent, CurrentAgentShape>()($I.id("CurrentAgent")) {}

/**
 * Runs `effect` as the agent in `run`, for the current actor, with its own span.
 *
 * @category combinators
 */
export const asAgent: {
  /**
   * Data-last. Attach one agent run to the effect in a pipe.
   *
   * **Example** (Read the agent supplied to a piped effect)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { CurrentAgent, asAgent } from "@inventory/kernel/Agent"
   * import { AgentRun } from "@inventory/kernel/AgentRun"
   *
   * const run = AgentRun.make({ agent: "Assistant", maxRole: "viewer" })
   * const readAgent = Effect.map(CurrentAgent, (agent) => agent.agent)
   *
   * Effect.runSync(readAgent.pipe(asAgent(run)))
   * // => "Assistant"
   * ```
   */
  (run: AgentRun): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, Exclude<R, CurrentAgent>>
  /**
   * Data-first. Supply the agent to an effect in one call.
   *
   * **Example** (Read the role cap for the current agent)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { CurrentAgent, asAgent } from "@inventory/kernel/Agent"
   * import { AgentRun } from "@inventory/kernel/AgentRun"
   *
   * const run = AgentRun.make({ agent: "Assistant", maxRole: "viewer" })
   * const maxRole = Effect.map(CurrentAgent, (agent) => agent.maxRole)
   *
   * const asMax = asAgent(maxRole, run)
   * Effect.runSync(asMax)
   * // => "viewer"
   * ```
   */
  <A, E, R>(effect: Effect.Effect<A, E, R>, run: AgentRun): Effect.Effect<A, E, Exclude<R, CurrentAgent>>
} = dual(2, <A, E, R>(effect: Effect.Effect<A, E, R>, run: AgentRun): Effect.Effect<A, E, Exclude<R, CurrentAgent>> => {
  const annotations = AgentRun.annotations(run)
  return effect.pipe(
    Effect.provideService(CurrentAgent, run),
    Span.logAnnotations(annotations),
    Span.before(annotations),
    Effect.withSpan("Agent.run")
  )
})
