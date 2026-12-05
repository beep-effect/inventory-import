/**
 * Portable, bounded storage for an isolated staging Durable Object rehearsal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DurableObjectStorage, SqlStorage, SqlStorageValue } from "@cloudflare/workers-types"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"
import { encodeRehearsalSnapshot, rehearsalSnapshotByteLimit } from "./rehearsalEnvelope.ts"

const maxEntries = 4096
const maxRows = 4096
const maxSchemaEntries = 64
const maxColumns = 64
const kvPageSize = 8
const utf8 = new TextEncoder()

// literal-case: SQLite schema table object types
const Kind = S.Literals(["table", "index"])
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
const RealNumber = S.Number.check(
  S.makeFilter((value) => !Number.isNaN(value), { description: "A SQLite REAL value." })
)
const TextHex = S.String.check(
  S.isPattern(/^(?:[0-9A-F]{2})*(?![\s\S])/, { description: "The uppercase hexadecimal bytes of a SQLite text value." })
)
const Cell = S.Union([
  // literal-case: the existing SQLite snapshot cell encoding
  S.Tuple([S.tag("null"), S.Null]).annotateKey({ description: "A SQLite NULL." }),
  // literal-case: the existing SQLite snapshot cell encoding
  S.Tuple([S.tag("integer"), IntegerText]).annotateKey({ description: "A full-width SQLite INTEGER." }),
  // literal-case: the existing SQLite snapshot cell encoding
  S.Tuple([S.tag("real"), RealNumber]).annotateKey({ description: "A SQLite REAL." }),
  // literal-case: the existing SQLite snapshot cell encoding
  S.Tuple([S.tag("text"), TextHex]).annotateKey({ description: "The exact bytes of a SQLite TEXT value." }),
  // literal-case: the existing SQLite snapshot cell encoding
  S.Tuple([S.tag("blob"), S.instanceOf(ArrayBuffer)]).annotateKey({ description: "A SQLite BLOB." })
]).pipe(withStatics((schema) => ({ is: S.is(schema) })))
const SqlRow = S.Struct({
  rowid: IntegerText.annotateKey({ description: "The exact signed SQLite rowid as decimal text." }),
  cells: S.Array(Cell.annotateKey({ description: "One SQLite cell in column order." })).annotateKey({
    description: "The row's SQLite cells."
  })
})
const SqlIdentifier = S.NonEmptyString.check(
  S.makeFilter((value) => !value.includes("\0"), { description: "A SQLite identifier without NUL." })
)
const Columns = S.Array(SqlIdentifier.annotateKey({ description: "One stored column name." }))
  .check(S.isMinLength(1), S.isMaxLength(maxColumns))
  .pipe(
    withStatics((schema) => ({
      is: S.is(schema),
      equivalence: S.toEquivalence(schema)
    }))
  )
const SqlTable = S.Struct({
  name: SqlIdentifier.annotateKey({ description: "The table name." }),
  columns: Columns.annotateKey({ description: "All stored column names in schema order." }),
  rows: S.Array(SqlRow.annotateKey({ description: "One row including its original rowid." })).annotateKey({
    description: "Rows in ascending signed rowid order."
  })
})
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
const SqlObject = S.Struct({
  type: Kind.annotateKey({ description: "A rowid table or explicit index." }),
  name: UserSqlIdentifier.annotateKey({ description: "The SQLite catalog object name." }),
  table: UserSqlIdentifier.annotateKey({ description: "The table owning the object." }),
  ddl: PortableDdl.annotateKey({ description: "The exact SQL stored in the SQLite catalog." })
})
  .check(
    S.makeFilter(
      ({ type, name, table, ddl }) => (type === "table" ? name === table && tableDdl.test(ddl) : indexDdl.test(ddl)),
      {
        description: "A user table or explicit index with matching CREATE syntax."
      }
    )
  )
  .pipe(withStatics((schema) => ({ is: S.is(schema) })))
const TableNames = S.Array(S.String).pipe(withStatics((schema) => ({ equivalence: S.toEquivalence(schema) })))
const Snapshot = S.Struct({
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
}).pipe(
  $I.annotate("RehearsalStorageSnapshot", { description: "The coherent storage of one source object." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * A coherent, bounded snapshot of one source object's storage.
 *
 * @category models
 */
