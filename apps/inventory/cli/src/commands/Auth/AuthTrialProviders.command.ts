/**
 * Read provider identity and the Neon plan before the hosted trial allocates resources.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { CredentialsFromEnv as cloudflareCredentials } from "@distilled.cloud/cloudflare/Credentials"
import * as Accounts from "@distilled.cloud/cloudflare/accounts"
import * as Neon from "@distilled.cloud/neon"
import { CredentialsFromEnv as neonCredentials } from "@distilled.cloud/neon/Credentials"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

const verify = Effect.gen(function* () {
  const accountId = yield* Config.NonEmptyString("CLOUDFLARE_ACCOUNT_ID")
  const orgId = yield* Config.NonEmptyString("AUTH_INTEGRATION_NEON_ORG")
  const account = yield* Accounts.getAccount({ accountId }).pipe(
    Effect.mapError(() => CommandFailed.make({ message: "Could not verify the trial Cloudflare account." }))
  )
  if (account.id !== accountId)
    return yield* CommandFailed.make({ message: "Cloudflare returned a different trial account." })
  const org = yield* Neon.getOrganization({ org_id: orgId }).pipe(
    Effect.mapError(() => CommandFailed.make({ message: "Could not verify the trial Neon organization." }))
  )
  if (org.id !== orgId || !A.contains(["free", "free_v2", "free_v3"], org.plan))
    return yield* CommandFailed.make({ message: "The configured Neon organization must be on a free plan." })
  yield* Console.log("Verified the preview Cloudflare account and the free Neon organization.")
})

/**
 * Check the provider accounts used by the auth-integration deployment.
 *
 * @category commands
 */
export const authTrialProvidersCommand = Command.make("trial-providers", {}, () => verify).pipe(
  Command.provide(Layer.mergeAll(cloudflareCredentials, neonCredentials, FetchHttpClient.layer)),
  Command.withDescription("Check the configured preview Cloudflare account and free Neon organization."),
  example({ words: "", does: "Read the accounts used by the hosted authentication trial" })
)
