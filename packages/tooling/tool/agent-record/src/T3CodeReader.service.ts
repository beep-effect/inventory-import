/**
 * Read the T3 Code event stream for enrolled projects using its SQLite change sequence.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import {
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

import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { T3Page, T3Thread, T3ThreadId, t3ThreadOf } from "./T3Capture.schema.ts"

const currentTable = "orchestration_v2_events"
const legacyTable = "orchestration_events"
const current = SqliteChanges.make({ table: currentTable, column: "sequence" })
const legacy = SqliteChanges.make({ table: legacyTable, column: "sequence" })
const snapshot = Rewritten.make({})
const captures = [current, legacy, snapshot]
const isLegacy = (capture: CaptureMethod) =>
  CaptureMethod.guards.SqliteChanges(capture) && capture.table === legacyTable
const threadFile = ({ id, source }: { readonly id: string; readonly source: Source }) => {
  if (CaptureMethod.guards.Rewritten(source.capture)) return `${id}.t3-state.json`
  return isLegacy(source.capture) ? `${id}.t3-legacy.json` : `${id}.t3.json`
}

const decodeRow = (row: Readonly<Record<string, unknown>>) =>
  R.map(row, (value, key) =>
    key === "payload_json" || key === "metadata_json"
      ? O.getOrElse(UnknownValue.FromJson.decodeUnknownOption(value), () => value)
      : value
  )
const scopeJson = S.Tuple([S.NonEmptyString, S.NonEmptyString]).pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
const enrolledThreads = `
  WITH enrolled AS (
    SELECT json_extract(value, '$[0]') AS clone, json_extract(value, '$[1]') AS repository
    FROM json_each(?)
  ), projects AS (
    SELECT p.project_id FROM projection_projects p
    JOIN enrolled e ON p.workspace_root = e.clone OR substr(p.workspace_root, 1, length(e.clone) + 1) = e.clone || '/'
    GROUP BY p.project_id HAVING min(e.repository) = ? AND max(e.repository) = ?
  ), threads AS (
    SELECT v.thread_id, v.created_at,
      nullif(coalesce(l.worktree_path, json_extract(v.payload_json, '$.worktreePath')), '') AS worktree_path,
      nullif(coalesce(l.branch, json_extract(v.payload_json, '$.branch')), '') AS branch
    FROM orchestration_v2_projection_threads v
    JOIN projects ON projects.project_id = v.project_id
    LEFT JOIN projection_threads l ON l.thread_id = v.thread_id AND l.project_id = v.project_id
    UNION ALL
    SELECT l.thread_id, l.created_at, nullif(l.worktree_path, ''), nullif(l.branch, '')
    FROM projection_threads l
    JOIN projects ON projects.project_id = l.project_id
    WHERE NOT EXISTS (SELECT 1 FROM orchestration_v2_projection_threads v WHERE v.thread_id = l.thread_id)
  )
`
const currentEvents = `
  SELECT * FROM orchestration_v2_events WHERE thread_id = ? AND sequence > ? ORDER BY sequence LIMIT 128
`
const legacyEvents = `
  SELECT * FROM orchestration_events WHERE aggregate_kind = 'thread' AND stream_id = ? AND sequence > ?
  ORDER BY sequence LIMIT 128
`

/**
 * Build a reader for an explicitly selected T3 Code state database.
 *
 * @category constructors
 */
