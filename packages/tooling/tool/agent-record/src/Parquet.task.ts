/**
 * Keep each Witness field a Parquet column with the same physical type on every partition.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { DuckDBConnection } from "@duckdb/node-api"
import { DuckDBInstance } from "@duckdb/node-api"

import type { WitnessTable } from "@beep/agent-record-model/Witness"
import { WitnessRow, WitnessSession } from "@beep/agent-record-model/Witness"
import { UnknownValue } from "@beep/schema/Wire"

import { RebuildStopped, ViewStopped } from "./AgentRecordTool.errors.ts"

const string = "VARCHAR"
const number = "BIGINT"
const setting = { kind: string, value: string }
const flag = { kind: string, value: "BOOLEAN" }
const common = { kind: string, parsedBy: string, evidence: [string] }
const session = { harness: string, sessionId: string }
const event = { ...common, session, turn: number, at: string }
const observation = {
  session,
  writer: { person: string, machine: string, account: setting },
  repository: string,
  root: string,
  file: string
}
const columns = {
  session: {
    ...common,
    session,
    writer: { person: string, machine: string, account: setting },
    repository: string,
    root: string,
    file: string,
    worktree: setting,
    branch: setting,
    briefingReads: { subjects: [{ kind: string, name: string }], complete: "BOOLEAN" },
    settings: {
      modelAsked: setting,
      modelAnswered: setting,
      effort: setting,
      ultracode: flag,
      fastMode: flag,
      harnessVersion: setting,
      route: setting
    },
    startedAt: string
  },
  claim: {
    kind: string,
    left: observation,
    right: observation,
    rule: { name: string, version: number },
    trust: string,
    evidence: [string]
  },
  turn: { ...event, role: string },
  modelCall: {
    ...event,
    model: setting,
    effort: setting,
    usage: { input: number, output: number, cacheRead: number, cacheWrite: number }
  },
  toolCall: { ...event, tool: string, failed: flag },
  skillUse: { ...event, skill: string },
  spawn: { ...event, child: string, agentType: setting },
  wait: { ...event, waited: number },
  compaction: event,
  unread: { ...common, harness: string, file: string, reason: string },
  message: {
    session,
    writer: { person: string, machine: string, account: setting },
    repository: string,
    file: string,
    place: number,
    at: string,
    author: { kind: string, sign: string },
    text: string,
    segment: string,
    bytes: { from: number, length: number },
    line: string,
    copiedFrom: { session: string, line: string },
    behind: [string],
    parsedBy: string
  }
} satisfies Record<WitnessTable | "claim" | "message", object>

/**
 * Open a private connection for reading or writing local tables, with settings of DuckDB's own where the work needs
 * them.
 *
 * @category layers
 */
export const openParquet = Effect.fn("Witness.openParquet")(function* (
  settings?: Readonly<Record<string, string>>
): Effect.fn.Return<DuckDBConnection, RebuildStopped, Scope.Scope> {
  const unavailable = RebuildStopped.fromError("the Witness tables")
  const db = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () => DuckDBInstance.create(":memory:", { ...settings, threads: "1" }),
      catch: unavailable
    }),
    (db) => Effect.sync(() => db.closeSync())
  )
  return yield* Effect.acquireRelease(
    Effect.tryPromise({ try: () => db.connect(), catch: unavailable }),
    (connection) => Effect.sync(() => connection.closeSync())
  )
})
/**
 * Write the encoded rows of one table to the staging file.
 *
 * @category programs
 */
export const writePartition = (args: {
  readonly connection: DuckDBConnection
  readonly table: keyof typeof columns
  readonly file: string
  readonly json: string
}) =>
  UnknownValue.FromJson.encodeEffect(columns[args.table]).pipe(
    Effect.flatMap((structure) =>
      Effect.tryPromise({
        try: () =>
          args.connection.run(
            `COPY (SELECT unnest(from_json(value, '${structure}')) FROM json_each(?::JSON)) TO (?) (FORMAT PARQUET)`,
            [args.json, args.file]
          ),
        catch: RebuildStopped.fromError(args.file)
      })
    ),
    Effect.asVoid
  )

/**
 * A path as part of a file pattern, in which nothing of it is read as a wildcard.
 *
 * @category converting
 */
