/**
 * `infra export --stage <name>`: a dump of one stage's database into a file readable only by the workstation
 * account taking it. Production export requires the repository owner's approval. With `--dry-run` the command prints its
 * steps without starting tools or writing files.
 *
 * **Details**
 *
 * The dump contains email addresses and password hashes. Before writing the first row, the command creates a file in the
 * owner’s home directory that only the owner can read. It removes an incomplete dump.
 *
 * The dump contains data only. D1 requires an explicit table list for a database with a full-text index.
 * The export excludes the index’s internal tables, SQLite’s own tables and the migration ledger. A restore
 * uses migrations to recreate the schema and those structures.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"
import { FileType } from "@beep/schema/FileType"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import * as Utf8 from "@beep/text/Utf8"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import {
  envFilesFor,
  namesIn,
  outranking,
  previewAccountIdName,
  previewTokenName,
  stagingAccountIdName,
  stagingTokenName
} from "./InfraSetup.rules.ts"
import { BunEnv, CloudflareId, StageName } from "./InfraSetup.schema.ts"
import { Workstation } from "./Workstation.service.ts"

/**
 * A dump of a stage's database that stopped
 *
 * **Details**
 *
 * A dump that stopped: why, and what the owner does next.
 *
 * @see {@link DumpStopped.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class DumpStopped extends S.TaggedError<DumpStopped, { readonly brand: unique symbol }>($I.id("DumpStopped"))(
  "DumpStopped",
  { message: S.String.pipe(S.annotateKey({ description: "Why the dump stopped and what the owner does next" })) },
  { description: "A dump of a stage's database that stopped" }
) {}

export declare namespace DumpStopped {
  /**
   * `DumpStopped` as it is written.
   *
   * @see {@link DumpStopped} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DumpStopped"
    readonly message: string
  }
}

const stop = (message: string) => Effect.fail(DumpStopped.make({ message }))

/**
 * The folder under his home that dumps are kept in, and nowhere else.
 *
 * @category constants
 */
export const dumpFolder = "inventory-dumps"

/**
 * How long the export may run before this command stops it: Cloudflare's own polling has no bound.
 *
 * @category constants
 */
export const exportLimit = Duration.minutes(15)

/** D1 emits the preamble in a data-only export even for a database with no rows. */
const dumpPreamble = "PRAGMA defer_foreign_keys=TRUE;"

/**
 * D1 loads no statement longer than this many bytes back (its limit on one SQL statement), so a longer row is not
 * restored. The bytes are UTF-8's: a row of accented or other non-ASCII text reaches the limit in fewer characters.
 *
 * @category constants
 */
export const longestStatement = 100_000

const statementLimit = ByteSize.bytes(longestStatement)

