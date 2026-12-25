/**
 * The app's stack: one D1 database, the site's Worker that serves the API and the built screens, and the model's
 * Worker that hosts the app's models on Durable Objects (`@inventory/model-app`), bound to the site's Worker and
 * reached through it alone, for the stage being deployed. Everything that differs between stages comes from the
 * stage's plan (`InfraStage`), never from the stage's name read here.
 *
 * **Details**
 *
 * Must not break: production is never seeded and never answers on `workers.dev`; the sign-in secret is minted by
 * the stack and never written anywhere a person can read; a model key reaches only a stage whose plan names one; a
 * stage with test accounts never takes the repository's password for them, and no workflow log ever shows the one
 * it takes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare"
import * as GitHub from "@alchemy.run/github"
import * as Neon from "@alchemy.run/neon"
import * as Alchemy from "alchemy"
import * as Output from "alchemy/Output"
import * as Secrets from "alchemy/Secrets"

import * as O from "@beep/utils/Option"

import ModelWorker, {
  Collector,
  ModelWorkerCollector,
  ModelWorkerEnv,
  ModelWorkerName,
  modelWorkerEnv,
  traceSamplingRate
} from "@inventory/model-app/Worker"

import GitWorker, { MirrorCredential } from "./GitWorker.stack.ts"
import { InfraStage } from "./InfraStage.service.ts"
import { secretNamesOf } from "./OpReferences.rules.ts"
import { opEnvReferences } from "./OpReferences.stack.ts"
import type { AccessEmails } from "./Stage.schema.ts"
import {
  AuthAccessPlan,
  AuthIntegrationStageName,
  PlanSource,
  PreviewIssueNumber,
  StagePlan,
  StagingAuthStore,
  StagingStageName,
  TelemetrySource,
  TestPassword
} from "./Stage.schema.ts"
import {
  accessEmailsFor,
  databaseSeedFiles,
  givenPasswordSource,
  givenTestPassword,
  localWorkerName,
  modelCollectorFor,
  modelKeyFor,
  planFor,
  previewAccountVariable,
  previewAgentTokenVariable,
  telemetryFor,
  testPasswordOf,
  withoutModelKeyFlag
} from "./StagePlan.rules.ts"
import {
  authIntegration,
  integrationSiteWorker,
  integrationSwitchRefusal,
  integrationSwitches,
  seedOperatorEmailVariable,
  stageOperators,
  trialEmail,
  trialResend
} from "./internal/authIntegration.ts"
import { stripeTrialProviders, stripeTrialRun, trialStripe } from "./internal/authTrialStripe.ts"
import {
  discordOf,
  exactTrueOf,
  inWorkflow,
  previewMailNames,
  previewMailOf,
  refusalsAsConfig,
  reviewSettings,
  secretOf,
  signUpListOf,
  textOf
} from "./internal/deployment.ts"
import { whileDeploymentsArePaused } from "./internal/deploymentsPaused.ts"
import { $I } from "./internal/identity.ts"
import {
  productionAccountVariable,
  stagingAccountVariable,
  stagingCloudflareConfigLayer,
  stagingTokenVariable
} from "./internal/staging.ts"
import { stagingAuthNeonOrgVariable, stagingAuthStore, stagingAuthStorePhase } from "./internal/stagingAuthStore.ts"

const stagingDocsWorker = "inventory-docs-staging"

/**
 * The primary and fallback models for deployed stages. The local Worker configuration uses the same pair.
 */
const modelIds = { AI_MODEL: "anthropic/claude-haiku-5.5", AI_FALLBACK_MODELS: "google/gemini-3.8-flash" } as const

/** A setting the plan names: nothing where its source is nowhere, else what its variable holds, read by `read`. */
const settingFrom =
  <A>(read: (variable: string) => Config.Config<O.Option<A>>) =>
  (source: PlanSource) =>
    PlanSource.match(source, {
      Nowhere: () => Config.succeed(O.none<A>()),
      Environment: ({ variable }) => read(variable)
    })

const signUpFrom = settingFrom(signUpListOf)
const secretFrom = settingFrom(secretOf)

/** Google and Microsoft client credentials. A stage asks 1Password only when `env/op.env` names them. */
const providerSecretNames = [
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "MICROSOFT_CLIENT_ID",
  "MICROSOFT_CLIENT_SECRET"
] as const

/** What staging's PostgreSQL store needs from 1Password on a workstation: Neon's key and the organization. */
const stagingAuthStoreSecretNames = ["NEON_API_KEY", stagingAuthNeonOrgVariable] as const

const configuredTestPassword = (stage: string) => {
  const source = givenPasswordSource(stage)
  return secretOf(source.variable).pipe(
    Effect.flatMap((given) => Effect.fromResult(givenTestPassword({ stage, given }))),
    Effect.map((password) => ({ secret: O.some(password), shown: source.shown }))
  )
}

/**
 * The sign-in secret a personal stage is given in place of minting one: the local stack (`InventoryDev.stack.ts`)
 * reads it from the app's git-ignored `.dev.vars`, so a restart of `bun run dev` keeps every person signed in and the
 * secret is never kept in Alchemy's state on disk. None, and on every deployed stage, the stack mints its own.
 *
 * @category services
 */
export const GivenSignInSecret = Context.Reference<O.Option<Redacted.Redacted<string>>>($I.id("GivenSignInSecret"), {
  defaultValue: O.none
})

/**
 * The settings a personal stage's two Workers are given from the app's `.dev.vars` (`localSettingNames`), each as a
 * secret, since some are: the local stack (`InventoryLocal.stack.ts`) reads them, and they are held in memory, never
 * in Alchemy's state on disk. The site is given all but the scoring key and the bot token; the model Worker is given
 * those two, the AI settings and the collector's. Each one given wins over the stack's own setting of that name, as
 * `.dev.vars` wins over `cloudflare.config.ts` when Vite runs the Worker alone. A deployed stage never reads them.
 *
 * @category services
 */
