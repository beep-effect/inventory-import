/**
 * Selection before a launch. Adapters supply only capabilities they can enforce locally.
 * A running thread belongs to its server's recovery policy.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./internal/identity.ts"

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
      if (credit && tier.driver === neon.driver) continue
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

class SubscriptionStatus extends S.Opaque<SubscriptionStatus, { readonly brand: unique symbol }>()(
  S.Struct({
    loggedIn: S.Boolean.pipe(S.annotateKey({ description: "An active sign-in" })),
    authMethod: S.String.pipe(S.annotateKey({ description: "The active authentication route" })),
    apiProvider: S.String.pipe(S.annotateKey({ description: "The service receiving requests" }))
  }).pipe($I.annotate("SubscriptionStatus", { description: "First-party subscription authentication" }))
) {
  static readonly decode = S.decodeOption(S.fromJsonString(SubscriptionStatus))
}

/**
 * These are the only parent values an isolated session can inherit. Pass with extendEnv disabled.
 *
 * @category constants
 */
export const sessionEnvironment = Config.all({
  PATH: Config.option(Config.String("PATH")),
  HOME: Config.option(Config.String("HOME")),
  USER: Config.option(Config.String("USER")),
  LANG: Config.option(Config.String("LANG"))
}).pipe(
  Config.map((env) => ({
    PATH: O.getOrUndefined(env.PATH),
    HOME: O.getOrUndefined(env.HOME),
    USER: O.getOrUndefined(env.USER),
    LANG: O.getOrUndefined(env.LANG),
    NO_COLOR: "1",
    CLAUDE_CODE_SAFE_MODE: "1"
  }))
)

/**
 * Require first-party authentication and the installed controls before preparing any private input.
 * The bare CLI exposes one active subscription. T3 sessions cannot provide these isolation guarantees.
 *
 * @category combinators
 */
export const subscriptionSession = (input: {
  readonly auth: string
  readonly help: string
  readonly files: boolean
}) => {
  const status = SubscriptionStatus.decode(input.auth)
  if (
    !O.exists(
      status,
      (value) => value.loggedIn && value.authMethod === "claude.ai" && value.apiProvider === "firstParty"
    )
  )
    return Result.fail("A Claude Code subscription sign-in is required.")
  const controls = [
    "--restricted",
    "--safe-mode",
    "--setting-sources",
    "--no-session-persistence",
    "--no-chrome",
    "--tools",
    "--strict-mcp-config",
    "--mcp-config",
    "--effort",
    "--model"
  ]
  const required = input.files
    ? ["--add-dir", "--permission-mode"]
    : ["--json-schema", "--output-format", "--system-prompt"]
  const words = Str.split(/\s+|,/)(input.help)
  if (!A.every(A.appendAll(controls, required), (flag) => A.contains(words, flag)))
    return Result.fail("The installed adapter lacks required isolation controls.")
  const routes = A.map([fable, opus], (tier) => ({
    ...tier,
    provider: "claude",
    plan: "active",
    remaining: 1,
    reset: O.none<number>(),
    stale: false,
    credit: false
  }))
  return Result.map(isolatedLaunch(routes), (route) => ({
    model: route.model,
    args: [
      "--print",
      "--model",
      route.model,
      "--effort",
      Str.replace("effort=", "")(route.option),
      "--restricted",
      "--safe-mode",
      "--setting-sources",
      "",
      "--no-session-persistence",
      "--no-chrome",
      "--tools",
      input.files ? "Read,Glob,Grep,Edit,Write" : "",
      "--strict-mcp-config",
      "--mcp-config",
      '{"mcpServers":{}}'
    ]
  }))
}