/** A name SQLite and wrangler take without quoting: a database's or a table's. */
const PlainName = S.String.check(S.isPattern(/^[A-Za-z_][-_A-Za-z0-9]*$/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * A stage's database as the state store records it
 *
 * **Details**
 *
 * What the state store's record of the database says, as far as a dump needs it. The record holds no secret.
 *
 * `DatabaseRecord` as it is written: the record's JSON text.
 *
 * @see {@link DatabaseRecord.Encoded} for the database record supplied as a string
 * @category models
 */
export const DatabaseRecord = S.fromJsonString(
  S.Struct({
    attr: S.Struct({
      databaseId: S.String.check(S.isUUID()).pipe(S.annotateKey({ description: "The database's ID in the account" })),
      accountId: CloudflareId.pipe(S.annotateKey({ description: "The Cloudflare account the database is in" }))
    })
  })
).pipe(
  $I.annotate("DatabaseRecord", { description: "A stage's database as the state store records it" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type DatabaseRecord = typeof DatabaseRecord.Type

export declare namespace DatabaseRecord {
  /**
   * The encoded form accepted by the `DatabaseRecord` schema.
   *
   * @see {@link DatabaseRecord} for the schema that checks the database record supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * One table as SQLite lists it.
 *
 * @see {@link ListedTable.Encoded} for the `name` and `sql` fields
 * @category models
 */
export class ListedTable extends S.Opaque<ListedTable, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    sql: S.OptionFromNullOr(S.String)
  }).pipe($I.annotate("ListedTable", { description: "One table as SQLite lists it." }))
) {}

export declare namespace ListedTable {
  /**
   * `ListedTable` as it is written.
   *
   * @see {@link ListedTable} for the schema that checks the `name` and `sql` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly sql: string | null
  }
}

/** What wrangler prints for the one statement: its rows. */
class ListedTables extends S.Opaque<ListedTables, { readonly brand: unique symbol }>()(
  S.Struct({ results: S.Array(ListedTable) }).pipe(
    $I.annotate("ListedTables", { description: "What wrangler prints for the one statement: its rows." })
  )
) {}

/**
 * The tables of a database as wrangler prints them
 *
 * **Details**
 *
 * What `wrangler d1 execute --json` prints for the one statement that lists the tables.
 *
 * `TableListing` as it is written: wrangler's JSON text.
 *
 * @see {@link TableListing.Encoded} for the table listing supplied as a string
 * @category models
 */
export const TableListing = ListedTables.pipe(
  S.NonEmptyArray,
  S.fromJsonString,
  $I.annotate("TableListing", { description: "The tables of a database as wrangler prints them" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type TableListing = typeof TableListing.Type

export declare namespace TableListing {
  /**
   * The encoded form accepted by the `TableListing` schema.
   *
   * @see {@link TableListing} for the schema that checks the table listing supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The statement that lists a database's tables with the statement each was made by.
 *
 * @category constants
 */
export const tablesQuery = "select name, sql from sqlite_master where type = 'table' order by name"

/**
 * What a listed table is: the app's rows; a full-text index or a table SQLite keeps for one; SQLite's or Cloudflare's
 * own; the migrations' ledger; or the log `itemRow`'s triggers write. Only the app's are dumped.
 */
const TableKind = LiteralKit(["App", "SearchIndex", "System", "Ledger", "ChangeLog"])
type TableKind = typeof TableKind.Type

/**
 * The migrations' ledgers: wrangler's, which a plain-Vite local database keeps, and Alchemy's, which every deployed
 * stage and `bun run dev` keep.
 */
const ledgers: ReadonlyArray<string> = ["d1_migrations", "__alchemy_migrations"]

/**
 * The outbox of the comparison feed. Loading the items writes it again, so rows of the source's would collide with those
 * at the same positions. A restored database is a new log, from which the copy of each organization that has an item is
 * built anew. An organization with no items gets no head from the load: `relayAll` drops the copy it had, and it has
 * none until an item is stored or `backfill` is called for it.
 */
const changeLog: ReadonlyArray<string> = ["changeLogEntry", "changeLogHead"]

const madeVirtual = (table: ListedTable) => O.exists(table.sql, (sql) => Str.startsWith("CREATE VIRTUAL TABLE")(sql))

/**
 * The tables a dump names: every table that holds the app's rows. Left out are a full-text index and the tables
 * SQLite keeps for it (`itemRowSearch`, `itemRowSearch_data`, …), which D1 refuses to export and `itemRow`'s
 * triggers rebuild; the change log (`changeLogEntry`, `changeLogHead`), which the same table's triggers write as the
 * items load; SQLite's and Cloudflare's own (`sqlite_…`, `_cf_…`); and the migrations' ledger (wrangler's
 * `d1_migrations` or Alchemy's `__alchemy_migrations`), which a new database already has.
 *
 * **Example** (Keeping application tables while excluding search indexes and migrations)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ListedTable, dumpTables } from "./DatabaseDump.task.ts"
 *
 * dumpTables([
 *   ListedTable.make({ name: "itemRow", sql: O.some("CREATE TABLE itemRow (item TEXT)") }),
 *   ListedTable.make({ name: "itemRowSearch", sql: O.some("CREATE VIRTUAL TABLE itemRowSearch USING fts5(title)") }),
 *   ListedTable.make({ name: "itemRowSearch_data", sql: O.some("CREATE TABLE itemRowSearch_data (id INTEGER)") }),
 *   ListedTable.make({ name: "d1_migrations", sql: O.none() }),
 *   ListedTable.make({ name: "__alchemy_migrations", sql: O.none() })
 * ])
 * // => ["itemRow"]
 * ```
 *
 * @category getters
 */
export const dumpTables = (listed: ReadonlyArray<ListedTable>): ReadonlyArray<string> => {
  const virtual = A.map(A.filter(listed, madeVirtual), (table) => table.name)
  const keptForIndex = (name: string) =>
    A.contains(virtual, name) || A.some(virtual, (index) => Str.startsWith(`${index}_`)(name))
  const systemOwned = (name: string) => Str.startsWith("sqlite_")(name) || Str.startsWith("_cf_")(name)
  const kindOf = (name: string): TableKind =>
    Match.value(name).pipe(
      Match.when(keptForIndex, () => TableKind.Enum.SearchIndex),
      Match.when(systemOwned, () => TableKind.Enum.System),
      Match.when(
        (listedName) => A.contains(ledgers, listedName),
        () => TableKind.Enum.Ledger
      ),
      Match.when(
        (listedName) => A.contains(changeLog, listedName),
        () => TableKind.Enum.ChangeLog
      ),
      Match.orElse(() => TableKind.Enum.App)
    )
  return A.filter(
    A.map(listed, (table) => table.name),
    (name) => TableKind.is.App(kindOf(name))
  )
}

const quotedIdentifier = '"(?:[^"]|"")+"'
const insertInto = new RegExp(
  String.raw`^\s*INSERT\s+INTO\s+(${quotedIdentifier})\s*(?:\(\s*${quotedIdentifier}(?:\s*,\s*${quotedIdentifier})*\s*\)\s*)?VALUES\s*\(`,
  "i"
)
const insertEnd = /\)\s*;$/
const emptyDumpProbe = S.fromJsonString(
  S.Tuple([
    S.Struct({
      results: S.Tuple([
        S.Struct({
          has_rows: S.Literal(0).pipe(S.annotateKey({ description: "SQLite found no rows in the selected tables" }))
        })
      ]).pipe(S.annotateKey({ description: "The result of the database emptiness query" }))
    })
  ])
).pipe(
  $I.annotate("EmptyDumpProbe", { description: "Wrangler's answer when all selected tables are empty" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * Check the statement boundaries, preamble and targets without evaluating SQL values. Keep only the current statement
 * and counts for the operator. Quotes toggle on matching delimiters, so a doubled quote keeps its contents quoted
 * even when the two delimiters fall in separate chunks.
 */
const inspectDump = (allowsTable: (table: string) => boolean) => {
  let parts: Array<string> = []
  let collected = 0
  let preamble = false
  let rowCount = 0
  let overLimit = R.empty<string, number>()
  let quote = ""
  let depth = 0
  let outerOpening = -1
  let hasText = false

  const scanQuote = (character: string): boolean => {
    if (Str.isNonEmpty(quote)) {
      if (character === quote) quote = ""
      return true
    }
    if (character !== "'" && character !== '"') return false
    quote = character
    return true
  }

  const scan = ({
    character,
    position
  }: {
    readonly character: string | undefined
    readonly position: number
  }): boolean => {
    if (character === undefined) return false
    if (scanQuote(character)) return true
    if (character === "(") {
      if (depth === 0) outerOpening = position
      depth++
    }
    if (character === ")") depth--
    return depth >= 0
  }

  const countStatement = (statement: string): boolean => {
    const withoutIndent = Str.trimStart(statement)
    if (!preamble && rowCount === 0 && withoutIndent === dumpPreamble) {
      preamble = true
      return true
    }
    const table = Str.match(insertInto)(statement).pipe(
      O.filter(([prefix]) => {
        const valuesAt = Str.length(prefix)
        return valuesAt - 1 === outerOpening && !Str.startsWith(")")(Str.trimStart(Str.slice(valuesAt)(statement)))
      }),
      O.flatMap((match) => O.fromUndefinedOr(match[1])),
      O.map(Str.slice(1, -1)),
      O.filter(allowsTable)
    )
    if (O.isNone(table) || !O.isSome(Str.match(insertEnd)(statement))) return false
    rowCount++
    if (ByteSize.isGreaterThan(Utf8.size(withoutIndent), statementLimit)) {
      const count = O.getOrElse(R.get(overLimit, table.value), () => 0)
      overLimit = R.set(overLimit, table.value, count + 1)
    }
    return true
  }

  const keepTail = (tail: string): void => {
    if (Str.isEmpty(tail) || (A.isReadonlyArrayEmpty(parts) && Str.isEmpty(Str.trim(tail)))) return
    parts.push(tail)
    collected += Str.length(tail)
  }

  const closeStatement = (lastPart: string): boolean => {
    if (depth !== 0 || !countStatement(A.join([...parts, lastPart], ""))) return false
    parts = []
    collected = 0
    outerOpening = -1
    return true
  }

  const feed = (chunk: string): boolean => {
    if (Str.isNonEmpty(chunk)) hasText = true
    let start = 0
    for (let at = 0; at < chunk.length; at++) {
      const character = chunk[at]
      if (!scan({ character, position: collected + at - start })) return false
      if (character !== ";" || Str.isNonEmpty(quote)) continue
      if (!closeStatement(Str.slice(start, at + 1)(chunk))) return false
      start = at + 1
    }
    keepTail(Str.slice(start)(chunk))
    return true
  }
  return {
    feed,
    finish: () => ({
      hasText,
      preamble,
      rowCount,
      overLimit: R.collect(overLimit, (table, rows) => ({ table, rows })),
      complete: Str.isEmpty(quote) && depth === 0 && !A.some(parts, (part) => Str.isNonEmpty(Str.trim(part)))
    })
  }
}

/**
 * The tables with a row too long for D1 to load back, each with how many: its import requires another way to transfer those rows.
 *
 * @category getters
 */
export const tooLongToRestore = (dump: string): ReadonlyArray<{ readonly table: string; readonly rows: number }> => {
  const inspection = inspectDump(() => true)
  if (!inspection.feed(dump)) return []
  const result = inspection.finish()
  return result.complete ? result.overLimit : []
}

/**
 * A validated request for a database dump
 *
 * **Details**
 *
 * A request for a dump, its stage's name checked.
 *
 * @see {@link DumpRequest.Encoded} for fields such as `stage` and `dryRun`
 * @category models
 */
export class DumpRequest extends S.Opaque<DumpRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    stage: StageName.pipe(S.annotateKey({ description: "The stage whose database is exported" })),
    dryRun: S.Boolean.pipe(S.annotateKey({ description: "Print the steps without taking a dump" })),
    previewProfile: S.String.pipe(S.annotateKey({ description: "The profile for preview stages" })),
    legacyStaging: S.Boolean.pipe(S.annotateKey({ description: "Read staging from the legacy preview account" })),
    stagingProfile: S.String.pipe(S.annotateKey({ description: "The profile for staging" })),
    productionProfile: S.String.pipe(S.annotateKey({ description: "The profile for production" })),
    home: S.Option(S.String).pipe(
      S.annotateKey({ description: "The home folder under which the dump is written; a dry run needs none" })
    )
  }).pipe($I.annotate("DumpRequest", { description: "A validated request for a database dump" }))
) {
  static readonly decodeEffect = S.decodeEffect(DumpRequest)
}

export declare namespace DumpRequest {
  /**
   * `DumpRequest` as a command hands it in: the stage's name not yet checked.
   *
   * @see {@link DumpRequest} for the schema that checks fields such as `stage` and `dryRun`
   * @category models
   */
  export interface Encoded {
    readonly stage: string
    readonly dryRun: boolean
    readonly previewProfile: string
    readonly legacyStaging: boolean
    readonly stagingProfile: string
    readonly productionProfile: string
    /** His home folder: dumps go under it and nowhere else. A dry run needs none. */
    readonly home: O.Option<string>
  }
}

/**
 * What a dump is asked for: `DumpRequest` as it is handed in, before its stage's name is checked.
 *
 * @category models
 */
export type DumpOptions = DumpRequest.Encoded

type StageProfiles = Pick<
  DumpOptions,
  "stage" | "previewProfile" | "legacyStaging" | "stagingProfile" | "productionProfile"
>

const profileFor = (options: StageProfiles): string => {
  if (options.stage === "prod") return options.productionProfile
  if (options.stage === "staging" && !options.legacyStaging) return options.stagingProfile
  return options.previewProfile
}

const productionAccountIdName = "PRODUCTION_CLOUDFLARE_ACCOUNT_ID"

const accountSettingFor = (options: StageProfiles) =>
  options.legacyStaging ? previewAccountIdName : stagingAccountIdName

const tokenSettingFor = (options: StageProfiles) => (options.legacyStaging ? previewTokenName : stagingTokenName)

const otherTokenSettingFor = (options: StageProfiles) => (options.legacyStaging ? stagingTokenName : previewTokenName)

const dumpSource = ({ stage, legacyStaging }: StageProfiles): { readonly label: string; readonly filename: string } => {
  if (stage !== "staging") return { label: stage, filename: stage }
  return legacyStaging
    ? { label: "legacy staging in the preview account", filename: "staging-legacy" }
    : { label: "isolated staging", filename: "staging-isolated" }
}

// The pinned state CLI opens the configured store with Alchemy's placeholder stage and the supplied profile,
// then reads the resource path. The app's staging deploy gate applies to builds for the actual staging stage.
const stateRead = (options: StageProfiles) => [
  "alchemy",
  "state",
  "read",
  `inventory/${options.stage}/Database`,
  "--read-only",
  "--profile",
  profileFor(options)
]

const wrangler = ({
  config,
  command,
  args
}: {
  readonly config: { readonly directory: string; readonly file: string }
  readonly command: "execute" | "export"
  readonly args: ReadonlyArray<string>
}) => [
  // Wrangler emits even the JSON query answer through its logger. Only the export suppresses that stream.
  command === "execute" ? "WRANGLER_LOG=log" : "WRANGLER_LOG=none",
  "CLOUDFLARE_API_BASE_URL=https://api.cloudflare.com/client/v4",
  "CLOUDFLARE_API_HEADERS={}",
  "WRANGLER_API_ENVIRONMENT=production",
  "WRANGLER_WRITE_LOGS=false",
  "WRANGLER_OUTPUT_FILE_PATH=",
  "WRANGLER_OUTPUT_FILE_DIRECTORY=",
  "CI=true",
  "WRANGLER_SEND_METRICS=false",
  "WRANGLER_SEND_ERROR_REPORTS=false",
  "bunx",
  "wrangler",
  "--cwd",
  config.directory,
  "--config",
  config.file,
  "d1",
  command,
  ...args
]

/** Both calls resolve this binding to the state record's account and immutable database ID. */
const dumpBinding = "DUMP_DATABASE"

const wranglerConfig = Effect.fn("Infra.dumpWranglerConfig")(function* (
  database: DatabaseRecord["attr"]
): Effect.fn.Return<
  { readonly directory: string; readonly file: string },
  DumpStopped,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return yield* Effect.gen(function* () {
    const directory = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-dump-wrangler-" })
    const file = path.join(directory, "wrangler.toml")
    yield* fs.writeFileString(
      file,
      `account_id = "${database.accountId}"\n[[d1_databases]]\nbinding = "${dumpBinding}"\ndatabase_id = "${database.databaseId}"\n`,
      { flag: "wx", mode: 0o600 }
    )
    return { directory, file }
  }).pipe(
    Effect.catchTag("PlatformError", () => stop("Could not make a private Wrangler config. Nothing was exported."))
  )
})

/**
 * What `--dry-run` prints: the steps of a dump in order, word for word where the words are known before a run.
 *
 * @category formatting
 */
export const dumpDryRun = (options: DumpOptions): ReadonlyArray<string> => [
  "Dry run: nothing is started and nothing is written. A run would do these steps, in this order:",
  ...(options.stage === "staging"
    ? [
        `Staging verifies three distinct accounts from ${previewAccountIdName}, ${stagingAccountIdName} and ${productionAccountIdName}. Alchemy and Wrangler use ${accountSettingFor(options)} and ${tokenSettingFor(options)}. Unset generic Cloudflare credentials before running the export.`
      ]
    : []),
  `1. Ask whether to export ${dumpSource(options).label}. The database may be unavailable during export. The file will hold private account and inventory data.`,
  `2. Read the database ID and account without changing the state store: ${options.stage === "staging" ? "CI=true " : ""}bunx ${A.join(stateRead(options), " ")}`,
  `3. List its tables through a private temporary Wrangler config pinned to the recorded account and database ID.`,
  ...(options.stage === "staging"
    ? ["   The staging state record must name the account configured for this export before Wrangler runs."]
    : ["   Wrangler uses its own login (bunx wrangler whoami). This command starts no login and reads no token."]),
  `4. Open a temporary file with owner-only permissions under ~/${dumpFolder}.`,
  `5. Export the rows through the same config. Wrangler output and disk logs are suppressed. The export stops after ${Duration.toMinutes(exportLimit)} minutes.`,
  `6. Check the SQL and verify that a row-free export is from empty tables. Publish ~/${dumpFolder}/${dumpSource(options).filename}-<time>.sql only after verification.`,
  'How to load it into a new stage: docs/operations.md, "A dump of a stage\'s database".'
]

const stagingAccountFor = Effect.fn("Infra.stagingExportAccount")(function* (
  options: StageProfiles
): Effect.fn.Return<string, DumpStopped, FileSystem.FileSystem | Repo> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const mode = yield* Config.schema(BunEnv).pipe(
    Effect.mapError(() => DumpStopped.make({ message: "Could not read NODE_ENV. Nothing was exported." }))
  )
  const fileNames = yield* Effect.forEach(
    envFilesFor(mode.NODE_ENV),
    Effect.fnUntraced(function* (file): Effect.fn.Return<ReadonlyArray<string>, DumpStopped> {
      const location = repo.join(repo.root, file)
      return yield* Effect.flatMap(fs.exists(location), (exists) =>
        exists ? Effect.map(fs.readFileString(location), namesIn) : Effect.succeed([])
      ).pipe(Effect.mapError(() => DumpStopped.make({ message: `Could not check ${file}. Nothing was exported.` })))
    }),
    { concurrency: 1 }
  )
  const overrides = yield* Effect.filter(
    [...outranking([]), "CF_ACCOUNT_ID", "CF_API_TOKEN", "CF_API_KEY", "CF_EMAIL"],
    (name) =>
      Config.option(Config.Redacted(name)).pipe(
        Effect.mapBoth({
          onSuccess: (value) => O.isSome(value) || A.some(fileNames, (names) => A.contains(names, name)),
          onFailure: () => DumpStopped.make({ message: `Could not check ${name}. Nothing was exported.` })
        })
      ),
    { concurrency: 1 }
  )
  if (A.isReadonlyArrayNonEmpty(overrides)) {
    return yield* stop(
      `Unset ${A.join(overrides, ", ")} in the shell and root environment files for the staging export. Nothing was exported.`
    )
  }
  const accountId = (name: string) =>
    Config.schema(CloudflareId, name).pipe(
      Effect.mapError(() =>
        DumpStopped.make({
          message: `Supply ${name} as a Cloudflare account ID through the selected credential provider. Nothing was exported.`
        })
      )
    )
  const accounts = yield* Effect.all(
    {
      preview: accountId(previewAccountIdName),
      staging: accountId(stagingAccountIdName),
      production: accountId(productionAccountIdName)
    },
    { concurrency: 1 }
  )
  if (A.dedupe(R.values(accounts)).length !== R.size(accounts)) {
    return yield* stop(
      `Set ${previewAccountIdName}, ${stagingAccountIdName} and ${productionAccountIdName} to three different Cloudflare accounts. Nothing was exported.`
    )
  }
  const tokenSetting = tokenSettingFor(options)
  yield* Config.schema(S.Redacted(S.Trimmed.check(S.isNonEmpty())), tokenSetting).pipe(
    Effect.mapError(() =>
      DumpStopped.make({
        message: `Supply ${tokenSetting} through the selected credential provider. Nothing was exported.`
      })
    )
  )
  return options.legacyStaging ? accounts.preview : accounts.staging
})

type ToolCall = readonly [string, ReadonlyArray<string>]
type WranglerForDump = (call: {
  readonly command: "execute" | "export"
  readonly args: ReadonlyArray<string>
}) => ToolCall

const withExportCredentials = ({
  options,
  call: [command, args]
}: {
  readonly options: StageProfiles
  readonly call: ToolCall
}): ToolCall =>
  options.stage === "staging"
    ? [
        "sh",
        [
          "-c",
          `export CLOUDFLARE_API_TOKEN="\${${tokenSettingFor(options)}:?}" CLOUDFLARE_ACCOUNT_ID="\${${accountSettingFor(options)}:?}"; unset ${otherTokenSettingFor(options)}; exec "$@"`,
          "staging-export",
          command,
          ...args
        ]
      ]
    : [command, args]

const readDatabase = Effect.fn("Infra.readDumpDatabase")(function* ({
  options,
  expectedAccount
}: {
  readonly options: DumpRequest
  readonly expectedAccount: O.Option<string>
}): Effect.fn.Return<DatabaseRecord["attr"], RepoError | DumpStopped, Workstation> {
  const workstation = yield* Workstation
  const staging = options.stage === "staging"
  const record = yield* staging
    ? workstation.ask(...withExportCredentials({ options, call: ["env", ["CI=true", "bunx", ...stateRead(options)]] }))
    : workstation.ask("bunx", stateRead(options))
  if (record.code !== 0) {
    return yield* stop(
      "Could not read the selected Alchemy state store. Check the profile, credentials and state-store version. Nothing was exported."
    )
  }
  const database = yield* DatabaseRecord.decodeEffect(record.stdout).pipe(
    Effect.catchTag("SchemaError", () =>
      stop(
        `The state store's record of inventory/${options.stage}/Database has no database ID and account this command can read. Nothing was written.`
      )
    )
  )
  if (O.exists(expectedAccount, (expected) => database.attr.accountId !== expected)) {
    return yield* stop("The staging state record belongs to a different Cloudflare account. Nothing was exported.")
  }
  return database.attr
})

const listDumpTables = Effect.fn("Infra.listDumpTables")(function* ({
  run,
  staging
}: {
  readonly run: WranglerForDump
  readonly staging: boolean
}): Effect.fn.Return<A.NonEmptyReadonlyArray<string>, RepoError | DumpStopped, Workstation> {
  const workstation = yield* Workstation
  const listing = yield* workstation.ask(
    ...run({ command: "execute", args: [dumpBinding, "--remote", "--json", "--command", tablesQuery] })
  )
  if (listing.code !== 0) {
    return yield* stop(
      staging
        ? "Wrangler in the selected staging account could not list the database tables. Nothing was exported."
        : "Wrangler could not list the database tables. Check bunx wrangler whoami. Nothing was exported."
    )
  }
  const listed = yield* TableListing.decodeEffect(listing.stdout).pipe(
    Effect.catchTag("SchemaError", () => stop("wrangler's list of the tables could not be read. Nothing was written."))
  )
  const tables = dumpTables(A.headNonEmpty(listed).results)
  if (!A.isReadonlyArrayNonEmpty(tables) || !A.every(tables, PlainName.is)) {
    return yield* stop("The database lists no table this command can name to wrangler. Nothing was written.")
  }

  return tables
})

type PrivateDump = {
  readonly file: string
  readonly destination: string
  readonly display: (text: string) => string
  readonly discard: (said: { readonly removed: string; readonly why: string }) => Effect.Effect<never, DumpStopped>
}

const reserveDump = Effect.fn("Infra.reserveDump")(function* ({
  home,
  filename
}: {
  readonly home: string
  readonly filename: string
}): Effect.fn.Return<PrivateDump, DumpStopped, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const now = yield* DateTime.now
  const time = pipe(DateTime.formatIso(now), Str.replace(/[:.]/g, ""), Str.slice(0, 17))
  const folder = path.join(home, dumpFolder)
  const destination = path.join(folder, `${filename}-${time}Z.sql`)
  const display = (text: string) => diagnosticPath({ text, home })
  const unavailable = (error: { readonly message: string }) =>
    stop(`Could not prepare ${display(folder)} (${display(error.message)}). Nothing was exported.`)
  yield* fs.makeDirectory(folder, { mode: 0o700 }).pipe(
    Effect.catchReason("PlatformError", "AlreadyExists", () => Effect.void),
    Effect.catchTag("PlatformError", unavailable)
  )
  const directoryInfo = yield* fs.lstat(folder).pipe(Effect.catchTag("PlatformError", unavailable))
  if (!FileType.is.Directory(directoryInfo.type)) {
    return yield* stop(`${display(folder)} must be a directory, without a symbolic link. Nothing was exported.`)
  }
  yield* fs.chmod(folder, 0o700).pipe(Effect.catchTag("PlatformError", unavailable))

  const cleanupAttempted = yield* Ref.make(false)
  const directory = yield* Effect.acquireRelease(
    fs
      .makeTempDirectory({ directory: folder, prefix: ".incomplete-" })
      .pipe(Effect.catchTag("PlatformError", unavailable)),
    (partial) =>
      Ref.get(cleanupAttempted).pipe(
        Effect.flatMap((attempted) =>
          attempted
            ? Effect.void
            : fs.remove(partial, { recursive: true, force: true }).pipe(
                Effect.ignore({
                  log: "Warn",
                  message: `The private temporary directory ${display(partial)} could not be removed`
                })
              )
        )
      )
  )
  const file = path.join(directory, "rows.sql.part")
  yield* fs.open(file, { flag: "wx", mode: 0o600 }).pipe(Effect.scoped, Effect.catchTag("PlatformError", unavailable))
  const discard: PrivateDump["discard"] = ({ removed, why }) =>
    fs.remove(directory, { recursive: true, force: true }).pipe(
      Effect.onExit(() => Ref.set(cleanupAttempted, true)),
      Effect.uninterruptible,
      Effect.matchEffect({
        onSuccess: () => stop(removed),
        onFailure: (error) =>
          stop(
            `${why}, and the unfinished file could not be removed (${display(error.message)}). It may hold some of the rows, every person's email and password hash among them: delete the private temporary directory ${display(directory)}. No dump was taken.`
          )
      })
    )
  return { file, destination, display, discard }
})

type DumpTransfer = {
  readonly artifact: PrivateDump
  readonly tables: ReadonlyArray<string>
  readonly run: WranglerForDump
}

const downloadDump = Effect.fn("Infra.downloadDump")(function* ({
  artifact,
  tables,
  run
}: DumpTransfer): Effect.fn.Return<void, DumpStopped, Workstation> {
  const workstation = yield* Workstation
  const exported = yield* workstation
    .quiet(
      ...run({
        command: "export",
        args: [
          dumpBinding,
          "--remote",
          "--skip-confirmation",
          "--no-schema",
          ...A.flatMap(tables, (table) => ["--table", table]),
          "--output",
          artifact.file
        ]
      })
    )
    .pipe(
      Effect.timeoutOption(exportLimit),
      Effect.catchTag("RepoError", () =>
        artifact.discard({
          removed: "Wrangler could not be run and the unfinished file was removed. No dump was taken.",
          why: "Wrangler could not be run"
        })
      )
    )
  if (!O.exists(exported, ({ code }) => code === 0)) {
    return yield* artifact.discard(
      O.match(exported, {
        onNone: () => ({
          removed: `The export was stopped after ${Duration.toMinutes(exportLimit)} minutes and its file removed. No dump was taken.`,
          why: `The export was stopped after ${Duration.toMinutes(exportLimit)} minutes`
        }),
        onSome: ({ code }) => ({
          removed: `wrangler ended with ${code} and the unfinished file was removed. No dump was taken.`,
          why: `wrangler ended with ${code}`
        })
      })
    )
  }
})

const invalidSql = "The SQL does not match D1 data export format for the selected tables"
type DumpInspection = ReturnType<ReturnType<typeof inspectDump>["finish"]>

const validateDump = Effect.fn("Infra.validateDump")(function* ({
  artifact,
  tables
}: Pick<DumpTransfer, "artifact" | "tables">): Effect.fn.Return<DumpInspection, DumpStopped, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const { file, display, discard } = artifact
  yield* fs.chmod(file, 0o600).pipe(
    Effect.catchTag("PlatformError", (error) =>
      discard({
        removed: `The dump could not be made readable by you alone (${display(error.message)}), so its file was removed. No dump was taken.`,
        why: `The dump could not be made readable by you alone (${display(error.message)})`
      })
    )
  )
  const inspection = inspectDump((table) => A.contains(tables, table))
  const decoder = new TextDecoder("utf-8", { fatal: true })
  const inspectChunk = (bytes: Uint8Array | undefined) =>
    Effect.try({
      try: () => (bytes === undefined ? decoder.decode() : decoder.decode(bytes, { stream: true })),
      catch: () => DumpStopped.make({ message: "The export could not be read as UTF-8" })
    }).pipe(Effect.flatMap((chunk) => (inspection.feed(chunk) ? Effect.void : stop(invalidSql))))
  yield* fs.stream(file).pipe(
    Stream.runForEach(inspectChunk),
    Effect.andThen(inspectChunk(undefined)),
    Effect.catchTags({
      DumpStopped: ({ message }) => discard({ removed: `${message}. The unfinished file was removed.`, why: message }),
      PlatformError: (error) =>
        discard({
          removed: `The dump could not be read back (${display(error.message)}), so its file was removed. No dump was taken.`,
          why: `The dump could not be read back (${display(error.message)})`
        })
    })
  )
  const result = inspection.finish()
  if (!result.hasText) {
    return yield* discard({
      removed: "Wrangler returned without writing an export. The unfinished file was removed. No dump was taken.",
      why: "Wrangler returned without writing an export"
    })
  }
  if (!result.preamble || !result.complete) {
    return yield* discard({ removed: `${invalidSql}. The unfinished file was removed.`, why: invalidSql })
  }
  return result
})

const verifyEmptyDump = Effect.fn("Infra.verifyEmptyDump")(function* ({
  artifact,
  tables,
  run
}: DumpTransfer): Effect.fn.Return<void, DumpStopped, Workstation> {
  const workstation = yield* Workstation
  const query = `select ${A.join(
    A.map(tables, (table) => `exists(select 1 from "${table}")`),
    " or "
  )} as has_rows`
  const count = yield* workstation
    .ask(...run({ command: "execute", args: [dumpBinding, "--remote", "--json", "--command", query] }))
    .pipe(
      Effect.timeoutOption(Duration.seconds(30)),
      Effect.catchTag("RepoError", () => Effect.succeedNone)
    )
  if (!O.exists(count, (answer) => answer.code === 0 && O.isSome(emptyDumpProbe.decodeOption(answer.stdout)))) {
    return yield* artifact.discard({
      removed:
        "The export contained no rows, and the database could not be confirmed empty. The unfinished file was removed.",
      why: "The export contained no rows, and the database could not be confirmed empty"
    })
  }
})

/** Publishes the validated file and reports its contents and retention advice. */
const publishDump = Effect.fn("Infra.publishDump")(function* ({
  artifact,
  result,
  tables,
  source,
  staging
}: {
  readonly artifact: PrivateDump
  readonly result: DumpInspection
  readonly tables: ReadonlyArray<string>
  readonly source: { readonly label: string; readonly filename: string }
  readonly staging: boolean
}): Effect.fn.Return<void, DumpStopped, FileSystem.FileSystem | Workstation> {
  const workstation = yield* Workstation
  const fs = yield* FileSystem.FileSystem
  // Linking publishes the validated inode atomically and refuses to replace an existing destination.
  const saidFile = artifact.display(artifact.destination)
  yield* fs.link(artifact.file, artifact.destination).pipe(
    Effect.catchTag("PlatformError", (error) => {
      const why = `${saidFile} could not be published: ${artifact.display(error.message)}`
      return artifact.discard({ removed: `${why}. The temporary file was removed. No dump was taken.`, why })
    })
  )
  return yield* Effect.forEach(
    [
      `A dump of ${source.label} is in ${saidFile}: ${result.rowCount} rows of ${A.length(tables)} tables, readable by you alone. Nothing was uploaded.`,
      ...A.map(
        result.overLimit,
        ({ table, rows: long }) =>
          `${long} rows of ${table} are longer than D1 loads back (${longestStatement} bytes a statement): use a transfer that preserves these rows before cutover.`
      ),
      "It holds no schema, no search index and no migrations' ledger: a new stage has those from its own deploy.",
      staging
        ? "It holds every person's email and password hash. Keep it private and retain it until transfer and recovery have been verified."
        : `It holds every person's email and password hash. Delete it when it has served: rm ${saidFile}`
    ],
    workstation.say,
    { concurrency: 1, discard: true }
  )
})

/** The legacy account is an option only for staging. */
const invalidLegacyStage = (options: DumpRequest): boolean => options.legacyStaging && options.stage !== "staging"

/**
 * Takes the dump, or prints its steps.
 *
 * @category programs
 */
export const databaseDump = Effect.fn("Infra.databaseDump")(function* (
  input: DumpOptions
): Effect.fn.Return<
  void,
  RepoError | DumpStopped,
  Workstation | FileSystem.FileSystem | Path.Path | Repo | Scope.Scope
> {
  const workstation = yield* Workstation
  const options = yield* DumpRequest.decodeEffect(input).pipe(
    Effect.catchTag("SchemaError", () =>
      stop(`"${input.stage}" is no stage's name: lower-case letters, digits, - and _. Nothing was started.`)
    )
  )
  if (invalidLegacyStage(options)) {
    return yield* stop("Use --legacy-staging with --stage staging. Nothing was exported.")
  }
  if (options.dryRun) {
    return yield* Effect.forEach(dumpDryRun(options), workstation.say, { concurrency: 1, discard: true })
  }
  if (O.isNone(options.home)) {
    return yield* stop(
      "HOME is not set, so there is no home folder to put the dump in. Set HOME to your home folder and run it again. Nothing was started."
    )
  }
  const staging = options.stage === "staging"
  const expectedAccount = yield* staging ? Effect.asSome(stagingAccountFor(options)) : Effect.succeedNone
  const source = dumpSource(options)

  const agreed = yield* workstation.confirm(
    `Take a dump of ${source.label}? The database may be unavailable during export. The file will hold every person's email and password hash and every item, on this machine, readable by you alone.`
  )
  if (!agreed) {
    return yield* stop("No dump was taken: the question was answered no, or there was no terminal to ask at.")
  }

  const database = yield* readDatabase({ options, expectedAccount })
  const config = yield* wranglerConfig(database)
  // Values stay in the selected environment. Only settings' names enter argv.
  const run: WranglerForDump = (call) =>
    withExportCredentials({ options, call: ["env", wrangler({ ...call, config })] })
  const tables = yield* listDumpTables({ run, staging })
  const artifact = yield* reserveDump({ home: options.home.value, filename: source.filename })
  const transfer = { artifact, tables, run }
  yield* downloadDump(transfer)
  const result = yield* validateDump(transfer)
  if (result.rowCount === 0) yield* verifyEmptyDump(transfer)

  return yield* publishDump({ artifact, result, tables, source, staging })
}, Effect.scoped)