export const GivenLocalSettings = Context.Reference<R.ReadonlyRecord<string, Redacted.Redacted<string>>>(
  $I.id("GivenLocalSettings"),
  { defaultValue: () => ({}) }
)

/**
 * Whether a personal stage keeps its data across restarts (`bun run dev`, `InventoryLocal.stack.ts`): then its two
 * Workers get fixed names, one pair a checkout (`LinkedWorktree`), so the next start finds the Durable Objects' records
 * on disk where the last one left them.
 * False, and every start is a new, empty app (`bun run beep infra dev`, which the two-reviewers journey starts). A
 * deployed stage never reads it.
 *
 * @category services
 */
export const KeptAcrossRestarts = Context.Reference<boolean>($I.id("KeptAcrossRestarts"), {
  defaultValue: () => false
})

/**
 * The local preview serves the checked production bundle using the same model and database bindings as the site.
 *
 * @category services
 */
export const ServeProductionBuild = Context.Reference<boolean>($I.id("ServeProductionBuild"), {
  defaultValue: () => false
})

/**
 * The isolated journey supplies its own checked build and loopback port.
 *
 * @category services
 */
export const OfflinePreview = Context.Reference<O.Option<{ readonly root: string; readonly port: number }>>(
  $I.id("OfflinePreview"),
  { defaultValue: O.none }
)

/**
 * The linked worktree a personal stage runs from, as its folder's absolute path: `InventoryLocal.stack.ts` reads it
 * for `bun run dev`. None, for the primary clone and for every other stack, and the Workers keep their plain names
 * (`localWorkerName`), so two checkouts of one person never answer to one name in Alchemy's dev registry.
 *
 * @category services
 */
export const LinkedWorktree = Context.Reference<O.Option<string>>($I.id("LinkedWorktree"), {
  defaultValue: () => O.none()
})

/** The providers needed by the access, email and billing trials for this stage. */
const trialResources = Effect.gen(function* () {
  const plan = yield* InfraStage
  const inbox = StagePlan.guards.AuthIntegration(plan)
  const resend = inbox ? yield* trialResend : O.none()
  const email = inbox && O.isNone(resend) ? yield* Effect.asSome(trialEmail) : O.none()
  const accessOnly = StagePlan.guards.AuthAccess(plan)
  const trial = accessOnly || inbox ? yield* Effect.asSome(authIntegration) : O.none()
  // The integration stage on workers.dev turns on its own two switches: the Turnstile test keys and the plugin routes.
  const switches = O.isSome(resend)
  const stripe = switches ? yield* trialStripe : O.none()
  // The named operators bound to both Workers (`stageOperators`).
  // decision: 2026-12-16-preview-and-staging-get-one-operator-kept-in-1password
  // decision: 2026-12-16-the-models-worker-reads-the-operator-list-itself
  const operators = yield* stageOperators({ plan, declared: O.flatMap(trial, (declared) => declared.operators) })
  return { resend, switches, email, accessOnly, trial, stripe, operators }
})

/**
 * Staging's PostgreSQL store for Better Auth, by the phase its deploy names: none on D1, declared from `Standby`, and
 * bound to both Workers on `Postgres` with a directory token minted for it. Every other stage declares none.
 */
const standingAuthStore = Effect.gen(function* () {
  const plan = yield* InfraStage
  const phase = StagePlan.guards.Staging(plan) ? yield* stagingAuthStorePhase : StagingAuthStore.Enum.D1
  const store = StagingAuthStore.is.D1(phase) ? O.none() : yield* Effect.asSome(stagingAuthStore)
  // The site's PostgreSQL composition serves the directory too; nobody is given this token, so it opens nothing.
  const bound = StagingAuthStore.is.Postgres(phase)
    ? yield* O.match(store, {
        onNone: () => Effect.succeedNone,
        onSome: (declared) =>
          Alchemy.Random("StagingDirectoryToken", { bytes: 32 }).pipe(
            Effect.map((token) => O.some({ ...declared, credential: token.text }))
          )
      })
    : O.none()
  return { phase, store, bound, retainedCopy: O.isSome(store) && O.isNone(bound) }
})

/**
 * What the integration stage's own switches add to the site: its pinned Worker name, its bindings and its output.
 * Every other stage gets nothing.
 */
const integrationSite = (switches: boolean) =>
  switches
    ? {
        pinnedName: O.some(integrationSiteWorker),
        bindings: integrationSwitches,
        outputs: { authTurnstileSiteKey: integrationSwitches.AUTH_TURNSTILE_SITE_KEY }
      }
    : { pinnedName: O.none<string>(), bindings: {}, outputs: {} }

/** Only a pull request preview can reach its own app history namespace. */
const previewHistory = Effect.gen(function* () {
  const plan = yield* InfraStage
  if (!StagePlan.guards.Preview(plan)) return {}
  const namespace = yield* Cloudflare.Artifacts.Namespace("AppHistory", {
    namespace: `inventory-history-${plan.stage}`
  })
  const catalogue = yield* Cloudflare.Worker("TestCatalogue", {
    main: "./packages/infra/src/internal/testCatalogue.ts",
    workersDev: false
  })
  const loader = yield* Cloudflare.Worker("AppLoader", {
    main: "./packages/infra/src/internal/appLoader.ts",
    workersDev: false,
    compatibility: { date: "2026-11-01", flags: ["enable_request_signal"] },
    env: { APP_HISTORY: namespace, LOADER: Cloudflare.WorkerLoader("LOADER"), CATALOGUE: catalogue }
  })
  return { APP_HISTORY: namespace, APP_LOADER: loader }
})

