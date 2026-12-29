/**
 * `infra export`: a dump of a stage's database on the owner's workstation. Every tool is a stand-in that answers
 * from what the test gives it and writes down what was asked and run; the "export" writes the
 * file a real one would. No `alchemy` and no `wrangler` is started and no account is reached, so these show what
 * the command starts, with which words, and what it does to its file, never that the tools do what their help says.
 * The table list and the long rows are the ones a local database of this app gave.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { DumpStopped } from "../src/commands/Infra/DatabaseDump.task.ts"
import {
  ListedTable,
  databaseDump,
  dumpDryRun,
  dumpFolder,
  dumpTables,
  exportLimit,
  longestStatement,
  tablesQuery,
  tooLongToRestore
} from "../src/commands/Infra/DatabaseDump.task.ts"
import type { Answer, WorkstationShape } from "../src/commands/Infra/Workstation.service.ts"
import { Workstation, workstationAnswer } from "../src/commands/Infra/Workstation.service.ts"
import { json } from "./support/tree.ts"

const account = "0123456789abcdef0123456789abcdef"
const legacyAccount = "fedcba9876543210fedcba9876543210"
const productionAccount = "aabbccddeeff0011aabbccddeeff0011"
const databaseId = "01234567-89ab-4def-8012-3456789abcde"
const record = json({
  status: "created",
  attr: { databaseId, accountId: account }
})
const privateLink = "https://download.example.test/export?signature=synthetic-secret"

type MadeDump = { readonly name: string; readonly sql: string }

const made: {
  (sql: string): (name: string) => MadeDump
  (name: string, sql: string): MadeDump
} = dual(2, (name: string, sql: string): MadeDump => ({ name, sql }))
const listedAsWrangler = json([
  {
    results: [
      made("d1_migrations", 'CREATE TABLE "d1_migrations"(id INTEGER)'),
      made("importChunk", 'CREATE TABLE "importChunk" (id TEXT, rows TEXT)'),
      made("itemRow", 'CREATE TABLE "itemRow" (id TEXT)'),
      made("itemRowSearch", "CREATE VIRTUAL TABLE itemRowSearch USING fts5(name)"),
      made("itemRowSearch_config", "CREATE TABLE 'itemRowSearch_config'(k PRIMARY KEY, v)"),
      made("itemRowSearch_data", "CREATE TABLE 'itemRowSearch_data'(id INTEGER PRIMARY KEY, block BLOB)"),
      made("sqlite_sequence", "CREATE TABLE sqlite_sequence(name,seq)"),
      made("user", 'CREATE TABLE "user" ("id" text)')
    ],
    success: true
  }
])

/** Over D1's limit in UTF-8 bytes ("é" is two) while under it in characters: the warning counts what D1 counts. */
const longRow = `INSERT INTO "importChunk" ("id","rows") VALUES('c1','${Str.repeat(longestStatement / 2)("é")}');`
const dumpText = A.join(
  [
    "PRAGMA defer_foreign_keys=TRUE;",
    `INSERT INTO "user" ("id") VALUES('usr_dana');`,
    `INSERT INTO "itemRow" ("id") VALUES('itm_1');`,
    longRow,
    ""
  ],
  "\n"
)

interface World {
  readonly log: ReadonlyArray<string>
  readonly yes: boolean
  readonly state: Answer
  readonly tables: Answer
  readonly checkEmpty: Effect.Effect<Answer>
  readonly configReads: ReadonlyArray<{ readonly file: string; readonly body: string }>
  /** What the export does: its exit code, or never ending. */
  readonly ends: O.Option<number>
  readonly contents: O.Option<string>
  readonly output: O.Option<string>
  /** Run when the export has written its file, given the file; it may fail as a tool
   * that could not be started does. */
  readonly onExport: (file: string) => Effect.Effect<void, RepoError>
}

const world = (over: Partial<World> = {}) =>
  MutableRef.make<World>({
    log: [],
    yes: true,
    state: workstationAnswer({ stdout: record, stderr: "", code: 0 }),
    tables: workstationAnswer({ stdout: listedAsWrangler, stderr: "", code: 0 }),
    checkEmpty: Effect.succeed(
      workstationAnswer({ stdout: json([{ results: [{ has_rows: 0 }] }]), stderr: "", code: 0 })
    ),
    configReads: [],
    ends: O.some(0),
    contents: O.some(dumpText),
    output: O.none<string>(),
    onExport: () => Effect.void,
    ...over
  })

const said: {
  (entry: string): (w: MutableRef.MutableRef<World>) => MutableRef.MutableRef<World>
  (w: MutableRef.MutableRef<World>, entry: string): MutableRef.MutableRef<World>
} = dual(2, (w: MutableRef.MutableRef<World>, entry: string): MutableRef.MutableRef<World> =>
  MutableRef.update(w, (now) => ({ ...now, log: [...now.log, entry] }))
)

const line: {
  (args: ReadonlyArray<string>): (command: string) => string
  (command: string, args: ReadonlyArray<string>): string
} = dual(2, (command: string, args: ReadonlyArray<string>): string => A.join([command, ...args], " "))

/** A stand-in asked for what a dump never asks: the test's own invariant, so a defect with a tag. */
class NotAsked extends S.TaggedError<NotAsked, { readonly brand: unique symbol }>()("NotAsked", {
  message: S.String
}) {}

