/**
 * Read only the local provider and headroom fields used for new T3 launches.
 * The two enrolled ChatGPT plans are the Gmail Pro plans. The primary shares the Claude Gmail label.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { LaunchCapability } from "@beep/agent-record-model/AgentRouting"
import { astra, domainDispatch, fable, neon, opus } from "@beep/agent-record-model/AgentRouting"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { SuccessorAccount } from "./Successor.schema.ts"

class LocalProvider extends S.Opaque<LocalProvider, { readonly brand: unique symbol }>()(
  S.Struct({
    enabled: S.OptionFromOptionalKey(S.Boolean).pipe(S.annotateKey({ description: "Explicitly enabled instance" })),
    driver: S.String.pipe(S.annotateKey({ description: "Provider adapter" }))
  }).pipe($I.annotate("LocalProvider", { description: "Enrollment visible to the local server" }))
) {}

class LocalSettings extends S.Opaque<LocalSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    providerInstances: S.Record(S.String, LocalProvider).pipe(
      S.annotateKey({ description: "Local provider instances by name" })
    )
  }).pipe($I.annotate("LocalSettings", { description: "Provider projection without settings or credentials" }))
) {}

class PlanLabel extends S.Opaque<PlanLabel, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.NonEmptyString.pipe(S.annotateKey({ description: "Local identity used only to join aliases" }))
  }).pipe($I.annotate("PlanLabel", { description: "Account identity in the local usage report" }))
) {}

class PlanUsage extends S.Opaque<PlanUsage, { readonly brand: unique symbol }>()(
  S.Struct({
    account: PlanLabel.pipe(S.annotateKey({ description: "Account in this pool" })),
    outcome: S.Unknown.pipe(S.annotateKey({ description: "Provider-specific plan details" }))
  }).pipe($I.annotate("PlanUsage", { description: "Account associated with the reading" }))
) {}

class PlanReading extends S.Opaque<PlanReading, { readonly brand: unique symbol }>()(
  S.Struct({
    usage: PlanUsage.pipe(S.annotateKey({ description: "Underlying plan" })),
    availability: S.String.pipe(S.annotateKey({ description: "Whether the plan can run" })),
    weeklyRemainingPercent: S.OptionFromNullOr(S.Finite).pipe(S.annotateKey({ description: "Weekly capacity left" })),
    hoursUntilWeeklyReset: S.OptionFromNullOr(S.Finite).pipe(S.annotateKey({ description: "Hours to the next reset" })),
    dataAgeHours: S.OptionFromNullOr(S.Finite).pipe(S.annotateKey({ description: "Age at collection" }))
  }).pipe($I.annotate("PlanReading", { description: "Headroom on one plan" }))
) {}

class PoolReadings extends S.Opaque<PoolReadings, { readonly brand: unique symbol }>()(
  S.Struct({
    section: S.String.pipe(S.annotateKey({ description: "Provider family" })),
    rows: S.Array(PlanReading.pipe(S.annotateKey({ description: "One plan" }))).pipe(
      S.annotateKey({ description: "Plan readings" })
    )
  }).pipe($I.annotate("PoolReadings", { description: "One provider in the local report" }))
) {}

class LocalHeadroom extends S.Opaque<LocalHeadroom, { readonly brand: unique symbol }>()(
  S.Struct({
    schemaVersion: S.String.check(S.isPattern(/^accounts-status\/v2$/)).pipe(
      S.annotateKey({ description: "Supported report version" })
    ),
    generatedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "Collection instant" })),
    groups: S.Array(PoolReadings.pipe(S.annotateKey({ description: "Provider readings" }))).pipe(
      S.annotateKey({ description: "Reported pools" })
    )
  }).pipe($I.annotate("LocalHeadroom", { description: "Local account headroom without credentials" }))
) {}

const providerOf = (label: string) => {
  if (Str.endsWith("@gmail.com")(label)) return "claude_gmail"
  if (Str.endsWith("@pm.me")(label)) return "claude_pm"
  if (Str.endsWith("@oip.law")(label)) return "claude_oip"
  if (Str.endsWith("@krieg.cloud")(label)) return "claude_krieg"
  return ""
}

class SupportedEffort extends S.Opaque<SupportedEffort, { readonly brand: unique symbol }>()(
  S.Struct({ effort: S.String.pipe(S.annotateKey({ description: "Supported reasoning level" })) }).pipe(
    $I.annotate("SupportedEffort", { description: "One reasoning effort reported by Codex" })
  )
) {}

class CachedModel extends S.Opaque<CachedModel, { readonly brand: unique symbol }>()(
  S.Struct({
    slug: S.String.pipe(S.annotateKey({ description: "Installed model slug" })),
    supported_reasoning_levels: S.Array(SupportedEffort.pipe(S.annotateKey({ description: "One effort" }))).pipe(
      S.annotateKey({ description: "Efforts the adapter forwards" })
    )
  }).pipe($I.annotate("CachedModel", { description: "Local model and reasoning options" }))
) {}

class CodexCatalog extends S.Opaque<CodexCatalog, { readonly brand: unique symbol }>()(
  S.Struct({
    models: S.Array(CachedModel.pipe(S.annotateKey({ description: "One installed model" }))).pipe(
      S.annotateKey({ description: "Codex model list" })
    )
  }).pipe($I.annotate("CodexCatalog", { description: "Models visible to this provider instance" }))
) {}

const proPlan = (row: PlanReading) => {
  const outcome = row.usage.outcome
  return P.hasProperty(outcome, "plan") && typeof outcome.plan === "string" && Str.startsWith("pro")(outcome.plan)
}

const refusal = (message: string) => RepoError.make({ path: "agent routing", message })

/**
 * Resolve pins before a successor row is written. Print only an instance name and its mapped model and option.
 *
 * @category programs
 */