/** Refuse a stage other than the integration stage whose site bindings carry its switches. */
const refuseSwitches = (input: Parameters<typeof integrationSwitchRefusal>[0]) =>
  O.match(integrationSwitchRefusal(input), {
    onNone: () => Effect.void,
    onSome: (message) => Effect.fail(new Config.ConfigError(new ConfigProvider.SourceError({ message })))
  })

const workerSignInSecret = Effect.gen(function* () {
  const plan = yield* InfraStage
  // Decision I3: minted once and kept in Alchemy's state. Losing the state signs every person out. A personal stage
  // takes the one it is given (`GivenSignInSecret`), so its state, kept in memory but for the database's record, never
  // has to keep one; a deployed stage never takes one given.
  const givenSecret = StagePlan.guards.Personal(plan) ? yield* GivenSignInSecret : O.none()
  return O.isSome(givenSecret) ? givenSecret.value : (yield* Alchemy.Random("SignInSecret", { bytes: 32 })).text
})

/** The public origin, upstream listener and cookie settings for a persistent checkout. */
const checkoutWebsite = Effect.fn("Inventory.checkoutWebsite")(function* (settings: {
  readonly local: boolean
  readonly kept: boolean
  readonly dev: boolean
}): Effect.fn.Return<
  { readonly origin: O.Option<URL>; readonly port: O.Option<number>; readonly secureCookies: boolean },
  Config.ConfigError
> {
  const origin = settings.local && settings.kept ? yield* Config.option(Config.URL("PORTLESS_URL")) : O.none()
  const port = O.isSome(origin) ? yield* Config.option(Config.Port("PORT")) : O.none()
  return { origin, port, secureCookies: !settings.dev || O.exists(origin, (url) => url.protocol === "https:") }
})

const previewBindings = Effect.fnUntraced(function* ({
  plan,
  mayOpen
}: {
  readonly plan: StagePlan
  readonly mayOpen: O.Option<AccessEmails>
}): Effect.fn.Return<
  Partial<R.ReadonlyRecord<(typeof previewMailNames)[number] | "AUTH_PREVIEW_RECIPIENTS", Redacted.Redacted<string>>>,
  Config.ConfigError
> {
  if (!StagePlan.guards.Preview(plan) || O.isNone(mayOpen)) return {}
  const sender = yield* previewMailOf
  if (O.isNone(sender)) return {}
  return {
    ...sender.value,
    AUTH_PREVIEW_RECIPIENTS: Redacted.make(A.join(A.map(mayOpen.value, Redacted.value), ","))
  }
})

/** Enable React Grab on PR previews and the sign-in trial while keeping Vite's optimized build. */
const previewFeedback = (plan: StagePlan) =>
  StagePlan.guards.Preview(plan) || StagePlan.guards.AuthIntegration(plan) ? { mode: "qa-preview" } : {}

/** A Worker upload replaces the dashboard CPU limit. Keep the verified staging budget on every Website upload. */
const websiteLimits = (plan: StagePlan) => (StagePlan.guards.Staging(plan) ? { limits: { cpuMs: 30_000 } } : {})

/** Only the access-controlled invitation preview may open its confirmed sample in the preview service. */
const purchasingPreview = Effect.gen(function* () {
  const plan = yield* InfraStage
  if (!StagePlan.guards.Preview(plan)) return false
  const branch = yield* textOf("GITHUB_HEAD_REF")
  return O.contains(branch, "feat/demo-invitations")
})

/** The settings of `aiSettings`: the model Worker asks the model too, so it takes each one the site is given. */
const aiSettingNames = ["OPENROUTER_API_KEY", "AI_ENABLED", "AI_MODEL", "AI_FALLBACK_MODELS"]

/** Only the model Worker scores a proposed fix and posts to the team channel, so the site is never given these. */
const modelOnlySettingNames = ["TYPESAFE_AI_API_KEY", "DISCORD_BOT_TOKEN"]

/** The settings of `.dev.vars` the local model Worker is given as they are. */
const modelSettingNames = [...aiSettingNames, ...modelOnlySettingNames]

/** Which of the local settings each Worker is given. */
const sharedLocalSettings = ({
  local,
  kept,
  localSettings
}: {
  readonly local: boolean
  readonly kept: boolean
  readonly localSettings: R.ReadonlyRecord<string, Redacted.Redacted<string>>
}) => {
  // The stack test supplies its operator through GivenLocalSettings. Only the disposable local stack
  // shares this setting with the model Worker. It is absent from the settings read from .dev.vars.
  const testOperators = local && !kept ? R.get(localSettings, "AUTH_OPERATOR_EMAILS") : O.none()
  const localCollector = local
    ? O.map(R.get(localSettings, "OTEL_EXPORTER_OTLP_ENDPOINT"), (endpoint) => ({
        endpoint,
        ...O.getSomesStruct({ headers: R.get(localSettings, "OTEL_EXPORTER_OTLP_HEADERS") })
      }))
    : O.none()
  const localModel = local ? R.filter(localSettings, (_, name) => A.contains(modelSettingNames, name)) : {}
  const siteSettings = R.filter(localSettings, (_, name) => !A.contains(modelOnlySettingNames, name))
  return { localCollector, testOperators, localModel, siteSettings }
}

