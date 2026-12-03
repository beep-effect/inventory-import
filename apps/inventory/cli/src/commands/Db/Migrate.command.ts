/**
 * `db migrate`: adds the local ledger's rows for the fourteen re-housed migrations' folders beside their flat ones,
 * applies the D1 migrations to the local database (a SQLite file under `.wrangler/`), then the seeds, then writes a
 * development secret into `.dev.vars` if it has none. Runs before `bun run dev` and `bun run test`, so a fresh
 * checkout needs no manual step. It runs the project's own wrangler with bun.
 *
 * `INVENTORY_LOCAL_STATE` names another folder for the local database than `.wrangler/state` (vite.config.ts reads
 * it too): `bun run two-reviewers` gives each run an empty one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Command from "effect/cli/Command"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Base64 from "effect/encoding/Base64"

import type { ToolAnswer } from "../../App.service.ts"
import { App } from "../../App.service.ts"
import { CommandFailed, ToolExited, ToolUnstarted } from "../../Cli.errors.ts"
import {
  addedRows,
  addedSentence,
  appliedCount,
  appliedSentence,
  earlierMigrationsHint,
  ledgerFolderRows,
  madeByEarlierMigrations,
  secretSentence,
  seedFiles,
  seededSentence,
  withSecret
} from "./Migrate.rules.ts"

/** Wrangler on its own and as quiet as it can be: no prompt, and no metrics sent. */
const wranglerEnv = { CI: "true", WRANGLER_SEND_METRICS: "false" }

/** Prints what wrangler said on standard error, both its streams, and ends with its exit code. */
const refused = Effect.fnUntraced(function* (
  answer: ToolAnswer
): Effect.fn.Return<never, CommandFailed | ToolExited, App> {
  const app = yield* App
  yield* app.writeErr(answer.stdout)
  yield* app.writeErr(answer.stderr)
  if (madeByEarlierMigrations(`${answer.stdout}${answer.stderr}`)) yield* app.writeErr(earlierMigrationsHint)
  return yield* ToolExited.make({ tool: "wrangler", code: answer.code })
})

/**
 * The ledger's folder rows, the migrations, the seeds and the development secret, in that order.
 *
 * @category commands
 */
export const migrate = Effect.fn("db.migrate")(function* (): Effect.fn.Return<
  void,
  CommandFailed | ToolExited | ToolUnstarted,
  App | FileSystem.FileSystem | SecureRandom.SecureRandom
> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const wrangler = yield* app.installed("wrangler/bin/wrangler.js")
  const state = yield* Config.option(Config.NonEmptyString("INVENTORY_LOCAL_STATE")).pipe(Effect.orElseSucceed(O.none))
  const persist = O.match(state, { onNone: A.empty<string>, onSome: (folder) => ["--persist-to", folder] })
  const wranglerRun = (args: ReadonlyArray<string>) =>
    app.capture({ command: "bun", args: [wrangler, "d1", ...args, "DB", "--local", ...persist], env: wranglerEnv })

  // A database made before the re-housing has its applied migrations under their flat names: a row under each folder's
  // path is added beside each first, so wrangler finds each applied under its folder and runs none again. The flat rows
  // stay, so a checkout from before the re-housing finds each it applied too (not those applied after, under their
  // folders only). Its rows and data are kept.
  const folderRows = yield* wranglerRun(["execute", "--json", "--command", ledgerFolderRows])
  const added = addedRows(folderRows.stdout)
  if (O.isNone(added)) return yield* refused(folderRows)
  if (added.value > 0) yield* Console.log(addedSentence(added.value))

  const migrations = yield* wranglerRun(["migrations", "apply"])
  if (migrations.code !== 0) return yield* refused(migrations)
  yield* Console.log(appliedSentence(appliedCount(migrations.stdout)))

  // Local only: a deployed stage gets the seeds its plan names (packages/infra), and production gets none. Both are
  // safe to apply on every start.
  yield* Effect.forEach(
    seedFiles,
    Effect.fnUntraced(function* (file): Effect.fn.Return<void, CommandFailed | ToolExited | ToolUnstarted, App> {
      const seed = yield* wranglerRun(["execute", "--file", file])
      if (seed.code !== 0) {
        yield* app.writeErr(seed.stdout)
        yield* app.writeErr(seed.stderr)
        return yield* ToolExited.make({ tool: "wrangler", code: seed.code })
      }
    }),
    { concurrency: 1, discard: true }
  )
  yield* Console.log(seededSentence)

  // A development secret for the session cookies, so sign-in works from the first `bun run dev` and a restart keeps
  // everyone signed in. Written once into .dev.vars (git-ignored, beside the app). The same 32 random bytes as
  // `openssl rand -base64 32`. A deployed copy never reads this file: the stack mints its secret
  // (packages/infra/src/Inventory.stack.ts).
  const devVars = app.file(".dev.vars")
  const unreadable = (cause: { readonly message: string }) =>
    CommandFailed.make({ message: `${devVars} could not be read or written: ${cause.message}` })
  const current = (yield* fs.exists(devVars).pipe(Effect.orElseSucceed(() => false)))
    ? yield* fs.readFileString(devVars).pipe(Effect.mapError(unreadable))
    : ""
  const random = yield* SecureRandom.SecureRandom
  const bytes = yield* random.randomBytes(32)
  const secret = Base64.encode(bytes)
  const next = withSecret({ current, secret })
  if (O.isSome(next)) {
    yield* fs.writeFileString(devVars, next.value, { mode: 0o600 }).pipe(Effect.mapError(unreadable))
    yield* Console.log(secretSentence)
  }
})

/**
 * `db migrate`.
 *
 * @category commands
 */
export const migrateCommand = Command.make("migrate", {}, () => migrate()).pipe(
  Command.withDescription(
    "Record each re-housed migration under its folder beside its old name, apply the migrations and the seeds to the " +
      "local database, and write a development secret"
  )
)