/** The workstation as a dump uses it; the export writes the fixture to the path after `--output`. */
const standIn: {
  (fs: FileSystem.FileSystem): (w: MutableRef.MutableRef<World>) => WorkstationShape
  (w: MutableRef.MutableRef<World>, fs: FileSystem.FileSystem): WorkstationShape
} = dual(2, (w: MutableRef.MutableRef<World>, fs: FileSystem.FileSystem): WorkstationShape => {
  const say: WorkstationShape["say"] = Effect.fnUntraced(function* (
    text: string
  ): Effect.fn.Return<MutableRef.MutableRef<World>, never> {
    return yield* Effect.sync(() => said(w, `say: ${text}`))
  })
  const readConfig = Effect.fnUntraced(function* (args: ReadonlyArray<string>): Effect.fn.Return<void> {
    const file = O.flatMap(
      A.findFirstIndex(args, (arg) => arg === "--config"),
      (index) => A.get(args, index + 1)
    )
    if (O.isNone(file)) return yield* Effect.die(NotAsked.make({ message: "Wrangler needs a pinned config" }))
    const body = yield* fs.readFileString(file.value).pipe(Effect.orDie)
    yield* Effect.sync(() =>
      MutableRef.update(w, (now) => ({ ...now, configReads: [...now.configReads, { file: file.value, body }] }))
    )
  })
  const ask: WorkstationShape["ask"] = dual(
    2,
    Effect.fnUntraced(function* (self: string, args: ReadonlyArray<string>): Effect.fn.Return<Answer> {
      yield* Effect.sync(() => {
        said(w, `ask: ${line(self, args)}`)
      })
      if (A.contains(args, "alchemy")) return w.current.state
      yield* readConfig(args)
      return A.contains(args, tablesQuery) ? w.current.tables : yield* w.current.checkEmpty
    })
  )
  const quiet: WorkstationShape["quiet"] = dual(
    2,
    Effect.fnUntraced(function* (
      self: string,
      args: ReadonlyArray<string>
    ): Effect.fn.Return<Pick<Answer, "stderr" | "code">, RepoError> {
      yield* Effect.sync(() => said(w, `quiet: ${line(self, args)}`))
      yield* readConfig(args)
      const file = A.last(args)
      assertSome(file, A.lastNonEmpty(["", ...args]))
      yield* Effect.sync(() => MutableRef.update(w, (now) => ({ ...now, output: file })))
      yield* O.match(w.current.contents, {
        onNone: () => Effect.void,
        onSome: (contents) => fs.writeFileString(file.value, contents).pipe(Effect.orDie)
      })
      yield* w.current.onExport(file.value)
      return yield* O.match(w.current.ends, {
        onNone: () => Effect.never,
        onSome: (code) => Effect.succeed({ code, stderr: privateLink })
      })
    })
  )
  const hand: WorkstationShape["hand"] = dual(
    (args) => P.isString(args[0]),
    (_self: string, _args: ReadonlyArray<string>) =>
      Effect.die(NotAsked.make({ message: "a dump never hands over the terminal" }))
  )
  const confirm: WorkstationShape["confirm"] = Effect.fnUntraced(function* (
    question: string
  ): Effect.fn.Return<boolean, never> {
    said(w, `confirm: ${question}`)
    return yield* Effect.succeed(w.current.yes)
  })
  const choose: WorkstationShape["choose"] = dual(2, (_self: string, _choices: ReadonlyArray<unknown>) =>
    Effect.die(NotAsked.make({ message: "a dump asks for no choice" }))
  )
  return { say, ask, quiet, hand, confirm, choose }
})

const options = {
  legacyStaging: false,
  stage: "staging",
  dryRun: false,
  previewProfile: "inventory-preview",
  stagingProfile: "inventory-staging",
  productionProfile: "inventory-production"
}

const fixtures = (input: {
  readonly root: string
  readonly path: Path.Path
  readonly shell?: R.ReadonlyRecord<string, string> | undefined
}) =>
  Layer.mergeAll(
    Layer.mock(Repo)({
      root: input.root,
      cwd: input.root,
      join: input.path.join,
      relative: dual(2, (self: string, from: string) => input.path.relative(from, self)),
      dirname: input.path.dirname,
      resolve: input.path.resolve,
      normalize: input.path.normalize,
      json: () => () => Effect.die(NotAsked.make({ message: "a dump reads dotenv as text" }))
    }),
    ConfigProvider.layer(
      ConfigProvider.fromEnv({
        preserveEmptyStrings: true,
        env: {
          STAGING_CLOUDFLARE_ACCOUNT_ID: account,
          STAGING_CLOUDFLARE_API_TOKEN: "synthetic-staging-token",
          PREVIEW_CLOUDFLARE_ACCOUNT_ID: legacyAccount,
          PREVIEW_CLOUDFLARE_API_TOKEN: "synthetic-preview-token",
          PRODUCTION_CLOUDFLARE_ACCOUNT_ID: productionAccount,
          ...input.shell
        }
      })
    )
  )

type RunOptions = Partial<typeof options> & {
  readonly shell?: R.ReadonlyRecord<string, string>
  readonly dotenv?: R.ReadonlyRecord<string, string>
  readonly beforeDump?: (home: string) => Effect.Effect<void, PlatformError>
  readonly afterDump?: (home: string) => Effect.Effect<void, PlatformError>
  readonly withFileSystem?: (fs: FileSystem.FileSystem) => FileSystem.FileSystem
}

/** What a dump left: what stopped it, its home folder, the dumps' folder, the files in it and whether it is there. */
interface Dumped {
  readonly stopped: O.Option<string>
  readonly home: string
  readonly folder: string
  readonly files: ReadonlyArray<string>
  readonly there: boolean
}

