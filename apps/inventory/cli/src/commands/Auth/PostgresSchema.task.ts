/**
 * Checks PostgreSQL authentication against the deployed migration files in a disposable, socket-only cluster.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { getSchema } from "better-auth/db"
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api-postgres"

import { temporaryPostgres } from "@beep/postgres/TemporaryPostgres"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { quietDelivery } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { agentAccess } from "@inventory/access-host/AgentAuth"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { directoryLink, directoryPlugins } from "@inventory/access-host/DirectoryHandoff"
import { heldDirectoryChange } from "@inventory/access-host/HeldDirectoryChanges"
import * as schema from "@inventory/access-host/TrialSchema"

import { App } from "../../App.service.ts"
import { CheckFailed, CommandFailed } from "../../Cli.errors.ts"
import { postgresMissing, postgresSchemaLines, undeclaredColumns } from "./AuthSchema.rules.ts"
import { planAuthSchema } from "./AuthSchemaPlan.task.ts"

const migrations = "../../packages/infra/auth-integration/postgres"
const migrationFolder = /^\d{14}_.+$/

const snapshot = S.fromJsonString(
  S.Struct({
    // literal-case: Drizzle's PostgreSQL snapshot format.
    dialect: S.Literal("postgres"),
    // literal-case: Drizzle writes its snapshot version as a numeric string.
    version: S.Literal("10"),
    id: S.String.check(S.isUUID()),
    prevIds: S.NonEmptyArray(S.String.check(S.isUUID())),
    ddl: S.Array(S.JsonObject)
  })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

/** Checks each migration on fresh PostgreSQL and compares the latest snapshot to the table declarations. */
export const checkPostgresSchema = Effect.fn("auth.checkPostgresSchema")(function* (
  check: boolean
): Effect.fn.Return<void, CommandFailed | CheckFailed, App | FileSystem.FileSystem | Scope.Scope> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const entries = yield* fs
    .readDirectory(app.file(migrations))
    .pipe(CommandFailed.mapOperationError("Read the PostgreSQL migrations"))
  const folders = A.sort(
    A.filter(entries, (entry) => migrationFolder.test(entry)),
    Order.String
  )
  const latest = yield* Effect.fromOption(A.last(folders)).pipe(
    CommandFailed.mapOperationError("No PostgreSQL migration found")
  )
  const pool = yield* temporaryPostgres.pipe(Effect.mapError(({ message }) => CommandFailed.make({ message })))
  for (const folder of folders) {
    const path = app.file(migrations, folder, "migration.sql")
    const sql = yield* fs.readFileString(path).pipe(CommandFailed.mapOperationError(`Read ${path}`))
    yield* Effect.tryPromise({ try: () => pool.query(sql), catch: CommandFailed.fromOperationError(`Apply ${path}`) })
  }
  const stored = yield* fs
    .readFileString(app.file(migrations, latest, "snapshot.json"))
    .pipe(
      Effect.flatMap(snapshot.decodeEffect),
      CommandFailed.mapOperationError(`Read the PostgreSQL snapshot for ${latest}`)
    )
  const declared = yield* Effect.tryPromise({
    try: () => generateDrizzleJson({ ...schema, directoryLink, heldDirectoryChange }),
    catch: CommandFailed.fromOperationError("Read the PostgreSQL table declarations")
  })
  const drift = yield* Effect.tryPromise({
    try: () => generateMigration(stored, declared),
    catch: CommandFailed.fromOperationError("Compare the PostgreSQL snapshots")
  })
  const secret = Redacted.make(SecureRandom.uuidV4Unsafe())
  const options = composeAuth({
    rules: authOptions({
      database: pool,
      secret,
      secureCookies: false,
      rateLimit: true,
      pwnedPasswordCheck: false,
      baseURL: O.none(),
      mayCreateAccount: O.none(),
      passwordToVerify: O.none(),
      backgroundTasks: O.none()
    }),
    store: AuthStore.Enum.Postgres,
    declared: authPlugins({
      agent: agentAccess({ readItems: O.none() }),
      passkeySite: O.some(new URL("https://inventory.example.test")),
      challenge: O.none(),
      usernames: O.none(),
      signInCodes: O.some(quietDelivery),
      directory: secret.pipe(directoryPlugins, O.some)
    })
  })
  const plan = {
    betterAuth: yield* planAuthSchema(options),
    undeclared: undeclaredColumns({
      wanted: R.map(getSchema(options), (table) => ["id", ...R.keys(table.fields)]),
      declared: A.flatMap(declared.ddl, (entry) =>
        entry.entityType === "columns" ? [`${entry.table}.${entry.name}`] : []
      )
    }),
    drift
  }
  yield* Effect.forEach(postgresSchemaLines(plan), (line) => Console.log(line), { concurrency: 1, discard: true })
  if (check && postgresMissing(plan)) return yield* CheckFailed.make({})
}, Effect.scoped)
