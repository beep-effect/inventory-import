/**
 * Portable, bounded storage for an isolated staging Durable Object rehearsal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DurableObjectStorage, SqlStorage, SqlStorageValue } from "@cloudflare/workers-types"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import * as Utf8 from "@beep/text/Utf8"

import { $I } from "./identity.ts"
import { encodeRehearsalSnapshot, rehearsalSnapshotByteLimit } from "./rehearsalEnvelope.ts"

const maxEntries = 4096
const maxRows = 4096
const maxSchemaEntries = 64
// A capture reads a rowid and two cells a column, and workerd's SQLite answers at most 100 columns: 49 columns is the
// widest table one capture statement can read, so a wider one is refused before it reaches SQLite.
const maxColumns = 49
const kvPageSize = 8
const utf8 = new TextEncoder()

// literal-case: SQLite's own catalog words, as sqlite_master's type column holds them
const Kind = LiteralKit(["table", "index"])
const IntegerText = S.String.check(
  S.makeFilter(
    (value) => {
      if (!/^(?:0|-?[1-9][0-9]{0,18})(?![\s\S])/.test(value)) return false
      const integer = BigInt(value)
      return integer >= -9223372036854775808n && integer <= 9223372036854775807n
    },
    { description: "A canonical decimal integer in the signed SQLite int64 range." }
  )
).pipe(withStatics((schema) => ({ is: S.is(schema) })))
// SQLite REAL holds both infinities, and the snapshot codec preserves them; only NaN is refused.
const RealNumber = S.declare((value: unknown): value is number => P.isNumber(value) && !Number.isNaN(value), {
  description: "A SQLite REAL value."
})
const TextHex = S.String.check(
  S.isPattern(/^(?:[0-9A-F]{2})*(?![\s\S])/, { description: "The uppercase hexadecimal bytes of a SQLite text value." })
)
const Cell = S.Union([
  // literal-case: SQLite's typeof() word for a NULL
  S.Tuple([S.Literal("null"), S.Null]).annotateKey({ description: "A SQLite NULL." }),
  // literal-case: SQLite's typeof() word for an INTEGER
  S.Tuple([S.Literal("integer"), IntegerText]).annotateKey({ description: "A full-width SQLite INTEGER." }),
  // literal-case: SQLite's typeof() word for a REAL
  S.Tuple([S.Literal("real"), RealNumber]).annotateKey({ description: "A SQLite REAL." }),
  // literal-case: SQLite's typeof() word for a TEXT
  S.Tuple([S.Literal("text"), TextHex]).annotateKey({ description: "The exact bytes of a SQLite TEXT value." }),
  // literal-case: SQLite's typeof() word for a BLOB
  S.Tuple([S.Literal("blob"), S.instanceOf(ArrayBuffer)]).annotateKey({ description: "A SQLite BLOB." })
]).pipe(withStatics((schema) => ({ is: S.is(schema) })))
class SqlRow extends S.Opaque<SqlRow, { readonly brand: unique symbol }>()(
  S.Struct({
    rowid: IntegerText.annotateKey({ description: "The exact signed SQLite rowid as decimal text." }),
    cells: S.Array(Cell.annotateKey({ description: "One SQLite cell in column order." })).annotateKey({
      description: "The row's SQLite cells."
    })
  }).pipe($I.annotate("SqlRow", { description: "One SQLite row with its original rowid." }))
) {}
const SqlIdentifier = S.NonEmptyString.check(
  S.makeFilter((value) => !Str.includes(value, "\0"), { description: "A SQLite identifier without NUL." })
)
const Columns = S.Array(SqlIdentifier.annotateKey({ description: "One stored column name." }))
  .check(S.isMinLength(1), S.isMaxLength(maxColumns))
  .pipe(
    withStatics((schema) => ({
      is: S.is(schema),
      equivalence: S.toEquivalence(schema)
    }))
  )
class SqlTable extends S.Opaque<SqlTable, { readonly brand: unique symbol }>()(
  S.Struct({
    name: SqlIdentifier.annotateKey({ description: "The table name." }),
    columns: Columns.annotateKey({ description: "All stored column names in schema order." }),
    rows: S.Array(SqlRow.annotateKey({ description: "One row including its original rowid." })).annotateKey({
      description: "Rows in ascending signed rowid order."
    })
  }).pipe($I.annotate("SqlTable", { description: "All portable data for one SQLite table." }))
) {}
const UserSqlIdentifier = SqlIdentifier.check(
  S.makeFilter((value) => !/^(?:sqlite_|_{1,2}cf_)/i.test(value), { description: "A user-owned SQLite identifier." })
)
const tableDdl = /^CREATE\s+TABLE\s+(?:"(?:[^"]|"")+"|`(?:[^`]|``)+`|\[[^\]]+\]|[^\s(]+)\s*\(/i
const indexDdl = /^CREATE\s+(?:UNIQUE\s+)?INDEX\s+/i
const PortableDdl = S.NonEmptyString.check(
  S.makeFilter((ddl) => !/;|--|\/\*|\b(?:AUTOINCREMENT|REFERENCES|GENERATED|WITHOUT\s+ROWID)\b/i.test(ddl), {
    description: "A single supported CREATE statement without comments or unsupported objects."
  })
)
class SqlObject extends S.Opaque<SqlObject, { readonly brand: unique symbol }>()(
  S.Struct({
    type: Kind.annotateKey({ description: "A rowid table or explicit index." }),
    name: UserSqlIdentifier.annotateKey({ description: "The SQLite catalog object name." }),
    table: UserSqlIdentifier.annotateKey({ description: "The table owning the object." }),
    ddl: PortableDdl.annotateKey({ description: "The exact SQL stored in the SQLite catalog." })
  })
    .check(
      S.makeFilter(
        ({ type, name, table, ddl }) =>
          Kind.is.table(type) ? name === table && tableDdl.test(ddl) : indexDdl.test(ddl),
        {
          description: "A user table or explicit index with matching CREATE syntax."
        }
      )
    )
    .pipe($I.annotate("SqlObject", { description: "One user table or explicit index of the SQLite catalog." }))
) {
  static readonly is = S.is(this)
}
const TableNames = S.Array(S.String).pipe(withStatics((schema) => ({ equivalence: S.toEquivalence(schema) })))

/**
 * The coherent storage of one source object.
 *
 * **Details**
 *
 * A bounded snapshot of the object's KV entries, its approved SQL catalog and its tables' rows. Its encoded side is
 * what the transport seals.
 *
 * @see {@link RehearsalStorageSnapshot.Encoded} for fields such as `bookmark` and `nativeAlarmMs`
 * @category models
 */
