/**
 * The isolated provider resources for the authentication trial. The project owns its synthetic parent branch.
 * Only the site sends email. Both Workers will use the same uncached connection for current authorization reads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Neon from "@alchemy.run/neon"

import { Email } from "@beep/schema/Email"

import { Hostname, StagePlan } from "../Stage.schema.ts"
import { $I } from "./identity.ts"

// The longest name made below is mail.auth-integration.<zone>.
const TrialZone = Hostname.check(
  S.isMaxLength(231),
  S.isPattern(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/)
).pipe($I.annotate("TrialZone", { description: "The DNS zone containing the integration site and sender" }))

/**
 * Configure the site and restricted sender for the real inbox trial.
 *
 * @category programs
 */
export const trialEmail = Effect.gen(function* () {
  const zoneName = yield* Config.schema(TrialZone, "AUTH_INTEGRATION_ZONE")
  const mailbox = yield* Config.schema(Email, "AUTH_INTEGRATION_MAILBOX")
  const hostname = `auth-integration.${zoneName}`
  const sendingDomain = `mail.${hostname}`
  const sender = `noreply@${sendingDomain}`
  const zone = Cloudflare.Zone.Zone.lookup({ name: zoneName })
  const subdomain = yield* Cloudflare.Email.SendingSubdomain("AuthSender", {
    zoneId: zone.zoneId,
    name: sendingDomain,
    previewEnabled: false
  })
  const mail = yield* Cloudflare.Email.SendEmail("AUTH_EMAIL", {
    allowedSenderAddresses: [sender],
    destinationAddress: Redacted.value(mailbox)
  })
  return {
    domain: { name: hostname, zoneName },
    origin: `https://${hostname}`,
    mail,
    sender,
    subdomain
  }
}).pipe(Effect.withSpan("AuthIntegration.email"))

/**
 * Bind the existing Resend sender to one controlled recipient on the trial website.
 *
 * @category programs
 */
export const trialResend = Effect.gen(function* () {
  const sender = yield* Config.schema(Email, "AUTH_INTEGRATION_RESEND_FROM").pipe(Config.option)
  if (O.isNone(sender)) return O.none()
  const mailbox = yield* Config.schema(Email, "AUTH_INTEGRATION_MAILBOX")
  const key = yield* Config.Redacted("AUTH_INTEGRATION_RESEND_SEND_KEY")
  return O.some({ from: Redacted.value(sender.value), mailbox, key })
})

/**
 * The integration stage's site Worker: a pinned name, so its workers.dev origin and its OAuth callbacks stay the same
 * between runs. Teardown still removes it.
 *
 * @category constants
 */
export const integrationSiteWorker = "inventory-website-auth-integration"

/**
 * Cloudflare's published always-pass Turnstile test keys (the app's `@inventory/access-host/IntegrationStage` holds
 * the same two, and `bun run beep app auth trial-outputs` refuses a stage output whose key differs from it).
 *
 * @category constants
 */
export const turnstileTestKeys = {
  siteKey: "1x00000000000000000000AA",
  secret: "1x0000000000000000000000000000000AA"
} as const

/** The bindings only the integration stage's own config turns on. */
const switchNames = ["AUTH_TURNSTILE_SITE_KEY", "AUTH_TURNSTILE_SECRET", "AUTH_TRIAL_PLUGIN_ROUTES"] as const

/**
 * The integration stage's two switches as site bindings: Cloudflare's always-pass test keys, and the plugin routes
 * with Have I Been Pwned on its trial's password routes.
 *
 * @category constants
 */
export const integrationSwitches = {
  AUTH_TURNSTILE_SITE_KEY: turnstileTestKeys.siteKey,
  AUTH_TURNSTILE_SECRET: Redacted.make(turnstileTestKeys.secret),
  AUTH_TRIAL_PLUGIN_ROUTES: "on"
} as const

/**
 * Why a stage's site bindings are refused: a stage other than the integration stage that carries the test keys, the
 * plugin routes or any Turnstile binding at all. None when the bindings may be deployed.
 *
 * @category getters
 */
export const integrationSwitchRefusal = (input: {
  readonly integration: boolean
  readonly bindings: Readonly<Record<string, unknown>>
}): O.Option<string> =>
  !input.integration && A.some(switchNames, (name) => R.has(input.bindings, name))
    ? O.some("Only the integration stage's own config may bind the Turnstile test keys or the plugin routes.")
    : O.none()

/**
 * The auth trial's named operators, a comma-separated list of emails, when the deploy sets it: the one list the trial,
 * preview and staging bind to both Workers, so the access model's admin path finds the operators the site does.
 *
 * @category constants
 */
export const trialOperators = Config.Redacted("AUTH_INTEGRATION_OPERATOR_EMAILS").pipe(Config.option)

/**
 * The named operators a stage binds to both Workers: on a preview and on staging, the auth trial's list as the deploy
 * sets it, where an operator founds an organization through the access model's admin path; on a trial stage, the list
 * its trial `declared`; none on any other stage.
 *
 * **Details**
 *
 * decision: 2026-12-16-the-models-worker-reads-the-operator-list-itself
 * decision: 2026-12-16-preview-and-staging-get-one-operator-kept-in-1password
 *
 * @category programs
 */
export const stageOperators = Effect.fnUntraced(function* (stage: {
  readonly plan: StagePlan
  readonly declared: O.Option<Redacted.Redacted>
}): Effect.fn.Return<O.Option<Redacted.Redacted>, Config.ConfigError> {
  const onPreviewOrStaging = StagePlan.guards.Preview(stage.plan) || StagePlan.guards.Staging(stage.plan)
  return onPreviewOrStaging ? yield* trialOperators : stage.declared
})

/**
 * Declare a synthetic PostgreSQL project and uncached connection within each trial's own stage.
 *
 * @category programs
 */
export const authIntegration = Effect.gen(function* () {
  const credential = yield* Config.Redacted("AUTH_INTEGRATION_SCIM_TOKEN")
  const operators = yield* trialOperators
  const orgId = yield* Config.NonEmptyString("AUTH_INTEGRATION_NEON_ORG")
  const path = yield* Path.Path
  const project = yield* Neon.Project("AuthTrialProject", { orgId, defaultBranchName: "synthetic-parent" })
  const branch = yield* Neon.Branch("AuthTrialBranch", {
    project,
    parentBranch: { branchId: project.defaultBranchId },
    initSource: "parent-data",
    migrations: path.resolve(import.meta.dirname, "../../auth-integration/postgres")
  })
  const connection = yield* Cloudflare.Hyperdrive.Connection("AuthDatabase", {
    origin: branch.origin,
    caching: { disabled: true }
  })
  return { project, branch, connection, credential, operators }
}).pipe(Effect.withSpan("AuthIntegration.stack"))
