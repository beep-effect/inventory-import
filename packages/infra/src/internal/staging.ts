/**
 * Deployment credential isolation and the gate that protects the staging cutover.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import * as Alchemy from "alchemy"

import { StagingStageName } from "../Stage.schema.ts"
import { previewAccountVariable } from "../StagePlan.rules.ts"
import { accountIdOf, exactTrueOf, refusalsAsConfig, secretOf } from "./deployment.ts"
import { $I } from "./identity.ts"

/**
 * Production's account setting.
 *
 * @category constants
 */
export const productionAccountVariable = "PRODUCTION_CLOUDFLARE_ACCOUNT_ID"

/**
 * The dedicated user-owned token for the production account and the site's zone.
 *
 * @category constants
 */
export const productionTokenVariable = "PRODUCTION_CLOUDFLARE_API_TOKEN"

/**
 * The account to which staging deploys.
 *
 * @category constants
 */
export const stagingAccountVariable = "STAGING_CLOUDFLARE_ACCOUNT_ID"

/**
 * A Cloudflare account-owned token scoped to staging.
 *
 * @category constants
 */
export const stagingTokenVariable = "STAGING_CLOUDFLARE_API_TOKEN"

/** Explicit authorization to deploy to the isolated staging account after preparing its data. */
const stagingDeployEnabled = "STAGING_DEPLOY_ENABLED"

/**
 * Staging could not safely be deployed in its own account
 *
 * **Details**
 *
 * The refusal names the settings to correct.
 *
 * @see {@link StagingIsolationRefused.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class StagingIsolationRefused extends S.TaggedError<StagingIsolationRefused, { readonly brand: unique symbol }>(
  $I.id("StagingIsolationRefused")
)(
  "StagingIsolationRefused",
  { message: S.String.pipe(S.annotateKey({ description: "Which setting to correct before deploying" })) },
  { description: "Staging could not safely be deployed in its own account" }
) {}

export declare namespace StagingIsolationRefused {
  /**
   * The staging refusal on the wire.
   *
   * @see {@link StagingIsolationRefused} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StagingIsolationRefused"
    readonly message: string
  }
}

/**
 * Read and validate all account IDs before declaring GitHub settings or using a Cloudflare state store.
 *
 * @category programs
 */
export const distinctAccounts = Effect.gen(function* () {
  const production = yield* accountIdOf(productionAccountVariable)
  const preview = yield* accountIdOf(previewAccountVariable)
  const staging = yield* accountIdOf(stagingAccountVariable)
  if (staging === preview || staging === production || preview === production) {
    return yield* StagingIsolationRefused.make({
      message: `Set ${stagingAccountVariable}, ${previewAccountVariable} and ${productionAccountVariable} to three different Cloudflare accounts.`
    })
  }
  return { production, preview, staging }
}).pipe(Effect.withSpan("Staging.distinctAccounts"))

const dedicatedToken = ({
  variable,
  purpose
}: {
  readonly variable: string
  readonly purpose: string
}): Effect.Effect<Redacted.Redacted<string>, Config.ConfigError | StagingIsolationRefused> =>
  secretOf(variable).pipe(
    Effect.flatMap(
      O.match({
        onNone: () =>
          StagingIsolationRefused.make({
            message: `Set ${variable} to ${purpose}. On a workstation, add its 1Password reference to packages/infra/env/op.env.local.`
          }),
        onSome: Effect.succeed
      })
    )
  )

/**
 * Read the dedicated staging token and refuse missing or blank credentials.
 *
 * @category programs
 */
export const stagingToken = dedicatedToken({
  variable: stagingTokenVariable,
  purpose: "an account-owned token for the isolated staging account"
})

/**
 * Read the production credential only when the repository stack writes its protected secrets.
 *
 * @category programs
 */
export const productionToken = dedicatedToken({
  variable: productionTokenVariable,
  purpose: "an expiring user-owned token for the production account and the beep-effect.com zone"
})

/**
 * Use the staging pair for Alchemy's authentication on staging alone. This runs before providers and state, including
 * operations that load state without running the app's stack program. The checked code receives only staging names.
 *
 * @category programs
 */
export const stagingCloudflareConfig = Effect.gen(function* () {
  const stage = yield* Alchemy.Stage
  const config = yield* ConfigProvider.ConfigProvider
  if (!StagingStageName.is(stage)) return config

  if (!(yield* exactTrueOf(stagingDeployEnabled))) {
    return yield* StagingIsolationRefused.make({
      message: `Staging deployment is disabled until its isolated account and data are ready. Set ${stagingDeployEnabled}=true after verifying the cutover prerequisites.`
    })
  }
  yield* distinctAccounts
  yield* stagingToken

  return ConfigProvider.mapInput(config, (path) => {
    if (path[0] === "CLOUDFLARE_ACCOUNT_ID") return [stagingAccountVariable, ...A.drop(path, 1)]
    if (path[0] === "CLOUDFLARE_API_TOKEN") return [stagingTokenVariable, ...A.drop(path, 1)]
    return path
  })
}).pipe(Effect.withSpan("Staging.cloudflareConfig"))

/**
 * Supply the same checked credentials to the app's providers and its account-scoped state store.
 *
 * @category layers
 */
export const stagingCloudflareConfigLayer = ConfigProvider.layer(stagingCloudflareConfig.pipe(refusalsAsConfig)).pipe(
  Layer.orDie
)
