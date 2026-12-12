/**
 * Verify the deployed integration stage's Cloudflare Worker bindings, D1 roster, Hyperdrive configuration, and Neon
 * branch ancestry, and run stage-only PostgreSQL operations on that verified trial branch.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"

import type { Credentials as CfCredentials } from "@distilled.cloud/cloudflare/Credentials"
import * as D1 from "@distilled.cloud/cloudflare/d1"
import * as EmailSending from "@distilled.cloud/cloudflare/email-sending"
import * as Hyperdrive from "@distilled.cloud/cloudflare/hyperdrive"
import * as Workers from "@distilled.cloud/cloudflare/workers"
import * as Neon from "@distilled.cloud/neon"
import type { Credentials as NeonCredentials } from "@distilled.cloud/neon/Credentials"
import { Pool } from "pg"

import { Email } from "@beep/schema/Email"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { turnstileTestKeys } from "@inventory/access-host/IntegrationStage"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { trialMailProblem } from "./TrialMailBindings.rules.ts"
import { failed, labeledTrialMailbox } from "./TrialSite.task.ts"
import type { MarkVerified } from "./TrialSso.task.ts"
import { trialWidgetBindingProblem } from "./TrialWidget.rules.ts"

const unverifiedFallback = "unverified@inventory-trial.invalid"

/**
 * Map provider and SDK errors to a plain CLI failure without forwarding raw response bodies or SQL parameters.
 *
 * @category constructors
 */
export const readStage =
  (operation: string) =>
  <A, E, R>(task: Effect.Effect<A, E, R>): Effect.Effect<A, CommandFailed, R> =>
    Effect.mapError(task, () => failed(operation))

/**
 * The resolved website host and mailbox of the deployed integration stage.
 */
type TrialSite = {
  readonly site: string
  readonly hostname: string
  readonly mailbox: Redacted.Redacted<string>
}

/**
 * The verified integration stage resources and PostgreSQL trial branch connection.
 */
type VerifiedTrialStage = {
  readonly accountId: string
  readonly orgId: string
  readonly projectId: string
  readonly branchId: string
  readonly parentId: string
  readonly databaseId: string
  readonly hyperdriveId: string
  readonly target: TrialSite
  readonly resendFrom: O.Option<Redacted.Redacted<string>>
  readonly model: string
  readonly connection: Redacted.Redacted<string>
  readonly unverifiedMailbox: string
  readonly changedMailbox: string
}

/** Verify the provider address before checking the Worker or writing any fixtures. */
const emailSite = Effect.fn("TrialStageDb.emailSite")(function* (
  accountId: string
): Effect.fn.Return<TrialSite, CommandFailed | Config.ConfigError, CfCredentials | HttpClient.HttpClient> {
  const zone = yield* Config.NonEmptyString("AUTH_INTEGRATION_ZONE")
  const mailbox = yield* Config.schema(Email, "AUTH_INTEGRATION_MAILBOX")
  const hostname = `auth-integration.${zone}`
  const domains = yield* Workers.listDomains({ accountId, hostname }).pipe(
    readStage("Cloudflare could not confirm the integration hostname.")
  )
  const site = A.findFirst(
    domains.result,
    (domain) => domain.enabled && domain.hostname === hostname && domain.zoneName === zone
  )
  if (O.isNone(site)) return yield* failed("The integration hostname has no enabled attachment in the preview account.")
  const subdomainId = yield* Config.NonEmptyString("AUTH_INTEGRATION_SENDER_ID")
  const sender = yield* EmailSending.getSubdomain({ zoneId: site.value.zoneId, subdomainId }).pipe(
    readStage("Cloudflare could not read the sending subdomain.")
  )
  if (
    sender.tag !== subdomainId ||
    sender.name !== `mail.${hostname}` ||
    !sender.enabled ||
    sender.previewEnabled !== false
  )
    return yield* failed("Cloudflare must confirm the expected sender is enabled with message previews off.")
  return { site: site.value.service, hostname, mailbox }
})