export type RehearsalStorageSnapshot = typeof Snapshot.Type

class Refused extends S.TaggedError<Refused, { readonly brand: unique symbol }>($I.id("RehearsalStorageRefused"))(
  "RehearsalStorageRefused",
  { message: S.String.annotateKey({ description: "A refusal that contains no stored data." }) },
  { description: "Storage could not be copied faithfully and safely." }
) {}

function refused(message: string): never {
  // Convert the typed refusal at the native callback boundary so transactionSync rolls back SQL and KV.
  return Result.getOrThrowWith(Result.fail(Refused.make({ message })), (failure) => failure)
}

const encoded = (value: unknown): string =>
  Result.getOrThrowWith(encodeRehearsalSnapshot(value), () =>
    Refused.make({ message: "Storage contains an unsupported value or exceeds the rehearsal size limit." })
  )

const bounded =
  (remaining = rehearsalSnapshotByteLimit) =>
  (value: unknown) => {
    remaining -= utf8.encode(encoded(value)).byteLength
    if (remaining < 0) refused("Object exceeds the rehearsal size limit.")
  }

type SqlTable = typeof SqlTable.Type
type Cell = typeof Cell.Type
type SqlObject = typeof SqlObject.Type
type Content = Pick<RehearsalStorageSnapshot, "kv" | "schema" | "tables">
type ContentStorage = Pick<DurableObjectStorage, "kv" | "sql">
type CaptureStorage = ContentStorage & Pick<DurableObjectStorage, "getAlarm" | "getCurrentBookmark">

const quote = (name: string) => `"${Str.replaceAll(name, '"', '""')}"`
const rowidNames = ["rowid", "_rowid_", "oid"]
const rowidAlias = (columns: ReadonlyArray<string>): string =>
  rowidNames.find((alias) => columns.every((column) => Str.toLowerCase(column) !== alias)) ??
  refused("The table shadows all SQLite rowid aliases.")

const validateSchema = (schema: ReadonlyArray<SqlObject>) => {
  if (schema.length > maxSchemaEntries) refused("Object has too many SQL catalog entries.")
  if (!schema.every(SqlObject.is)) refused("The object contains unsupported SQL schema.")
}

const schemaFrom = (sql: SqlStorage): ReadonlyArray<SqlObject> => {
  const schema = []
  const entries = sql.exec<{
    readonly type: string
    readonly name: string
    readonly table: string
    readonly ddl: string | null
  }>(
    `SELECT type, name, tbl_name AS "table", sql AS ddl FROM sqlite_master
     WHERE NOT (type = 'table' AND lower(name) IN ('_cf_kv', '__cf_kv'))
       AND NOT (type = 'index' AND sql IS NULL AND lower(substr(name, 1, 17)) = 'sqlite_autoindex_')
     ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name COLLATE BINARY
     LIMIT ?`,
    maxSchemaEntries + 1
  )
  for (const entry of entries) {
    if (!SqlObject.is(entry)) refused("The object contains unsupported SQL schema.")
    schema.push(entry)
  }
  if (schema.length > maxSchemaEntries) refused("Object has too many SQL catalog entries.")
  return schema
}

const columnsFrom = (sql: SqlStorage, name: string): ReadonlyArray<string> => {
  const declared = sql
    .exec<{ readonly name: string }>("SELECT name FROM pragma_table_info(?) ORDER BY cid LIMIT ?", name, maxColumns + 1)
    .toArray()
    .map((column) => column.name)
  const visible = sql.exec(`SELECT * FROM ${quote(name)} LIMIT 0`).columnNames
  if (!Columns.is(declared) || !Columns.equivalence(declared, visible)) {
    refused("The object contains unsupported SQL columns.")
  }
  return declared
}

