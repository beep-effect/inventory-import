/**
 * Operator readback and synthetic accounts for the dedicated authentication integration stage.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Base64 from "effect/encoding/Base64"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import type { Credentials as CfCredentials } from "@distilled.cloud/cloudflare/Credentials"
import { CredentialsFromEnv as cloudflareCredentials } from "@distilled.cloud/cloudflare/Credentials"
import * as D1 from "@distilled.cloud/cloudflare/d1"
import type { Credentials as NeonCredentials } from "@distilled.cloud/neon/Credentials"
import { CredentialsFromEnv as neonCredentials } from "@distilled.cloud/neon/Credentials"
import { hashPassword } from "better-auth/crypto"
import { Pool } from "pg"

import { Email } from "@beep/schema/Email"

import { integrationSiteWorker } from "@inventory/access-host/IntegrationStage"

import { CommandFailed } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { RemovalRecord, trialRun } from "./TrialRemoval.task.ts"
import { ssoMember, ssoNorthline } from "./TrialSite.task.ts"
import { entraSettings, registerEntraSso } from "./TrialSso.task.ts"
import { confirmTrialD1Database, markSsoVerifiedOnBranch, verifiedTrialBranch } from "./TrialStageDb.task.ts"

const failed = (message: string) => CommandFailed.make({ message })

// No provider response or SQL parameter is attached to the CLI error.
const read =
  (operation: string) =>
  <A, E, R>(task: Effect.Effect<A, E, R>) =>
    Effect.mapError(task, () => failed(operation))

// The workflow supplies each seeded password as a masked random value; without one, an account gets 32 random bytes
// nobody sees.
const fixtureSecret = Effect.fn("auth.fixtureSecret")(function* (
  variable: string
): Effect.fn.Return<Redacted.Redacted<string>, Config.ConfigError, SecureRandom.SecureRandom> {
  const supplied = yield* Config.option(Config.Redacted(variable))
  if (O.isSome(supplied)) return supplied.value
  const random = yield* SecureRandom.SecureRandom
  const bytes = yield* random.randomBytes(32)
  return Redacted.make(Base64.encode(bytes))
})

/** The stage's named operators: seeded accounts in no organization (AUTH_INTEGRATION_OPERATOR_EMAILS). */
const operatorEmail = "operator@inventory-trial.invalid"
const operatorTwoEmail = "operator-two@inventory-trial.invalid"
const mcpMemberEmail = "mcp-member@inventory-trial.invalid"
const northlineOnlyEmail = "northline-member@inventory-trial.invalid"

const fixturePassword = Effect.fn("auth.fixturePassword")(function* (input: {
  readonly variable: string
  readonly secret: Redacted.Redacted<string>
}): Effect.fn.Return<string, CommandFailed> {
  const { variable, secret } = input
  if (Redacted.value(secret).length < 20) return yield* failed(`Supply at least twenty characters for ${variable}.`)
  return yield* Effect.tryPromise({
    try: () => secret.pipe(Redacted.value, hashPassword),
    catch: () => failed("The trial password could not be prepared.")
  })
})

/**
 * The people who sign in by hand for a provider's proof: a verified viewer of Prairie each, with no password, so the
 * provider is the only way in. Their addresses are personal: never printed, and no failure names one.
 */
const handMembers = [
  { variable: "AUTH_INTEGRATION_GOOGLE_MEMBER", id: "google_member", name: "Google member" },
  { variable: "AUTH_INTEGRATION_ENTRA_MEMBER", id: "entra_member", name: "Entra member" }
] as const

/**
 * Seed one hand-signed member when its variable is set; nothing, and a line saying so, when it is not. The variable
 * is the member's address: a second run with another address moves the member to it.
 */
