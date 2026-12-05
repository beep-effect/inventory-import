/**
 * The isolated provider resources for the authentication trial. The project owns its synthetic parent branch.
 * Only the site sends email. Both Workers will use the same uncached connection for current authorization reads.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Neon from "@alchemy.run/neon"

import { Email } from "@beep/schema/Email"

import { Hostname } from "../Stage.schema.ts"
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

const TrialWidgetHostname = Hostname.check(
  S.isPattern(/^inventory-website-auth-integration-[a-z0-9-]+\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.workers\.dev$/)
).pipe($I.annotate("TrialWidgetHostname", { description: "The generated workers.dev hostname of the inbox trial" }))

/**
 * Restrict the managed Turnstile widget to the website created by the first stage apply.
 *
 * @category programs
 */
export const trialTurnstile = Effect.gen(function* () {
  const hostname = yield* Config.schema(TrialWidgetHostname, "AUTH_INTEGRATION_TURNSTILE_HOST").pipe(Config.option)
  if (O.isNone(hostname)) return O.none()
  const widget = yield* Cloudflare.Turnstile.Widget("AuthTurnstile", {
    domains: [hostname.value],
    mode: "managed",
    clearanceLevel: "no_clearance"
  })
  return O.some(widget)
})

/**
 * Declare a synthetic PostgreSQL project and uncached connection within each trial's own stage.
 *
 * @category programs
 */
export const authIntegration = Effect.gen(function* () {
  const credential = yield* Config.Redacted("AUTH_INTEGRATION_SCIM_TOKEN")
  const operators = yield* Config.Redacted("AUTH_INTEGRATION_OPERATOR_EMAILS").pipe(Config.option)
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