const rowFrom = ([rowid, ...data]: ReadonlyArray<SqlStorageValue>): typeof SqlRow.Type => {
  if (!IntegerText.is(rowid)) refused("A stored SQLite rowid could not be preserved.")
  const cells = A.chunksOf(data, 2).map((cell) =>
    Cell.is(cell) ? cell : refused("A stored SQLite value could not be preserved.")
  )
  return { rowid, cells }
}

const tableFrom = (sql: SqlStorage, name: string, countRow: () => void, spend: (value: unknown) => void): SqlTable => {
  const columns = columnsFrom(sql, name)
  spend(columns)
  const rowid = `captured.${quote(rowidAlias(columns))}`
  // A projection preserves SQLite int64 and text bytes without crossing a lossy JavaScript number or string.
  const projections = columns.map((column) => {
    const id = quote(column)
    return `typeof(${id}), CASE typeof(${id}) WHEN 'integer' THEN CAST(${id} AS TEXT) WHEN 'text' THEN hex(${id}) ELSE ${id} END`
  })
  const cursor = sql.exec(
    `SELECT CAST(${rowid} AS TEXT), ${projections.join(", ")} FROM ${quote(name)} AS captured ORDER BY ${rowid} LIMIT ?`,
    maxRows + 1
  )
  const rows = []
  for (const raw of cursor.raw()) {
    countRow()
    const row = rowFrom(raw)
    spend(row)
    rows.push(row)
  }
  return { name, columns, rows }
}

function* kvEntries(kv: ContentStorage["kv"]) {
  let startAfter: string | undefined
  for (;;) {
    const page = Array.from(kv.list({ limit: kvPageSize, ...(startAfter === undefined ? {} : { startAfter }) }))
    yield* page
    if (page.length < kvPageSize) return
    startAfter = page.at(-1)?.[0]
  }
}

const kvFrom = (store: ContentStorage["kv"], spend: (value: unknown) => void): Content["kv"] => {
  const kv: Array<Content["kv"][number]> = []
  let previous: string | undefined
  for (const entry of kvEntries(store)) {
    const [key, value] = entry
    if (key === previous || value === undefined) refused("A stored key or value could not be preserved.")
    if (kv.length >= maxEntries) refused("Object has too many KV entries.")
    spend(entry)
    kv.push(entry)
    previous = key
  }
  return kv
}

const contents = (storage: ContentStorage): Content => {
  const spend = bounded()
  const schema = schemaFrom(storage.sql)
  spend(schema)
  let rowCount = 0
  const countRow = () => {
    rowCount += 1
    if (rowCount > maxRows) refused("Object has too many SQL rows.")
  }
  const tables = schema
    .filter((entry) => entry.type === "table")
    .map(({ name }) => tableFrom(storage.sql, name, countRow, spend))
  return { kv: kvFrom(storage.kv, spend), schema, tables }
}

/**
 * Read the source only. Refuse a read that straddles a storage change or exceeds the portable limits.
 *
 * @category helpers
 */
export const capture = async (storage: CaptureStorage): Promise<RehearsalStorageSnapshot> => {
  const bookmark = await storage.getCurrentBookmark()
  const nativeAlarmMs = await storage.getAlarm()
  const snapshot = { ...contents(storage), bookmark, nativeAlarmMs }
  const finalAlarm = await storage.getAlarm()
  const finalBookmark = await storage.getCurrentBookmark()
  if (bookmark !== finalBookmark || nativeAlarmMs !== finalAlarm) refused("Source storage changed during capture.")
  if (!Snapshot.is(snapshot)) refused("Source storage could not be represented faithfully.")
  encoded(snapshot)
  return snapshot
}