export class RehearsalStorageSnapshot extends S.Opaque<RehearsalStorageSnapshot, { readonly brand: unique symbol }>()(
  S.Struct({
    bookmark: S.NonEmptyString.annotateKey({ description: "The shared bookmark around the source read." }),
    nativeAlarmMs: S.NullOr(S.Int).annotateKey({ description: "The original native alarm time, kept as evidence." }),
    kv: S.Array(
      S.Tuple([
        S.String.annotateKey({ description: "The exact Durable Object KV key." }),
        S.Unknown.annotateKey({ description: "The structured Durable Object KV value." })
      ]).annotateKey({ description: "One Durable Object KV entry." })
    ).annotateKey({ description: "The structured KV entries in key order." }),
    schema: S.Array(SqlObject.annotateKey({ description: "One user table or explicit index." })).annotateKey({
      description: "The exact approved user SQL catalog."
    }),
    tables: S.Array(SqlTable.annotateKey({ description: "All portable data for one table." })).annotateKey({
      description: "The user tables and their rows."
    })
  }).pipe($I.annotate("RehearsalStorageSnapshot", { description: "The coherent storage of one source object." }))
) {
  static readonly is = S.is(this)
}

export declare namespace RehearsalStorageSnapshot {
  /**
   * A storage snapshot as the transport encodes it.
   *
   * @see {@link RehearsalStorageSnapshot} for the schema that checks fields such as `bookmark` and `nativeAlarmMs`
   * @category models
   */
  export interface Encoded {
    readonly bookmark: string
    readonly nativeAlarmMs: number | null
    readonly kv: ReadonlyArray<readonly [string, unknown]>
    readonly schema: ReadonlyArray<{
      readonly type: "table" | "index"
      readonly name: string
      readonly table: string
      readonly ddl: string
    }>
    readonly tables: ReadonlyArray<{
      readonly name: string
      readonly columns: ReadonlyArray<string>
      readonly rows: ReadonlyArray<{
        readonly rowid: string
        readonly cells: ReadonlyArray<
          | readonly ["null", null]
          | readonly ["integer", string]
          | readonly ["real", number]
          | readonly ["text", string]
          | readonly ["blob", ArrayBuffer]
        >
      }>
    }>
  }
}