const handMember = Effect.fn("auth.handMember")(function* (input: {
  readonly accountId: string
  readonly databaseId: string
  readonly pool: Pool
  readonly fixtures: ReadonlyArray<string>
  readonly member: (typeof handMembers)[number]
}): Effect.fn.Return<void, CommandFailed | Config.ConfigError, CfCredentials | HttpClient.HttpClient> {
  const { variable, id, name } = input.member
  const configured = yield* Config.schema(Email, variable).pipe(Config.option)
  if (O.isNone(configured)) return yield* Console.log(`No ${name} is configured (${variable}); its proof is skipped.`)
  const email = Redacted.value(configured.value)
  if (A.contains(input.fixtures, email)) return yield* failed(`The ${name} must differ from the other accounts.`)
  const userId = `usr_${id}`
  const roster = yield* D1.queryDatabase({
    accountId: input.accountId,
    databaseId: input.databaseId,
    batch: [
      {
        sql: `INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES (?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(id) DO UPDATE SET email=excluded.email`,
        params: [userId, name, email]
      },
      {
        sql: `INSERT INTO member(id,organizationId,userId,name,role,createdAt) VALUES (?,'org_prairie',?,?,'viewer','2026-01-01T00:00:00.000Z')
        ON CONFLICT(id) DO NOTHING`,
        params: [`mem_${id}`, userId, name]
      },
      { sql: 'SELECT 1 AS present FROM "user" WHERE id=? AND email=?', params: [userId, email] }
    ]
  }).pipe(read(`The ${name} could not be added to the roster.`))
  if (roster.result[2]?.results?.length !== 1 || !A.every(roster.result, (result) => result.success === true))
    return yield* failed(`D1 did not acknowledge the ${name}.`)
  yield* Effect.tryPromise({
    try: () =>
      input.pool.query(
        `INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt")
        VALUES ($1,$2,$3,true,now(),now()) ON CONFLICT(id) DO UPDATE SET email=excluded.email`,
        [userId, name, email]
      ),
    catch: () => failed(`PostgreSQL could not add the ${name}.`)
  })
  const stored = yield* Effect.tryPromise({
    try: () => input.pool.query('SELECT id FROM "user" WHERE id=$1 AND email=$2 AND "emailVerified"', [userId, email]),
    catch: () => failed(`The ${name} could not be read back.`)
  })
  if (stored.rowCount !== 1) return yield* failed(`A different ${name} is already stored on this stage.`)
  yield* Console.log(`Added the configured ${name} to Prairie as a verified viewer, with no password.`)
})

/** Seed every hand-signed member whose variable is set, one after another. */
const seedHandMembers = (input: Omit<Parameters<typeof handMember>[0], "member">) =>
  Effect.forEach(handMembers, (member) => handMember({ ...input, member }), { concurrency: 1, discard: true })

const trialReviewer = "reviewer@inventory-trial.invalid"

