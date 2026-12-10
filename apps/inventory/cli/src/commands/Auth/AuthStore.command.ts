/**
 * `auth store copy` and `auth store readback`: a stage's move of its Better Auth tables from D1 to PostgreSQL, the
 * rehearsal of the cutover on staging.
 *
 * **Details**
 *
 * Both read the stage's identifiers from the deploy's outputs (`AUTH_STORE_*`), then check the provider's own
 * answer before touching a row: both Workers bind the stage's D1 roster, and PostgreSQL through Hyperdrive exactly
 * when the switch is expected; Hyperdrive points at the stage's Neon branch with caching off. `copy` refuses unless
 * neither Worker binds PostgreSQL yet. What they print is ids, counts and digests only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import type { Credentials as CfCredentials } from "@distilled.cloud/cloudflare/Credentials"
import { CredentialsFromEnv as cloudflareCredentials } from "@distilled.cloud/cloudflare/Credentials"
import * as D1 from "@distilled.cloud/cloudflare/d1"
import * as Hyperdrive from "@distilled.cloud/cloudflare/hyperdrive"
import * as Workers from "@distilled.cloud/cloudflare/workers"
import * as Neon from "@distilled.cloud/neon"
import type { Credentials as NeonCredentials } from "@distilled.cloud/neon/Credentials"
import { CredentialsFromEnv as neonCredentials } from "@distilled.cloud/neon/Credentials"
import { Pool } from "pg"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { compareStores, copyStore } from "./AuthStoreCopy.task.ts"
import type { AuthStoresShape, D1Read } from "./AuthStores.service.ts"
import { AuthStores, authStoresOver } from "./AuthStores.service.ts"

const failed = (message: string) => CommandFailed.make({ message })

// No provider response is attached to the CLI error: it can carry a connection string.
const read = (operation: string) => Effect.mapError(() => failed(operation))

/** The stage's identifiers, as its deploy printed them. */
const stageIds = Config.all({
  accountId: Config.NonEmptyString("CLOUDFLARE_ACCOUNT_ID"),
  rosterId: Config.NonEmptyString("AUTH_STORE_ROSTER_ID"),
  hyperdriveId: Config.NonEmptyString("AUTH_STORE_HYPERDRIVE_ID"),
  projectId: Config.NonEmptyString("AUTH_STORE_PROJECT_ID"),
  branchId: Config.NonEmptyString("AUTH_STORE_BRANCH_ID"),
  site: Config.NonEmptyString("AUTH_STORE_SITE_WORKER"),
  model: Config.NonEmptyString("AUTH_STORE_MODEL_WORKER")
})

type StageIds = Config.Success<typeof stageIds>

/** Both Workers bind the roster; PostgreSQL exactly when the switch is expected. */
const checkBindings = Effect.fn("auth.store.checkBindings")(function* (input: {
  readonly ids: StageIds
  readonly bound: boolean
}): Effect.fn.Return<void, CommandFailed, CfCredentials | HttpClient.HttpClient> {
  const { ids, bound } = input
  yield* Effect.forEach(
    [ids.site, ids.model],
    (scriptName) =>
      Workers.getScriptScriptAndVersionSetting({ accountId: ids.accountId, scriptName }).pipe(
        read(`Cloudflare could not read the bindings of ${scriptName}.`),
        Effect.flatMap((settings) => {
          const bindings = settings.bindings ?? []
          const roster = A.some(
            bindings,
            (binding) => binding.type === "d1" && binding.name === "DB" && binding.databaseId === ids.rosterId
          )
          const postgres = A.some(
            bindings,
            (binding) =>
              binding.type === "hyperdrive" && binding.name === "AUTH_DATABASE" && binding.id === ids.hyperdriveId
          )
          const anyPostgres = A.some(bindings, (binding) => binding.name === "AUTH_DATABASE")
          if (!roster) return Effect.fail(failed(`${scriptName} does not bind the stage's D1 roster as DB.`))
          if (bound && !postgres)
            return Effect.fail(failed(`${scriptName} does not bind the stage's Hyperdrive as AUTH_DATABASE yet.`))
          if (!bound && anyPostgres)
            return Effect.fail(
              failed(`${scriptName} already binds PostgreSQL. Read back with --bound, or deploy with D1 first.`)
            )
          return Effect.void
        })
      ),
    { concurrency: 1, discard: true }
  )
})