class RehearsalStorageRefused extends S.TaggedError<RehearsalStorageRefused, { readonly brand: unique symbol }>(
  $I.id("RehearsalStorageRefused")
)(
  "RehearsalStorageRefused",
  { message: S.String.annotateKey({ description: "A refusal that contains no stored data." }) },
  { description: "Storage could not be copied faithfully and safely." }
) {}

function refused(message: string): never {
  // Convert the typed refusal at the native callback boundary so transactionSync rolls back SQL and KV.
  return RehearsalStorageRefused.make({ message }).pipe(
    Result.fail,
    Result.getOrThrowWith((failure) => failure)
  )
}

const encoded = (value: unknown): string =>
  Result.getOrThrowWith(encodeRehearsalSnapshot(value), () =>
    RehearsalStorageRefused.make({
      message: "Storage contains an unsupported value or exceeds the rehearsal size limit."
    })
  )

const bounded = () => {
  let remaining = rehearsalSnapshotByteLimit
  return (value: unknown) => {
    const next = ByteSize.subtract(remaining, Utf8.size(encoded(value)))
    if (O.isNone(next)) refused("Object exceeds the rehearsal size limit.")
    remaining = next.value
  }
}

type Cell = typeof Cell.Type
type Content = Pick<RehearsalStorageSnapshot, "kv" | "schema" | "tables">
// A snapshot's entries as its fields type them: what a decoded snapshot holds, and what a capture's entries satisfy.
type CatalogEntry = Content["schema"][number]
type TableContent = Content["tables"][number]
// One object type, not a union of two, so a Durable Object RPC stub keeps one result type for it.
type RestoreReceipt = {
  readonly disposition: "already-restored" | "restored"
  readonly counts: ReturnType<typeof storageCounts>
}
type ContentStorage = Pick<DurableObjectStorage, "kv" | "sql">
type CaptureStorage = ContentStorage & Pick<DurableObjectStorage, "getAlarm" | "getCurrentBookmark">

const quote = (name: string) => `"${Str.replaceAll(name, '"', '""')}"`
// Each alias with the case-insensitive match SQLite applies to a column name.
const rowidNames: ReadonlyArray<readonly [string, RegExp]> = [
  ["rowid", /^rowid$/i],
  ["_rowid_", /^_rowid_$/i],
  ["oid", /^oid$/i]
]
const rowidAlias = (columns: ReadonlyArray<string>): string =>
  A.findFirst(rowidNames, ([, pattern]) => A.every(columns, (column) => !pattern.test(column))).pipe(
    O.map(([alias]) => alias),
    O.getOrThrowWith(() => RehearsalStorageRefused.make({ message: "The table shadows all SQLite rowid aliases." }))
  )

const validateSchema = (schema: ReadonlyArray<CatalogEntry>) => {
  if (schema.length > maxSchemaEntries) refused("Object has too many SQL catalog entries.")
  if (!A.every(schema, (entry) => SqlObject.is(entry))) refused("The object contains unsupported SQL schema.")
}

// Cloudflare reserves `_cf_` and the local runtime keeps its own `__miniflare_` tables: neither is user storage.
// SQLite compares table names without case, so the prefixes are matched the same way.
const runtimeReserved = /^(?:_cf_|__miniflare_)/i
const isRuntimeReserved = (table: string): boolean => runtimeReserved.test(table)

// The platform's own tables (KV and the alarm's metadata) are not user storage and are never copied.
const schemaFrom = (sql: SqlStorage): ReadonlyArray<SqlObject> => {
  const schema: Array<SqlObject> = []
  const entries = sql.exec<{
    readonly type: string
    readonly name: string
    readonly table: string
    readonly ddl: string | null
  }>(
    `SELECT type, name, tbl_name AS "table", sql AS ddl FROM sqlite_master
     WHERE NOT (type = 'table' AND lower(name) IN ('_cf_kv', '__cf_kv', '_cf_metadata'))
       AND NOT (type = 'index' AND sql IS NULL AND lower(substr(name, 1, 17)) = 'sqlite_autoindex_')
     ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name COLLATE BINARY
     LIMIT ?`,
    maxSchemaEntries + 1
  )
  for (const entry of entries) {
    if (isRuntimeReserved(entry.table)) continue
    if (!SqlObject.is(entry)) refused("The object contains unsupported SQL schema.")
    schema.push(entry)
  }
  if (schema.length > maxSchemaEntries) refused("Object has too many SQL catalog entries.")
  return schema
}