const prepareD1Roster = Effect.fn("auth.prepareD1Roster")(function* (input: {
  readonly accountId: string
  readonly databaseId: string
  readonly mailbox: string
  readonly unverifiedMailbox: string
  readonly changedMailbox: string
}): Effect.fn.Return<void, CommandFailed, CfCredentials | HttpClient.HttpClient> {
  const roster = yield* D1.queryDatabase({
    accountId: input.accountId,
    databaseId: input.databaseId,
    batch: [
      {
        sql: "INSERT INTO organization(id,name,slug,createdAt) VALUES (?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(id) DO NOTHING",
        params: ["org_prairie", "Prairie", "prairie", "org_northline", "Northline", "northline"]
      },
      {
        sql: `INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES (?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')),(?,?,?,0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(id) DO NOTHING`,
        params: [
          "usr_dana",
          "Dana",
          input.mailbox,
          "usr_reviewer",
          "Trial reviewer",
          trialReviewer,
          "usr_operator",
          "Trial operator",
          operatorEmail,
          "usr_operator_two",
          "Trial operator two",
          operatorTwoEmail,
          "usr_mcp_member",
          "MCP member",
          mcpMemberEmail,
          "usr_northline_only",
          "Northline member",
          northlineOnlyEmail,
          "usr_sso_member",
          "SSO member",
          ssoMember,
          "usr_sso_northline",
          "SSO Northline member",
          ssoNorthline,
          "usr_unverified",
          "Unverified member",
          input.unverifiedMailbox
        ]
      },
      {
        sql: `INSERT INTO member(id,organizationId,userId,name,role,createdAt) VALUES
        ('mem_dana','org_prairie','usr_dana','Dana','editor','2026-01-01T00:00:00.000Z'),
        ('mem_dana_northline','org_northline','usr_dana','Dana','editor','2026-01-02T00:00:00.000Z'),
        ('mem_reviewer','org_prairie','usr_reviewer','Trial reviewer','admin','2026-01-01T00:00:00.000Z'),
        ('mem_reviewer_northline','org_northline','usr_reviewer','Trial reviewer','admin','2026-01-02T00:00:00.000Z'),
        ('mem_mcp_prairie','org_prairie','usr_mcp_member','MCP member','viewer','2026-01-01T00:00:00.000Z'),
        ('mem_mcp_northline','org_northline','usr_mcp_member','MCP member','viewer','2026-01-02T00:00:00.000Z'),
        ('mem_northline_only','org_northline','usr_northline_only','Northline member','viewer','2026-01-02T00:00:00.000Z'),
        ('mem_sso_prairie','org_prairie','usr_sso_member','SSO member','editor','2026-01-01T00:00:00.000Z'),
        ('mem_sso_northline','org_northline','usr_sso_member','SSO member','editor','2026-01-02T00:00:00.000Z'),
        ('mem_sso_northline_only','org_northline','usr_sso_northline','SSO Northline member','viewer','2026-01-02T00:00:00.000Z'),
        ('mem_unverified','org_prairie','usr_unverified','Unverified member','viewer','2026-01-03T00:00:00.000Z'),
        ('mem_directory','org_prairie',NULL,'Prairie directory','admin','2026-01-01T00:00:00.000Z')
        ON CONFLICT(id) DO NOTHING`
      },
      {
        sql: 'SELECT 1 AS present FROM "user" WHERE (id=? AND email=?) OR (id=? AND email=?) OR (id=? AND email=?) OR (id=? AND email=?) OR (id=? AND email=?) OR (id=? AND email=?) OR (id=? AND email=?) OR (id=? AND email=?) OR (id=? AND (email=? OR email=?))',
        params: [
          "usr_dana",
          input.mailbox,
          "usr_reviewer",
          trialReviewer,
          "usr_operator",
          operatorEmail,
          "usr_operator_two",
          operatorTwoEmail,
          "usr_mcp_member",
          mcpMemberEmail,
          "usr_northline_only",
          northlineOnlyEmail,
          "usr_sso_member",
          ssoMember,
          "usr_sso_northline",
          ssoNorthline,
          "usr_unverified",
          input.unverifiedMailbox,
          input.changedMailbox
        ]
      }
    ]
  }).pipe(read("The integration roster could not be prepared."))
  if (
    roster.result.length !== 4 ||
    roster.result[3]?.results?.length !== 9 ||
    !A.every(roster.result, (result) => result.success === true)
  ) {
    return yield* failed("D1 did not acknowledge every fixture statement.")
  }
})

