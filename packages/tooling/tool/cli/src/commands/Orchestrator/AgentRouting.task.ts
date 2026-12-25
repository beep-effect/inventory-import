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
    availability: S.String.pipe(
      S.annotateKey({
        description:
          "Whether the plan can run now. A full session, a missing login and an estimated reading each have a word of their own here"
      })
    ),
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
    schemaVersion: S.String.check(S.isPattern(/^accounts-status\/v3$/)).pipe(
      S.annotateKey({ description: "Supported report version" })
    ),
    generatedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "Collection instant" })),
    groups: S.Array(PoolReadings.pipe(S.annotateKey({ description: "Provider readings" }))).pipe(
      S.annotateKey({ description: "Reported pools" })
    )
  }).pipe($I.annotate("LocalHeadroom", { description: "Local account headroom without credentials" }))
) {}

type ReportRow = LocalHeadroom["groups"][number]["rows"][number]

const claudePlans = [
  { suffix: "@gmail.com", provider: "claude_gmail" },
  { suffix: "@pm.me", provider: "claude_pm" },
  { suffix: "@oip.law", provider: "claude_oip" },
  { suffix: "@krieg.cloud", provider: "claude_krieg" }
]
const providerOf = (row: ReportRow) =>
  A.findFirst(claudePlans, (plan) => Str.endsWith(plan.suffix)(row.usage.account.label))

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

const proPlan = (row: ReportRow) => {
  const outcome = row.usage.outcome
  return P.hasProperty(outcome, "plan") && typeof outcome.plan === "string" && Str.startsWith("pro")(outcome.plan)
}

const acceptsAstra = (catalog: CodexCatalog) =>
  A.some(
    catalog.models,
    (model) =>
      model.slug === astra.model && A.some(model.supported_reasoning_levels, (level) => level.effort === "medium")
  )

const codexPlans = (input: { readonly claude: ReadonlyArray<ReportRow>; readonly codex: ReadonlyArray<ReportRow> }) => {
  const primary = A.findFirst(input.claude, (row) =>
    O.exists(providerOf(row), (plan) => plan.provider === "claude_gmail")
  )
  const plans = A.filter(input.codex, (row) => proPlan(row) && Str.endsWith("@gmail.com")(row.usage.account.label))
  if (O.isNone(primary) || plans.length > 2) return []
  return A.map(plans, (row) => ({
    row,
    provider: primary.value.usage.account.label === row.usage.account.label ? "codex_gmail" : "codex_gmail_2"
  }))
}

const planCapacity = (row: ReportRow) =>
  row.availability === "ready" && O.isSome(row.weeklyRemainingPercent) ? row.weeklyRemainingPercent.value : 0

const readingAt = (time: { readonly now: number; readonly collected: number }) => (row: ReportRow) => {
  const reset = O.map(row.hoursUntilWeeklyReset, (hours) => time.collected + hours * 3600000)
  const stale =
    O.exists(reset, (instant) => instant <= time.now) ||
    O.exists(row.dataAgeHours, (age) => age >= 1) ||
    time.now - time.collected >= 3600000
  return { remaining: planCapacity(row), reset, stale }
}

const refusal = (message: string) => RepoError.make({ path: "agent routing", message })

const availableCodexPlans = Effect.fn("AgentRouting.availableCodexPlans")(function* (input: {
  readonly home: string
  readonly plans: ReturnType<typeof codexPlans>
}): Effect.fn.Return<ReadonlyArray<{ readonly provider: string; readonly row: ReportRow }>, never, Repo> {
  const repo = yield* Repo
  const available = A.empty<{ readonly provider: string; readonly row: ReportRow }>()
  for (const plan of input.plans) {
    const file = repo.join(input.home, ".t3/userdata/providers/codex", plan.provider, "shadow/models_cache.json")
    const catalog = yield* Effect.result(repo.json(CodexCatalog)(file))
    if (Result.isSuccess(catalog) && acceptsAstra(catalog.success)) available.push(plan)
  }
  return available
})