const columnsFrom: {
  (name: string): (sql: SqlStorage) => ReadonlyArray<string>
  (sql: SqlStorage, name: string): ReadonlyArray<string>
} = dual(2, (sql: SqlStorage, name: string): ReadonlyArray<string> => {
  const declared = A.map(
    sql
      .exec<{ readonly name: string }>(
        "SELECT name FROM pragma_table_info(?) ORDER BY cid LIMIT ?",
        name,
        maxColumns + 1
      )
      .toArray(),
    (column) => column.name
  )
  if (declared.length > maxColumns) {
    refused(`A table has more than ${maxColumns} columns, more than one capture statement can read.`)
  }
  const visible = sql.exec(`SELECT * FROM ${quote(name)} LIMIT 0`).columnNames
  if (!Columns.is(declared) || !Columns.equivalence(declared, visible)) {
    refused("The object contains unsupported SQL columns.")
  }
  return declared
})

const rowFrom = ([rowid, ...data]: ReadonlyArray<SqlStorageValue>): SqlRow => {
  if (!IntegerText.is(rowid)) refused("A stored SQLite rowid could not be preserved.")
  const cells = A.map(A.chunksOf(data, 2), (cell) =>
    Cell.is(cell) ? cell : refused("A stored SQLite value could not be preserved.")
  )
  return SqlRow.make({ rowid, cells })
}

const tableFrom: {
  (name: string, countRow: () => void, spend: (value: unknown) => void): (sql: SqlStorage) => SqlTable
  (sql: SqlStorage, name: string, countRow: () => void, spend: (value: unknown) => void): SqlTable
} = dual(4, (sql: SqlStorage, name: string, countRow: () => void, spend: (value: unknown) => void): SqlTable => {
  const columns = columnsFrom(sql, name)
  spend(columns)
  const rowid = `captured.${quote(rowidAlias(columns))}`
  // A projection preserves SQLite int64 and text bytes without crossing a lossy JavaScript number or string.
  const projections = A.map(columns, (column) => {
    const id = quote(column)
    return `typeof(${id}), CASE typeof(${id}) WHEN 'integer' THEN CAST(${id} AS TEXT) WHEN 'text' THEN hex(${id}) ELSE ${id} END`
  })
  const cursor = sql.exec(
    `SELECT CAST(${rowid} AS TEXT), ${A.join(projections, ", ")} FROM ${quote(name)} AS captured ORDER BY ${rowid} LIMIT ?`,
    maxRows + 1
  )
  const rows: Array<SqlRow> = []
  for (const raw of cursor.raw()) {
    countRow()
    const row = rowFrom(raw)
    spend(row)
    rows.push(row)
  }
  return SqlTable.make({ name, columns, rows })
})

function* kvEntries(kv: ContentStorage["kv"]) {
  let startAfter: O.Option<string> = O.none()
  for (;;) {
    const page = A.fromIterable(
      kv.list({
        limit: kvPageSize,
        ...O.match(startAfter, { onNone: () => ({}), onSome: (key) => ({ startAfter: key }) })
      })
    )
    yield* page
    if (page.length < kvPageSize) return
    startAfter = O.map(A.last(page), ([key]) => key)
  }
}

const kvFrom: {
  (spend: (value: unknown) => void): (store: ContentStorage["kv"]) => Content["kv"]
  (store: ContentStorage["kv"], spend: (value: unknown) => void): Content["kv"]
} = dual(2, (store: ContentStorage["kv"], spend: (value: unknown) => void): Content["kv"] => {
  const kv: Array<Content["kv"][number]> = []
  let previous: O.Option<string> = O.none()
  for (const entry of kvEntries(store)) {
    const [key, value] = entry
    if (O.exists(previous, (stored) => stored === key) || P.isUndefined(value)) {
      refused("A stored key or value could not be preserved.")
    }
    if (kv.length >= maxEntries) refused("Object has too many KV entries.")
    spend(entry)
    kv.push(entry)
    previous = O.some(key)
  }
  return kv
})

const isTable = (entry: CatalogEntry): boolean => Kind.is.table(entry.type)
const isIndex = (entry: CatalogEntry): boolean => Kind.is.index(entry.type)

