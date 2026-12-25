/**
 * GitHub Actions credentials for the hosted authentication trials on the preview account.
 * Only main may use this environment.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as GitHub from "@alchemy.run/github"
import * as Alchemy from "alchemy"
import * as Secrets from "alchemy/Secrets"

import { Email } from "@beep/schema/Email"

import { opEnvReferences } from "./OpReferences.stack.ts"
import { previewAccountVariable, previewTokenVariable } from "./StagePlan.rules.ts"
import { accountIdOf } from "./internal/deployment.ts"
import { whileDeploymentsArePaused } from "./internal/deploymentsPaused.ts"

const organization = "AUTH_INTEGRATION_NEON_ORG"
const neonKey = "NEON_API_KEY"
const repository = { owner: "beep-effect", repository: "inventory-import" }

/**
 * The environment's optional secrets beside the sending key: the Google and Microsoft clients the deploy binds to the
 * trial's site Worker, the full-access Resend key only the email-code step holds, and the Entra tenant, OIDC client
 * and SAML metadata address the single sign-on registration of Prairie reads, with the Google and Entra proofs'
 * members and the domain Prairie verifies on this stage alone. Stripe is scoped to the test-mode checkout job.
 */
const optionalSecrets = [
  { resource: "GoogleClientId", name: "GOOGLE_CLIENT_ID" },
  { resource: "GoogleClientSecret", name: "GOOGLE_CLIENT_SECRET" },
  { resource: "MicrosoftClientId", name: "MICROSOFT_CLIENT_ID" },
  { resource: "MicrosoftClientSecret", name: "MICROSOFT_CLIENT_SECRET" },
  { resource: "TrialResendReadKey", name: "RESEND_READ_API_KEY" },
  { resource: "TrialStripeTestKey", name: "AUTH_INTEGRATION_STRIPE_TEST_KEY" },
  { resource: "EntraTenantId", name: "AUTH_INTEGRATION_ENTRA_TENANT_ID" },
  { resource: "EntraOidcClientId", name: "AUTH_INTEGRATION_ENTRA_OIDC_CLIENT_ID" },
  { resource: "EntraOidcClientSecret", name: "AUTH_INTEGRATION_ENTRA_OIDC_CLIENT_SECRET" },
  { resource: "EntraSamlMetadataUrl", name: "AUTH_INTEGRATION_ENTRA_SAML_METADATA_URL" },
  { resource: "GoogleMember", name: "AUTH_INTEGRATION_GOOGLE_MEMBER" },
  { resource: "EntraMember", name: "AUTH_INTEGRATION_ENTRA_MEMBER" },
  { resource: "EntraDomain", name: "AUTH_INTEGRATION_ENTRA_DOMAIN" }
] as const

/**
 * The GitHub environment the hosted trials run in, with the credentials its jobs are given.
 *
 * @category programs
 */
export const authTrialWorkflow = Effect.gen(function* () {
  const accountId = yield* accountIdOf(previewAccountVariable)
  const token = yield* Config.Redacted(previewTokenVariable)
  const orgId = yield* Config.NonEmptyString(organization)
  const apiKey = yield* Config.Redacted(neonKey)
  // hazard: retained, since GitHub sends a moved repository's old address on to the live one, so deleting what a
  // replacement left behind would delete the live environment. It stands between trials, whose own stage is what each
  // run removes. Destroying this stack removes its credentials and leaves the environment for a person to remove, once
  // an apply has stored this policy: a destroy reads the policy in the record, and an older record says to delete.
  const environment = yield* GitHub.Environment("AuthIntegration", {
    ...repository,
    name: "auth-integration",
    deploymentBranchPolicy: { customBranchPolicies: ["main"] }
  }).pipe(Alchemy.RemovalPolicy.retain())
  const target = { ...repository, environment }
  yield* GitHub.Variable("PreviewAccount", { ...target, name: "CLOUDFLARE_ACCOUNT_ID", value: accountId })
  yield* GitHub.Variable("NeonOrganization", { ...target, name: organization, value: orgId })
  yield* GitHub.Secret("PreviewCloudflareToken", { ...target, name: "CLOUDFLARE_API_TOKEN", value: token })
  yield* GitHub.Secret("NeonApiKey", { ...target, name: neonKey, value: apiKey })
  // The operator supplies a fresh domain-scoped key for one proof. Applying without it retires these three secrets.
  const sendKeyName = "AUTH_INTEGRATION_RESEND_SEND_KEY"
  const sendKey = yield* Config.Redacted(sendKeyName).pipe(Config.option)
  if (O.isSome(sendKey)) {
    const senderName = "AUTH_INTEGRATION_RESEND_FROM"
    const mailboxName = "AUTH_INTEGRATION_MAILBOX"
    const sender = yield* Config.schema(Email, senderName)
    const mailbox = yield* Config.schema(Email, mailboxName)
    yield* GitHub.Secret("TrialSender", { ...target, name: senderName, value: sender })
    yield* GitHub.Secret("TrialMailbox", { ...target, name: mailboxName, value: mailbox })
    yield* GitHub.Secret("TrialSendingKey", { ...target, name: sendKeyName, value: sendKey.value })
  }
  // Set in this environment from 1Password: an apply that is given them keeps them, one without them retires them.
  yield* Effect.forEach(
    optionalSecrets,
    ({ resource, name }) =>
      Config.Redacted(name).pipe(
        Config.option,
        Effect.flatMap(
          O.match({
            onNone: () => Effect.void,
            onSome: (value) => GitHub.Secret(resource, { ...target, name, value }).pipe(Effect.asVoid)
          })
        )
      ),
    { concurrency: 1 }
  )
  return { environment: "auth-integration" }
})

/**
 * Configure the dedicated auth-integration environment from the preview profile.
 *
 * @category programs
 */
export default whileDeploymentsArePaused(
  Alchemy.Stack(
    "inventory-auth-trial-workflow",
    {
      providers: Layer.mergeAll(GitHub.providers(), Cloudflare.providers()),
      state: Cloudflare.state(),
      secrets: [
        Secrets.DotEnv(),
        opEnvReferences(() => [previewAccountVariable, previewTokenVariable, organization, neonKey])
      ]
    },
    authTrialWorkflow
  )
)