const run: {
  (
    over: RunOptions
  ): (self: MutableRef.MutableRef<World>) => Effect.Effect<Dumped, PlatformError, FileSystem.FileSystem | Path.Path>
  (
    self: MutableRef.MutableRef<World>,
    over: RunOptions
  ): Effect.Effect<Dumped, PlatformError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  Effect.fn("run")(function* (
    w: MutableRef.MutableRef<World>,
    over: RunOptions
  ): Effect.fn.Return<Dumped, PlatformError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const home = yield* fs.makeTempDirectoryScoped({ prefix: "dump-home-" })
    const { shell, dotenv = {}, beforeDump, afterDump, withFileSystem, ...request } = over
    yield* Effect.forEach(
      R.toEntries(dotenv),
      ([name, content]) => fs.writeFileString(path.join(home, name), content),
      { concurrency: 1, discard: true }
    )
    if (beforeDump !== undefined) yield* beforeDump(home)
    const context = yield* Layer.build(fixtures({ root: home, path, shell }))
    const dump = databaseDump({ ...options, ...request, home: O.some(home) }).pipe(
      Effect.provideService(Workstation, standIn(w, fs)),
      Effect.provideContext(context)
    )
    const execution =
      withFileSystem === undefined ? dump : dump.pipe(Effect.provideService(FileSystem.FileSystem, withFileSystem(fs)))
    const stopped = yield* execution.pipe(
      Effect.match({ onFailure: (error) => O.some(error.message), onSuccess: () => O.none<string>() })
    )
    if (afterDump !== undefined) yield* afterDump(home)
    const folder = path.join(home, "inventory-dumps")
    const there = yield* fs.exists(folder)
    const files = there ? yield* fs.readDirectory(folder) : []
    return { stopped, home, folder, files, there }
  }, Effect.scoped)
)

const stagingShell =
  'sh -c export CLOUDFLARE_API_TOKEN="${STAGING_CLOUDFLARE_API_TOKEN:?}" CLOUDFLARE_ACCOUNT_ID="${STAGING_CLOUDFLARE_ACCOUNT_ID:?}"; unset PREVIEW_CLOUDFLARE_API_TOKEN; exec "$@" staging-export'
const legacyShell =
  'sh -c export CLOUDFLARE_API_TOKEN="${PREVIEW_CLOUDFLARE_API_TOKEN:?}" CLOUDFLARE_ACCOUNT_ID="${PREVIEW_CLOUDFLARE_ACCOUNT_ID:?}"; unset STAGING_CLOUDFLARE_API_TOKEN; exec "$@" staging-export'

const started = (w: MutableRef.MutableRef<World>) =>
  A.filter(w.current.log, (entry) => Str.startsWith("ask: ")(entry) || Str.startsWith("quiet: ")(entry))

describe("the tables a dump names", () => {
  it("are the app's own: not the search index or its tables, the change log, SQLite's, Cloudflare's or the migrations' ledger", () => {
    expect(
      dumpTables([
        ListedTable.make({ name: "_cf_KV", sql: O.some("CREATE TABLE _cf_KV (key TEXT)") }),
        ListedTable.make({ name: "changeLogEntry", sql: O.some("CREATE TABLE `changeLogEntry` (`position` integer)") }),
        ListedTable.make({ name: "changeLogHead", sql: O.some("CREATE TABLE `changeLogHead` (`position` integer)") }),
        ListedTable.make({ name: "d1_migrations", sql: O.some("CREATE TABLE d1_migrations(id INTEGER)") }),
        ListedTable.make({
          name: "__alchemy_migrations",
          sql: O.some('CREATE TABLE "__alchemy_migrations" (id INTEGER PRIMARY KEY, hash text NOT NULL)')
        }),
        ListedTable.make({ name: "itemRow", sql: O.some('CREATE TABLE "itemRow" (id TEXT)') }),
        ListedTable.make({ name: "itemRowSearch", sql: O.some("CREATE VIRTUAL TABLE itemRowSearch USING fts5(name)") }),
        ListedTable.make({ name: "itemRowSearch_data", sql: O.some("CREATE TABLE 'itemRowSearch_data'(id INTEGER)") }),
        ListedTable.make({ name: "itemRowSearchLog", sql: O.some("CREATE TABLE itemRowSearchLog (id TEXT)") }),
        ListedTable.make({ name: "sqlite_sequence", sql: O.none() }),
        ListedTable.make({ name: "user", sql: O.some('CREATE TABLE "user" ("id" text)') })
      ])
    ).toEqual(["itemRow", "itemRowSearchLog", "user"])
  })

  it("a row longer than D1 loads back is counted by its table, and a row at the limit is not", () => {
    const [open, close] = [`INSERT INTO "itemRow" ("id") VALUES('`, "');"]
    const atLimit = `${open}${Str.repeat(longestStatement - Str.length(open) - Str.length(close))("x")}${close}`
    expect(Str.length(atLimit)).toBe(longestStatement)
    expect(
      tooLongToRestore(A.join([atLimit, longRow, longRow, `INSERT INTO "user" ("id") VALUES('u');`], "\n"))
    ).toEqual([{ table: "importChunk", rows: 2 }])
  })

  it("a row of multibyte text is measured in UTF-8 bytes, as D1 counts it, not in characters", () => {
    const [open, close] = [`INSERT INTO "itemRow" ("name") VALUES('`, "');"]
    const room = longestStatement - Str.length(open) - Str.length(close)
    // "é" is two bytes in UTF-8: the body fills the room exactly, with one "x" when the room is odd.
    const body = `${Str.repeat(Math.floor(room / 2))("é")}${Str.repeat(room % 2)("x")}`
    const atLimit = `${open}${body}${close}`
    const oneOver = `${open}${body}x${close}`
    expect(new TextEncoder().encode(atLimit).length).toBe(longestStatement)
    expect(new TextEncoder().encode(oneOver).length).toBe(longestStatement + 1)
    expect(Str.length(oneOver)).toBeLessThan(longestStatement)
    expect(tooLongToRestore(atLimit)).toEqual([])
    expect(tooLongToRestore(A.join([atLimit, oneOver], "\n"))).toEqual([{ table: "itemRow", rows: 1 }])
  })
})

