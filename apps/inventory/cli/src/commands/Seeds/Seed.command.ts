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
import { SeedAuthStore, SeedDeployment, SeedOperator, SeedSecret, SeedStage } from "./Seed.schema.ts"
import { seedD1Layer } from "./SeedD1.layer.ts"
import { seedPeople } from "./SeedPeople.task.ts"
import { SeedProvisioning } from "./SeedProvisioning.service.ts"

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
  if (
    deployment.stage !== stage ||
    !Str.startsWith(deployment.seedSiteWorker, `inventory-website-${stage}-`) ||
    !Str.startsWith(deployment.url.hostname, `${deployment.seedSiteWorker}.`) ||
    !/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/$/.test(deployment.url.href)
  )
    return yield* invalid()
  return deployment
})

const required = <Value>(input: {
  readonly config: Config.Config<Value>
  readonly setting: string
}): Effect.Effect<Value, CommandFailed> =>
  input.config.pipe(Effect.mapError(() => failed(`Set ${input.setting} in the deploy environment before seeding.`)))

const secret = (setting: string) => required({ config: Config.schema(SeedSecret, setting), setting })

const seed = Effect.fnUntraced(function* (input: {
  readonly stage: string
  readonly deploymentFile: string
}): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem | HttpClient.HttpClient> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs
    .readFileString(input.deploymentFile)
    .pipe(Effect.mapError(() => failed("Could not read the public Alchemy deployment file.")))
  const deployment = yield* readSeedDeployment({ stage: input.stage, text })
  if (SeedAuthStore.is.Postgres(deployment.seedAuthStore))
    return yield* failed("Staging uses PostgreSQL for sign-in. The seed needs an approved provisioner for that store.")
  const staging = deployment.stage === "staging"
  const accountSetting = staging ? "STAGING_CLOUDFLARE_ACCOUNT_ID" : "CLOUDFLARE_ACCOUNT_ID"
  const tokenSetting = staging ? "STAGING_CLOUDFLARE_API_TOKEN" : "CLOUDFLARE_API_TOKEN"
  const cloudAccount = yield* required({ config: Config.NonEmptyString(accountSetting), setting: accountSetting })
  const apiToken = yield* secret(tokenSetting)
  const emailSetting = "SEED_OPERATOR_EMAIL"
  const email = yield* required({
    config: Config.schema(SeedOperator.fields.email, emailSetting),
    setting: emailSetting
  })
  const operator = SeedOperator.make({ email, password: yield* secret("SEED_OPERATOR_PASSWORD") })
  const adminPassword = yield* secret(staging ? "STAGING_TEST_ACCOUNT_PASSWORD" : "PREVIEW_TEST_ACCOUNT_PASSWORD")
  const access = staging
    ? O.none()
    : O.some({
        id: yield* secret("PREVIEW_AGENT_CLIENT_ID"),
        secret: yield* secret("PREVIEW_AGENT_CLIENT_SECRET")
      })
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