/** How the two Workers run and which local settings and collector they share. */
const workerSettings = Effect.gen(function* () {
  const plan = yield* InfraStage
  const dev = yield* Alchemy.ALCHEMY_DEV
  // A personal stage that keeps its data names its two Workers itself, so a restart of `bun run dev` finds the
  // Durable Objects' records on disk where the last start left them (their folders are named after the Worker); any
  // other stage keeps the names Alchemy makes.
  const personal = StagePlan.guards.Personal(plan)
  const local = personal && dev
  const previewBuild = local && (yield* ServeProductionBuild)
  const kept = personal ? yield* KeptAcrossRestarts : false
  const localSettings = personal ? yield* GivenLocalSettings : {}
  const { localCollector, testOperators, localModel, siteSettings } = sharedLocalSettings({
    local,
    kept,
    localSettings
  })
  const linkedWorktree = kept ? yield* LinkedWorktree : O.none()
  const named = (worker: string) =>
    kept
      ? O.some(
          localWorkerName({ stage: plan.stage, worker: previewBuild ? `preview-${worker}` : worker, linkedWorktree })
        )
      : O.none()
  const site = yield* checkoutWebsite({ local, kept, dev })
  return { previewBuild, siteSettings, localCollector, testOperators, localModel, named, local, site }
})

/**
 * Production sends a plain-HTTP request for its address to the same address over HTTPS, path and query kept. The
 * zone is looked up, never managed. A Page Rule matches the production host alone and is a record of its own: the
 * zone's redirect phase holds the beep-effect website's rule for www, which a Ruleset would own and overwrite, and
 * the zone-wide setting would change the zone's other hosts too. Every other stage declares nothing.
 */
const httpsRedirect = Effect.gen(function* () {
  // decision: 2026-12-06-the-https-redirect-is-added-as-code-and-benjamin-approves-the-apply
  const plan = yield* InfraStage
  if (!StagePlan.guards.Production(plan)) return
  const zone = Cloudflare.Zone.Zone.lookup({ name: plan.address.zone })
  yield* Cloudflare.PageRule.PageRule("HttpsRedirect", {
    zoneId: zone.zoneId,
    target: `http://${plan.address.hostname}/*`,
    actions: [{ id: "always_use_https" }]
  })
})

/** Publish the identifiers consumed by the post-deploy seed in staging and pull request previews. */
const seedOutputs = (input: {
  readonly plan: StagePlan
  readonly staging: boolean
  readonly siteWorker: Output.Output<string, never>
  readonly rosterId: Output.Output<string, never>
  readonly authStore: StagingAuthStore
}) =>
  input.staging || StagePlan.guards.Preview(input.plan)
    ? { seedSiteWorker: input.siteWorker, seedRosterId: input.rosterId, seedAuthStore: input.authStore }
    : {}

const reviewFor = ({
  plan,
  profileMail
}: {
  readonly plan: StagePlan
  readonly profileMail: O.Option<Redacted.Redacted<string>>
}) => (StagePlan.guards.Production(plan) && O.isNone(profileMail) ? reviewSettings : Effect.succeedNone)

const profileMailFor = (plan: StagePlan) =>
  StagePlan.guards.Production(plan) ? secretOf("PROFILE_VERIFICATION_MAIL") : Effect.succeedNone

/** Staging and production keep their database and the models' Durable Object classes: no deploy deletes them. */
const keepsStorageOf = (plan: StagePlan) => StagePlan.guards.Staging(plan) || StagePlan.guards.Production(plan)

// decision: 2026-12-17-the-preview-posts-its-address-on-its-pull-request
// A run without a GitHub token (a workflow that has not granted one yet, or a person's own deploy) posts nothing.
const previewAddress = ({
  plan,
  body
}: {
  readonly plan: StagePlan
  readonly body: ReturnType<typeof Output.interpolate>
}) =>
  Config.option(Config.Redacted("GITHUB_TOKEN")).pipe(
    Effect.flatMap((token) =>
      StagePlan.guards.Preview(plan) && O.isSome(token)
        ? PreviewIssueNumber.decodeEffect(plan.stage).pipe(
            Effect.flatMap((issueNumber) =>
              GitHub.Comment("PreviewAddress", {
                owner: "beep-effect",
                repository: "inventory-import",
                issueNumber,
                body,
                allowDelete: false
              })
            ),
            Effect.asVoid
          )
        : Effect.void
    )
  )

/**
 * What the app is made of, for the stage whose plan it is given: the database, the sign-in secret, and the website and model Workers. The deployed stack below gives it a deployed stage's plan; the trial of `alchemy dev`
 * (`InventoryDev.stack.ts`) gives it a personal stage's, on a person's own machine.
 *
 * @category programs
 */
