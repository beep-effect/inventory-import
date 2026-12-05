/**
 * GitHub Actions credentials for the hosted authentication trials on the preview account.
 * Only main may use this environment.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as GitHub from "@alchemy.run/github"
import * as Alchemy from "alchemy"
import * as Secrets from "alchemy/Secrets"

import { opEnvReferences } from "./OpReferences.stack.ts"
import { previewAccountVariable, previewTokenVariable } from "./StagePlan.rules.ts"
import { accountIdOf } from "./internal/deployment.ts"

const organization = "AUTH_INTEGRATION_NEON_ORG"
const neonKey = "NEON_API_KEY"
const repository = { owner: "beep-effect", repository: "inventory-import" }

/**
 * Configure the dedicated auth-integration environment from the preview profile.
 *
 * @category programs
 */
export default Alchemy.Stack(
  "inventory-auth-trial-workflow",
  {
    providers: Layer.mergeAll(GitHub.providers(), Cloudflare.providers()),
    state: Cloudflare.state(),
    secrets: [
      Secrets.DotEnv(),
      opEnvReferences(() => [previewAccountVariable, previewTokenVariable, organization, neonKey])
    ]
  },
  Effect.gen(function* () {
    const accountId = yield* accountIdOf(previewAccountVariable)
    const token = yield* Config.Redacted(previewTokenVariable)
    const orgId = yield* Config.NonEmptyString(organization)
    const apiKey = yield* Config.Redacted(neonKey)
    const environment = yield* GitHub.Environment("AuthIntegration", {
      ...repository,
      name: "auth-integration",
      deploymentBranchPolicy: { customBranchPolicies: ["main"] }
    })
    const target = { ...repository, environment }
    yield* GitHub.Variable("PreviewAccount", { ...target, name: "CLOUDFLARE_ACCOUNT_ID", value: accountId })
    yield* GitHub.Variable("NeonOrganization", { ...target, name: organization, value: orgId })
    yield* GitHub.Secret("PreviewCloudflareToken", { ...target, name: "CLOUDFLARE_API_TOKEN", value: token })
    yield* GitHub.Secret("NeonApiKey", { ...target, name: neonKey, value: apiKey })
    return { environment: "auth-integration" }
  })
)
