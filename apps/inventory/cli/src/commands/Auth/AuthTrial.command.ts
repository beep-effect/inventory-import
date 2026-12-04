/**
 * Operator readback and synthetic accounts for the dedicated authentication integration stage.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import type { Credentials as CfCredentials } from "@distilled.cloud/cloudflare/Credentials"
import { CredentialsFromEnv as cloudflareCredentials } from "@distilled.cloud/cloudflare/Credentials"
import * as D1 from "@distilled.cloud/cloudflare/d1"
import * as EmailSending from "@distilled.cloud/cloudflare/email-sending"
import * as Hyperdrive from "@distilled.cloud/cloudflare/hyperdrive"
import * as Workers from "@distilled.cloud/cloudflare/workers"
import * as Neon from "@distilled.cloud/neon"
import type { Credentials as NeonCredentials } from "@distilled.cloud/neon/Credentials"
import { CredentialsFromEnv as neonCredentials } from "@distilled.cloud/neon/Credentials"
import { hashPassword } from "better-auth/crypto"
import { Pool } from "pg"

import { Email } from "@beep/schema/Email"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

const failed = (message: string) => CommandFailed.make({ message })

// No provider response or SQL parameter is attached to the CLI error.
const read =
  (operation: string) =>
  <A, E, R>(task: Effect.Effect<A, E, R>) =>
    Effect.mapError(task, () => failed(operation))

const prepare = Effect.fn("auth.prepareTrial")(function* (input: {
  readonly accountId: string
  readonly databaseId: string
  readonly connection: Redacted.Redacted<string>
  readonly mailbox: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed | Config.ConfigError, Scope.Scope | CfCredentials | HttpClient.HttpClient> {
  const adminPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  if (Redacted.value(adminPassword).length < 20)
    return yield* failed("Supply a private reviewer password of at least twenty characters.")
  const password = yield* Effect.tryPromise({
    try: () => adminPassword.pipe(Redacted.value, hashPassword),
    catch: () => failed("The reviewer password could not be prepared.")
  })
  const pool = yield* Effect.acquireRelease(
    Effect.sync(() => new Pool({ connectionString: Redacted.value(input.connection), max: 1 })),
    (pool) => Effect.promise(() => pool.end())
  )
  // Read the trial view before any writes. A different or incompletely migrated branch has no such view.
  yield* Effect.tryPromise({
    try: () => pool.query('SELECT id FROM "directorySession" LIMIT 0'),
    catch: () => failed("The deployed PostgreSQL branch has no readable trial session view.")
  })
  const mailbox = Redacted.value(input.mailbox)
  const reviewer = "reviewer@inventory-trial.invalid"
  if (mailbox === reviewer) return yield* failed("The controlled recipient must differ from the reviewer account.")
  const roster = yield* D1.queryDatabase({
    accountId: input.accountId,
    databaseId: input.databaseId,
    batch: [
      {
        sql: "INSERT INTO organization(id,name,slug,createdAt) VALUES (?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(id) DO NOTHING",
        params: ["org_prairie", "Prairie", "prairie", "org_northline", "Northline", "northline"]
      },
      {
        sql: `INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES (?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(id) DO NOTHING`,
        params: ["usr_dana", "Dana", mailbox, "usr_reviewer", "Trial reviewer", reviewer]
      },
      {
        sql: `INSERT INTO member(id,organizationId,userId,name,role,createdAt) VALUES
        ('mem_dana','org_prairie','usr_dana','Dana','editor','2026-01-01T00:00:00.000Z'),
        ('mem_dana_northline','org_northline','usr_dana','Dana','editor','2026-01-02T00:00:00.000Z'),
        ('mem_reviewer','org_prairie','usr_reviewer','Trial reviewer','admin','2026-01-01T00:00:00.000Z'),
        ('mem_reviewer_northline','org_northline','usr_reviewer','Trial reviewer','admin','2026-01-02T00:00:00.000Z'),
        ('mem_directory','org_prairie',NULL,'Prairie directory','admin','2026-01-01T00:00:00.000Z')
        ON CONFLICT(id) DO NOTHING`
      },
      {
        sql: 'SELECT 1 AS present FROM "user" WHERE (id=? AND email=?) OR (id=? AND email=?)',
        params: ["usr_dana", mailbox, "usr_reviewer", reviewer]
      }
    ]
  }).pipe(read("The integration roster could not be prepared."))
  if (
    roster.result.length !== 4 ||
    roster.result[3]?.results?.length !== 2 ||
    !A.every(roster.result, (result) => result.success === true)
  ) {
    return yield* failed("D1 did not acknowledge every fixture statement.")
  }
  // Authentication opens only after the roster exists. All PostgreSQL changes share one statement.
  // A retry never restores a removed membership or resets a password, verification record, or directory revision.
  yield* Effect.tryPromise({
    try: () =>
      pool.query(
        `WITH people AS (
      INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt")
        VALUES ('usr_dana','Dana',$1,true,now(),now()),('usr_reviewer','Trial reviewer',$2,true,now(),now())
        ON CONFLICT(id) DO NOTHING RETURNING id
    ), credential AS (
      INSERT INTO account(id,"accountId","userId","providerId",password,"createdAt","updatedAt")
        VALUES ('trial_reviewer_password','usr_reviewer','usr_reviewer','credential',$3,now(),now())
        ON CONFLICT(id) DO NOTHING
    ) INSERT INTO "directoryLink"(id,"connectionId","organizationId","externalId","userId","memberId","actorId",active,"desiredRole",revision,applied)
      VALUES ('prairie-staff-1','prairie-directory','org_prairie','employee-1','usr_dana','mem_dana','mem_directory',true,'editor',0,0)
      ON CONFLICT(id) DO NOTHING`,
        [mailbox, reviewer, password]
      ),
    catch: () => failed("PostgreSQL could not prepare the trial identities. The D1 fixture can be replayed.")
  })
  const existing = yield* Effect.tryPromise({
    try: () =>
      pool.query('SELECT id FROM "user" WHERE (id=$1 AND email=$2 AND "emailVerified") OR (id=$3 AND email=$4)', [
        "usr_dana",
        mailbox,
        "usr_reviewer",
        reviewer
      ]),
    catch: () => failed("The trial identities could not be read back.")
  })
  if (existing.rowCount !== 2) return yield* failed("The existing trial identities differ from the requested fixture.")
  yield* Console.log("Prepared the two synthetic identities and the Prairie directory binding.")
}, Effect.scoped)

/** Follow the public hostname to its actual private binding before trusting either database ID. */
const checkWorkers = Effect.fn("auth.checkTrialWorkers")(function* ({
  accountId,
  hostname,
  zone,
  databaseId,
  hyperdriveId,
  mailbox
}: {
  readonly accountId: string
  readonly hostname: string
  readonly zone: string
  readonly databaseId: string
  readonly hyperdriveId: string
  readonly mailbox: Redacted.Redacted<string>
}): Effect.fn.Return<
  { readonly site: string; readonly model: string; readonly zoneId: string },
  CommandFailed,
  CfCredentials | HttpClient.HttpClient
> {
  const domains = yield* Workers.listDomains({ accountId, hostname }).pipe(
    read("Cloudflare could not confirm the integration hostname.")
  )
  const site = A.findFirst(
    domains.result,
    (domain) => domain.enabled && domain.hostname === hostname && domain.zoneName === zone
  )
  if (O.isNone(site)) return yield* failed("The integration hostname has no enabled attachment in the preview account.")
  const bindingsFor = (scriptName: string) =>
    Workers.getScriptScriptAndVersionSetting({ accountId, scriptName }).pipe(
      read("Cloudflare could not read the Worker bindings."),
      Effect.map((settings) => settings.bindings ?? [])
    )
  const siteBindings = yield* bindingsFor(site.value.service)
  const serviceBinding = S.decodeUnknownOption(
    S.Struct({
      // literal-case: Cloudflare spells the service binding discriminator in lower case.
      type: S.Literal("service"),
      service: S.String
    })
  )
  const model = O.flatMap(
    A.findFirst(siteBindings, (binding) => binding.name === "MODEL"),
    (binding) => serviceBinding(binding)
  )
  if (O.isNone(model)) return yield* failed("The site has no private model service binding.")
  const modelBindings = yield* bindingsFor(model.value.service)
  for (const bindings of [siteBindings, modelBindings]) {
    if (
      !A.some(bindings, (b) => b.type === "d1" && b.name === "DB" && b.databaseId === databaseId) ||
      !A.some(bindings, (b) => b.type === "hyperdrive" && b.name === "AUTH_DATABASE" && b.id === hyperdriveId)
    ) {
      return yield* failed("The two Workers must bind the same stage roster and Hyperdrive.")
    }
  }
  if (
    !A.some(
      siteBindings,
      (b) =>
        b.type === "send_email" &&
        b.name === "AUTH_EMAIL" &&
        b.destinationAddress === Redacted.value(mailbox) &&
        b.allowedSenderAddresses?.length === 1 &&
        b.allowedSenderAddresses[0] === `noreply@mail.${hostname}`
    ) ||
    A.some(modelBindings, (b) => b.name === "AUTH_EMAIL" || b.name === "AUTH_SCIM_TOKEN")
  ) {
    return yield* failed("The observed send binding or the private model bindings differ from the dedicated stage.")
  }
  return { site: site.value.service, model: model.value.service, zoneId: site.value.zoneId }
})