export const inventory = Effect.gen(function* () {
  const plan = yield* InfraStage
  const staging = StagePlan.guards.Staging(plan)
  const keepsStorage = keepsStorageOf(plan)
  const path = yield* Path.Path
  const app = path.resolve(import.meta.dirname, "../../../apps/inventory")

  const { resend, switches, email, accessOnly, trial, stripe, operators: stageList } = yield* trialResources
  const integration = integrationSite(switches)
  const standing = yield* standingAuthStore

  const dev = yield* Alchemy.ALCHEMY_DEV
  const kept = yield* KeptAcrossRestarts
  const preview = yield* OfflinePreview
  const seedFiles = databaseSeedFiles({ plan, dev, kept, offlinePreview: O.isSome(preview) })
  const database = yield* Cloudflare.D1.Database("Database", {
    migrations: path.join(app, "migrations"),
    importFiles: A.map(seedFiles, (file) => path.join(app, "seeds", file))
  }).pipe(Alchemy.RemovalPolicy.protect(keepsStorage))

  const signInSecret = yield* workerSignInSecret
  // Minted once and kept in Alchemy's state, like the sign-in secret: the key the model Worker signs its receipts with.
  const receiptKey = (yield* Alchemy.Random("ReceiptKey", { bytes: 32 })).text
  // Decision "infra, a missing model key": a stage whose plan names a key stops without one, unless the flag
  // says it is meant. A stage whose plan names none never reads the variable.
  const given = yield* secretFrom(plan.modelKey)
  const withoutOnPurpose = yield* exactTrueOf(withoutModelKeyFlag)
  const modelKey = yield* Effect.fromResult(
    modelKeyFor({ stage: plan.stage, source: plan.modelKey, key: given, withoutOnPurpose })
  )
  // Production's model Worker scores a model fix with the TypeSafe key; a stage without it shows no score, and
  // nothing refuses the deploy.
  const scoreKey = yield* secretFrom(plan.scoreKey)
  // Production's model Worker tells an organization's team channel of an import with the app's own Discord bot; a
  // stage without its token tells no channel, and nothing refuses the deploy.
  const channelToken = yield* secretFrom(plan.channelToken)
  // decision: 2026-11-30-the-invited-sign-up-emails-are-a-worker-secret
  const signUp = yield* signUpFrom(plan.signUp)
  const profileMail = yield* profileMailFor(plan)
  const review = yield* reviewFor({ plan, profileMail })
  const operators = O.orElse(stageList, () => O.map(review, (settings) => settings.operator))
  // decision: 2026-11-26-preview-access-names-individual-emails
  const namedToOpen = yield* secretFrom(plan.access)
  const mayOpen = yield* Effect.fromResult(
    accessEmailsFor({ stage: plan.stage, source: plan.access, given: O.map(namedToOpen, Redacted.value) })
  )
  // Only Access's named people may receive a code. The agent service token grants no mailbox.
  const previewMail = yield* previewBindings({ plan, mayOpen })
  // The Access service token agents open a gated stage with, beside the emails: read only where Access gates the stage.
  const givenAgentToken = yield* secretOf(previewAgentTokenVariable)
  const agentToken = O.filter(givenAgentToken, () => O.isSome(mayOpen))

  // decision: 2026-11-26-model-worker-uses-the-stage-collector
  const [collectorAddress, collectorHeader] = yield* TelemetrySource.match(plan.telemetry, {
    Nowhere: () => Config.succeed([O.none<string>(), O.none<Redacted.Redacted<string>>()] as const),
    Collector: ({ address, authorization }) => Config.all([textOf(address), secretOf(authorization)] as const)
  })
  const sendsTo = yield* Effect.fromResult(
    telemetryFor({
      stage: plan.stage,
      source: plan.telemetry,
      address: collectorAddress,
      authorization: collectorHeader
    })
  )
  const declareDestinations = Effect.fnUntraced(function* (
    collector: O.Option.Value<typeof sendsTo>
  ): Effect.fn.Return<
    { readonly traces: Output.Output<string, never>; readonly logs: Output.Output<string, never> },
    never,
    Cloudflare.Providers
  > {
    const headers = R.getSomes({ authorization: collector.authorization })
    const traces = yield* Cloudflare.Workers.ObservabilityDestination("TelemetryTraces", {
      url: collector.traces,
      headers,
      logpushDataset: "opentelemetry-traces"
    })
    const logs = yield* Cloudflare.Workers.ObservabilityDestination("TelemetryLogs", {
      url: collector.logs,
      headers,
      logpushDataset: "opentelemetry-logs"
    })
    return { traces: traces.name, logs: logs.name }
  })
  const destinations = yield* sendsTo.pipe(O.map(declareDestinations), Effect.transposeOption)
  const headSamplingRate = yield* traceSamplingRate

  // The test accounts of a deployed stage never take the password written in the repository. A test stage mints
  // its own, kept in state. Previews use their shared password and staging uses its own password.
  // A workflow's log is public, so a minted password is shown only to a person deploying from their own machine.
  const workflow = yield* inWorkflow
  // The setup command hands its terminal to the deploy, and a terminal is not proof of a person: it asks for the
  // password to be left out. Only an interactive personal deployment can display the minted password.
  const hidden = yield* exactTrueOf("HIDE_TEST_ACCOUNT_PASSWORD")
  const testPassword: {
    readonly secret: O.Option<Output.Output<Redacted.Redacted<string>, never> | Redacted.Redacted<string>>
    readonly shown: string | Output.Output<string, never>
  } = yield* TestPassword.match(testPasswordOf(plan), {
    None: () => Effect.succeed({ secret: O.none(), shown: "none: this stage has no test account" }),
    Minted: () =>
      Alchemy.Random("TestAccountPassword", { bytes: 12 }).pipe(
        Effect.map((minted) => ({
          secret: O.some(minted.text),
          shown: workflow
            ? "minted for this stage; not shown in a workflow's log"
            : hidden
              ? "minted for this stage; not shown in this run. Deploy the stage again yourself to read it"
              : Output.map(minted.text, Redacted.value)
        }))
      ),
    Given: () => configuredTestPassword(plan.stage)
  })

  // The model's Worker: no `workers.dev` address and no domain on any stage, so the binding below is the only way
  // in. Its Durable Objects keep the models' records, so a deploy that replaces it loses them. It is yielded before
  // the site’s Worker, which needs the binding. In local development each Worker listens on a separate port.
  // The model Worker recognizes the site’s session using the shared database and sign-in secret. Its cookie
  // uses Secure on deployed stages and on local Portless HTTPS origins. Direct local HTTP permits an insecure cookie.
  // decision: 2026-11-26-model-worker-constructs-its-auth-service
  // decision: 2026-11-27-infrastructure-declares-the-shared-database
  // Hosted exports follow the site's stage rule. Local development gives both Workers the developer's collector.
  const { previewBuild, siteSettings, localCollector, testOperators, localModel, named, local, site } =
    yield* workerSettings
  const discord = yield* discordOf(plan.discord)
  const discordEnv = O.match(discord, {
    onNone: () => ({}),
    onSome: ({ id, secret }) => ({ DISCORD_CLIENT_ID: id, DISCORD_CLIENT_SECRET: secret })
  })
  const googleClientId = yield* textOf("GOOGLE_CLIENT_ID")
  const googleClientSecret = yield* secretOf("GOOGLE_CLIENT_SECRET")
  const microsoftClientId = yield* textOf("MICROSOFT_CLIENT_ID")
  const microsoftClientSecret = yield* secretOf("MICROSOFT_CLIENT_SECRET")
  const googleEnv = O.match(O.all({ id: googleClientId, secret: googleClientSecret }), {
    onNone: () => ({}),
    onSome: ({ id, secret }) => ({ GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret })
  })
  const microsoftEnv = O.match(O.all({ id: microsoftClientId, secret: microsoftClientSecret }), {
    onNone: () => ({}),
    onSome: ({ id, secret }) => ({ MICROSOFT_CLIENT_ID: id, MICROSOFT_CLIENT_SECRET: secret })
  })
  // The read-only token the model Worker reads the repository's evidence, probes and plans with, and the organization
  // whose knowledge the repository holds. Both or neither: with neither the knowledge model reads nothing.
  // decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
  const knowledgeToken = yield* secretOf("KNOWLEDGE_GITHUB_TOKEN")
  const knowledgeOrganization = yield* textOf("KNOWLEDGE_GITHUB_ORGANIZATION")
  const knowledge = O.all({ token: knowledgeToken, organization: knowledgeOrganization })
  const catalogue = yield* GitWorker.pipe(
    Effect.provideServiceEffect(MirrorCredential, secretOf("GIT_MIRROR_TOKEN")),
    Alchemy.RemovalPolicy.protect(),
    Effect.when(Effect.succeed(plan.git.at === "Worker"))
  )
  const models = yield* ModelWorker.pipe(
    // The Worker provider also uses this policy to refuse in-place deletion of a Durable Object class.
    Alchemy.RemovalPolicy.protect(keepsStorage),
    Effect.provideService(ModelWorkerName, named("model")),
    Effect.provideService(ModelWorkerEnv, {
      ...modelWorkerEnv({
        database,
        retainedCopy: standing.retainedCopy,
        secret: signInSecret,
        receiptKey,
        secureCookies: site.secureCookies,
        // The model Worker runs the suggestion pass, so it is given the model the site is given.
        ai: {
          model: modelIds.AI_MODEL,
          fallbackModels: modelIds.AI_FALLBACK_MODELS,
          ...O.getSomesStruct({ key: modelKey })
        },
        ...O.getSomesStruct({
          catalogue,
          scoreKey,
          channelToken,
          authDatabase: trial.pipe(
            O.map(({ connection }) => connection),
            O.orElse(() => O.map(standing.bound, ({ connection }) => connection))
          ),
          localTelemetry: localCollector,
          operators: O.orElse(operators, () => testOperators),
          knowledge
        })
      }),
      // As on the site, a setting of `.dev.vars` wins over the stack's own.
      ...localModel
    }),
    Effect.provideService(
      ModelWorkerCollector,
      sendsTo.pipe(
        modelCollectorFor,
        O.map((to) => Collector.make(to))
      )
    )
  )

  // decision: 2026-12-09-pin-the-integration-worker-name
  const websiteName = O.orElse(integration.pinnedName, () => named("website"))
  const history = yield* previewHistory
  const websiteProps = {
    ...websiteLimits(plan),
    ...O.match(websiteName, { onNone: () => ({}), onSome: (name) => ({ name }) }),
    // Written out: `enable_request_signal` exposes client disconnects through `Request.signal`. Better Auth's password hashing needs `nodejs_compat`, and Alchemy does not add it for this date.
    compatibility: { date: "2026-11-01", flags: ["nodejs_compat" as const, "enable_request_signal" as const] },
    observability: O.match(destinations, {
      onNone: () => ({ enabled: true, headSamplingRate, redactQueryString: true }),
      onSome: (to) => ({
        enabled: true,
        headSamplingRate,
        redactQueryString: true,
        traces: { enabled: true, headSamplingRate, destinations: [to.traces] },
        logs: { enabled: true, invocationLogs: true, headSamplingRate, destinations: [to.logs] }
      })
    }),
    ...O.match(email, { onNone: () => ({}), onSome: ({ domain }) => ({ domain }) }),
    workersDev: plan.address.at === "WorkersDev" || O.isSome(resend),
    ...(plan.address.at === "Hostname" ? { domain: { name: plan.address.hostname, zoneName: plan.address.zone } } : {}),
    // One Access application of the Worker's own, made and removed with it: the address and its version previews
    // ask for a login first, and only the named emails pass.
    ...O.match(mayOpen, {
      onNone: () => ({}),
      onSome: (emails) => ({
        access: {
          policies: [
            { decision: "allow" as const, include: A.map(emails, (email) => ({ email: Redacted.value(email) })) },
            ...O.match(agentToken, {
              onNone: () => [],
              onSome: (token) => [
                { decision: "non_identity" as const, include: [{ serviceToken: Redacted.value(token) }] }
              ]
            })
          ]
        }
      })
    }),
    env: {
      ...history,
      DB: database,
      // The site forwards member requests and allowance commands through this binding to the model Worker.
      // Standalone Vite development uses in-memory models when the binding is absent.
      MODEL: models,
      // The coarse limit in front of sign-in and the model (the app's `AddressLimit.service.ts`): the same two numbers as
      // `cloudflare.config.ts`. The namespace is one for the account, so the app keys each count by its own host.
      ABUSE_LIMIT: Cloudflare.RateLimit("ABUSE_LIMIT", { namespaceId: 1001, simple: { limit: 30, period: 60 } }),
      // Each stage trusts its own address; none is kept by hand.
      BETTER_AUTH_URL: O.match(email, {
        onNone: () =>
          O.match(site.origin, {
            onSome: (url) => url.origin,
            onNone: () => (previewBuild ? "http://localhost:4173" : Cloudflare.Worker.URL)
          }),
        onSome: ({ origin }) => origin
      }),
      ...O.match(trial, {
        onNone: () => ({}),
        onSome: ({ connection, credential }) => ({
          AUTH_SCIM_TOKEN: credential,
          AUTH_DATABASE: connection
        })
      }),
      // decision: 2026-12-16-preview-and-staging-get-one-operator-kept-in-1password
      ...O.getSomesStruct({ AUTH_OPERATOR_EMAILS: operators }),
      ...(accessOnly ? { AUTH_TRIAL_ACCESS_ONLY: "true" } : {}),
      // Staging on PostgreSQL runs the site's PostgreSQL composition with no sender: sign-in codes stay off, as on D1.
      ...O.match(standing.bound, {
        onNone: () => ({}),
        onSome: ({ connection, credential }) => ({
          AUTH_DATABASE: connection,
          AUTH_SCIM_TOKEN: credential,
          AUTH_TRIAL_ACCESS_ONLY: "true"
        })
      }),
      ...previewMail,
      ...O.match(email, {
        onNone: () => ({}),
        onSome: ({ mail, sender }) => ({ AUTH_EMAIL: mail, AUTH_EMAIL_FROM: sender })
      }),
      ...O.match(resend, {
        onNone: () => ({}),
        onSome: ({ from, mailbox, key }) => ({ AUTH_EMAIL_FROM: from, AUTH_RESEND_TO: mailbox, AUTH_RESEND_KEY: key })
      }),
      // decision: 2026-12-09-integration-stage-test-keys-and-routes
      ...integration.bindings,
      ...O.match(stripe, { onNone: () => ({}), onSome: ({ bindings }) => bindings }),
      BETTER_AUTH_SECRET: signInSecret,
      ...discordEnv,
      ...googleEnv,
      ...microsoftEnv,
      ...modelIds,
      TELEMETRY_TRACE_SAMPLING_RATE: String(headSamplingRate),
      ...O.match(sendsTo, {
        onNone: () => ({}),
        onSome: ({ collector, authorization }) => ({
          OTEL_EXPORTER_OTLP_ENDPOINT: collector,
          ...O.getSomesStruct({
            OTEL_EXPORTER_OTLP_HEADERS: O.map(authorization, (header) =>
              header.pipe(Redacted.value, encodeURIComponent, (encoded) => Redacted.make(`authorization=${encoded}`))
            )
          })
        })
      }),
      ...O.getSomesStruct({
        OPENROUTER_API_KEY: modelKey,
        TEST_ACCOUNT_PASSWORD: testPassword.secret,
        PROFILE_VERIFICATION_MAIL: profileMail,
        DEMO_MAIL: O.map(review, (settings) => settings.mail),
        SIGN_UP: signUp
      }),
      ...siteSettings
    }
  }
  yield* refuseSwitches({ integration: StagePlan.guards.AuthIntegration(plan), bindings: websiteProps.env })
  // The signing page (/knowledge/sign/*) is a page of the app, not a knowledge route: it is served the app's page.
  const assets = {
    notFoundHandling: "single-page-application" as const,
    runWorkerFirst: [
      "/api/*",
      "/.well-known/*",
      "/mcp",
      "/purchasing",
      "/purchasing/*",
      "/knowledge/*",
      "!/knowledge/sign/*"
    ]
  }
  const buildRoot = O.match(preview, { onNone: () => app, onSome: (trial) => trial.root })
  const website = yield* previewBuild
    ? Cloudflare.Worker("Website", {
        ...websiteProps,
        // What the app's `vite build` wrote: the Cloudflare plugin's build output, the Worker's code and its assets.
        main: path.join(buildRoot, ".cloudflare/output/v1/workers/default/bundle/index.js"),
        assets: { ...assets, directory: path.join(buildRoot, ".cloudflare/output/v1/workers/default/assets") },
        dev: O.match(preview, {
          onNone: () => ({ port: 4174 }),
          onSome: ({ port }) => ({ host: "127.0.0.1", port, strictPort: true })
        })
      })
    : Cloudflare.Website.Vite("Website", {
        ...websiteProps,
        ...previewFeedback(plan),
        ...O.getSomesStruct({ dev: O.map(site.port, (port) => ({ port, strictPort: true })) }),
        rootDir: app,
        main: "src/server/worker.main.ts",
        assets
      })

  yield* previewAddress({
    plan,
    body: Output.interpolate`[Open the preview](${website.url}). Only email addresses listed in the preview environment can open it.`
  })

  yield* website
    .bind("purchasing-preview", {
      bindings: [{ type: "service", name: "PURCHASING", service: "inventory-purchasing-preview" }]
    })
    .pipe(Effect.when(purchasingPreview))

  // The Website can reach its own private exercise without holding the exercise's provider credential.
  yield* website
    .bind("purchasing-production", {
      bindings: [{ type: "service", name: "PURCHASING", service: "inventory-purchasing-production" }]
    })
    .pipe(Effect.when(Effect.succeed(StagePlan.guards.Production(plan))))

  yield* httpsRedirect

  const docs = staging
    ? yield* Effect.asSome(
        Cloudflare.Website.StaticSite("Documentation", {
          name: stagingDocsWorker,
          cwd: path.resolve(import.meta.dirname, "../../.."),
          command: "bun run --cwd apps/docs build",
          outdir: "apps/docs/dist",
          compatibility: { date: "2026-11-01" },
          assets: { htmlHandling: "auto-trailing-slash", notFoundHandling: "none" },
          workersDev: true,
          env: R.singleton("DOCS_WORKERS_DEV_HOSTNAME", `${stagingDocsWorker}.inventory-import-staging.workers.dev`)
        })
      )
    : O.none()

  return {
    stage: plan.stage,
    url: website.url,
    ...seedOutputs({
      plan,
      staging,
      siteWorker: website.workerName,
      rosterId: database.databaseId,
      authStore: standing.phase
    }),
    ...O.match(docs, { onNone: () => ({}), onSome: ({ url }) => ({ docs: url }) }),
    ...integration.outputs,
    ...O.match(stripe, { onNone: () => ({}), onSome: ({ outputs }) => outputs }),
    ...O.match(trial, {
      onNone: () => ({}),
      onSome: ({ branch, project, connection }) => ({
        authSiteWorker: website.workerName,
        authModelWorker: models.workerName,
        authProjectId: project.projectId,
        authBranchId: branch.branchId,
        authParentBranchId: project.defaultBranchId,
        authHyperdriveId: connection.hyperdriveId,
        authRosterId: database.databaseId
      })
    }),
    ...O.match(email, {
      onNone: () => ({}),
      onSome: ({ subdomain }) => ({ authSenderId: subdomain.subdomainId, authSenderReady: subdomain.enabled })
    }),
    // What `auth store copy` and `auth store readback` read as AUTH_STORE_*: ids only.
    ...O.match(standing.store, {
      onNone: () => ({}),
      onSome: ({ project, branch, connection }) => ({
        authStore: standing.phase,
        authSiteWorker: website.workerName,
        authModelWorker: models.workerName,
        authProjectId: project.projectId,
        authBranchId: branch.branchId,
        authHyperdriveId: connection.hyperdriveId,
        authRosterId: database.databaseId
      })
    }),
    model: O.match(modelKey, { onNone: () => "the rules answer", onSome: () => "a model answers" }),
    signUp: O.match(signUp, { onNone: () => "closed", onSome: () => "the named emails" }),
    telemetry: local
      ? O.match(localCollector, {
          onNone: () => "local export is off",
          onSome: () => "the site and model Workers send traces, logs and metrics to the configured collector"
        })
      : O.match(sendsTo, {
          onNone: () => "kept in Cloudflare",
          onSome: () => "traces and logs go to the collector its environment names"
        }),
    opens: O.match(mayOpen, {
      onNone: () => "for anyone; sign-in is the lock",
      onSome: () =>
        O.isSome(agentToken)
          ? "for the named emails and the agents' service token only, after Cloudflare Access"
          : "for the named emails only, after Cloudflare Access"
    }),
    testAccountPassword: testPassword.shown
  }
}).pipe(Effect.withSpan("Inventory.stack"))