const accessSite = Effect.fn("TrialStageDb.accessSite")(function* (
  accountId: string
): Effect.fn.Return<TrialSite, CommandFailed | Config.ConfigError, CfCredentials | HttpClient.HttpClient> {
  const site = yield* Config.NonEmptyString("AUTH_INTEGRATION_SITE_WORKER")
  const domain = yield* Workers.getSubdomain({ accountId }).pipe(
    readStage("Cloudflare could not read the account Worker address.")
  )
  const route = yield* Workers.getScriptSubdomain({ accountId, scriptName: site }).pipe(
    readStage("Cloudflare could not read the access trial route.")
  )
  if (!route.enabled) return yield* failed("The access trial has no enabled workers.dev route.")
  return {
    site,
    hostname: `${site}.${domain.subdomain}.workers.dev`,
    mailbox: Redacted.make("dana@inventory-trial.invalid")
  }
})

/** Check the provider's actual D1 and Hyperdrive identifiers on each side of the service binding. */
const hasTrialStores = ({
  bindings,
  databaseId,
  hyperdriveId
}: {
  readonly bindings: Workers.ScriptsScriptAndVersionSettingsGetResponseBindingsList
  readonly databaseId: string
  readonly hyperdriveId: string
}) =>
  A.some(bindings, (binding) => binding.type === "d1" && binding.name === "DB" && binding.databaseId === databaseId) &&
  A.some(
    bindings,
    (binding) => binding.type === "hyperdrive" && binding.name === "AUTH_DATABASE" && binding.id === hyperdriveId
  )

type TrialBindings = Workers.ScriptsScriptAndVersionSettingsGetResponseBindingsList

/** Compare the two site bindings with the integration stage's test keys on the deployed Worker route. */
const checkWidget = Effect.fn("TrialStageDb.checkWidget")(function* ({
  hostname,
  siteBindings,
  modelBindings
}: {
  readonly hostname: string
  readonly siteBindings: TrialBindings
  readonly modelBindings: TrialBindings
}): Effect.fn.Return<void, CommandFailed | Config.ConfigError> {
  const expected = yield* Config.NonEmptyString("AUTH_INTEGRATION_TURNSTILE_HOST").pipe(Config.option)
  const key = O.isSome(expected)
    ? yield* Config.NonEmptyString("AUTH_INTEGRATION_TURNSTILE_SITE_KEY").pipe(Config.map(O.some))
    : O.none()
  const problem = trialWidgetBindingProblem({ siteBindings, modelBindings, sitekey: key })
  if (O.isSome(problem)) return yield* failed(problem.value)
  if (O.isNone(key)) return
  if (!O.contains(expected, hostname)) return yield* failed("The Turnstile hostname differs from the deployed site.")
  // decision: 2026-12-09-integration-stage-test-keys-and-routes
  if (key.value !== turnstileTestKeys.siteKey)
    return yield* failed("The integration stage binds Cloudflare's always-pass test site key and no other.")
  yield* Console.log(`Verified ${hostname} binds Cloudflare's always-pass Turnstile test keys; no widget exists.`)
})

