/**
 * Exercises the migration ledger with Wrangler and isolated local databases. Each migrated row must be readable
 * under both its flat filename and folder name with the same application time. Cases cover fresh state, complete
 * and partial flat histories, partially paired rows, and folder-only histories. A second run must apply nothing.
 * Each fixture has its own Wrangler configuration, migrations, seeds and state directory.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestConsole from "effect/testing/TestConsole"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { Invariant } from "@inventory/kernel/Invariant"

import type { AppShape } from "../src/App.service.ts"
import { App } from "../src/App.service.ts"
import { dbCommand } from "../src/commands/Db/Db.command.ts"
import {
  addedSentence,
  appliedSentence,
  flatName,
  folderName,
  rehousedFolders,
  secretSentence,
  seededSentence
} from "../src/commands/Db/Migrate.rules.ts"
import type { Tree } from "./support/folder.ts"
import { built, cliOf, planted, printed } from "./support/folder.ts"

const db = cliOf(dbCommand)

/** What wrangler prints for a query with `--json`: each statement's rows. */
class StatementRows extends S.Opaque<StatementRows, { readonly brand: unique symbol }>()(
  S.Struct({
    results: S.Array(S.Record(S.String, S.Unknown)).pipe(S.annotateKey({ description: "The statement's rows" }))
  }).annotate({ description: "One statement's answer from wrangler d1 execute --json" })
) {
  static readonly Collection = S.Array(StatementRows).pipe(
    withStatics((rows) => ({
      FromJson: S.fromJsonString(rows).pipe(
        withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
      )
    }))
  )
}

/** One row of wrangler's ledger, as a case reads it back. */
class LedgerRow extends S.Opaque<LedgerRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(S.annotateKey({ description: "The row's id" })),
    name: S.String.pipe(S.annotateKey({ description: "The migration's name in the ledger" })),
    applied_at: S.String.pipe(S.annotateKey({ description: "When the migration was applied" }))
  }).annotate({ description: "One row of wrangler's d1_migrations" })
) {
  static readonly Collection = S.Array(LedgerRow).pipe(
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
}

/** The app's own folder, its wrangler configuration and its migrations, read once for each case. */
const appFiles = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const app = yield* path.fromFileUrl(new URL("../../", import.meta.url))
  const read = (file: string) => fs.readFileString(path.join(app, file))
  const wranglerConfig = yield* read("wrangler.jsonc")
  const migrations = yield* Effect.forEach(
    rehousedFolders,
    (folder) => Effect.map(read(`migrations/${folderName(folder)}`), (sql) => [folder, sql] as const),
    { concurrency: 1 }
  )
  const seeds = yield* Effect.forEach(
    ["seeds/organizations.sql", "seeds/accounts.sql", "seeds/local-memberships.sql"],
    (file) => Effect.map(read(file), (sql) => [file, sql] as const),
    { concurrency: 1 }
  )
  return { wranglerConfig, migrations, seeds }
}).pipe(Effect.orDie)

/** The app as it is now: the configuration, the migrations in their folders and the seeds. */
const nowTree = (files: Effect.Success<typeof appFiles>): Tree =>
  R.fromEntries([
    ["wrangler.jsonc", files.wranglerConfig],
    ...A.map(files.migrations, ([folder, sql]) => [`migrations/${folderName(folder)}`, sql] as const),
    ...files.seeds
  ])

/**
 * The app as a commit before the re-housing had it: no `migrations_pattern`, and each migration a flat file, the first
 * `through` of them (all fourteen unless said).
 */
const flatTree = (input: { readonly files: Effect.Success<typeof appFiles>; readonly through?: number }): Tree =>
  R.fromEntries([
    [
      "wrangler.jsonc",
      Str.replace(
        '"migrations_dir": "migrations",',
        '"migrations_dir": "migrations"'
      )(
        A.join(
          A.filter(Str.split("\n")(input.files.wranglerConfig), (line) => !Str.includes('"migrations_pattern"')(line)),
          "\n"
        )
      )
    ],
    ...A.map(
      A.take(input.files.migrations, input.through ?? rehousedFolders.length),
      ([folder, sql]) => [`migrations/${flatName(folder)}`, sql] as const
    )
  ])