/**
 * The providers of every stack that deploys the app, plus Neon's on the auth trial stages and on staging once it
 * names a PostgreSQL phase: Cloudflare's, and the library's for a model hosted on Durable
 * Objects (the backfill a deploy waits on while a new view or projection receives its history), and GitHub for
 * the preview comment. Without the domain provider,
 * a deploy of the model's Worker fails: no provider handles `Cloudflare.Domain.Backfill`.
 *
 * @category layers
 */
export const stackProviders = Layer.mergeAll(
  Cloudflare.providers(),
  DomainCloudflare.providers(),
  GitHub.providers()
).pipe(
  Layer.provideMerge(
    Effect.gen(function* () {
      const stage = yield* Alchemy.Stage
      // Staging asks for Neon only once its deploy names a PostgreSQL phase, so a deploy on D1 needs no Neon key. An
      // unreadable phase loads Neon too: the stack reads the same variable and stops there, naming it.
      const declared = yield* stagingAuthStorePhase.pipe(
        Effect.match({ onFailure: () => true, onSuccess: (phase) => !StagingAuthStore.is.D1(phase) })
      )
      const standing = StagingStageName.is(stage) && declared
      const integration = AuthIntegrationStageName.is(stage)
      const stripe = integration ? yield* stripeTrialRun : O.none()
      const neon = integration || AuthAccessPlan.isStage(stage) || standing
      return Layer.mergeAll(
        neon ? Neon.providers() : Layer.empty,
        O.isSome(stripe) ? stripeTrialProviders : Layer.empty
      )
    }).pipe(Layer.unwrap, Layer.orDie)
  )
)