const contents = (storage: ContentStorage): Content => {
  const spend = bounded()
  const schema = schemaFrom(storage.sql)
  spend(schema)
  let rowCount = 0
  const countRow = () => {
    rowCount += 1
    if (rowCount > maxRows) refused("Object has too many SQL rows.")
  }
  const tables = A.map(A.filter(schema, isTable), ({ name }) => tableFrom(storage.sql, name, countRow, spend))
  return { kv: kvFrom(storage.kv, spend), schema, tables }
}

/**
 * Read the source only. Refuse a read that straddles a storage change or exceeds the portable limits.
 *
 * @category programs
 */
export const capture = Effect.fn("Rehearsal.capture")(function* (
  storage: CaptureStorage
): Effect.fn.Return<RehearsalStorageSnapshot> {
  const bookmark = yield* Effect.promise(() => storage.getCurrentBookmark())
  const nativeAlarmMs = yield* Effect.promise(() => storage.getAlarm())
  const snapshot = { ...contents(storage), bookmark, nativeAlarmMs }
  const finalAlarm = yield* Effect.promise(() => storage.getAlarm())
  const finalBookmark = yield* Effect.promise(() => storage.getCurrentBookmark())
  if (bookmark !== finalBookmark || nativeAlarmMs !== finalAlarm) refused("Source storage changed during capture.")
  if (!RehearsalStorageSnapshot.is(snapshot)) refused("Source storage could not be represented faithfully.")
  encoded(snapshot)
  return snapshot
})

/**
 * Hash the exact serialized SQL catalog for an independently provisioned operator approval.
 *
 * @category converting
 */
export const schemaSha256 = Effect.fn("Rehearsal.schemaSha256")(function* (
  schema: RehearsalStorageSnapshot["schema"]
): Effect.fn.Return<string> {
  validateSchema(schema)
  const entries = A.map(schema, ({ type, name, table, ddl }) => [type, name, table, ddl])
  const digest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", utf8.encode(encoded(entries))))
  return A.join(
    A.map(A.fromIterable(new Uint8Array(digest)), (byte) => Str.padStart(byte.toString(16), 2, "0")),
    ""
  )
})

/**
 * Count entries, user tables and SQL rows without exposing their contents.
 *
 * @category getters
 */
export const storageCounts = (snapshot: Content) => ({
  kvEntries: snapshot.kv.length,
  sqlTables: snapshot.tables.length,
  sqlRows: A.reduce(snapshot.tables, 0, (total, table) => total + table.rows.length)
})

const validateStorageMembership = ({ kv, schema, tables }: Content): void => {
  const catalogNames = A.map(A.filter(schema, isTable), ({ name }) => name)
  const tableNames = A.map(tables, ({ name }) => name)
  if (!TableNames.equivalence(catalogNames, tableNames) || A.some(kv, ([, value]) => P.isUndefined(value))) {
    refused("The snapshot's storage does not match its schema.")
  }
  for (const { columns, rows } of tables) {
    rowidAlias(columns)
    if (A.some(rows, ({ cells }) => cells.length !== columns.length)) refused("Snapshot contains an invalid SQL row.")
  }
}

const validatedContent = (input: unknown): Content => {
  if (!RehearsalStorageSnapshot.is(input)) refused("Invalid rehearsal storage snapshot.")
  // The codec refuses unsupported structured values and bounds the complete encoding.
  encoded(input)
  const { kv, schema, tables } = input
  const { kvEntries, sqlRows } = storageCounts(input)
  if (kvEntries > maxEntries || sqlRows > maxRows || tables.length > maxSchemaEntries) {
    refused("Snapshot has too many storage entries.")
  }
  validateStorageMembership(input)
  return { kv, schema, tables }
}

const textBytes = (value: string): ArrayBuffer => {
  const bytes = new Uint8Array(value.length / 2)
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(Str.slice(value, index * 2, index * 2 + 2), 16)
  }
  return bytes.buffer
}

const cellExpression: Record<Cell[0], string> = {
  integer: "CAST(? AS INTEGER)",
  text: "CAST(COALESCE(?, X'') AS TEXT)",
  blob: "COALESCE(?, X'')",
  real: "?",
  null: "?"
}

