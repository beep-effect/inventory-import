/**
 * Verify removal of the providers' stage resources using IDs retained before the integration trial was destroyed.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { CredentialsFromEnv as cloudflareCredentials } from "@distilled.cloud/cloudflare/Credentials"
import * as D1 from "@distilled.cloud/cloudflare/d1"
import * as Hyperdrive from "@distilled.cloud/cloudflare/hyperdrive"
import * as Workers from "@distilled.cloud/cloudflare/workers"
import * as Neon from "@distilled.cloud/neon"
import { CredentialsFromEnv as neonCredentials } from "@distilled.cloud/neon/Credentials"

import { integrationSiteWorker, turnstileTestKeys } from "@inventory/access-host/IntegrationStage"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import {
  RemovalRecord,
  confirmTrialRemoval,
  hasDeletedProject,
  matchesRemovalRecord,
  trialRun
} from "./TrialRemoval.task.ts"

/** Validate the identity of the deployment before contacting either provider. */
const recordedDeployment = Effect.gen(function* () {
  const accountId = yield* Config.NonEmptyString("CLOUDFLARE_ACCOUNT_ID")
  const organization = yield* Config.NonEmptyString("AUTH_INTEGRATION_NEON_ORG")
  const site = yield* Config.NonEmptyString("AUTH_INTEGRATION_SITE_WORKER")
  const hostname = yield* Config.NonEmptyString("AUTH_INTEGRATION_TURNSTILE_HOST")
  const model = yield* Config.NonEmptyString("AUTH_INTEGRATION_MODEL_WORKER")
  const databaseId = yield* Config.NonEmptyString("AUTH_INTEGRATION_ROSTER_ID")
  const hyperdriveId = yield* Config.NonEmptyString("AUTH_INTEGRATION_HYPERDRIVE_ID")
  const project = yield* Config.NonEmptyString("AUTH_INTEGRATION_PROJECT_ID")
  const child = yield* Config.NonEmptyString("AUTH_INTEGRATION_BRANCH_ID")
  const parent = yield* Config.NonEmptyString("AUTH_INTEGRATION_PARENT_ID")
  const sitekey = yield* Config.NonEmptyString("AUTH_INTEGRATION_TURNSTILE_SITE_KEY")
  const retained = yield* Config.schema(RemovalRecord, "AUTH_INTEGRATION_REMOVAL_RECORD")
  const expected = {
    ...(yield* trialRun),
    accountId,
    organization,
    site,
    hostname,
    model,
    databaseId,
    hyperdriveId,
    project,
    child,
    parent,
    sitekey
  }
  if (!matchesRemovalRecord(retained.identifiers, expected))
    return yield* CommandFailed.make({
      message: "Removal unverified: deployment identifiers differ from the live readback."
    })
  if (site !== integrationSiteWorker)
    return yield* CommandFailed.make({
      message: `The receipt must name the pinned site Worker ${integrationSiteWorker}.`
    })
  if (site === model || child === parent)
    return yield* CommandFailed.make({
      message: "The receipt must identify distinct Workers and distinct Neon branches."
    })
  // The integration stage binds Cloudflare's always-pass test keys, which are no resource of the account.
  if (sitekey !== turnstileTestKeys.siteKey)
    return yield* CommandFailed.make({ message: "The receipt must name Cloudflare's always-pass test site key." })
  return { ...expected, observedAt: retained.observedAt }
})

const verify = Effect.gen(function* () {
  const {
    accountId,
    organization,
    site,
    hostname,
    model,
    databaseId,
    hyperdriveId,
    project,
    child,
    parent,
    observedAt
  } = yield* recordedDeployment
  // Verify the account and organization are reachable before interpreting any missing resource.
  const domain = yield* Workers.getSubdomain({ accountId }).pipe(
    Effect.mapError(() => CommandFailed.make({ message: "Could not read the trial Cloudflare account." }))
  )
  if (hostname !== `${site}.${domain.subdomain}.workers.dev`)
    return yield* CommandFailed.make({
      message: "The retained site hostname does not belong to this Worker and account."
    })
  const org = yield* Neon.getOrganization({ org_id: organization }).pipe(
    Effect.mapError(() => CommandFailed.make({ message: "Could not read the trial Neon organization." }))
  )
  if (org.id !== organization) return yield* CommandFailed.make({ message: "Neon returned a different organization." })
  const deleted = yield* Neon.listProjects({
    org_id: organization,
    search: project,
    recoverable: true,
    limit: 400
  }).pipe(
    Effect.mapError(() =>
      CommandFailed.make({
        message: "Removal unverified: Neon could not list deleted projects in the trial organization."
      })
    )
  )
  if (!hasDeletedProject({ organization, project, observedAt, records: deleted.projects }))
    return yield* CommandFailed.make({
      message: "Removal unverified: Neon did not return a deletion record for this project in the trial organization."
    })
  for (const worker of [site, model]) {
    yield* confirmTrialRemoval({
      resource: `Worker ${worker}`,
      absentTag: "WorkerNotFound",
      read: Workers.getScriptScriptAndVersionSetting({ accountId, scriptName: worker })
    })
  }
  yield* confirmTrialRemoval({
    resource: `D1 ${databaseId}`,
    absentTag: "DatabaseNotFound",
    read: D1.getDatabase({ accountId, databaseId })
  })
  yield* confirmTrialRemoval({
    resource: `Hyperdrive ${hyperdriveId}`,
    absentTag: "HyperdriveConfigNotFound",
    read: Hyperdrive.getConfig({ accountId, hyperdriveId })
  })
  for (const branch of [child, parent]) {
    yield* confirmTrialRemoval({
      resource: `Neon branch ${branch}`,
      absentTag: "NotFound",
      read: Neon.getProjectBranch({ project_id: project, branch_id: branch })
    })
  }
  yield* confirmTrialRemoval({
    resource: `Neon project ${project}`,
    absentTag: "NotFound",
    read: Neon.getProject({ project_id: project })
  })
  yield* Console.log(
    "Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget."
  )
})

/**
 * Read the recorded Cloudflare and Neon resources after Alchemy destroys the integration stage.
 *
 * @category commands
 */
export const authTrialRemovedCommand = Command.make("trial-removed", {}, () => verify).pipe(
  Command.provide(Layer.mergeAll(cloudflareCredentials, neonCredentials, FetchHttpClient.layer)),
  Command.withDescription("Verify removal of the integration stage's Cloudflare and Neon resources."),
  example({ words: "", does: "Reads the resource IDs recorded before teardown" })
)