/** The App service on a folder of its own holding `tree`, which runs the installed wrangler. */
const appIn = Effect.fnUntraced(function* (input: {
  readonly tree: Tree
  readonly wrangler: string
}): Effect.fn.Return<AppShape, never, Scope.Scope | NodeServices.NodeServices> {
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-ledger-app-" }).pipe(Effect.orDie)
  yield* planted({ root, tree: input.tree })
  const context = yield* Layer.build(App.inFolder(root))
  const installed: AppShape["installed"] = () => Effect.succeed(input.wrangler)
  return App.of({ ...Context.get(context, App), installed })
})

/** wrangler run in `app`'s folder on the case's database; a refusal ends the test. */
const wranglerOn = (input: { readonly app: AppShape; readonly wrangler: string; readonly state: string }) =>
  Effect.fnUntraced(function* (args: ReadonlyArray<string>): Effect.fn.Return<string> {
    const answer = yield* input.app
      .capture({
        command: "bun",
        args: [input.wrangler, "d1", ...args, "DB", "--local", "--persist-to", input.state],
        env: { CI: "true", WRANGLER_SEND_METRICS: "false" }
      })
      .pipe(Effect.orDie)
    if (answer.code !== 0) {
      return yield* Effect.die(
        Invariant.make({ message: `wrangler ${A.join(args, " ")} failed: ${answer.stdout}${answer.stderr}` })
      )
    }
    return answer.stdout
  })

/** The rows of one query, read with wrangler. */
const queried = (wrangler: (args: ReadonlyArray<string>) => Effect.Effect<string>) => (sql: string) =>
  wrangler(["execute", "--json", "--command", sql]).pipe(
    Effect.flatMap(StatementRows.Collection.FromJson.decodeUnknownEffect),
    Effect.map((answers) => A.flatMap(answers, (answer) => answer.results)),
    Effect.orDie
  )

/** The ledger's rows, oldest first. */
const ledger = (wrangler: (args: ReadonlyArray<string>) => Effect.Effect<string>) =>
  queried(wrangler)("SELECT id, name, applied_at FROM d1_migrations ORDER BY id").pipe(
    Effect.flatMap(LedgerRow.Collection.decodeUnknownEffect),
    Effect.orDie
  )

/** What `db migrate` printed on each stream, and how it ended. */
interface Migrated {
  readonly result: Result.Result<void, unknown>
  readonly out: ReadonlyArray<string>
  readonly err: ReadonlyArray<string>
}

/** `db migrate` in `app`'s folder on the case's database: what it printed, and how it ended. */
const migrated = Effect.fnUntraced(function* (input: {
  readonly app: AppShape
  readonly state: string
}): Effect.fn.Return<Migrated, never, Scope.Scope | NodeServices.NodeServices> {
  const context = yield* Layer.build(Layer.mergeAll(TestConsole.layer, SecureRandom.layerWebCrypto).pipe(Layer.fresh))
  const result = yield* Effect.result(db(["db", "migrate"])).pipe(
    Effect.provideService(App, input.app),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ INVENTORY_LOCAL_STATE: input.state })
    ),
    Effect.provideContext(context)
  )
  const { out, err } = yield* printed.pipe(Effect.provideContext(context))
  return { result, out, err }
})

/** What a case starts from: the app's files, the installed wrangler, an empty database folder and the app as it is. */
const started = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly files: Effect.Success<typeof appFiles>
    readonly wrangler: string
    readonly state: string
    readonly now: AppShape
  },
  never,
  Scope.Scope | NodeServices.NodeServices