layer(NodeServices.layer)("a dump of a stage's database", (it) => {
  it.effect(
    "a dry run says each step and starts nothing, asks nothing and makes no folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world()
      const result = yield* run(w, { dryRun: true })
      assertNone(result.stopped)
      expect(w.current.log).toEqual(
        A.map(dumpDryRun({ ...options, dryRun: true, home: O.some(result.home) }), (text) => `say: ${text}`)
      )
      expect(result.there).toBe(false)
      const text = A.join(w.current.log, "\n")
      assertTrue(
        Str.includes("bunx alchemy state read inventory/staging/Database --read-only --profile inventory-staging")(text)
      )
      assertTrue(Str.includes(`stops after ${Duration.toMinutes(exportLimit)} minutes`)(text))
      assertTrue(Str.includes("verify that a row-free export is from empty tables")(text))
    })
  )

  it.effect(
    "ambient Cloudflare credentials cannot override the staging profile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world()
      const result = yield* run(w, { shell: { CLOUDFLARE_API_TOKEN: "synthetic-token" } })
      assertSome(
        result.stopped,
        "Unset CLOUDFLARE_API_TOKEN in the shell and root environment files for the staging export. Nothing was exported."
      )
      expect(started(w)).toEqual([])
      expect(result.there).toBe(false)
    })
  )

  it.effect(
    "active root dotenv files are checked, including empty and export-prefixed generic assignments",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world()
      const result = yield* run(w, {
        shell: { NODE_ENV: "development" },
        dotenv: {
          ".env": "CLOUDFLARE_ACCOUNT_ID=\n",
          ".env.development": "export CLOUDFLARE_API_TOKEN = fake-token\n",
          ".env.local": "CLOUDFLARE_API_KEY=''\n",
          ".env.production": "CLOUDFLARE_EMAIL=not-loaded@example.test\n"
        }
      })
      assertSome(
        result.stopped,
        "Unset CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, CLOUDFLARE_API_KEY in the shell and root environment files for the staging export. Nothing was exported."
      )
      expect(w.current.log).toEqual([])
      expect(result.there).toBe(false)
    })
  )

  it.effect(
    "an empty generic shell assignment is refused and a missing dedicated token starts nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const empty = world()
      const emptyResult = yield* run(empty, { shell: { CLOUDFLARE_ACCOUNT_ID: "" } })
      assertSome(
        emptyResult.stopped,
        "Unset CLOUDFLARE_ACCOUNT_ID in the shell and root environment files for the staging export. Nothing was exported."
      )
      const missing = world()
      const missingResult = yield* run(missing, { shell: { STAGING_CLOUDFLARE_API_TOKEN: "" } })
      assertSome(
        missingResult.stopped,
        "Supply STAGING_CLOUDFLARE_API_TOKEN through the selected credential provider. Nothing was exported."
      )
      expect([...empty.current.log, ...missing.current.log]).toEqual([])
    })
  )

  it.effect(
    "refuses the deprecated Wrangler global credentials that would win over the selected staging token",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world()
      const result = yield* run(w, {
        shell: { CF_API_KEY: "synthetic-key" },
        dotenv: { ".env": "CF_EMAIL=unselected@example.test\n" }
      })
      assertSome(
        result.stopped,
        "Unset CF_API_KEY, CF_EMAIL in the shell and root environment files for the staging export. Nothing was exported."
      )
      expect(w.current.log).toEqual([])
    })
  )

  it.effect.each([
    { name: "PREVIEW_CLOUDFLARE_ACCOUNT_ID", value: "" },
    { name: "STAGING_CLOUDFLARE_ACCOUNT_ID", value: ` ${account}` },
    { name: "PRODUCTION_CLOUDFLARE_ACCOUNT_ID", value: Str.toUpperCase(productionAccount) }
  ])(
    "requires an exactly formatted $name for both staging sources",
    Effect.fnUntraced(function* ({
      name,
      value
    }: {
      readonly name: string
      readonly value: string
    }): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      for (const legacyStaging of [false, true]) {
        const w = world()
        const result = yield* run(w, { legacyStaging, shell: R.singleton(name, value) })
        assertSome(
          result.stopped,
          `Supply ${name} as a Cloudflare account ID through the selected credential provider. Nothing was exported.`
        )
        expect(w.current.log).toEqual([])
        expect(result.there).toBe(false)
      }
    })
  )

  it.effect.each([
    { name: "STAGING_CLOUDFLARE_ACCOUNT_ID", value: legacyAccount },
    { name: "PRODUCTION_CLOUDFLARE_ACCOUNT_ID", value: account },
    { name: "PRODUCTION_CLOUDFLARE_ACCOUNT_ID", value: legacyAccount }
  ])(
    "refuses a collision on $name for both staging sources",
    Effect.fnUntraced(function* ({
      name,
      value
    }: {
      readonly name: string
      readonly value: string
    }): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      for (const legacyStaging of [false, true]) {
        const w = world()
        const result = yield* run(w, { legacyStaging, shell: R.singleton(name, value) })
        assertSome(
          result.stopped,
          "Set PREVIEW_CLOUDFLARE_ACCOUNT_ID, STAGING_CLOUDFLARE_ACCOUNT_ID and PRODUCTION_CLOUDFLARE_ACCOUNT_ID to three different Cloudflare accounts. Nothing was exported."
        )
        expect(w.current.log).toEqual([])
        expect(result.there).toBe(false)
      }
    })
  )

  it.effect(
    "changing the preview profile cannot select the legacy source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world()
      const result = yield* run(w, {
        previewProfile: "inventory-staging",
        shell: { PREVIEW_CLOUDFLARE_API_TOKEN: "" }
      })
      assertNone(result.stopped)
      expect(A.head(started(w))).toEqual(
        O.some(
          `ask: ${stagingShell} env CI=true bunx alchemy state read inventory/staging/Database --read-only --profile inventory-staging`
        )
      )
    })
  )

  it.effect.each([
    { legacyStaging: false, recordedAccount: legacyAccount },
    { legacyStaging: false, recordedAccount: productionAccount },
    { legacyStaging: true, recordedAccount: account },
    { legacyStaging: true, recordedAccount: productionAccount }
  ])(
    "a state record from $recordedAccount stops before Wrangler with legacyStaging=$legacyStaging",
    Effect.fnUntraced(function* ({
      legacyStaging,
      recordedAccount
    }: {
      readonly legacyStaging: boolean
      readonly recordedAccount: string
    }): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world({
        state: workstationAnswer({
          stdout: json({ attr: { databaseId, accountId: recordedAccount } }),
          stderr: "",
          code: 0
        })
      })
      const result = yield* run(w, { legacyStaging })
      assertSome(
        result.stopped,
        "The staging state record belongs to a different Cloudflare account. Nothing was exported."
      )
      expect(A.length(started(w))).toBe(1)
      expect(result.there).toBe(false)
    })
  )

  it.effect(
    "an explicitly selected legacy profile can read staging's source database",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const legacyDatabase = "f0123456-89ab-4def-8012-3456789abcde"
      const w = world({
        state: workstationAnswer({
          stdout: json({ status: "created", attr: { databaseId: legacyDatabase, accountId: legacyAccount } }),
          stderr: "",
          code: 0
        })
      })
      const result = yield* run(w, {
        legacyStaging: true,
        shell: { STAGING_CLOUDFLARE_API_TOKEN: "" },
        dotenv: { "wrangler.toml": `account_id = "${account}"\n` }
      })
      assertNone(result.stopped)
      expect(A.head(started(w))).toEqual(
        O.some(
          `ask: ${legacyShell} env CI=true bunx alchemy state read inventory/staging/Database --read-only --profile inventory-preview`
        )
      )
      expect(A.head(w.current.log)).toEqual(O.some(expect.stringContaining("legacy staging in the preview account")))
      expect(A.head(result.files)).toEqual(O.some("staging-legacy-1970-01-01T000000Z.sql"))
      const reads = A.map(w.current.configReads, ({ body }) => body)
      const pinned = `account_id = "${legacyAccount}"\n[[d1_databases]]\nbinding = "DUMP_DATABASE"\ndatabase_id = "${legacyDatabase}"\n`
      expect(reads).toEqual([pinned, pinned])
      expect(A.dedupe(A.map(w.current.configReads, ({ file }) => file))).toHaveLength(1)
    })
  )

  it.effect(
    "production's database is read with production's profile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world()
      yield* run(w, { stage: "prod" })
      expect(A.head(started(w))).toEqual(
        O.some("ask: bunx alchemy state read inventory/prod/Database --read-only --profile inventory-production")
      )
    })
  )

  it.effect(
    "asks first, then names the app's tables to wrangler and leaves a file only its owner reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError | DumpStopped,
      FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const w = world()
      const result = yield* Effect.gen(function* () {
        const home = yield* fs.makeTempDirectoryScoped({ prefix: "dump-home-" })
        const context = yield* Layer.build(fixtures({ root: home, path }))
        yield* databaseDump({ ...options, home: O.some(home) }).pipe(
          Effect.provideService(Workstation, standIn(w, fs)),
          Effect.provideContext(context)
        )
        const folder = path.join(home, "inventory-dumps")
        const file = path.join(folder, "staging-isolated-1970-01-01T000000Z.sql")
        return {
          files: yield* fs.readDirectory(folder),
          folderMode: (yield* fs.stat(folder)).mode & 0o777,
          fileMode: (yield* fs.stat(file)).mode & 0o777,
          text: yield* fs.readFileString(file)
        }
      }).pipe(Effect.scoped)

      expect(A.head(w.current.log)).toEqual(
        O.some(
          "confirm: Take a dump of isolated staging? The database may be unavailable during export. The file will hold every person's email and password hash and every item, on this machine, readable by you alone."
        )
      )
      const config = yield* Effect.fromOption(A.head(w.current.configReads)).pipe(Effect.orDie)
      const configStillExists = yield* fs.exists(config.file)
      expect(configStillExists).toBe(false)
      const output = yield* Effect.fromOption(w.current.output).pipe(Effect.orDie)
      const flags = `CLOUDFLARE_API_BASE_URL=https://api.cloudflare.com/client/v4 CLOUDFLARE_API_HEADERS={} WRANGLER_API_ENVIRONMENT=production WRANGLER_WRITE_LOGS=false WRANGLER_OUTPUT_FILE_PATH= WRANGLER_OUTPUT_FILE_DIRECTORY= CI=true WRANGLER_SEND_METRICS=false WRANGLER_SEND_ERROR_REPORTS=false bunx wrangler --cwd ${path.dirname(config.file)} --config ${config.file} d1`
      expect(started(w)).toEqual([
        `ask: ${stagingShell} env CI=true bunx alchemy state read inventory/staging/Database --read-only --profile inventory-staging`,
        `ask: ${stagingShell} env WRANGLER_LOG=log ${flags} execute DUMP_DATABASE --remote --json --command ${tablesQuery}`,
        `quiet: ${stagingShell} env WRANGLER_LOG=none ${flags} export DUMP_DATABASE --remote --skip-confirmation --no-schema --table importChunk --table itemRow --table user --output ${output}`
      ])
      expect(path.basename(output)).toBe("rows.sql.part")
      expect(path.basename(path.dirname(output))).toMatch(/^\.incomplete-/)
      expect(result.files).toEqual(["staging-isolated-1970-01-01T000000Z.sql"])
      expect(result.folderMode).toBe(0o700)
      expect(result.fileMode).toBe(0o600)
      expect(result.text).toBe(dumpText)
      expect(A.filter(w.current.log, Str.startsWith("say: "))).toEqual([
        `say: A dump of isolated staging is in ~/inventory-dumps/staging-isolated-1970-01-01T000000Z.sql: 3 rows of 3 tables, readable by you alone. Nothing was uploaded.`,
        `say: 1 rows of importChunk are longer than D1 loads back (${longestStatement} bytes a statement): use a transfer that preserves these rows before cutover.`,
        "say: It holds no schema, no search index and no migrations' ledger: a new stage has those from its own deploy.",
        "say: It holds every person's email and password hash. Keep it private and retain it until transfer and recovery have been verified."
      ])
    })
  )

  it.effect(
    "a no, which is also what no terminal answers, starts no tool and makes no folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world({ yes: false })
      const result = yield* run(w, {})
      assertSome(result.stopped, "No dump was taken: the question was answered no, or there was no terminal to ask at.")
      expect(started(w)).toEqual([])
      expect(result.there).toBe(false)
    })
  )

  it.effect(
    "a name that is no stage's stops before the question",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world()
      const result = yield* run(w, { stage: "staging; rm -rf ~" })
      result.stopped.pipe(O.exists(Str.includes("is no stage's name")), assertTrue)
      expect(w.current.log).toEqual([])
    })
  )

  it.effect(
    "a missing state store or a record without a valid database ID stops before Wrangler",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const failed = world({
        state: workstationAnswer({ stdout: "", stderr: `State store not found. ${privateLink}`, code: 1 })
      })
      const first = yield* run(failed, {})
      assertSome(
        first.stopped,
        "Could not read the selected Alchemy state store. Check the profile, credentials and state-store version. Nothing was exported."
      )
      const odd = world({
        state: workstationAnswer({
          stdout: json({ attr: { databaseId: "not-a-uuid", accountId: account } }),
          stderr: "",
          code: 0
        })
      })
      const second = yield* run(odd, {})
      second.stopped.pipe(O.exists(Str.includes("has no database ID and account this command can read")), assertTrue)
      const stateCalls = started(failed)
      expect(A.length(stateCalls)).toBe(1)
      A.head(stateCalls).pipe(O.exists(Str.includes("env CI=true bunx alchemy state read")), assertTrue)
      expect(A.some(stateCalls, Str.includes("--yes"))).toBe(false)
      expect(A.length(started(odd))).toBe(1)
      expect(second.there).toBe(false)
    })
  )

  it.effect(
    "a table list that cannot be read, or holds a name wrangler cannot be given, writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const refused = world({ tables: workstationAnswer({ stdout: "", stderr: "Not logged in.\n", code: 1 }) })
      const first = yield* run(refused, {})
      first.stopped.pipe(O.exists(Str.includes("Wrangler in the selected staging account")), assertTrue)
      const odd = world({
        tables: workstationAnswer({
          stdout: json([{ results: [{ name: "itemRow --remote", sql: "CREATE TABLE x" }] }]),
          stderr: "",
          code: 0
        })
      })
      const second = yield* run(odd, {})
      assertSome(second.stopped, "The database lists no table this command can name to wrangler. Nothing was written.")
      expect(first.there).toBe(false)
      expect(second.there).toBe(false)
    })
  )

  it.effect(
    "a successful Wrangler call with an unreadable table list starts no export",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world({
        tables: workstationAnswer({ stdout: json([{ results: "invalid" }]), stderr: "", code: 0 })
      })
      const result = yield* run(w, {})
      assertSome(result.stopped, "wrangler's list of the tables could not be read. Nothing was written.")
      expect(A.some(started(w), Str.includes(" d1 export "))).toBe(false)
      expect(result.there).toBe(false)
    })
  )

  it.effect(
    "an export that fails leaves no file behind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world({ ends: O.some(1) })
      const result = yield* run(w, {})
      assertSome(result.stopped, "wrangler ended with 1 and the unfinished file was removed. No dump was taken.")
      expect(result.files).toEqual([])
      expect(A.some(w.current.log, Str.includes(privateLink))).toBe(false)
    })
  )

  it.effect(
    "an export that never ends is stopped after its minutes and leaves no file behind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const exporting = yield* Deferred.make<void>()
      const w = world({ ends: O.none(), onExport: () => Deferred.succeed(exporting, undefined) })
      const fiber = yield* w.pipe(run({}), Effect.forkChild)
      yield* Deferred.await(exporting)
      yield* Effect.yieldNow
      yield* TestClock.adjust(exportLimit)
      const result = yield* Fiber.join(fiber)
      assertSome(
        result.stopped,
        `The export was stopped after ${Duration.toMinutes(exportLimit)} minutes and its file removed. No dump was taken.`
      )
      expect(result.files).toEqual([])
    })
  )

  it.effect(
    "an export that cannot be started removes its file, and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const w = world({
        onExport: () => Effect.fail(RepoError.make({ path: "env", message: "env could not be started: ENOENT" }))
      })
      const result = yield* run(w, {})
      assertSome(result.stopped, "Wrangler could not be run and the unfinished file was removed. No dump was taken.")
      expect(result.files).toEqual([])
    })
  )

  it.effect(
    "a child that writes no SQL cannot declare a successful export",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      for (const contents of [O.none<string>(), O.some("")]) {
        const skipped = world({ contents })
        const refused = yield* run(skipped, { stage: "pr-42" })
        assertSome(
          refused.stopped,
          "Wrangler returned without writing an export. The unfinished file was removed. No dump was taken."
        )
        expect(refused.files).toEqual([])
      }
    })
  )

  it.effect(
    "accepts a D1 preamble alone only when the pinned database answers that its tables are empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const contents = O.some("PRAGMA defer_foreign_keys=TRUE;")
      const empty = world({ contents })
      const exported = yield* run(empty, { stage: "pr-42" })
      assertNone(exported.stopped)
      expect(exported.files).toEqual([expect.stringMatching(/^pr-42-.*Z\.sql$/)])
      expect(A.some(empty.current.log, Str.includes("0 rows of 3 tables"))).toBe(true)
      expect(A.some(empty.current.log, Str.includes('exists(select 1 from "itemRow")'))).toBe(true)
      expect(A.some(empty.current.log, Str.includes(privateLink))).toBe(false)

      const checkEmpty = Effect.succeed(
        workstationAnswer({ stdout: json([{ results: [{ has_rows: 1 }] }]), stderr: "", code: 0 })
      )
      const refused = yield* run(world({ contents, checkEmpty }), { stage: "pr-42" })
      assertSome(
        refused.stopped,
        "The export contained no rows, and the database could not be confirmed empty. The unfinished file was removed."
      )
      expect(refused.files).toEqual([])
    })
  )

  it.effect(
    "refuses non-SQL, torn statements, and INSERTs into tables outside the export",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      for (const contents of [
        "<html>bad download</html>",
        `PRAGMA defer_foreign_keys=TRUE;\nINSERT INTO "itemRow" ("id") VALUES('torn`,
        `PRAGMA defer_foreign_keys=TRUE;\nINSERT INTO "unlisted" ("id") VALUES('another table');`,
        `PRAGMA defer_foreign_keys=TRUE;\nINSERT INTO "itemRow" VALUES('row') extra text ('tail');`,
        `PRAGMA defer_foreign_keys=TRUE;\nINSERT INTO "itemRow" VALUES();`
      ]) {
        const refused = yield* run(world({ contents: O.some(contents) }), { stage: "pr-42" })
        assertSome(
          refused.stopped,
          "The SQL does not match D1 data export format for the selected tables. The unfinished file was removed."
        )
        expect(refused.files).toEqual([])
      }
    })
  )

  it.effect(
    "counts multiline D1 statements with escaped quotes, nested values and blobs as one row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const contents = O.some(
        `PRAGMA defer_foreign_keys=TRUE;\r\nINSERT INTO "itemRow" ("i"")d","data") VALUES (replace('a''b;\r\nsecond','\\r',char(13)),X'00af');\r\nINSERT INTO "itemRow" VALUES ('quoted ) tail') \r\n;`
      )
      const w = world({ contents })
      const exported = yield* run(w, {})
      assertNone(exported.stopped)
      expect(A.some(w.current.log, Str.includes("2 rows of 3 tables"))).toBe(true)
    })
  )

  it.effect(
    "preserves a quoted escape and multibyte text across the file stream chunks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const prefix = `PRAGMA defer_foreign_keys=TRUE;
INSERT INTO "itemRow" ("id") VALUES ('`
      const chunkSize = 64 * 1024
      const toFirstBoundary = Str.repeat(chunkSize - Str.length(prefix) - 1)("x")
      const toSecondBoundary = Str.repeat(chunkSize - 2)("y")
      const contents = O.some(`${prefix}${toFirstBoundary}''${toSecondBoundary}é;tail');`)
      const w = world({ contents })
      const result = yield* run(w, {})
      assertNone(result.stopped)
      expect(A.some(w.current.log, Str.includes("1 rows of 3 tables"))).toBe(true)
      expect(A.some(w.current.log, Str.includes("1 rows of itemRow are longer"))).toBe(true)
    })
  )

  it.effect(
    "removes an export with invalid UTF-8 instead of reading it with replacement characters",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const fs = yield* FileSystem.FileSystem
      const w = world({ onExport: (file) => fs.writeFile(file, Uint8Array.of(0xff)).pipe(Effect.orDie) })
      const refused = yield* run(w, {})
      assertSome(refused.stopped, "The export could not be read as UTF-8. The unfinished file was removed.")
      expect(refused.files).toEqual([])
      expect(A.filter(w.current.log, Str.startsWith("say: "))).toEqual([])
    })
  )

  it.effect(
    "a destination created during the download is preserved when publishing the validated file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      yield* TestClock.setTime(0)
      const filename = "staging-isolated-1970-01-01T000000Z.sql"
      const w = world({
        onExport: (file) =>
          fs
            .writeFileString(path.join(path.dirname(path.dirname(file)), filename), "independent dump", {
              flag: "wx",
              mode: 0o600
            })
            .pipe(Effect.orDie)
      })
      const afterDump = Effect.fnUntraced(function* (home: string): Effect.fn.Return<void, PlatformError> {
        const contents = yield* fs.readFileString(path.join(home, dumpFolder, filename))
        expect(contents).toBe("independent dump")
      })
      const result = yield* run(w, { afterDump })
      result.stopped.pipe(O.exists(Str.includes("could not be published")), assertTrue)
      expect(result.files).toEqual([filename])
      expect(A.some(w.current.log, Str.startsWith("say: A dump"))).toBe(false)
    })
  )

  it.effect(
    "refuses a symbolic link in place of the dump directory without chmod or writes to its target",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const beforeDump = Effect.fnUntraced(function* (home: string): Effect.fn.Return<void, PlatformError> {
        const destination = path.join(home, "other-directory")
        yield* fs.makeDirectory(destination, { mode: 0o755 })
        yield* fs.chmod(destination, 0o755)
        yield* fs.writeFileString(path.join(destination, "keep"), "unchanged")
        yield* fs.symlink(destination, path.join(home, dumpFolder))
      })
      const afterDump = Effect.fnUntraced(function* (home: string): Effect.fn.Return<void, PlatformError> {
        const destination = path.join(home, "other-directory")
        const metadata = yield* fs.stat(destination)
        const contents = yield* fs.readFileString(path.join(destination, "keep"))
        expect(metadata.mode & 0o777).toBe(0o755)
        expect(contents).toBe("unchanged")
      })
      const w = world()
      const result = yield* run(w, { beforeDump, afterDump })
      assertSome(
        result.stopped,
        "~/inventory-dumps must be a directory, without a symbolic link. Nothing was exported."
      )
      expect(result.files).toEqual(["keep"])
      expect(A.some(w.current.log, Str.startsWith("quiet: "))).toBe(false)
    })
  )

  it.effect(
    "keeps an interrupted export at a visibly unfinished path until cleanup can run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const probing = yield* Deferred.make<void>()
      const w = world({
        contents: O.some("PRAGMA defer_foreign_keys=TRUE;"),
        checkEmpty: Deferred.succeed(probing, undefined).pipe(Effect.andThen(Effect.never))
      })
      const files = yield* Effect.gen(function* () {
        const home = yield* fs.makeTempDirectoryScoped({ prefix: "dump-home-" })
        const context = yield* Layer.build(fixtures({ root: home, path }))
        const fiber = yield* Effect.forkChild(
          databaseDump({ ...options, home: O.some(home) }).pipe(
            Effect.provideService(Workstation, standIn(w, fs)),
            Effect.provideContext(context)
          )
        )
        yield* Deferred.await(probing)
        const folder = path.join(home, dumpFolder)
        const beforeInterrupt = yield* fs.readDirectory(folder)
        expect(beforeInterrupt).toEqual([expect.stringMatching(/^\.incomplete-/)])
        const partial = yield* Effect.fromOption(w.current.output).pipe(Effect.orDie)
        const file = yield* fs.stat(partial)
        const directory = yield* fs.stat(path.dirname(partial))
        expect(path.basename(partial)).toBe("rows.sql.part")
        expect(file.mode & 0o777).toBe(0o600)
        expect(directory.mode & 0o777).toBe(0o700)
        yield* Fiber.interrupt(fiber)
        return yield* fs.readDirectory(folder)
      }).pipe(Effect.scoped)
      expect(files).toEqual([])
    })
  )

  it.effect(
    "names the private temporary directory when cleanup fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const path = yield* Path.Path
      const w = world({ ends: O.some(1) })
      const withFileSystem = (fs: FileSystem.FileSystem): FileSystem.FileSystem => ({
        ...fs,
        // Making the existing temporary directory returns a real filesystem error without removing it.
        remove: (target, options) =>
          Str.startsWith(".incomplete-")(path.basename(target)) ? fs.makeDirectory(target) : fs.remove(target, options)
      })
      const result = yield* run(w, { withFileSystem })
      expect(result.files).toEqual([expect.stringMatching(/^\.incomplete-/)])
      const folder = path.join("~", dumpFolder, A.join(result.files, ""))
      result.stopped.pipe(
        O.exists(Str.startsWith("wrangler ended with 1, and the unfinished file could not be removed (")),
        assertTrue
      )
      result.stopped.pipe(
        O.exists(Str.endsWith(`delete the private temporary directory ${folder}. No dump was taken.`)),
        assertTrue
      )
    })
  )

  it.effect(
    "a dump that cannot be made readable by its owner alone is removed, and no dump is announced",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const fs = yield* FileSystem.FileSystem
      // The export ends well but its file is gone, so the last chmod fails.
      const w = world({ onExport: (file) => fs.remove(file).pipe(Effect.orDie) })
      const result = yield* run(w, {})
      result.stopped.pipe(O.exists(Str.startsWith("The dump could not be made readable by you alone (")), assertTrue)
      result.stopped.pipe(O.exists(Str.endsWith("), so its file was removed. No dump was taken.")), assertTrue)
      expect(A.filter(w.current.log, Str.startsWith("say: "))).toEqual([])
      expect(result.files).toEqual([])
    })
  )

  it.effect(
    "an export interrupted from outside leaves no file behind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const exporting = yield* Deferred.make<void>()
      const w = world({ ends: O.none(), onExport: () => Deferred.succeed(exporting, undefined) })
      const files = yield* Effect.gen(function* () {
        const home = yield* fs.makeTempDirectoryScoped({ prefix: "dump-home-" })
        const context = yield* Layer.build(fixtures({ root: home, path }))
        const fiber = yield* Effect.forkChild(
          databaseDump({ ...options, home: O.some(home) }).pipe(
            Effect.provideService(Workstation, standIn(w, fs)),
            Effect.provideContext(context)
          )
        )
        yield* Deferred.await(exporting)
        yield* Fiber.interrupt(fiber)
        return yield* fs.readDirectory(path.join(home, "inventory-dumps"))
      }).pipe(Effect.scoped)
      expect(files).toEqual([])
    })
  )
})