/** Compare the branch returned by Neon with the origin Hyperdrive actually uses. */
const checkBranch = Effect.fn("auth.checkTrialBranch")(function* ({
  accountId,
  projectId,
  branchId,
  parentId,
  orgId,
  hyperdriveId
}: {
  readonly accountId: string
  readonly projectId: string
  readonly branchId: string
  readonly parentId: string
  readonly orgId: string
  readonly hyperdriveId: string
}): Effect.fn.Return<
  Redacted.Redacted<string>,
  CommandFailed,
  CfCredentials | NeonCredentials | HttpClient.HttpClient
> {
  const project = yield* Neon.getProject({ project_id: projectId }).pipe(read("Neon could not read the trial project."))
  const branch = yield* Neon.getProjectBranch({ project_id: projectId, branch_id: branchId }).pipe(
    read("Neon could not read the trial branch.")
  )
  const parent = yield* Neon.getProjectBranch({ project_id: projectId, branch_id: parentId }).pipe(
    read("Neon could not read the synthetic parent.")
  )
  if (
    project.project.org_id !== orgId ||
    !parent.branch.default ||
    parent.branch.name !== "synthetic-parent" ||
    branch.branch.default ||
    branch.branch.parent_id !== parentId
  )
    return yield* failed("The observed Neon organization or branch ancestry differs from the trial.")
  const hd = yield* Hyperdrive.getConfig({ accountId, hyperdriveId }).pipe(
    read("Cloudflare could not read the Hyperdrive configuration.")
  )
  const connection = yield* Neon.getConnectionURI({
    project_id: projectId,
    branch_id: branchId,
    database_name: hd.origin.database,
    role_name: hd.origin.user,
    pooled: false
  }).pipe(read("Neon could not resolve the trial endpoint."))
  if (!hd.caching.disabled || !("host" in hd.origin) || new URL(connection.uri).hostname !== hd.origin.host) {
    return yield* failed("Hyperdrive must point at the trial branch with caching disabled.")
  }
  return Redacted.make(connection.uri)
})