> {
  const fs = yield* FileSystem.FileSystem
  const files = yield* appFiles
  const real = yield* Layer.build(App.layer)
  const wrangler = yield* Context.get(real, App).installed("wrangler/bin/wrangler.js").pipe(Effect.orDie)
  const state = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-ledger-state-" }).pipe(Effect.orDie)
  const now = yield* appIn({ tree: nowTree(files), wrangler })
  return { files, wrangler, state, now }
})

const folderPaths = A.map(rehousedFolders, folderName)

/** Constructs a folder-only ledger by renaming every flat row to its corresponding folder path. */
const earlierRename = A.join(
  [
    "UPDATE d1_migrations SET name = CASE name",
    ...A.map(rehousedFolders, (folder) => `WHEN '${flatName(folder)}' THEN '${folderName(folder)}'`),
    `END WHERE name IN (${A.join(
      A.map(rehousedFolders, (folder) => `'${flatName(folder)}'`),
      ", "
    )})`
  ],
  " "
)

/** A database migrated from the flat files, the app before and after the re-housing on it, and its ledger then. */
interface FlatDatabase {
  readonly wrangler: string
  readonly state: string
  readonly now: AppShape
  readonly flat: AppShape
  readonly onFlat: (args: ReadonlyArray<string>) => Effect.Effect<string>
  readonly onNow: (args: ReadonlyArray<string>) => Effect.Effect<string>
  readonly before: ReadonlyArray<LedgerRow>
}

/** A database wrangler migrated from the flat files with the configuration from before the re-housing. */
const flatDatabase = Effect.fnUntraced(function* (): Effect.fn.Return<
  FlatDatabase,
  never,
  Scope.Scope | NodeServices.NodeServices
> {
  const { files, wrangler, state, now } = yield* started()
  const flat = yield* appIn({ tree: flatTree({ files }), wrangler })
  const onFlat = wranglerOn({ app: flat, wrangler, state })
  const onNow = wranglerOn({ app: now, wrangler, state })
  yield* onFlat(["migrations", "apply"])
  const before = yield* ledger(onFlat)
  expect(A.map(before, (row) => row.name)).toEqual(A.map(rehousedFolders, flatName))
  return { wrangler, state, now, flat, onFlat, onNow, before }
})

/** What wrangler says it would apply, read with `migrations list`: nothing, for each configuration. */
const bothSeeNothing = Effect.fnUntraced(function* (input: {
  readonly wrangler: string
  readonly state: string
  readonly now: AppShape
  readonly flat: AppShape
}): Effect.fn.Return<void> {
  const listed = yield* Effect.forEach(
    [input.now, input.flat],
    (app) => wranglerOn({ app, wrangler: input.wrangler, state: input.state })(["migrations", "list"]),
    { concurrency: 1 }
  )
  expect(A.map(listed, (stdout) => Str.includes("No migrations to apply")(stdout))).toEqual([true, true])
})

const flatPaths = A.map(rehousedFolders, flatName)

/** A second `db migrate`: it adds and applies nothing, the ledger is unchanged, and both configurations see nothing. */
const secondRunChangesNothing = Effect.fnUntraced(function* (input: {
  readonly wrangler: string
  readonly state: string
  readonly now: AppShape
  readonly flat: AppShape
  readonly rows: ReadonlyArray<LedgerRow>
}): Effect.fn.Return<void, never, Scope.Scope | NodeServices.NodeServices> {
  const second = yield* migrated({ app: input.now, state: input.state })
  expect(second.out).toEqual([appliedSentence(0), seededSentence])
  expect(second.result).toEqual(Result.succeed(undefined))
  const again = yield* ledger(wranglerOn({ app: input.now, wrangler: input.wrangler, state: input.state }))
  expect(again).toEqual(input.rows)
  yield* bothSeeNothing(input)
})

