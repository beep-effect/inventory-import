/**
 * `auth schema`: finds the tables and columns Better Auth still needs after the existing D1 migrations. The one thing
 * a reader must not break: use the same auth options as the Worker when generating the SQL.
 *
 * `bun run beep app auth schema` prints the SQL for the next migration, or "nothing missing".
 * `bun run beep app auth schema --check` exits 1 when anything is missing. AuthSchema.slow.test.ts checks the same on D1 in
 * `bun run check:full`.
 *
 * Better Auth's own CLI cannot reach D1 (D1 lives in workerd), so this command does what its `generate` command does,
 * against a stand-in: every migrations/<14 digits>_<name>/migration.sql applied in name order to an in-memory
 * `node:sqlite` database (bun has the
 * module), then Better Auth's `getMigrations` with this app's own options (`@inventory/access-host/AuthOptions`).
 * Review the output before saving it: a required column on a table that already has rows is listed as "unsafe" and
 * has to be written by hand: nullable, then filled in for the rows already there.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"

import { App } from "../../App.service.ts"
import { CheckFailed, CommandFailed } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import type { AuthPlan } from "./AuthSchema.rules.ts"
import { authSchemaLines, checkFails } from "./AuthSchema.rules.ts"
import { planAuthSchema } from "./AuthSchemaPlan.task.ts"

/** drizzle-kit's folder for one migration: the fourteen digits of its time, then its name (`20261118191225_0001_init`). */
const migrationFolder = /^\d{14}_.+/

/**
 * The migrations, in the order their folders' names give, applied to an empty in-memory database. A folder of another
 * name, or a loose file, is not a migration: Alchemy, which applies them on deploy, reads them the same way.
 */
const migrated = Effect.fn("auth.migrated")(function* (): Effect.fn.Return<
  DatabaseSync,
  CommandFailed,
  App | FileSystem.FileSystem
> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const folder = app.file("migrations")
  const unreadable = (cause: { readonly message: string }) =>
    CommandFailed.make({ file: folder, message: `${folder} could not be read: ${cause.message}` })
  const names = yield* fs.readDirectory(folder).pipe(Effect.mapError(unreadable))
  const migrations = yield* Effect.filter(
    A.sort(
      A.filter(names, (name) => migrationFolder.test(name)),
      Order.String
    ),
    (name) => fs.exists(app.file("migrations", name, "migration.sql")).pipe(Effect.mapError(unreadable))
  )
  const db = new DatabaseSync(":memory:")
  yield* Effect.forEach(
    migrations,
    Effect.fnUntraced(function* (name): Effect.fn.Return<void, CommandFailed> {
      const file = `migrations/${name}/migration.sql`
      const sql = yield* fs.readFileString(app.file(file)).pipe(Effect.mapError(unreadable))
      yield* Effect.try({
        try: () => db.exec(sql),
        catch: (cause) =>
          CommandFailed.make({ file: file, message: `${file} could not be applied: ${Formatter.format(cause)}` })
      })
    }),
    { concurrency: 1, discard: true }
  )
  return db
})

/** What Better Auth's configuration needs beyond the migrations. */
const planned = Effect.fn("auth.planned")(function* (
  database: DatabaseSync
): Effect.fn.Return<AuthPlan, CommandFailed> {
  const options = authOptions({
    baseURL: O.none(),
    secureCookies: false,
    pwnedPasswordCheck: false,
    rateLimit: true,
    mayCreateAccount: O.none(),
    passwordToVerify: O.none(),
    backgroundTasks: O.none(),
    logContext: Context.empty(),
    database,
    secret: Redacted.make(Str.repeat(32)("x"))
  })
  return yield* planAuthSchema(
    composeAuth({
      rules: options,
      store: AuthStore.Enum.D1,
      declared: authPlugins({
        challenge: O.none(),
        usernames: O.none(),
        signInCodes: O.some({ deliver: () => Effect.void }),
        directory: O.none()
      })
    })
  )
})

/**
 * The plan printed, and with `--check` a failure when anything is missing.
 *
 * @category commands
 */
export const authSchema = Effect.fn("auth.schema")(function* (flags: {
  readonly check: boolean
}): Effect.fn.Return<void, CommandFailed | CheckFailed, App | FileSystem.FileSystem> {
  const database = yield* migrated()
  const plan = yield* planned(database)
  yield* Effect.forEach(authSchemaLines(plan), (line) => Console.log(line), { concurrency: 1, discard: true })
  if (checkFails({ check: flags.check, plan })) return yield* CheckFailed.make({})
})

const check = Flag.Boolean("check").pipe(
  Flag.withDescription("Exit with 1 when Better Auth needs anything the migrations do not have"),
  Flag.withDefault(false)
)

/**
 * `auth schema [--check]`.
 *
 * @category commands
 */
export const authSchemaCommand = Command.make(
  "schema",
  {
    check,
    store: Flag.Literals("store", ["d1", "postgres"]).pipe(
      Flag.withDescription("Authentication store whose migrations to check"),
      Flag.withDefault("d1" as const)
    )
  },
  (flags) =>
    flags.store === "postgres"
      ? Effect.flatMap(
          Effect.promise(() => import("./PostgresSchema.task.ts")),
          (postgres) => postgres.checkPostgresSchema(flags.check)
        )
      : authSchema(flags)
).pipe(
  Command.withDescription("Print the SQL Better Auth still needs after migrations/, or say that nothing is missing"),
  examples([
    { does: "Prints the SQL Better Auth still needs after migrations/, or says nothing is missing" },
    { words: "--check", does: "Exits 1 when Better Auth needs anything the migrations do not have" },
    {
      words: "--store postgres --check",
      does: "Checks the PostgreSQL migrations and declarations in a temporary cluster"
    }
  ])
)