const preparePostgresRoster = Effect.fn("auth.preparePostgresRoster")(function* (input: {
  readonly pool: Pool
  readonly mailbox: string
  readonly unverifiedMailbox: string
  readonly changedMailbox: string
  readonly password: string
  readonly danaPassword: O.Option<string>
  readonly operatorPassword: string
  readonly operatorTwoPassword: string
  readonly northlinePassword: string
}): Effect.fn.Return<void, CommandFailed> {
  // Authentication opens only after the roster exists. All PostgreSQL changes share one statement.
  // A retry never restores a removed membership or resets a password, verification record, or directory revision.
  yield* Effect.tryPromise({
    try: () =>
      input.pool.query(
        `WITH prairie AS (
      INSERT INTO organization(id,name,slug,"createdAt")
        VALUES ('org_prairie','Prairie','prairie',now()),('org_northline','Northline','northline',now())
        ON CONFLICT(id) DO NOTHING
    ), people AS (
      INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt")
        VALUES ('usr_dana','Dana',$1,true,now(),now()),('usr_reviewer','Trial reviewer',$2,true,now(),now()),
          ('usr_operator','Trial operator',$5,true,now(),now()),
          ('usr_operator_two','Trial operator two',$9,true,now(),now()),
          ('usr_mcp_member','MCP member',$7,true,now(),now()),
          ('usr_northline_only','Northline member',$8,true,now(),now()),
          ('usr_sso_member','SSO member',$13,true,now(),now()),
          ('usr_sso_northline','SSO Northline member',$14,true,now(),now()),
          ('usr_unverified','Unverified member',$12,false,now(),now())
        ON CONFLICT(id) DO NOTHING RETURNING id
    ), credential AS (
      INSERT INTO account(id,"accountId","userId","providerId",password,"createdAt","updatedAt")
        SELECT id,who,who,'credential',hash,now(),now()
        FROM (VALUES ('trial_reviewer_password','usr_reviewer',$3::text), ('trial_dana_password','usr_dana',$4::text),
          ('trial_operator_password','usr_operator',$6::text),
          ('trial_operator_two_password','usr_operator_two',$10::text),
          ('trial_northline_password','usr_northline_only',$11::text)) AS fixture(id,who,hash)
        WHERE hash IS NOT NULL
        ON CONFLICT(id) DO NOTHING
    ) INSERT INTO "directoryLink"(id,"connectionId","organizationId","externalId","userId","memberId","actorId",active,"desiredRole",revision,applied)
      VALUES ('prairie-staff-1','prairie-directory','org_prairie','employee-1','usr_dana','mem_dana','mem_directory',true,'editor',0,0)
      ON CONFLICT(id) DO NOTHING`,
        [
          input.mailbox,
          trialReviewer,
          input.password,
          O.getOrNull(input.danaPassword),
          operatorEmail,
          input.operatorPassword,
          mcpMemberEmail,
          northlineOnlyEmail,
          operatorTwoEmail,
          input.operatorTwoPassword,
          input.northlinePassword,
          input.unverifiedMailbox,
          ssoMember,
          ssoNorthline
        ]
      ),
    catch: () => failed("PostgreSQL could not prepare the trial identities. The D1 fixture can be replayed.")
  })
  const existing = yield* Effect.tryPromise({
    try: () =>
      input.pool.query(
        'SELECT id FROM "user" WHERE (id=$1 AND email=$2 AND "emailVerified") OR (id=$3 AND email=$4) OR (id=$5 AND email=$6) OR (id=$7 AND email=$8) OR (id=$9 AND email=$10) OR (id=$11 AND email=$12) OR (id=$13 AND email=$14) OR (id=$15 AND email=$16) OR (id=$17 AND ((email=$18 AND NOT "emailVerified") OR (email=$19 AND "emailVerified")))',
        [
          "usr_dana",
          input.mailbox,
          "usr_reviewer",
          trialReviewer,
          "usr_operator",
          operatorEmail,
          "usr_operator_two",
          operatorTwoEmail,
          "usr_mcp_member",
          mcpMemberEmail,
          "usr_northline_only",
          northlineOnlyEmail,
          "usr_sso_member",
          ssoMember,
          "usr_sso_northline",
          ssoNorthline,
          "usr_unverified",
          input.unverifiedMailbox,
          input.changedMailbox
        ]
      ),
    catch: () => failed("The trial identities could not be read back.")
  })
  if (existing.rowCount !== 9) return yield* failed("The existing trial identities differ from the requested fixture.")
})