export const localLaunch = Effect.fn("AgentRouting.localLaunch")(function* (flags: {
  readonly provider: O.Option<string>
  readonly model: O.Option<string>
  readonly efficiency?: boolean
  readonly binding?: O.Option<string>
}): Effect.fn.Return<SuccessorAccount, RepoError, Repo> {
  const repo = yield* Repo
  const home = yield* Config.String("HOME").pipe(Effect.mapError(() => refusal("Missing home directory.")))
  const settings = yield* repo
    .json(LocalSettings)(repo.join(home, ".t3/userdata/settings.json"))
    .pipe(Effect.mapError(() => refusal("Cannot verify local T3 providers.")))
  const report = yield* repo
    .json(LocalHeadroom)(repo.join(home, ".local/state/beep/palantiri/account-headroom.json"))
    .pipe(Effect.mapError(() => refusal("Cannot verify local account headroom.")))
  const now = DateTime.toEpochMillis(yield* DateTime.now)
  const collected = DateTime.toEpochMillis(report.generatedAt)
  const rows = (section: string) => A.flatMap(report.groups, (group) => (group.section === section ? group.rows : []))
  const claude = rows("claude")
  const primary = A.findFirst(claude, (row) => providerOf(row.usage.account.label) === "claude_gmail")
  const capabilities = A.empty<LaunchCapability>()
  const enabled = (provider: string, driver: string) => {
    const instance = O.fromUndefinedOr(settings.providerInstances[provider])
    return O.exists(instance, (item) => item.driver === driver && O.contains(item.enabled, true))
  }
  const add = (provider: string, row: PlanReading, tier: typeof astra) => {
    if (!enabled(provider, tier.driver) || (row.availability !== "ready" && row.availability !== "weekly-exhausted"))
      return
    const reset = O.map(row.hoursUntilWeeklyReset, (hours) => collected + hours * 3600000)
    capabilities.push({
      ...tier,
      provider,
      plan: provider,
      credit: false,
      remaining:
        row.availability === "ready" && O.isSome(row.weeklyRemainingPercent) ? row.weeklyRemainingPercent.value : 0,
      reset,
      stale:
        O.exists(reset, (instant) => instant <= now) ||
        O.exists(row.dataAgeHours, (age) => age >= 1) ||
        now - collected >= 3600000
    })
  }
  for (const row of claude) {
    const provider = providerOf(row.usage.account.label)
    add(provider, row, fable)
    add(provider, row, opus)
  }
  const plans = A.filter(rows("codex"), (row) => proPlan(row) && Str.endsWith("@gmail.com")(row.usage.account.label))
  if (O.isSome(primary) && plans.length <= 2) {
    for (const row of plans) {
      const provider = primary.value.usage.account.label === row.usage.account.label ? "codex_gmail" : "codex_gmail_2"
      if (!enabled(provider, astra.driver)) continue
      const catalog = yield* Effect.result(
        repo.json(CodexCatalog)(repo.join(home, ".t3/userdata/providers/codex", provider, "shadow/models_cache.json"))
      )
      if (
        Result.isSuccess(catalog) &&
        A.some(
          catalog.success.models,
          (model) =>
            model.slug === astra.model && A.some(model.supported_reasoning_levels, (level) => level.effort === "medium")
        )
      )
        add(provider, row, astra)
    }
  }
  if (enabled("antigravity", neon.driver))
    capabilities.push({
      ...neon,
      provider: "antigravity",
      plan: "antigravity",
      remaining: 1,
      credit: false,
      stale: false,
      reset: O.none()
    })
  const binding = O.flatten(O.fromUndefinedOr(flags.binding))
  const selected = domainDispatch({
    ...(O.isSome(binding) ? { binding: binding.value } : {}),
    capabilities,
    efficiency: flags.efficiency === true,
    ...(O.isSome(flags.model) ? { model: flags.model.value } : {}),
    ...(O.isSome(flags.provider) ? { provider: flags.provider.value } : {})
  })
  if (Result.isFailure(selected)) return yield* refusal(selected.failure)
  const { provider, model, option } = selected.success.route
  return SuccessorAccount.make({ provider, model, option })
})