export const inGlob = (path: string): string =>
  pipe(path, Str.replace(/\[/g, "[[]"), Str.replace(/\?/g, "[?]"), Str.replace(/\*/g, "[*]"))

const witnessGlob = ({ tables, table }: { readonly tables: string; readonly table: WitnessTable }) =>
  `${inGlob(tables)}/${table}/date=*/*.parquet`

const queryWitness = (input: {
  readonly connection: DuckDBConnection
  readonly glob: string
  readonly sql: string
  readonly parameter: string
  readonly unavailable: () => ViewStopped
}) =>
  Effect.tryPromise({
    try: () => input.connection.runAndReadAll("SELECT file FROM glob(?) LIMIT 1", [input.glob]),
    catch: input.unavailable
  }).pipe(
    Effect.flatMap((files) =>
      files.currentRowCount === 0
        ? Effect.succeed([])
        : Effect.tryPromise({
            try: () => input.connection.runAndReadAll(input.sql, [input.glob, input.parameter]),
            catch: input.unavailable
          }).pipe(Effect.map((rows) => rows.getRows()))
    )
  )

/**
 * Resolve the local directory from an override or the machine's default.
 *
 * @category programs
 */
export const localWitnessPointer = Effect.fn("Witness.localPointer")(function* (
  data: O.Option<string>
): Effect.fn.Return<string, Config.ConfigError, Path.Path> {
  const path = yield* Path.Path
  const directory = yield* O.match(data, {
    onSome: Effect.succeed,
    onNone: () => Config.String("HOME").pipe(Effect.map((home) => path.join(home, ".local", "share", "agent-record")))
  })
  return path.resolve(directory, "tables")
})

/**
 * Read session witnesses using one exact selector against a pinned generation.
 *
 * @category programs
 */
export const readWitnessSessions = Effect.fn("Witness.readSessions")(function* (input: {
  readonly tables: string
  readonly selection: { readonly session: string } | { readonly day: string } | { readonly repository: string }
  readonly unavailable: () => ViewStopped
}): Effect.fn.Return<ReadonlyArray<WitnessSession>, ViewStopped, Scope.Scope> {
  const { selection, unavailable } = input
  const connection = yield* openParquet().pipe(Effect.mapError(unavailable))
  const { predicate, parameter } =
    "day" in selection
      ? { predicate: "CAST(p.date AS VARCHAR) = ?", parameter: selection.day }
      : "repository" in selection
        ? {
            predicate: "p.repository = ? ORDER BY p.session.harness, p.session.sessionId",
            parameter: selection.repository
          }
        : { predicate: "p.session.sessionId = ?", parameter: selection.session }
  const rows = yield* queryWitness({
    connection,
    glob: witnessGlob({ tables: input.tables, table: "session" }),
    sql:
      "SELECT to_json(p)::VARCHAR FROM read_parquet(?, union_by_name=true, hive_partitioning=true) p WHERE " +
      predicate,
    parameter,
    unavailable
  })
  return yield* Effect.forEach(
    rows,
    (row) => WitnessSession.FromJson.decodeUnknownEffect(row[0]).pipe(Effect.mapError(unavailable)),
    { concurrency: 1 }
  )
})

/**
 * Read the four tables the viewer needs, filtering by exact session ID in DuckDB.
 *
 * @category programs
 */
export const readSessionWitness = Effect.fn("Witness.readSession")(function* (input: {
  readonly tables: string
  readonly sessionId: string
}): Effect.fn.Return<ReadonlyArray<WitnessRow>, ViewStopped, Scope.Scope> {
  const unavailable = () =>
    ViewStopped.make({
      reason: "Could not read the local Witness tables. If a rebuild is running, wait for it to finish and retry."
    })
  const connection = yield* openParquet().pipe(Effect.mapError(unavailable))
  const parts = yield* Effect.forEach(
    ["session", "turn", "modelCall", "toolCall"] as const,
    (table) =>
      queryWitness({
        connection,
        glob: witnessGlob({ tables: input.tables, table }),
        sql: "SELECT to_json(p)::VARCHAR FROM read_parquet(?, union_by_name=true, filename=true, file_row_number=true) p WHERE p.session.sessionId = ? ORDER BY filename, file_row_number",
        parameter: input.sessionId,
        unavailable
      }).pipe(
        Effect.flatMap((rows) =>
          Effect.forEach(
            rows,
            (row) =>
              WitnessRow.FromJson.decodeUnknownEffect(row[0]).pipe(
                Effect.mapError(unavailable),
                Effect.filterOrFail((decoded) => decoded.kind === table, unavailable)
              ),
            { concurrency: 1 }
          )
        )
      ),
    { concurrency: 1 }
  )
  return A.flatten(parts)
})