/** The direct address of the Neon branch Hyperdrive points at, checked against Hyperdrive's own origin. */
const branchAddress = Effect.fn("auth.store.branchAddress")(function* (
  ids: StageIds
): Effect.fn.Return<Redacted.Redacted<string>, CommandFailed, CfCredentials | NeonCredentials | HttpClient.HttpClient> {
  const hd = yield* Hyperdrive.getConfig({ accountId: ids.accountId, hyperdriveId: ids.hyperdriveId }).pipe(
    read("Cloudflare could not read the stage's Hyperdrive configuration.")
  )
  if (hd.id !== ids.hyperdriveId || !hd.caching.disabled || !("host" in hd.origin))
    return yield* failed("Hyperdrive must be the stage's own, with caching off, on a host.")
  const branch = yield* Neon.getProjectBranch({ project_id: ids.projectId, branch_id: ids.branchId }).pipe(
    read("Neon could not read the stage's branch.")
  )
  if (branch.branch.id !== ids.branchId || branch.branch.project_id !== ids.projectId)
    return yield* failed("Neon answered with a different branch.")
  const connection = yield* Neon.getConnectionURI({
    project_id: ids.projectId,
    branch_id: ids.branchId,
    database_name: hd.origin.database,
    role_name: hd.origin.user,
    pooled: false
  }).pipe(read("Neon could not resolve the stage's branch address."))
  if (new URL(connection.uri).hostname !== hd.origin.host)
    return yield* failed("Hyperdrive points at another endpoint than the stage's Neon branch.")
  return Redacted.make(connection.uri)
})

/** The stage's two stores, once the provider's answers match the deploy's outputs. */
const liveStores = Effect.fn("auth.store.liveStores")(function* (
  bound: boolean
): Effect.fn.Return<
  AuthStoresShape,
  CommandFailed | Config.ConfigError,
  CfCredentials | NeonCredentials | HttpClient.HttpClient | Scope.Scope
> {
  const ids = yield* stageIds
  yield* checkBindings({ ids, bound })
  const address = yield* branchAddress(ids)
  const pool = yield* Effect.acquireRelease(
    Effect.sync(() => new Pool({ connectionString: Redacted.value(address), max: 2 })),
    (pool) => Effect.promise(() => pool.end())
  )
  const context = yield* Effect.context<CfCredentials | HttpClient.HttpClient>()
  const d1: D1Read = ({ sql, params }) =>
    D1.queryDatabase({ accountId: ids.accountId, databaseId: ids.rosterId, sql, params: [...params] }).pipe(
      read("D1 could not be read."),
      Effect.flatMap(({ result }) =>
        A.match(result, {
          onEmpty: () => Effect.fail(failed("D1 answered a read with no result.")),
          onNonEmpty: ([first]) =>
            first.success === false
              ? Effect.fail(failed("D1 refused a read."))
              : Effect.succeed<ReadonlyArray<unknown>>(first.results ?? [])
        })
      ),
      Effect.provideContext(context)
    )
  return authStoresOver({ d1, pool })
})

const providers = Layer.mergeAll(cloudflareCredentials, neonCredentials, FetchHttpClient.layer, Digest.layerWebCrypto)

const copy = Command.make("copy", {}, () =>
  copyStore.pipe(Effect.provideServiceEffect(AuthStores, liveStores(false)), Effect.scoped)
).pipe(
  Command.provide(providers),
  Command.withDescription(
    "Copy the stage's Better Auth tables from D1 into its empty PostgreSQL store in one transaction, then read both back and compare."
  ),
  example({ words: "", does: "Copies D1 into PostgreSQL while neither Worker binds PostgreSQL, then compares" })
)

const readback = Command.make(
  "readback",
  {
    bound: Flag.Boolean("bound").pipe(
      Flag.withDescription(
        "Require both Workers to bind PostgreSQL (after the switch); without it, require neither to (before it, or after a rollback)"
      ),
      Flag.withDefault(false)
    )
  },
  ({ bound }) => compareStores.pipe(Effect.provideServiceEffect(AuthStores, liveStores(bound)), Effect.scoped)
).pipe(
  Command.provide(providers),
  Command.withDescription(
    "Print each table's count, identifiers and digests in D1 and in PostgreSQL, and refuse on any difference except differing values in transient rateLimit (its count and identifiers are still compared)."
  ),
  example({ words: "--bound", does: "Compares the two stores after both Workers moved to PostgreSQL" })
)

/**
 * The `auth store` group.
 *
 * @category programs
 */
export const authStoreCommand = Command.make("store").pipe(
  Command.withDescription("Move a stage's Better Auth tables from D1 to PostgreSQL, and compare the two"),
  example({ words: "readback", does: "Compares the stage's two authentication stores before the switch" }),
  Command.withSubcommands([copy, readback])
)