/** Each of the fourteen named both ways in `rows`, and each pair's two rows with one applied time. */
const eachNamedBothWays = (rows: ReadonlyArray<LedgerRow>) => {
  expect(A.length(rows)).toBe(28)
  const appliedAt = (name: string) =>
    A.map(
      A.filter(rows, (row) => row.name === name),
      (row) => row.applied_at
    )
  A.forEach(rehousedFolders, (folder) => {
    expect(appliedAt(flatName(folder))).toHaveLength(1)
    expect(appliedAt(folderName(folder))).toEqual(appliedAt(flatName(folder)))
  })
}

describe("db migrate on a real local database", () => {
  it.live(
    "applies the fourteen migrations from their folders on a fresh database and adds each one's flat row, so both " +
      "configurations find nothing to apply; a second run changes nothing",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, never, Scope.Scope | NodeServices.NodeServices> {
        const { files, wrangler, state, now } = yield* started()
        const flat = yield* appIn({ tree: flatTree({ files }), wrangler })
        const onNow = wranglerOn({ app: now, wrangler, state })
        const first = yield* migrated({ app: now, state })
        expect(first.out).toEqual([appliedSentence(14), addedSentence(14), seededSentence, secretSentence])
        expect(first.result).toEqual(Result.succeed(undefined))
        const seeds = R.fromEntries(files.seeds)
        expect(seeds["seeds/accounts.sql"]).not.toMatch(/\bmember\b/i)
        const linked = queried(onNow)("SELECT id, userId, role FROM member ORDER BY id")
        const expected = [
          { id: "mem_dana", userId: "usr_dana", role: "admin" },
          { id: "mem_dana_northline", userId: "usr_dana", role: "viewer" },
          { id: "mem_elena", userId: "usr_elena", role: "admin" },
          { id: "mem_marcus", userId: "usr_marcus", role: "editor" },
          { id: "mem_priya", userId: "usr_priya", role: "viewer" },
          { id: "mem_tom", userId: "usr_tom", role: "editor" }
        ]
        const initialLinks = yield* linked
        expect(initialLinks).toEqual(expected)
        const rows = yield* ledger(onNow)
        expect(A.map(rows, (row) => row.name)).toEqual([...folderPaths, ...flatPaths])
        eachNamedBothWays(rows)
        yield* bothSeeNothing({ wrangler, state, now, flat })

        yield* secondRunChangesNothing({ wrangler, state, now, flat, rows })
        const replayedLinks = yield* linked
        expect(replayedLinks).toEqual(expected)
      },
      Effect.scoped,
      built(NodeServices.layer)
    ),
    240_000
  )

  it.live(
    "adds a folder row beside each flat row with its applied time, runs none again and keeps the rows; after it the " +
      "configurations from before and after the re-housing both find nothing to apply; a second run adds nothing",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, never, Scope.Scope | NodeServices.NodeServices> {
        const { wrangler, state, now, flat, onFlat, onNow, before } = yield* flatDatabase()
        yield* onFlat([
          "execute",
          "--command",
          "INSERT INTO verification (id, identifier, value, expiresAt, createdAt, updatedAt) VALUES ('kept', " +
            "'made before', 'v', '2026-12-31T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')"
        ])

        const first = yield* migrated({ app: now, state })
        expect(first.out).toEqual([addedSentence(14), appliedSentence(0), seededSentence, secretSentence])
        expect(first.result).toEqual(Result.succeed(undefined))
        const after = yield* ledger(onNow)
        expect(A.take(after, 14)).toEqual(before)
        expect(A.map(A.drop(after, 14), (row) => row.name)).toEqual(folderPaths)
        eachNamedBothWays(after)
        const kept = yield* queried(onNow)("SELECT identifier FROM verification WHERE id = 'kept'")
        expect(kept).toEqual([{ identifier: "made before" }])
        yield* bothSeeNothing({ wrangler, state, now, flat })

        yield* secondRunChangesNothing({ wrangler, state, now, flat, rows: after })
      },
      Effect.scoped,
      built(NodeServices.layer)
    ),
    240_000
  )

  it.live(
    "on a flat ledger behind the fourteen, adds folder rows for the twelve applied, applies the last two under their " +
      "folders and then adds their flat rows, so the ledger ends with 28 rows and both configurations find nothing",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, never, Scope.Scope | NodeServices.NodeServices> {
        const { files, wrangler, state, now } = yield* started()
        const behind = yield* appIn({ tree: flatTree({ files, through: 12 }), wrangler })
        const flat = yield* appIn({ tree: flatTree({ files }), wrangler })
        yield* wranglerOn({ app: behind, wrangler, state })(["migrations", "apply"])

        const first = yield* migrated({ app: now, state })
        expect(first.out).toEqual([
          addedSentence(12),
          appliedSentence(2),
          addedSentence(2),
          seededSentence,
          secretSentence
        ])
        expect(first.result).toEqual(Result.succeed(undefined))
        const after = yield* ledger(wranglerOn({ app: now, wrangler, state }))
        expect(A.map(after, (row) => row.name)).toEqual([
          ...A.take(flatPaths, 12),
          ...folderPaths,
          ...A.drop(flatPaths, 12)
        ])
        eachNamedBothWays(after)
        yield* bothSeeNothing({ wrangler, state, now, flat })

        yield* secondRunChangesNothing({ wrangler, state, now, flat, rows: after })
      },
      Effect.scoped,
      built(NodeServices.layer)
    ),
    240_000
  )

  it.live(
    "adds only the twin rows a half-done ledger lacks",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, never, Scope.Scope | NodeServices.NodeServices> {
        const { wrangler, state, now, flat, onFlat, onNow, before } = yield* flatDatabase()
        const done = A.take(rehousedFolders, 5)
        yield* onFlat([
          "execute",
          "--command",
          `INSERT INTO d1_migrations (name) VALUES ${A.join(
            A.map(done, (folder) => `('${folderName(folder)}')`),
            ", "
          )}`
        ])

        const first = yield* migrated({ app: now, state })
        expect(first.out).toEqual([addedSentence(9), appliedSentence(0), seededSentence, secretSentence])
        expect(first.result).toEqual(Result.succeed(undefined))
        const after = yield* ledger(onNow)
        expect(A.take(after, 14)).toEqual(before)
        expect(A.map(A.drop(after, 14), (row) => row.name)).toEqual(folderPaths)
        yield* bothSeeNothing({ wrangler, state, now, flat })

        yield* secondRunChangesNothing({ wrangler, state, now, flat, rows: after })
      },
      Effect.scoped,
      built(NodeServices.layer)
    ),
    240_000
  )

  it.live(
    "on a ledger the earlier build of this step renamed to folder rows only, adds each one's flat row with its " +
      "applied time and applies nothing, so both configurations find nothing to apply",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, never, Scope.Scope | NodeServices.NodeServices> {
        const { wrangler, state, now, flat, onFlat, onNow, before } = yield* flatDatabase()
        yield* onFlat(["execute", "--command", earlierRename])
        const renamed = yield* ledger(onNow)
        expect(A.map(renamed, (row) => row.id)).toEqual(A.map(before, (row) => row.id))
        expect(A.map(renamed, (row) => row.name)).toEqual(folderPaths)

        const first = yield* migrated({ app: now, state })
        expect(first.out).toEqual([addedSentence(14), appliedSentence(0), seededSentence, secretSentence])
        expect(first.result).toEqual(Result.succeed(undefined))
        const after = yield* ledger(onNow)
        expect(A.take(after, 14)).toEqual(renamed)
        expect(A.map(A.drop(after, 14), (row) => row.name)).toEqual(flatPaths)
        eachNamedBothWays(after)
        yield* bothSeeNothing({ wrangler, state, now, flat })

        yield* secondRunChangesNothing({ wrangler, state, now, flat, rows: after })
      },
      Effect.scoped,
      built(NodeServices.layer)
    ),
    240_000
  )
})
