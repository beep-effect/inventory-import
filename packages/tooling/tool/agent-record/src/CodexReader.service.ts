/**
 * Read the state and projected history stores of enrolled Codex threads.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import {
  AppendOnly,
  CaptureMethod,
  ChangeRange,
  Cursor,
  Rewritten,
  Source,
  SqliteChanges,
  WholeFile
} from "@beep/agent-record-model/Evidence"
import type { SourceReaderShape } from "@beep/agent-record-model/SourceReader"
import { Chunk, SourceFiles } from "@beep/agent-record-model/SourceReader"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { readLines } from "./CaptureFile.task.ts"
import { CodexPage, CodexThread, CodexThreadId, codexThreadOf } from "./CodexCapture.schema.ts"
import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"

const items = SqliteChanges.make({ table: "thread_items", column: "updated_at_ordinal" })
const turns = SqliteChanges.make({ table: "thread_turns", column: "rollout_end_ordinal" })
const realtime = SqliteChanges.make({ table: "thread_realtime_items", column: "rollout_ordinal" })
const state = Rewritten.make({})
const rollout = AppendOnly.make({})
const captures = [state, items, turns, realtime, rollout]
const scopeJson = S.Tuple([S.NonEmptyString, S.NonEmptyString]).pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

const selected = `EXISTS (
  SELECT count(*) FROM (
    SELECT json_extract(value, '$[0]') AS clone, json_extract(value, '$[1]') AS repository
    FROM json_each(?)
  ) WHERE threads.cwd = clone OR substr(threads.cwd, 1, length(clone) + 1) = clone || '/'
  HAVING min(repository) = ? AND max(repository) = ?
)`

const normalizedRow = (row: Readonly<Record<string, unknown>>) =>
  R.map(row, (value, key) =>
    key === "item_json" || key === "error_json"
      ? O.getOrElse(UnknownValue.FromJson.decodeUnknownOption(value), () => value)
      : value
  )

const historyQuery = (spec: { readonly table: string; readonly order: string }): string => `
  WITH changes AS (
    SELECT (${spec.order}) + 1 AS cursor FROM ${spec.table} WHERE thread_id = ?
    AND (${spec.order}) + 1 > ? GROUP BY cursor ORDER BY cursor LIMIT 128
  )
  SELECT *, (${spec.order}) + 1 AS capture_ordinal FROM ${spec.table} WHERE thread_id = ?
  AND (${spec.order}) + 1 BETWEEN (SELECT min(cursor) FROM changes) AND (SELECT max(cursor) FROM changes)
  ORDER BY capture_ordinal, rollout_ordinal
`
const queryFor = (capture: SqliteChanges) => {
  if (capture.table === items.table)
    return historyQuery({
      table: items.table,
      order: "max(rollout_ordinal, updated_at_ordinal)"
    })
  if (capture.table === turns.table)
    return historyQuery({
      table: turns.table,
      order: "coalesce(rollout_end_ordinal, rollout_ordinal)"
    })
  return historyQuery({ table: realtime.table, order: realtime.column })
}

/**
 * Build a reader for an explicitly selected Codex home.
 *
 * @category constructors
 */