const prepare = Effect.fn("auth.prepareTrial")(function* (input: {
  readonly accountId: string
  readonly databaseId: string
  readonly connection: Redacted.Redacted<string>
  readonly accessOnly: boolean
  readonly mailbox: Redacted.Redacted<string>
  readonly unverifiedMailbox: string
  readonly changedMailbox: string
}): Effect.fn.Return<
  void,
  CommandFailed | Config.ConfigError,
  Scope.Scope | CfCredentials | HttpClient.HttpClient | SecureRandom.SecureRandom
> {
  const reviewerPassword = yield* fixtureSecret("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const password = yield* fixturePassword({ variable: "AUTH_INTEGRATION_REVIEWER_PASSWORD", secret: reviewerPassword })
  const operatorPassword = yield* fixtureSecret("AUTH_INTEGRATION_OPERATOR_PASSWORD").pipe(
    Effect.flatMap((secret) => fixturePassword({ variable: "AUTH_INTEGRATION_OPERATOR_PASSWORD", secret }))
  )
  const operatorTwoPassword = yield* fixtureSecret("AUTH_INTEGRATION_OPERATOR_TWO_PASSWORD").pipe(
    Effect.flatMap((secret) => fixturePassword({ variable: "AUTH_INTEGRATION_OPERATOR_TWO_PASSWORD", secret }))
  )
  const northlinePassword = yield* fixtureSecret("AUTH_INTEGRATION_NORTHLINE_PASSWORD").pipe(
    Effect.flatMap((secret) => fixturePassword({ variable: "AUTH_INTEGRATION_NORTHLINE_PASSWORD", secret }))
  )
  const danaPassword = input.accessOnly
    ? yield* Config.Redacted("AUTH_INTEGRATION_DANA_PASSWORD").pipe(
        Effect.flatMap((secret) => fixturePassword({ variable: "AUTH_INTEGRATION_DANA_PASSWORD", secret })),
        Effect.asSome
      )
    : O.none<string>()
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
  if (mailbox === trialReviewer || mailbox === operatorEmail || mailbox === operatorTwoEmail)
    return yield* failed("The controlled recipient must differ from the reviewer and operator accounts.")
  const { unverifiedMailbox, changedMailbox } = input
  yield* prepareD1Roster({
    accountId: input.accountId,
    databaseId: input.databaseId,
    mailbox,
    unverifiedMailbox,
    changedMailbox
  })
  yield* preparePostgresRoster({
    pool,
    mailbox,
    unverifiedMailbox,
    changedMailbox,
    password,
    danaPassword,
    operatorPassword,
    operatorTwoPassword,
    northlinePassword
  })
  yield* seedHandMembers({
    ...input,
    pool,
    fixtures: [
      mailbox,
      unverifiedMailbox,
      changedMailbox,
      trialReviewer,
      operatorEmail,
      operatorTwoEmail,
      mcpMemberEmail,
      northlineOnlyEmail,
      ssoMember,
      ssoNorthline
    ]
  })
  yield* Console.log("Prepared the nine synthetic identities and the Prairie directory binding.")
}, Effect.scoped)

/**
 * Register Prairie's Entra providers on the stage, and mark their domain verified on the trial branch this run
 * verified: the integration stage's own store, never another.
 */
const entraSso = Effect.fn("auth.entraSso")(function* (
  connection: Redacted.Redacted<string>
): Effect.fn.Return<void, CommandFailed | Config.ConfigError, HttpClient.HttpClient> {
  const settings = yield* entraSettings
  yield* registerEntraSso({ settings, markVerified: markSsoVerifiedOnBranch(connection) })
})

/** Retain only identifiers from the live readback of the dedicated inbox deployment. */
const recordDeployment = Effect.fn("auth.recordDeployment")(function* ({
  inbox,
  ...ids
}: {
  readonly inbox: boolean
  readonly accountId: string
  readonly organization: string
  readonly site: string
  readonly hostname: string
  readonly model: string
  readonly databaseId: string
  readonly hyperdriveId: string
  readonly project: string
  readonly child: string
  readonly parent: string
}): Effect.fn.Return<void, CommandFailed | Config.ConfigError, CfCredentials | HttpClient.HttpClient> {
  const sitekey = yield* Config.NonEmptyString("AUTH_INTEGRATION_TURNSTILE_SITE_KEY")
  const hostname = yield* Config.NonEmptyString("AUTH_INTEGRATION_TURNSTILE_HOST")
  if (!inbox || hostname !== ids.hostname || ids.site !== integrationSiteWorker)
    return yield* failed("Removal evidence requires the deployed integration stage on its pinned site Worker.")
  yield* confirmTrialD1Database({ accountId: ids.accountId, databaseId: ids.databaseId })
  const identifiers = { ...(yield* trialRun), ...ids, sitekey }
  const observedAt = yield* DateTime.now
  const encoded = yield* S.encodeEffect(RemovalRecord)({ observedAt, identifiers }).pipe(
    read("Could not encode the trial removal record.")
  )
  yield* Console.log(`removalRecord=${encoded}`)
})

const trial = Effect.fn("auth.trial")(function* ({
  prepare: seed,
  recordRemoval,
  accessOnly,
  sso
}: {
  readonly recordRemoval: boolean
  readonly prepare: boolean
  readonly accessOnly: boolean
  readonly sso: boolean
}): Effect.fn.Return<
  void,
  CommandFailed | Config.ConfigError,
  CfCredentials | NeonCredentials | HttpClient.HttpClient | SecureRandom.SecureRandom
> {
  const stage = yield* verifiedTrialBranch({ accessOnly })
  if (recordRemoval)
    yield* recordDeployment({
      accountId: stage.accountId,
      organization: stage.orgId,
      site: stage.target.site,
      hostname: stage.target.hostname,
      model: stage.model,
      databaseId: stage.databaseId,
      hyperdriveId: stage.hyperdriveId,
      project: stage.projectId,
      child: stage.branchId,
      parent: stage.parentId,
      inbox: O.isSome(stage.resendFrom)
    })
  if (seed)
    yield* prepare({
      accountId: stage.accountId,
      databaseId: stage.databaseId,
      connection: stage.connection,
      mailbox: stage.target.mailbox,
      unverifiedMailbox: stage.unverifiedMailbox,
      changedMailbox: stage.changedMailbox,
      accessOnly
    })
  if (sso) yield* entraSso(stage.connection)
})

/**
 * Read provider state for the integration stage and optionally initialize its three synthetic accounts.
 *
 * @category constants
 */
export const authTrialCommand = Command.make(
  "trial",
  {
    accessOnly: Flag.Boolean("access-only").pipe(
      Flag.withDescription("Read the dedicated workers.dev access trial with email disabled"),
      Flag.withDefault(false)
    ),
    recordRemoval: Flag.Boolean("record-removal").pipe(
      Flag.withDescription("Emit the verified inbox deployment identifiers for a later teardown check"),
      Flag.withDefault(false)
    ),
    prepare: Flag.Boolean("prepare").pipe(
      Flag.withDescription("Create the synthetic fixture after verifying the deployed stage"),
      Flag.withDefault(false)
    ),
    sso: Flag.Boolean("sso").pipe(
      Flag.withDescription("Register Prairie's Entra OIDC and SAML providers and check where each sign-in starts"),
      Flag.withDefault(false)
    )
  },
  trial
).pipe(
  Command.provide(
    Layer.mergeAll(cloudflareCredentials, neonCredentials, FetchHttpClient.layer, SecureRandom.layerWebCrypto)
  ),
  Command.withDescription("Verify the deployed integration hostname, both Worker bindings and the trial branch."),
  examples([
    { words: "--prepare", does: "Verifies the stage and prepares its synthetic accounts" },
    { words: "--sso", does: "Registers Prairie's Entra SSO providers, once, and checks their sign-in routes" }
  ])
)