const localCapabilities = Effect.fn("AgentRouting.localCapabilities")(function* (): Effect.fn.Return<
  ReadonlyArray<LaunchCapability>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const home = yield* Config.String("HOME").pipe(Effect.mapError(() => refusal("Missing home directory.")))
  const settings = yield* repo
    .json(LocalSettings)(repo.join(home, ".t3/userdata/settings.json"))
    .pipe(Effect.mapError(() => refusal("Cannot verify local T3 providers.")))
  const report = yield* repo
    .json(LocalHeadroom)(repo.join(home, ".local/state/beep/palantiri/account-headroom.json"))
    .pipe(Effect.mapError(() => refusal("Cannot verify local account headroom.")))
  const instant = yield* DateTime.now
  const now = DateTime.toEpochMillis(instant)
  const collected = DateTime.toEpochMillis(report.generatedAt)
  const rows = (section: string) => A.flatMap(report.groups, (group) => (group.section === section ? group.rows : []))
  const claude = rows("claude")
  const reading = readingAt({ now, collected })
  const capabilities = A.empty<LaunchCapability>()
  const enabled = ({ provider, driver }: Pick<LaunchCapability, "provider" | "driver">) => {
    const instance = O.fromUndefinedOr(settings.providerInstances[provider])
    return O.exists(instance, (item) => item.driver === driver && O.contains(item.enabled, true))
  }
  const add = ({
    provider,
    row,
    tier
  }: {
    readonly provider: string
    readonly row: ReportRow
    readonly tier: typeof astra
  }) => {
    // The report's `signedIn` only marks the account a CLI uses now, so it does not decide what can run.
    if (
      !enabled({ provider, driver: tier.driver }) ||
      (row.availability !== "ready" && row.availability !== "weekly-exhausted")
    )
      return
    capabilities.push({ ...tier, provider, plan: provider, credit: false, ...reading(row) })
  }
  for (const row of claude) {
    const plan = providerOf(row)
    if (O.isNone(plan)) continue
    add({ provider: plan.value.provider, row, tier: fable })
    add({ provider: plan.value.provider, row, tier: opus })
  }
  const plans = codexPlans({ claude, codex: rows("codex") })
  const available = yield* availableCodexPlans({
    home,
    plans: A.filter(plans, (plan) => enabled({ provider: plan.provider, driver: astra.driver }))
  })
  A.forEach(available, ({ provider, row }) => add({ provider, row, tier: astra }))
  if (enabled({ provider: "antigravity", driver: neon.driver }))
    capabilities.push({
      ...neon,
      provider: "antigravity",
      plan: "antigravity",
      remaining: 1,
      credit: false,
      stale: false,
      reset: O.none()
    })
  return capabilities
})

/**
 * Resolve pins before a successor row is written. Return only the instance and its mapped model and option.
 *
 * @category programs
 */
export const localLaunch = Effect.fn("AgentRouting.localLaunch")(function* (flags: {
  readonly provider: O.Option<string>
  readonly model: O.Option<string>
  readonly efficiency?: boolean
  readonly binding?: O.Option<string>
}): Effect.fn.Return<SuccessorAccount, RepoError, Repo> {
  const capabilities = yield* localCapabilities()
  const binding = O.flatten(O.fromUndefinedOr(flags.binding))
  const selected = domainDispatch({
    ...(O.isSome(binding) ? { binding: binding.value } : {}),
    capabilities,
    efficiency: flags.efficiency === true,
    ...(O.isSome(flags.model) ? { model: flags.model.value } : {}),
    ...(O.isSome(flags.provider) ? { provider: flags.provider.value } : {})
  })
  const { route } = yield* Effect.fromResult(selected).pipe(Effect.mapError(refusal))
  const { provider, model, option } = route
  return SuccessorAccount.make({ provider, model, option })
})
