/**
 * Keep each Witness field a Parquet column with the same physical type on every partition.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { DuckDBConnection } from "@duckdb/node-api"
import { DuckDBInstance } from "@duckdb/node-api"

import type { WitnessTable } from "@beep/agent-record-model/Witness"
import { WitnessRow, WitnessSession } from "@beep/agent-record-model/Witness"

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
  unread: { ...common, harness: string, file: string, reason: string }
} satisfies Record<WitnessTable | "claim", object>

const failed = (where: string) => (error: unknown) =>
  RebuildStopped.make({ reason: `Could not write ${where}: ${String(error)}` })

/** Open a private connection for reading or writing local Witness tables. */
export const openParquet = Effect.fn("Witness.openParquet")(function* (): Effect.fn.Return<
  DuckDBConnection,
  RebuildStopped,
  Scope.Scope
> {
  const unavailable = failed("the Witness tables")
  const db = yield* Effect.acquireRelease(
    Effect.tryPromise({ try: () => DuckDBInstance.create(":memory:", { threads: "1" }), catch: unavailable }),
    (db) => Effect.sync(() => db.closeSync())
  )
  return yield* Effect.acquireRelease(
    Effect.tryPromise({ try: () => db.connect(), catch: unavailable }),
    (connection) => Effect.sync(() => connection.closeSync())
  )
})
/** Write the encoded rows of one table to the staging file. */
export const writePartition = (args: {
  readonly connection: DuckDBConnection
  readonly table: keyof typeof columns
  readonly file: string
  readonly json: string
}) =>
  S.encodeEffect(S.fromJsonString(S.Unknown))(columns[args.table]).pipe(
    Effect.flatMap((structure) =>
      Effect.tryPromise({
        try: () =>
          args.connection.run(
            `COPY (SELECT unnest(from_json(value, '${structure}')) FROM json_each(?::JSON)) TO (?) (FORMAT PARQUET)`,
            [args.json, args.file]
          ),
        catch: failed(args.file)
      })
    ),
    Effect.asVoid
  )

const decodeRow = S.decodeUnknownEffect(S.fromJsonString(WitnessRow))

/**
 * Read session coverage rows by exact session ID or partition day.
 *
 * @category programs
 */
export const readBriefingSessions = Effect.fn("Witness.readBriefingSessions")(function* (input: {
  readonly tables: string
  readonly selection: { readonly session: string } | { readonly day: string }
}): Effect.fn.Return<ReadonlyArray<WitnessSession>, ViewStopped, Scope.Scope> {
  const unavailable = () =>
    ViewStopped.make({ reason: "Could not read briefing coverage from the local Witness tables." })
  const db = yield* openParquet().pipe(Effect.mapError(unavailable))
  const directory = pipe(input.tables, Str.replace(/\[/g, "[[]"), Str.replace(/\?/g, "[?]"), Str.replace(/\*/g, "[*]"))
  const glob = directory + "/session/date=*/*.parquet"
  const files = yield* Effect.tryPromise({
    try: () => db.runAndReadAll("SELECT file FROM glob(?) LIMIT 1", [glob]),
    catch: unavailable
  })
  if (files.currentRowCount === 0) return []
  const { selection } = input
  const result = yield* Effect.tryPromise({
    try: () =>
      db.runAndReadAll(
        "SELECT to_json(p)::VARCHAR FROM read_parquet(?, union_by_name=true, hive_partitioning=true) p WHERE " +
          ("day" in selection ? "CAST(p.date AS VARCHAR) = ?" : "p.session.sessionId = ?"),
        [glob, "day" in selection ? selection.day : selection.session]
      ),
    catch: unavailable
  })
  return yield* Effect.forEach(
    result.getRows(),
    (row) => S.decodeUnknownEffect(S.fromJsonString(WitnessSession))(row[0]).pipe(Effect.mapError(unavailable)),
    { concurrency: 1 }
  )
})

/** Read the four tables the viewer needs, filtering by exact session ID in DuckDB. */
export const readSessionWitness = Effect.fn("Witness.readSession")(function* (input: {
  readonly tables: string
  readonly sessionId: string
}): Effect.fn.Return<ReadonlyArray<WitnessRow>, ViewStopped, Scope.Scope> {
  const unavailable = () =>
    ViewStopped.make({
      reason: "Could not read the local Witness tables. If a rebuild is running, wait for it to finish and retry."
    })
  const connection = yield* openParquet().pipe(Effect.mapError(unavailable))
  const directory = pipe(input.tables, Str.replace(/\[/g, "[[]"), Str.replace(/\?/g, "[?]"), Str.replace(/\*/g, "[*]"))
  const parts = yield* Effect.forEach(
    ["session", "turn", "modelCall", "toolCall"] as const,
    (table) => {
      const glob = `${directory}/${table}/date=*/*.parquet`
      return Effect.tryPromise({
        try: () => connection.runAndReadAll("SELECT file FROM glob(?) LIMIT 1", [glob]),
        catch: unavailable
      }).pipe(
        Effect.flatMap((files) =>
          files.currentRowCount === 0
            ? Effect.succeed([])
            : Effect.tryPromise({
                try: () =>
                  connection.runAndReadAll(
                    "SELECT to_json(p)::VARCHAR FROM read_parquet(?, union_by_name=true, filename=true, file_row_number=true) p WHERE p.session.sessionId = ? ORDER BY filename, file_row_number",
                    [glob, input.sessionId]
                  ),
                catch: unavailable
              }).pipe(Effect.map((result) => result.getRows()))
        ),
        Effect.flatMap((rows) =>
          Effect.forEach(
            rows,
            (row) =>
              decodeRow(row[0]).pipe(
                Effect.mapError(unavailable),
                Effect.filterOrFail((decoded) => decoded.kind === table, unavailable)
              ),
            { concurrency: 1 }
          )
        )
      )
    },
    { concurrency: 1 }
  )
  return A.flatten(parts)
})
