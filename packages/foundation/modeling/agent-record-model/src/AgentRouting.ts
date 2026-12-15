/**
 * Selection before a launch. Adapters supply only capabilities they can enforce locally.
 * A running thread belongs to its server's recovery policy.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

/**
 * Adapter options are paired with the model, never inherited from the previous account.
 *
 * @category constants
 */
export const astra = { model: "gpt-6.3-astra", option: "reasoningEffort=medium", driver: "codex" }
/**
 * The Antigravity orchestrator has no effort flag.
 *
 * @category constants
 */
export const neon = { model: "gemini-pro-orchestrator-neon", option: "", driver: "antigravity" }
/**
 * The first Claude tier, including native domain dispatch.
 *
 * @category constants
 */
export const fable = { model: "claude-fable-5-2", option: "effort=medium", driver: "claudeAgent" }
/**
 * The last subscription tier.
 *
 * @category constants
 */
export const opus = { model: "claude-opus-5-5", option: "effort=high", driver: "claudeAgent" }

/**
 * A verified model mapping on one local adapter. Aliases share a plan and its allowance.
 *
 * @category models
 */
export interface LaunchCapability {
  readonly provider: string
  readonly plan: string
  readonly driver: string
  readonly model: string
  readonly option: string
  readonly credit: boolean
  readonly remaining: number
  readonly reset: O.Option<number>
  readonly stale: boolean
}

/**
 * Constraints supplied before dispatch. A stale limit requires a fresh observation of that plan.
 *
 * @category models
 */
export interface LaunchRequest {
  readonly efficiency: boolean
  readonly capabilities: ReadonlyArray<LaunchCapability>
  readonly provider?: string
  readonly model?: string
  readonly binding?: string
  readonly subscriptionOnly?: boolean
  readonly ordinaryFailure?: string
}

/**
 * The objective is supplied by the caller. A CI assertion alone does not imply an efficiency request.
 *
 * @category getters
 */
export const launchOrder = (efficiency: boolean) =>
  efficiency ? [neon, astra, fable, opus] : [astra, neon, fable, opus]

const byCapacity = Order.mapInput(Order.Number, (route: LaunchCapability) => -route.remaining)

/**
 * Pick once. Exhaustion is the only reason to wait. A probe or a refusal never carries the work payload.
 *
 * @category combinators
 */
export const selectLaunch = (request: LaunchRequest): Result.Result<LaunchCapability, string> => {
  const failure = O.fromUndefinedOr(request.ordinaryFailure)
  const binding = O.fromUndefinedOr(request.binding)
  const model = O.fromUndefinedOr(request.model)
  const provider = O.fromUndefinedOr(request.provider)
  if (O.isSome(failure)) return Result.fail(failure.value)
  const requested = O.isSome(model) ? model.value : (request.efficiency ? neon : astra).model
  if (O.isSome(binding) && binding.value !== requested)
    return Result.fail(`Binding model ${binding.value} conflicts with the requested launch.`)
  const resets = A.empty<number>()
  for (const credit of request.subscriptionOnly === true ? [false] : [false, true]) {
    for (const tier of launchOrder(request.efficiency)) {
      if (O.isSome(model) && model.value !== tier.model) continue
      const matching = A.filter(
        request.capabilities,
        (route) =>
          route.credit === credit &&
          route.model === tier.model &&
          route.option === tier.option &&
          (O.isNone(provider) || route.provider === provider.value) &&
          (O.isNone(binding) || route.model === binding.value) &&
          route.driver === (credit ? (tier.driver === "claudeAgent" ? "grokc" : "grokx") : tier.driver)
      )
      const accounts = A.dedupeWith(
        A.sort(matching, byCapacity),
        (left: LaunchCapability, right: LaunchCapability) => left.plan === right.plan
      )
      for (const account of accounts) {
        if (account.remaining > 0) return Result.succeed(account)
        if (account.stale) return Result.fail(`Verify stale limit on ${account.provider} before continuing.`)
        if (O.isSome(account.reset)) resets.push(account.reset.value)
      }
    }
  }
  return Result.fail(
    A.isArrayNonEmpty(resets) ? `Wait until ${A.min(resets, Order.Number)}.` : "No compatible launch route."
  )
}

/**
 * Only the native Fable route enters Claude's domain agent. Other adapters receive the domain brief directly.
 *
 * @category combinators
 */
export const domainDispatch = (request: LaunchRequest) =>
  Result.map(selectLaunch(request), (route) => ({
    route,
    native: route.driver === fable.driver && Str.Equivalence(route.model, fable.model)
  }))

/**
 * The reviewed subscription adapter supports tool-free structured reviews and file-only assessments.
 * No other runner has demonstrated both isolation contracts.
 *
 * @category getters
 */
export const isolatedLaunch = (accounts: ReadonlyArray<LaunchCapability>) =>
  selectLaunch({
    efficiency: false,
    subscriptionOnly: true,
    capabilities: A.filter(accounts, (account) => account.driver === fable.driver && account.provider === "claude")
  })
