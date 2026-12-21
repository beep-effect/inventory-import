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
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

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
export const opus = { model: "claude-opus-5-6", option: "effort=high", driver: "claudeAgent" }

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

/** Build the credit pass from the same model order. Antigravity has no credit adapter. */
const launchPasses = (request: LaunchRequest) => {
  const plans = A.map(launchOrder(request.efficiency), (tier) => ({ ...tier, credit: false }))
  if (request.subscriptionOnly === true) return plans
  const credits = A.map(
    A.filter(plans, (tier) => tier.driver !== neon.driver),
    (tier) => ({
      ...tier,
      credit: true,
      driver: tier.driver === fable.driver ? "grokc" : "grokx"
    })
  )
  return A.appendAll(plans, credits)
}

const acceptsPin = (pin: O.Option<string>) => (value: string) => O.isNone(pin) || pin.value === value

/** Compare the complete adapter mapping before ranking accounts within a tier. */
const supportsTier =
  (tier: Pick<LaunchCapability, "credit" | "driver" | "model" | "option">) => (route: LaunchCapability) =>
    route.credit === tier.credit &&
    route.driver === tier.driver &&
    route.model === tier.model &&
    route.option === tier.option

const orderedAccounts = (request: LaunchRequest) => {
  const provider = acceptsPin(O.fromUndefinedOr(request.provider))
  const model = acceptsPin(O.fromUndefinedOr(request.model))
  const binding = acceptsPin(O.fromUndefinedOr(request.binding))
  const allowed = A.filter(
    request.capabilities,
    (route) => provider(route.provider) && model(route.model) && binding(route.model)
  )
  const ranked = A.sort(allowed, byCapacity)
  return A.flatMap(launchPasses(request), (tier) =>
    A.dedupeWith(
      A.filter(ranked, supportsTier(tier)),
      (left: LaunchCapability, right: LaunchCapability) => left.plan === right.plan
    )
  )
}

const bindingConflict = (request: LaunchRequest) => {
  const model = O.fromUndefinedOr(request.model)
  const requested = O.isSome(model) ? model.value : (request.efficiency ? neon : astra).model
  return O.filter(O.fromUndefinedOr(request.binding), (bound) => bound !== requested)
}

const exhausted = (accounts: ReadonlyArray<LaunchCapability>) => {
  const resets = A.getSomes(A.map(accounts, (account) => account.reset))
  return A.isArrayNonEmpty(resets) ? `Wait until ${A.min(resets, Order.Number)}.` : "No compatible launch route."
}

/**
 * Pick once. A stale limit needs verification before moving past that tier.
 *
 * @category combinators
 */
export const selectLaunch = (request: LaunchRequest): Result.Result<LaunchCapability, string> => {
  const failure = O.fromUndefinedOr(request.ordinaryFailure)
  if (O.isSome(failure)) return Result.fail(failure.value)
  const conflict = bindingConflict(request)
  if (O.isSome(conflict)) return Result.fail(`Binding model ${conflict.value} conflicts with the requested launch.`)
  const accounts = orderedAccounts(request)
  const next = A.findFirst(accounts, (account) => account.remaining > 0 || account.stale)
  return O.match(next, {
    onNone: () => Result.fail(exhausted(accounts)),
    onSome: (account) =>
      account.remaining > 0
        ? Result.succeed(account)
        : Result.fail(`Verify stale limit on ${account.provider} before continuing.`)
  })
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
    ...R.getSomes(env),
    NO_COLOR: "1",
    CLAUDE_CODE_SAFE_MODE: "1"
  }))
)

/**
 * The subscription used by a tool-free documentation reader
 *
 * **Details**
 *
 * Active uses the signed-in CLI. Each named plan selects a local subscription wrapper.
 *
 * @see {@link SubscriptionPlan.Encoded} for the accepted configuration values
 * @category models
 */
export const SubscriptionPlan = LiteralKit(["Active", "Gmail", "Pm", "Oip", "Krieg"]).pipe(
  $I.annotate("SubscriptionPlan", { description: "The subscription used by a tool-free documentation reader" })
)
export type SubscriptionPlan = typeof SubscriptionPlan.Type
export declare namespace SubscriptionPlan {
  /**
   * The plan name supplied by the operator.
   *
   * @see {@link SubscriptionPlan} for how the reader selects a subscription
   * @category models
   */
  export type Encoded = SubscriptionPlan
}

interface LaunchInput {
  readonly auth: string
  readonly help: string
  readonly files: boolean
  readonly plan?: SubscriptionPlan
}

const isOptionalPlan = S.is(S.UndefinedOr(SubscriptionPlan))

const authenticated = (input: LaunchInput) => {
  const named = SubscriptionPlan.is(input.plan) && input.plan !== "Active"
  const method = named ? "oauth_token" : "claude.ai"
  return (
    !(named && input.files) &&
    O.exists(
      SubscriptionStatus.decode(input.auth),
      (value) => value.loggedIn && value.authMethod === method && value.apiProvider === "firstParty"
    )
  )
}

/**
 * Require first-party authentication and the installed controls before preparing any private input.
 * Only named {@link SubscriptionPlan} wrappers may use OAuth tokens for tool-free reviews.
 *
 * @category combinators
 */
export const subscriptionSession = (input: LaunchInput) => {
  if (!isOptionalPlan(input.plan)) return Result.fail("Unknown subscription plan.")
  if (!authenticated(input)) return Result.fail("A Claude Code subscription sign-in is required.")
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
