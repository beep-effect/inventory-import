/**
 * Seed the deployed preview or staging People models.
 *
 * decision: 2026-12-15-a-command-seeds-preview-and-staging-after-a-deploy
 * decision: 2026-12-16-preview-and-staging-get-one-operator-kept-in-1password
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { Credentials, apiTokenCredentials } from "@distilled.cloud/cloudflare/Credentials"

import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { stateDocument } from "../Auth/AuthTrialOutputs.command.ts"
import { failed } from "../Auth/TrialSite.task.ts"
import { SeedDeployment, SeedOperator, SeedSecret, SeedStage } from "./Seed.schema.ts"
import { requireSeedD1, seedD1Layer } from "./SeedD1.layer.ts"
import { seedPeople } from "./SeedPeople.task.ts"
import { SeedProvisioning } from "./SeedProvisioning.service.ts"

/** Match the deployed Worker name and its HTTPS workers.dev address. */
const matchesSiteAddress = (deployment: SeedDeployment): boolean =>
  Str.startsWith(deployment.seedSiteWorker, `inventory-website-${deployment.stage}-`) &&
  Str.startsWith(deployment.url.hostname, `${deployment.seedSiteWorker}.`) &&
  /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/$/.test(deployment.url.href)

/** Read the public stage output and require the requested stage and its site Worker. @category programs */
export const readSeedDeployment = Effect.fnUntraced(function* (input: {
  readonly stage: string
  readonly text: string
}): Effect.fn.Return<SeedDeployment, CommandFailed> {
  const stage = yield* S.decodeUnknownEffect(SeedStage)(input.stage).pipe(
    Effect.mapError(() => failed("Use --stage staging or --stage pr-N for a numbered preview."))
  )
  const document = stateDocument(input.text)
  const invalid = () => failed("The deployment file must contain the public output of the requested Alchemy stage.")
  if (O.isNone(document)) return yield* invalid()
  const deployment = yield* SeedDeployment.fromJson(document.value).pipe(Effect.mapError(invalid))
  if (deployment.stage !== stage || !matchesSiteAddress(deployment)) return yield* invalid()
  return deployment
})

const required = <Value>(input: {
  readonly config: Config.Config<Value>
  readonly setting: string
}): Effect.Effect<Value, CommandFailed> =>
  input.config.pipe(Effect.mapError(() => failed(`Set ${input.setting} in the deploy environment before seeding.`)))

const secret = (setting: string) => required({ config: Config.schema(SeedSecret, setting), setting })

/** Read Cloudflare Access credentials in the order used by the seed command. */
const previewAccess = Effect.gen(function* () {
  const id = yield* secret("PREVIEW_AGENT_CLIENT_ID")
  const accessSecret = yield* secret("PREVIEW_AGENT_CLIENT_SECRET")
  return O.some({ id, secret: accessSecret })
})

const seed = Effect.fnUntraced(function* (input: {
  readonly stage: string
  readonly deploymentFile: string
}): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem | HttpClient.HttpClient> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs
    .readFileString(input.deploymentFile)
    .pipe(Effect.mapError(() => failed("Could not read the public Alchemy deployment file.")))
  const deployment = yield* readSeedDeployment({ stage: input.stage, text })
  yield* requireSeedD1(deployment)
  const staging = deployment.stage === "staging"
  const { accountSetting, tokenSetting, adminSetting } = staging
    ? {
        accountSetting: "STAGING_CLOUDFLARE_ACCOUNT_ID",
        tokenSetting: "STAGING_CLOUDFLARE_API_TOKEN",
        adminSetting: "STAGING_TEST_ACCOUNT_PASSWORD"
      }
    : {
        accountSetting: "CLOUDFLARE_ACCOUNT_ID",
        tokenSetting: "CLOUDFLARE_API_TOKEN",
        adminSetting: "PREVIEW_TEST_ACCOUNT_PASSWORD"
      }
  const cloudAccount = yield* required({ config: Config.NonEmptyString(accountSetting), setting: accountSetting })
  const apiToken = yield* secret(tokenSetting)
  const emailSetting = "SEED_OPERATOR_EMAIL"
  const email = yield* required({
    config: Config.schema(SeedOperator.fields.email, emailSetting),
    setting: emailSetting
  })
  const password = yield* secret("SEED_OPERATOR_PASSWORD")
  const operator = SeedOperator.make({ email, password })
  const adminPassword = yield* secret(adminSetting)
  const access = staging ? O.none() : yield* previewAccess
  yield* SeedProvisioning.use(({ ensureOperator }) => ensureOperator(operator)).pipe(
    Effect.provide(seedD1Layer({ deployment, cloudAccount })),
    Effect.provideService(Credentials, Effect.succeed(apiTokenCredentials({ apiToken, accountId: cloudAccount }))),
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
    Effect.withTracerEnabled(false)
  )
  yield* seedPeople({ site: { origin: deployment.url.origin, access }, operator, adminPassword })
})

/** Seed a successfully deployed preview or staging site. @category commands */
export const seedCommand = Command.make(
  "seed",
  {
    stage: Flag.String("stage").pipe(Flag.withDescription("The deployed stage, pr-N or staging")),
    deploymentFile: Flag.String("deployment-file").pipe(
      Flag.withDescription("Public output from alchemy state read inventory/<stage>/output")
    )
  },
  seed
).pipe(
  Command.withDescription(
    "Found the two stored organizations on a deployed preview or staging site and seed their people"
  ),
  example({
    words: "--stage pr-2021 --deployment-file preview.json",
    does: "Seeds and verifies the two organizations on that preview"
  })
)
