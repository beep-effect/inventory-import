/**
 * The isolated provider resources for the authentication trial. The project owns its synthetic parent branch.
 * Only the site sends email. Both Workers will use the same uncached connection for current authorization reads.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Neon from "@alchemy.run/neon"

import { Email } from "@beep/schema/Email"

import { Hostname } from "./Stage.schema.ts"
import { $I } from "./internal/identity.ts"

// The longest name made below is mail.auth-integration.<zone>.
const TrialZone = Hostname.check(
  S.isMaxLength(231),
  S.isPattern(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/)
).pipe($I.annotate("TrialZone", { description: "The DNS zone containing the integration site and sender" }))

/**
 * Declare the resources once in the trial stage. The only public address is the site's custom hostname.
 *
 * @category programs
 */
export const authIntegration = Effect.gen(function* () {
  const zoneName = yield* Config.schema(TrialZone, "AUTH_INTEGRATION_ZONE")
  const mailbox = yield* Config.schema(Email, "AUTH_INTEGRATION_MAILBOX")
  const credential = yield* Config.Redacted("AUTH_INTEGRATION_SCIM_TOKEN")
  const hostname = `auth-integration.${zoneName}`
  const sendingDomain = `mail.${hostname}`
  const sender = `noreply@${sendingDomain}`
  const zone = Cloudflare.Zone.Zone.lookup({ name: zoneName })
  const project = yield* Neon.Project("AuthTrialProject", { defaultBranchName: "synthetic-parent" })
  const branch = yield* Neon.Branch("AuthTrialBranch", {
    project,
    parentBranch: { branchId: project.defaultBranchId },
    initSource: "parent-data"
  })
  const connection = yield* Cloudflare.Hyperdrive.Connection("AuthDatabase", {
    origin: branch.origin,
    caching: { disabled: true }
  })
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
    connection,
    credential,
    mail,
    sender,
    subdomain
  }
}).pipe(Effect.withSpan("AuthIntegration.stack"))