export const makeCodexReader = Effect.fn("makeCodexReader")(function* (input: {
  readonly directory: string
  readonly enrollment: LocalEnrollment
}): Effect.fn.Return<SourceReaderShape, never, Path.Path | FileSystem.FileSystem> {
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const directory = input.directory
  const stateFile = path.join(directory, "state_5.sqlite")
  const historyFile = path.join(directory, "thread_history_1.sqlite")
  const scope = A.flatMap(input.enrollment.repositories, ({ repository, clones }) =>
    A.map(clones, (clone) => [clone, repository] as const)
  )
  const failed = (file: string) => (reason: string) => SourceUnreadable.make({ file, reason })
  const encodedScope = scopeJson
    .encodeEffect(scope)
    .pipe(Effect.mapError(() => failed(stateFile)("invalid enrolled clone roots")))

  const readOnly =
    (file: string) =>
    <Value>(use: (db: DatabaseSync) => Value): Effect.Effect<Value, SourceUnreadable> =>
      Effect.scoped(
        Effect.acquireUseRelease(
          Effect.try({
            try: () => new DatabaseSync(file, { readOnly: true }),
            catch: () => failed(file)("could not open Codex SQLite in read-only mode")
          }),
          (db) =>
            Effect.try({
              try: () => use(db),
              catch: () => failed(file)("could not read the Codex SQLite schema or rows")
            }),
          (db) => Effect.sync(() => db.close())
        )
      )

  const readRollout = Effect.fn("CodexReader.readRollout")(function* (input: {
    readonly recorded: unknown
    readonly id: string
    readonly after: O.Option<Cursor>
  }): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const { recorded, id, after } = input
    const file = S.decodeUnknownOption(S.NonEmptyString)(recorded)
    if (O.isNone(file)) return O.none()
    if (!path.isAbsolute(file.value)) return yield* failed(stateFile)("a Codex rollout path was not absolute")
    const absolute = path.normalize(file.value)
    const under = [path.join(directory, "sessions"), path.join(directory, "archived_sessions")]
    if (
      !A.some(under, (root) => Str.startsWith(`${root}/`)(absolute)) ||
      !Str.endsWith(`-${id}.jsonl`)(path.basename(absolute))
    )
      return yield* failed(stateFile)("a Codex rollout path did not match the scoped thread")
    const from = after.pipe(
      O.filter(Cursor.guards.Bytes),
      O.map((cursor) => cursor.to),
      O.getOrElse(() => 0)
    )
    const exists = yield* fs
      .exists(absolute)
      .pipe(Effect.mapError(() => failed(absolute)("could not inspect the Codex rollout")))
    if (!exists) return O.none()
    const real = yield* fs
      .realPath(absolute)
      .pipe(Effect.mapError(() => failed(absolute)("could not resolve the Codex rollout")))
    if (real !== absolute) return yield* failed(absolute)("the Codex rollout path contains a symbolic link")
    return yield* readLines({ file: real, from }).pipe(Effect.provideService(FileSystem.FileSystem, fs))
  })
  const sources: SourceReaderShape["sources"] = (enrollment) =>
    Effect.succeed(
      A.flatMap(enrollment.repositories, (repository) =>
        A.map(captures, (capture) => Source.make({ harness: "Codex", repository, root: input.directory, capture }))
      )
    )

  const files: SourceReaderShape["files"] = Effect.fn("CodexReader.files")(function* (source): Effect.fn.Return<
    SourceFiles,
    SourceUnreadable
  > {
    const roots = yield* encodedScope
    const suffix = CaptureMethod.match(source.capture, {
      SqliteChanges: (method) => `${method.table}.json`,
      Rewritten: () => "state.json",
      AppendOnly: () => "rollout.jsonl"
    })
    const rows = yield* readOnly(stateFile)((db) =>
      db
        .prepare(`SELECT id FROM threads WHERE ${selected} ORDER BY id`)
        .all(roots, source.repository, source.repository)
    )
    const ids = A.filterMap(rows, (row) => CodexThreadId.decodeUnknownResult(row.id))
    return SourceFiles.make({
      files: A.map(ids, (id) => `${id}.codex-${suffix}`),
      unjudged: CaptureMethod.guards.Rewritten(source.capture) ? rows.length - ids.length : 0
    })
  })

  const read: SourceReaderShape["read"] = Effect.fn("CodexReader.read")(function* ({
    source,
    file,
    after
  }): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const roots = yield* encodedScope
    const id = codexThreadOf(file)
    const method = source.capture
    const metadata = yield* readOnly(stateFile)((db) => {
      db.exec("BEGIN")
      const recorded = db
        .prepare(`
          SELECT *, coalesce(created_at_ms, created_at * 1000) AS created_at_ms FROM threads WHERE id = ? AND ${selected}
        `)
        .get(id, roots, source.repository, source.repository)
      const edges =
        recorded === undefined || !CaptureMethod.guards.Rewritten(method)
          ? []
          : db
              .prepare(`
          SELECT parent_thread_id, child_thread_id, status
          FROM thread_spawn_edges WHERE parent_thread_id = ?
          AND child_thread_id IN (SELECT id FROM threads WHERE ${selected}) ORDER BY child_thread_id
        `)
              .all(id, roots, source.repository, source.repository)
      return { recorded, edges }
    })
    const { recorded, edges } = metadata
    if (recorded === undefined) return yield* failed(stateFile)("the thread no longer belongs to an enrolled clone")
    if (CaptureMethod.guards.AppendOnly(method))
      return yield* readRollout({ recorded: recorded.rollout_path, id, after })
    const thread = yield* CodexThread.decodeUnknownEffect(recorded).pipe(
      Effect.mapError(() => failed(stateFile)("invalid Codex thread metadata"))
    )
    const priorCursor = O.getOrUndefined(after)
    const previous = priorCursor !== undefined && Cursor.guards.Changes(priorCursor) ? priorCursor.through : 0
    const rows = CaptureMethod.guards.SqliteChanges(method)
      ? yield* readOnly(historyFile)((db) => db.prepare(queryFor(method)).all(id, previous, id))
      : [recorded, ...edges]
    if (!A.isReadonlyArrayNonEmpty(rows)) return O.none()
    const cursor = yield* CaptureMethod.match(method, {
      SqliteChanges: () =>
        S.decodeUnknownEffect(S.Natural)(A.lastNonEmpty(rows).capture_ordinal).pipe(
          Effect.mapBoth({
            onSuccess: (through) => ChangeRange.make({ after: previous, through }),
            onFailure: () => failed(historyFile)("invalid Codex change ordinal")
          })
        ),
      Rewritten: (): Effect.Effect<Cursor, SourceUnreadable> => Effect.succeed(WholeFile.make({})),
      AppendOnly: () => Effect.fail(failed(stateFile)("unsupported Codex capture method"))
    })
    const text = yield* CodexPage.encodeEffect(CodexPage.make({ thread, rows: A.map(rows, normalizedRow) })).pipe(
      Effect.mapError(() => failed(stateFile)("could not encode Codex evidence"))
    )
    return O.some(Chunk.make({ cursor, bytes: new TextEncoder().encode(text) }))
  })

  return { sources, files, read }
})