/**
 * The app, for one stage: `bunx alchemy deploy --stage <name>` from the repository root.
 *
 * @category programs
 */
export default whileDeploymentsArePaused(
  Alchemy.Stack(
    "inventory",
    {
      providers: stackProviders.pipe(Layer.provide(stagingCloudflareConfigLayer)),
      state: Cloudflare.state().pipe(Layer.provide(stagingCloudflareConfigLayer)),
      // What a stage's plan names as a secret is asked of 1Password from a workstation; a workflow's job is given
      // its own. A `.env` at the root is still read first, as before this option was set.
      secrets: [
        Secrets.DotEnv(),
        opEnvReferences((stage) =>
          Result.match(planFor(stage), {
            onFailure: () => [],
            onSuccess: (plan) =>
              StagePlan.guards.Staging(plan)
                ? [
                    ...secretNamesOf(plan),
                    ...providerSecretNames,
                    ...stagingAuthStoreSecretNames,
                    seedOperatorEmailVariable,
                    stagingAccountVariable,
                    stagingTokenVariable,
                    previewAccountVariable,
                    productionAccountVariable
                  ]
                : [
                    ...secretNamesOf(plan),
                    ...providerSecretNames,
                    ...(StagePlan.guards.Preview(plan) ? [seedOperatorEmailVariable, ...previewMailNames] : [])
                  ]
          })
        )
      ]
    },
    // The stack is the entry point the CLI runs: this is where the plan of its stage is given.
    inventory.pipe(InfraStage.provided, refusalsAsConfig)
  )
)