const trial = Effect.fn("auth.trial")(function* (
  seed: boolean
): Effect.fn.Return<void, CommandFailed | Config.ConfigError, CfCredentials | NeonCredentials | HttpClient.HttpClient> {
  const accountId = yield* Config.NonEmptyString("CLOUDFLARE_ACCOUNT_ID")
  const zone = yield* Config.NonEmptyString("AUTH_INTEGRATION_ZONE")
  const orgId = yield* Config.NonEmptyString("AUTH_INTEGRATION_NEON_ORG")
  const projectId = yield* Config.NonEmptyString("AUTH_INTEGRATION_PROJECT_ID")
  const branchId = yield* Config.NonEmptyString("AUTH_INTEGRATION_BRANCH_ID")
  const parentId = yield* Config.NonEmptyString("AUTH_INTEGRATION_PARENT_ID")
  const databaseId = yield* Config.NonEmptyString("AUTH_INTEGRATION_ROSTER_ID")
  const hyperdriveId = yield* Config.NonEmptyString("AUTH_INTEGRATION_HYPERDRIVE_ID")
  const subdomainId = yield* Config.NonEmptyString("AUTH_INTEGRATION_SENDER_ID")
  const mailbox = yield* Config.schema(Email, "AUTH_INTEGRATION_MAILBOX")
  const hostname = `auth-integration.${zone}`
  const workers = yield* checkWorkers({ accountId, hostname, zone, databaseId, hyperdriveId, mailbox })
  const sender = yield* EmailSending.getSubdomain({ zoneId: workers.zoneId, subdomainId }).pipe(
    read("Cloudflare could not read the sending subdomain in the integration site's zone.")
  )
  if (sender.tag !== subdomainId || sender.name !== `mail.${hostname}`)
    return yield* failed("The sending subdomain differs from the one deployed for the integration site.")
  if (!sender.enabled) return yield* failed("Cloudflare has not enabled the sending subdomain. Check its DNS status.")
  if (sender.previewEnabled !== false)
    return yield* failed("Cloudflare must confirm that email message previews are off.")
  const connection = yield* checkBranch({ accountId, projectId, branchId, parentId, orgId, hyperdriveId })
  yield* Console.log(
    `Verified ${hostname}, Workers ${workers.site} and ${workers.model}, D1 ${databaseId}, Hyperdrive ${hyperdriveId}, Neon ${projectId}/${branchId}, enabled sender ${sender.tag} with message previews off.`
  )
  if (seed) yield* prepare({ accountId, databaseId, connection, mailbox })
})

/**
 * Read provider state for the integration stage and optionally initialize its two synthetic accounts.
 *
 * @category constants
 */
export const authTrialCommand = Command.make(
  "trial",
  {
    prepare: Flag.Boolean("prepare").pipe(
      Flag.withDescription("Create the synthetic fixture after verifying the deployed stage")
    )
  },
  ({ prepare }) => trial(prepare)
).pipe(
  Command.provide(Layer.mergeAll(cloudflareCredentials, neonCredentials, FetchHttpClient.layer)),
  Command.withDescription("Verify the deployed integration hostname, both Worker bindings and the trial branch."),
  example({ words: "--prepare", does: "Verifies the stage and prepares its synthetic accounts" })
)