const insertRows: {
  (table: TableContent): (sql: SqlStorage) => void
  (sql: SqlStorage, table: TableContent): void
} = dual(2, (sql: SqlStorage, { name, columns, rows }: TableContent): void => {
  if (!Columns.equivalence(columns, columnsFrom(sql, name))) refused("Approved DDL produced different columns.")
  const targets = A.join(A.map([rowidAlias(columns), ...columns], quote), ", ")
  for (const { rowid, cells } of rows) {
    const bindings = A.map(cells, ([kind, value]) => (kind === "text" ? textBytes(value) : value))
    const expressions = A.join(
      A.map(cells, ([kind]) => cellExpression[kind]),
      ", "
    )
    sql.exec(`INSERT INTO ${quote(name)} (${targets}) VALUES (CAST(? AS INTEGER), ${expressions})`, rowid, ...bindings)
  }
})

const applyContent: {
  (content: Content): (storage: DurableObjectStorage) => void
  (storage: DurableObjectStorage, content: Content): void
} = dual(2, (storage: DurableObjectStorage, content: Content): void => {
  const tables = A.filter(content.schema, isTable)
  const indexes = A.filter(content.schema, isIndex)
  for (const { ddl } of tables) storage.sql.exec(ddl)
  for (const table of content.tables) insertRows(storage.sql, table)
  for (const { ddl } of indexes) storage.sql.exec(ddl)
  for (const [key, value] of content.kv) storage.kv.put(key, value)
})

/**
 * Restore into an inert object. A nonempty object must already match in full. The captured alarm remains in the
 * snapshot even after restore, and the target's native alarm must be absent.
 *
 * @category programs
 */
export const restore: {
  /**
   * Data-last: the snapshot and its approved catalog digest first, then the storage to restore into.
   *
   * **Example** (Restoring one snapshot into a target given later)
   *
   * ```ts
   * import type { DurableObjectStorage } from "@cloudflare/workers-types"
   *
   * import { restore } from "./rehearsalStorage.ts"
   *
   * const digest = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
   * const restoreSnapshot = restore({ kv: [], schema: [], tables: [] }, digest)
   * const intoTarget = (storage: DurableObjectStorage) => restoreSnapshot(storage)
   * typeof intoTarget
   * // => "function"
   * ```
   */
  (snapshot: unknown, approvedSchemaSha256: string): (storage: DurableObjectStorage) => Effect.Effect<RestoreReceipt>
  /**
   * Data-first: the storage, the snapshot and its approved catalog digest.
   *
   * **Example** (Reading what a restore did)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { DurableObjectStorage } from "@cloudflare/workers-types"
   *
   * import { restore } from "./rehearsalStorage.ts"
   *
   * const restoreEmpty = Effect.fn("restoreEmpty")(function* (storage: DurableObjectStorage) {
   *   const digest = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
   *   const receipt = yield* restore(storage, { kv: [], schema: [], tables: [] }, digest)
   *   return receipt.disposition
   * })
   * typeof restoreEmpty
   * // => "function"
   * ```
   */
  (storage: DurableObjectStorage, snapshot: unknown, approvedSchemaSha256: string): Effect.Effect<RestoreReceipt>
} = dual(
  3,
  Effect.fn("Rehearsal.restore")(function* (
    storage: DurableObjectStorage,
    snapshot: unknown,
    approvedSchemaSha256: string
  ): Effect.fn.Return<RestoreReceipt> {
    const expected = validatedContent(snapshot)
    const expectedSchemaSha256 = yield* schemaSha256(expected.schema)
    if (expectedSchemaSha256 !== approvedSchemaSha256) refused("SQL catalog approval did not match.")
    const targetAlarm = yield* Effect.promise(() => storage.getAlarm())
    if (O.isSome(O.fromNullOr(targetAlarm))) refused("The rehearsal target already has a native alarm.")
    const expectedEncoding = encoded(expected)
    const receipt = storage.transactionSync((): RestoreReceipt => {
      const existing = contents(storage)
      if (encoded(existing) === expectedEncoding) {
        return { disposition: "already-restored" as const, counts: storageCounts(existing) }
      }
      if (A.isReadonlyArrayNonEmpty(existing.kv) || A.isReadonlyArrayNonEmpty(existing.schema))
        refused("The rehearsal target has different storage.")
      applyContent(storage, expected)
      const restored = contents(storage)
      if (encoded(restored) !== expectedEncoding) refused("The rehearsal target differs from the source snapshot.")
      return { disposition: "restored" as const, counts: storageCounts(restored) }
    })
    yield* Effect.promise(() => storage.sync())
    return receipt
  })
)
