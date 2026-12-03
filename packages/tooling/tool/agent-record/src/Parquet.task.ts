/**
 * Keep each Witness field a Parquet column with the same physical type on every partition.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { DuckDBConnection } from "@duckdb/node-api"
import { DuckDBInstance } from "@duckdb/node-api"

import type { WitnessTable } from "@beep/agent-record-model/Witness"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"

const string = "VARCHAR"
const number = "BIGINT"
const setting = { kind: string, value: string }
const flag = { kind: string, value: "BOOLEAN" }
const common = { kind: string, parsedBy: string, evidence: [string] }
const session = { harness: string, sessionId: string }
const event = { ...common, session, turn: number, at: string }
const columns = {
  session: {
    ...common,
    session,
    writer: { person: string, machine: string, account: setting },
    repository: string,
    worktree: setting,
    branch: setting,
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
} satisfies Record<WitnessTable, object>

const failed = (where: string) => (error: unknown) =>
  RebuildStopped.make({ reason: `Could not write ${where}: ${String(error)}` })

/** One connection writes all of a rebuild's files before its scope closes. */
export const openWriter = Effect.fn("Witness.openWriter")(function* (): Effect.fn.Return<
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
  readonly table: WitnessTable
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