/**
 * Hash the exact serialized SQL catalog for an independently provisioned operator approval.
 *
 * @category helpers
 */
export const schemaSha256 = async (schema: RehearsalStorageSnapshot["schema"]): Promise<string> => {
  validateSchema(schema)
  const entries = schema.map(({ type, name, table, ddl }) => [type, name, table, ddl])
  const digest = await crypto.subtle.digest("SHA-256", utf8.encode(encoded(entries)))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

/**
 * Count entries, user tables and SQL rows without exposing their contents.
 *
 * @category helpers
 */
export const storageCounts = (snapshot: Content) => ({
  kvEntries: snapshot.kv.length,
  sqlTables: snapshot.tables.length,
  sqlRows: snapshot.tables.reduce((total, table) => total + table.rows.length, 0)
})

const validateStorageMembership = ({ kv, schema, tables }: Content): void => {
  const catalogNames = schema.filter(({ type }) => type === "table").map(({ name }) => name)
  const tableNames = tables.map(({ name }) => name)
  if (!TableNames.equivalence(catalogNames, tableNames) || kv.some(([, value]) => value === undefined)) {
    refused("The snapshot's storage does not match its schema.")
  }
  for (const { columns, rows } of tables) {
    rowidAlias(columns)
    if (rows.some(({ cells }) => cells.length !== columns.length)) refused("Snapshot contains an invalid SQL row.")
  }
}

const validatedContent = (input: unknown): Content => {
  if (!Snapshot.is(input)) refused("Invalid rehearsal storage snapshot.")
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

const insertRows = (sql: SqlStorage, { name, columns, rows }: SqlTable) => {
  if (!Columns.equivalence(columns, columnsFrom(sql, name))) refused("Approved DDL produced different columns.")
  const targets = [rowidAlias(columns), ...columns].map(quote).join(", ")
  for (const { rowid, cells } of rows) {
    const bindings = cells.map(([kind, value]) => (kind === "text" ? textBytes(value) : value))
    const expressions = cells.map(([kind]) => cellExpression[kind]).join(", ")
    sql.exec(`INSERT INTO ${quote(name)} (${targets}) VALUES (CAST(? AS INTEGER), ${expressions})`, rowid, ...bindings)
  }
}

const applyContent = (storage: DurableObjectStorage, content: Content): void => {
  const tables = content.schema.filter(({ type }) => type === "table")
  const indexes = content.schema.filter(({ type }) => type === "index")
  for (const { ddl } of tables) storage.sql.exec(ddl)
  for (const table of content.tables) insertRows(storage.sql, table)
  for (const { ddl } of indexes) storage.sql.exec(ddl)
  for (const [key, value] of content.kv) storage.kv.put(key, value)
}

/**
 * Restore into an inert object. A nonempty object must already match in full. The captured alarm remains in the
 * snapshot even after restore, and the target's native alarm must be absent.
 *
 * @category helpers
 */
export const restore = async (storage: DurableObjectStorage, input: unknown, approvedSchemaSha256: string) => {
  const expected = validatedContent(input)
  if ((await schemaSha256(expected.schema)) !== approvedSchemaSha256) refused("SQL catalog approval did not match.")
  if ((await storage.getAlarm()) !== null) refused("The rehearsal target already has a native alarm.")
  const expectedEncoding = encoded(expected)
  const receipt = storage.transactionSync(() => {
    const existing = contents(storage)
    if (encoded(existing) === expectedEncoding) {
      return { disposition: "already-restored" as const, counts: storageCounts(existing) }
    }
    if (existing.kv.length !== 0 || existing.schema.length !== 0) refused("The rehearsal target has different storage.")
    applyContent(storage, expected)
    const restored = contents(storage)
    if (encoded(restored) !== expectedEncoding) refused("The rehearsal target differs from the source snapshot.")
    return { disposition: "restored" as const, counts: storageCounts(restored) }
  })
  await storage.sync()
  return receipt
}
