/**
 * `auth schema`: finds the tables and columns Better Auth still needs after the existing D1 migrations. The one thing
 * a reader must not break: use the same auth options as the Worker when generating the SQL.
 *
 * `bun run auth:schema` prints the SQL for the next numbered migration, or "nothing missing".
 * `bun run auth:schema -- --check` exits 1 when anything is missing. AuthSchema.slow.test.ts checks the same on D1 in
 * `bun run check:full`.
 *
 * Better Auth's own CLI cannot reach D1 (D1 lives in workerd), so this command does what its `generate` command does,
 * against a stand-in: every migrations/*.sql applied in order to an in-memory `node:sqlite` database (bun has the
 * module), then Better Auth's `getMigrations` with this app's own options (`@inventory/access-host/AuthOptions`).
 * Review the output before saving it: a required column on a table that already has rows is listed as "unsafe" and
 * has to be written by hand: nullable, then filled in for the rows already there.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { getMigrations } from "better-auth/db/migration"

import { authOptions } from "@inventory/access-host/AuthOptions"

import { App } from "../../App.service.ts"
import { CheckFailed, CommandFailed } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import type { AuthPlan } from "./AuthSchema.rules.ts"
import { authSchemaLines, checkFails } from "./AuthSchema.rules.ts"

/** The migrations, in the order their names give, applied to an empty in-memory database. */
const migrated = Effect.fn("auth.migrated")(function* (): Effect.fn.Return<
  DatabaseSync,
  CommandFailed,
  App | FileSystem.FileSystem
> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const folder = app.file("migrations")
  const unreadable = (cause: { readonly message: string }) =>
    CommandFailed.make({ message: `${folder} could not be read: ${cause.message}` })
  const names = yield* fs.readDirectory(folder).pipe(Effect.mapError(unreadable))
  const db = new DatabaseSync(":memory:")
  yield* Effect.forEach(
    A.sort(A.filter(names, Str.endsWith(".sql")), Order.String),
    Effect.fnUntraced(function* (name): Effect.fn.Return<void, CommandFailed> {
      const sql = yield* fs.readFileString(app.file("migrations", name)).pipe(Effect.mapError(unreadable))
      yield* Effect.try({
        try: () => db.exec(sql),
        catch: (cause) =>
          CommandFailed.make({ message: `migrations/${name} could not be applied: ${Formatter.format(cause)}` })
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
    database,
    secret: Str.repeat(32)("x")
  })
  const failed = (cause: unknown) =>
    CommandFailed.make({ message: `Better Auth could not plan its migrations: ${Formatter.format(cause)}` })
  const plan = yield* Effect.tryPromise({ try: () => getMigrations(options, { throwOnUnsafe: false }), catch: failed })
  const sql = yield* Effect.tryPromise({ try: () => plan.compileMigrations(), catch: failed })
  return {
    missing: A.length(plan.toBeCreated) + A.length(plan.toBeAdded) + A.length(plan.toBeAddedIndexes),
    unsafeChanges: plan.unsafeChanges,
    schemaProblems: plan.schemaProblems,
    sql
  }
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
export const authSchemaCommand = Command.make("schema", { check }, (flags) => authSchema(flags)).pipe(
  Command.withDescription("Print the SQL Better Auth still needs after migrations/, or say that nothing is missing"),
  examples([
    { does: "Prints the SQL Better Auth still needs after migrations/, or says nothing is missing" },
    { words: "--check", does: "Exits 1 when Better Auth needs anything the migrations do not have" }
  ])
)