export const makeT3CodeReader = (input: {
  readonly database: string
  readonly enrollment: LocalEnrollment
}): SourceReaderShape => {
  const { database, enrollment } = input
  const scope = A.flatMap(enrollment.repositories, ({ repository, clones }) =>
    A.map(clones, (clone) => [clone, repository] as const)
  )

  const failed = (reason: string) => SourceUnreadable.make({ file: database, reason })
  const readOnly = <Value>(use: (db: DatabaseSync) => Value): Effect.Effect<Value, SourceUnreadable> =>
    Effect.scoped(
      Effect.acquireUseRelease(
        Effect.try({
          try: () => new DatabaseSync(database, { readOnly: true }),
          catch: () => failed("could not open SQLite in read-only mode")
        }),
        (db) =>
          Effect.try({ try: () => use(db), catch: () => failed("could not read the T3 Code SQLite schema or rows") }),
        (db) => Effect.sync(() => db.close())
      )
    )

  const sources: SourceReaderShape["sources"] = (enrolled) =>
    Effect.succeed(
      A.flatMap(enrolled.repositories, (repository) =>
        A.map(captures, (capture) => Source.make({ harness: "T3Code", repository, root: database, capture }))
      )
    )

  const files: SourceReaderShape["files"] = Effect.fn("T3CodeReader.files")(function* (source): Effect.fn.Return<
    SourceFiles,
    SourceUnreadable
  > {
    const roots = yield* scopeJson
      .encodeEffect(scope)
      .pipe(Effect.mapError(() => failed("invalid enrolled clone roots")))
    const withEvents = CaptureMethod.match(source.capture, {
      Rewritten: () => "",
      SqliteChanges: () =>
        isLegacy(source.capture)
          ? "AND EXISTS (SELECT 1 FROM orchestration_events WHERE aggregate_kind = 'thread' AND stream_id = t.thread_id)"
          : "AND EXISTS (SELECT 1 FROM orchestration_v2_events WHERE thread_id = t.thread_id)",
      AppendOnly: () => "AND 0"
    })
    const rows = yield* readOnly((db) =>
      db
        .prepare(`${enrolledThreads} SELECT t.thread_id FROM threads t WHERE 1=1 ${withEvents} ORDER BY t.thread_id`)
        .all(roots, source.repository, source.repository)
    )
    const ids = A.filterMap(
      rows,
      Filter.fromPredicateOption((row) => T3ThreadId.decodeUnknownOption(row.thread_id))
    )
    return SourceFiles.make({
      files: A.map(ids, (row) => threadFile({ id: row, source })),
      unjudged: CaptureMethod.guards.Rewritten(source.capture) ? rows.length - ids.length : 0
    })
  })

  const read: SourceReaderShape["read"] = Effect.fn("T3CodeReader.read")(function* ({
    source,
    file,
    after
  }): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const roots = yield* scopeJson
      .encodeEffect(scope)
      .pipe(Effect.mapError(() => failed("invalid enrolled clone roots")))
    const id = t3ThreadOf(file)
    const whole = CaptureMethod.guards.Rewritten(source.capture)
    const previous = after.pipe(
      O.filter(Cursor.guards.Changes),
      O.map((cursor) => cursor.through),
      O.getOrElse(() => 0)
    )
    const result = yield* readOnly((db) => {
      db.exec("BEGIN")
      const thread = db
        .prepare(`${enrolledThreads} SELECT t.* FROM threads t WHERE t.thread_id = ?`)
        .get(roots, source.repository, source.repository, id)
      const events =
        thread === undefined || whole
          ? []
          : db.prepare(isLegacy(source.capture) ? legacyEvents : currentEvents).all(id, previous)
      const providerThreads =
        thread === undefined || !whole
          ? []
          : [
              ...db
                .prepare(`
            SELECT * FROM orchestration_v2_projection_provider_threads WHERE thread_id = ? ORDER BY provider_thread_id
          `)
                .all(id),
              ...db.prepare("SELECT * FROM projection_thread_sessions WHERE thread_id = ?").all(id)
            ]
      return { thread, events, providerThreads }
    })
    if (result.thread === undefined) return yield* failed("the thread no longer belongs to an enrolled project")
    const last = A.last(result.events)
    if (!whole && O.isNone(last)) return O.none()
    const thread = yield* T3Thread.decodeUnknownEffect(result.thread).pipe(
      Effect.mapError(() => failed("invalid T3 Code thread metadata"))
    )
    const cursor = yield* O.match(last, {
      onNone: () => Effect.succeed(WholeFile.make({})),
      onSome: (row): Effect.Effect<Cursor, SourceUnreadable> =>
        S.decodeUnknownEffect(S.Natural)(row.sequence).pipe(
          Effect.mapBoth({
            onSuccess: (through) => ChangeRange.make({ after: previous, through }),
            onFailure: () => failed("invalid T3 Code event sequence")
          })
        )
    })
    const text = yield* T3Page.encodeEffect(
      T3Page.make({
        thread,
        events: A.map(result.events, decodeRow),
        providerThreads: A.map(result.providerThreads, decodeRow)
      })
    ).pipe(Effect.mapError(() => failed("could not encode T3 Code evidence")))
    return O.some(
      Chunk.make({
        cursor,
        bytes: new TextEncoder().encode(text)
      })
    )
  })

  return { sources, files, read }
}