class ServiceBinding extends S.Opaque<ServiceBinding, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Cloudflare spells the service binding discriminator in lower case.
    type: S.Literal("service"),
    service: S.String.pipe(S.annotateKey({ description: "The bound Worker script name" }))
  }).pipe($I.annotate("ServiceBinding", { description: "A Cloudflare Worker service binding entry" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/** Follow the site's model binding and verify both Workers before preparing a fixture or reading Postgres. */
const checkWorkers = Effect.fn("TrialStageDb.checkWorkers")(function* ({
  accountId,
  site,
  hostname,
  databaseId,
  hyperdriveId,
  mailbox,
  accessOnly,
  resendFrom
}: {
  readonly accountId: string
  readonly site: string
  readonly hostname: string
  readonly databaseId: string
  readonly hyperdriveId: string
  readonly mailbox: Redacted.Redacted<string>
  readonly accessOnly: boolean
  readonly resendFrom: O.Option<Redacted.Redacted<string>>
}): Effect.fn.Return<string, CommandFailed | Config.ConfigError, CfCredentials | HttpClient.HttpClient> {
  const bindingsFor = (scriptName: string) =>
    Workers.getScriptScriptAndVersionSetting({ accountId, scriptName }).pipe(
      readStage("Cloudflare could not read the Worker bindings."),
      Effect.map((settings) => O.fromNullishOr(settings.bindings).pipe(O.getOrElse((): TrialBindings => [])))
    )
  const siteBindings = yield* bindingsFor(site)
  const model = O.flatMap(
    A.findFirst(siteBindings, (binding) => binding.name === "MODEL"),
    (binding) => ServiceBinding.decodeUnknownOption(binding)
  )
  if (O.isNone(model)) return yield* failed("The site has no private model service binding.")
  const modelBindings = yield* bindingsFor(model.value.service)
  if (!A.every([siteBindings, modelBindings], (bindings) => hasTrialStores({ bindings, databaseId, hyperdriveId })))
    return yield* failed("The two Workers must bind the same stage roster and Hyperdrive.")
  const route = yield* Workers.getScriptSubdomain({ accountId, scriptName: model.value.service }).pipe(
    readStage("Cloudflare could not confirm the private model route.")
  )
  if (route.enabled) return yield* failed("The integration model must remain private.")
  const problem = trialMailProblem({ siteBindings, modelBindings, accessOnly, hostname, mailbox, resendFrom })
  if (O.isSome(problem)) return yield* failed(problem.value)
  yield* checkWidget({ hostname, siteBindings, modelBindings })
  return model.value.service
})

type TrialBranch = {
  readonly projectId: string
  readonly orgId: string
  readonly branchId: string
  readonly parentId: string
}

const isSyntheticParent: {
  (ids: TrialBranch): (branch: Neon.Branch) => boolean
  (branch: Neon.Branch, ids: TrialBranch): boolean
} = dual(
  2,
  (branch: Neon.Branch, ids: TrialBranch): boolean =>
    branch.id === ids.parentId &&
    branch.project_id === ids.projectId &&
    branch.default &&
    branch.name === "synthetic-parent"
)

const isTrialChild: {
  (ids: TrialBranch): (branch: Neon.Branch) => boolean
  (branch: Neon.Branch, ids: TrialBranch): boolean
} = dual(
  2,
  (branch: Neon.Branch, ids: TrialBranch): boolean =>
    branch.id === ids.branchId &&
    branch.project_id === ids.projectId &&
    !branch.default &&
    branch.parent_id === ids.parentId
)

/** Check both branch identities under the organization-owned project before resolving a connection. */
const verifyAncestry = Effect.fn("TrialStageDb.verifyAncestry")(function* (
  ids: TrialBranch
): Effect.fn.Return<void, CommandFailed, NeonCredentials | HttpClient.HttpClient> {
  const { projectId, parentId, branchId } = ids
  const project = yield* Neon.getProject({ project_id: projectId }).pipe(
    readStage("Neon could not read the trial project.")
  )
  const branch = yield* Neon.getProjectBranch({ project_id: projectId, branch_id: branchId }).pipe(
    readStage("Neon could not read the trial branch.")
  )
  const parent = yield* Neon.getProjectBranch({ project_id: projectId, branch_id: parentId }).pipe(
    readStage("Neon could not read the synthetic parent.")
  )
  if (project.project.id !== projectId || project.project.org_id !== ids.orgId)
    return yield* failed("The Neon project or organization differs from the deployment.")
  if (!isSyntheticParent(parent.branch, ids) || !isTrialChild(branch.branch, ids))
    return yield* failed("The observed Neon branch identities or ancestry differ from the trial.")
})

/** Compare the verified Neon branch with the endpoint configured in Hyperdrive. */
const checkBranch = Effect.fn("TrialStageDb.checkBranch")(function* (
  ids: TrialBranch & { readonly accountId: string; readonly hyperdriveId: string }
): Effect.fn.Return<Redacted.Redacted<string>, CommandFailed, CfCredentials | NeonCredentials | HttpClient.HttpClient> {
  yield* verifyAncestry(ids)
  const { projectId, branchId, accountId, hyperdriveId } = ids
  const hd = yield* Hyperdrive.getConfig({ accountId, hyperdriveId }).pipe(
    readStage("Cloudflare could not read the Hyperdrive configuration.")
  )
  const connection = yield* Neon.getConnectionURI({
    project_id: projectId,
    branch_id: branchId,
    database_name: hd.origin.database,
    role_name: hd.origin.user,
    pooled: false
  }).pipe(readStage("Neon could not resolve the trial endpoint."))
  if (hd.id !== hyperdriveId) return yield* failed("Cloudflare returned a different Hyperdrive configuration.")
  if (!hd.caching.disabled || !("host" in hd.origin) || new URL(connection.uri).hostname !== hd.origin.host) {
    return yield* failed("Hyperdrive must point at the trial branch with caching disabled.")
  }
  return Redacted.make(connection.uri)
})

/** Resolve the stage's website and mailbox according to its configured delivery mode. */
const trialSite = Effect.fn("TrialStageDb.trialSite")(function* ({
  accountId,
  accessOnly
}: {
  readonly accountId: string
  readonly accessOnly: boolean
}): Effect.fn.Return<
  { readonly target: TrialSite; readonly resendFrom: O.Option<Redacted.Redacted<string>> },
  CommandFailed | Config.ConfigError,
  CfCredentials | HttpClient.HttpClient
> {
  const resendFrom = yield* Config.schema(Email, "AUTH_INTEGRATION_RESEND_FROM").pipe(Config.option)
  if (accessOnly && O.isSome(resendFrom)) return yield* failed("The access-only trial cannot use a Resend sender.")
  const address = yield* accessOnly || O.isSome(resendFrom) ? accessSite(accountId) : emailSite(accountId)
  const mailbox = O.isSome(resendFrom) ? yield* Config.schema(Email, "AUTH_INTEGRATION_MAILBOX") : address.mailbox
  const target = { ...address, mailbox }
  return { target, resendFrom }
})

/**
 * Verify the integration stage's deployed hostname, Worker bindings, D1 roster, Hyperdrive configuration, and Neon
 * branch ancestry, returning the verified identifiers and PostgreSQL branch connection string.
 *
 * @category programs
 */
export const verifiedTrialBranch = Effect.fn("TrialStageDb.verifiedTrialBranch")(function* (input: {
  readonly accessOnly: boolean
}): Effect.fn.Return<
  VerifiedTrialStage,
  CommandFailed | Config.ConfigError,
  CfCredentials | NeonCredentials | HttpClient.HttpClient
> {
  const accountId = yield* Config.NonEmptyString("CLOUDFLARE_ACCOUNT_ID")
  const orgId = yield* Config.NonEmptyString("AUTH_INTEGRATION_NEON_ORG")
  const projectId = yield* Config.NonEmptyString("AUTH_INTEGRATION_PROJECT_ID")
  const branchId = yield* Config.NonEmptyString("AUTH_INTEGRATION_BRANCH_ID")
  const parentId = yield* Config.NonEmptyString("AUTH_INTEGRATION_PARENT_ID")
  const databaseId = yield* Config.NonEmptyString("AUTH_INTEGRATION_ROSTER_ID")
  const hyperdriveId = yield* Config.NonEmptyString("AUTH_INTEGRATION_HYPERDRIVE_ID")
  const { target, resendFrom } = yield* trialSite({ accountId, accessOnly: input.accessOnly })
  const model = yield* checkWorkers({
    ...target,
    accountId,
    databaseId,
    hyperdriveId,
    accessOnly: input.accessOnly,
    resendFrom
  })
  const connection = yield* checkBranch({ accountId, projectId, branchId, parentId, orgId, hyperdriveId })
  const mailbox = Redacted.value(target.mailbox)
  const unverifiedMailbox = O.getOrElse(labeledTrialMailbox({ mailbox, label: "verify" }), () => unverifiedFallback)
  const changedMailbox = O.getOrElse(labeledTrialMailbox({ mailbox, label: "changed" }), () => unverifiedFallback)
  yield* Console.log(
    `Verified ${target.hostname}, Workers ${target.site} and ${model}, D1 ${databaseId}, Hyperdrive ${hyperdriveId}, Neon ${projectId}/${branchId}.`
  )
  return {
    accountId,
    orgId,
    projectId,
    branchId,
    parentId,
    databaseId,
    hyperdriveId,
    target,
    resendFrom,
    model,
    connection,
    unverifiedMailbox,
    changedMailbox
  }
})

/**
 * Execute an effect with a short-lived PostgreSQL pool pointing at the verified Neon trial branch.
 */
const withTrialPool = <A>(input: {
  readonly connection: Redacted.Redacted<string>
  readonly use: (pool: Pool) => Effect.Effect<A, CommandFailed>
}): Effect.Effect<A, CommandFailed> =>
  Effect.acquireUseRelease(
    Effect.sync(() => new Pool({ connectionString: Redacted.value(input.connection), max: 1 })),
    input.use,
    (pool) => Effect.promise(() => pool.end())
  )

/**
 * Mark SSO providers verified directly on the verified Neon integration trial branch (CLI stage write only, never
 * exposed as an HTTP route).
 *
 * @category constructors
 */
export const markSsoVerifiedOnBranch =
  (connection: Redacted.Redacted<string>): MarkVerified =>
  ({ providerIds, organizationId, domain }) =>
    withTrialPool({
      connection,
      use: Effect.fnUntraced(function* (pool): Effect.fn.Return<
        { readonly marked: number; readonly verified: number },
        CommandFailed
      > {
        const params = [providerIds, organizationId, Redacted.value(domain)]
        const marked = yield* Effect.tryPromise({
          try: () =>
            pool.query(
              `UPDATE "ssoProvider" SET "domainVerified"=true
              WHERE "providerId"=ANY($1::text[]) AND "organizationId"=$2 AND domain=$3 AND "domainVerified" IS NOT TRUE`,
              params
            ),
          catch: () => failed("PostgreSQL could not mark the SSO domain verified.")
        })
        const verified = yield* Effect.tryPromise({
          try: () =>
            pool.query(
              `SELECT "providerId" FROM "ssoProvider"
              WHERE "providerId"=ANY($1::text[]) AND "organizationId"=$2 AND domain=$3 AND "domainVerified"`,
              params
            ),
          catch: () => failed("The SSO providers could not be read back.")
        })
        return {
          marked: O.fromNullishOr(marked.rowCount).pipe(O.getOrElse(() => 0)),
          verified: O.fromNullishOr(verified.rowCount).pipe(O.getOrElse(() => 0))
        }
      })
    })

class UserCountRow extends S.Opaque<UserCountRow, { readonly brand: unique symbol }>()(
  S.Struct({ total: S.Int.pipe(S.annotateKey({ description: "Count of matching stored users" })) }).pipe(
    $I.annotate("UserCountRow", { description: "A PostgreSQL user count row" })
  )
) {}
const UserCountRows = S.Array(UserCountRow).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

const readUserCount = (input: {
  readonly connection: Redacted.Redacted<string>
  readonly query: string
  readonly params: ReadonlyArray<string>
  readonly failure: string
}): Effect.Effect<number, CommandFailed> =>
  withTrialPool({
    connection: input.connection,
    use: Effect.fnUntraced(function* (pool): Effect.fn.Return<number, CommandFailed> {
      const answered = yield* Effect.tryPromise({
        try: () => pool.query(input.query, [...input.params]),
        catch: () => failed(input.failure)
      })
      const rows = yield* UserCountRows.decodeUnknownEffect(answered.rows).pipe(
        Effect.mapError(() => failed("PostgreSQL returned an unexpected user count row."))
      )
      return A.head(rows).pipe(
        O.map((row) => row.total),
        O.getOrElse(() => 0)
      )
    })
  })

/**
 * Count how many stored `user` rows on the verified Neon trial branch match `email`.
 *
 * @category programs
 */
export const countUsersByEmailOnBranch = (input: {
  readonly connection: Redacted.Redacted<string>
  readonly email: string
}): Effect.Effect<number, CommandFailed> =>
  readUserCount({
    connection: input.connection,
    query: 'SELECT COUNT(*)::int AS total FROM "user" WHERE lower(email)=lower($1)',
    params: [input.email],
    failure: "PostgreSQL could not count users for that email address."
  })

/**
 * Count all stored `user` rows on the verified Neon trial branch.
 *
 * @category programs
 */
export const countAllUsersOnBranch = (connection: Redacted.Redacted<string>): Effect.Effect<number, CommandFailed> =>
  readUserCount({
    connection,
    query: 'SELECT COUNT(*)::int AS total FROM "user"',
    params: [],
    failure: "PostgreSQL could not count users on the integration branch."
  })

/**
 * Check a D1 database identifier against the stage roster setting.
 *
 * @category programs
 */
export const confirmTrialD1Database = Effect.fn("TrialStageDb.confirmTrialD1Database")(function* (input: {
  readonly accountId: string
  readonly databaseId: string
}): Effect.fn.Return<void, CommandFailed, CfCredentials | HttpClient.HttpClient> {
  const roster = yield* D1.getDatabase({ accountId: input.accountId, databaseId: input.databaseId }).pipe(
    readStage("Could not read the deployed D1 roster.")
  )
  if (roster.uuid !== input.databaseId) return yield* failed("The D1 roster does not match the deployment.")
})
