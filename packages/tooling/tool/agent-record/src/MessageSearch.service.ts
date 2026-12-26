/**
 * Find messages by their words in the private table that a rebuild gathered on this machine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as Scope from "effect/Scope"

import type { DuckDBValue } from "@duckdb/node-api"

import { MessagesUnreadable } from "@beep/agent-record-model/AgentRecord"
import type { MessageQuery, MessageSearchShape } from "@beep/agent-record-model/MessageSearch"
import { FoundMessage, MessageCoverage, MessagesFound } from "@beep/agent-record-model/MessageSearch"
import { UnknownValue } from "@beep/schema/Wire"

import { sameLetters } from "./MessageLines.rules.ts"
import { messagesTable } from "./Messages.task.ts"
import { openParquet } from "./Parquet.task.ts"
import { refusedKeys, refusedSources } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"

const again = "Run `bun run beep agents build-briefings` to gather them again."

/** What failed is not repeated: the engine's own words can quote a message. */
const unreadable = () => MessagesUnreadable.make({ reason: `their table on this machine is damaged. ${again}` })

const absent = () =>
  MessagesUnreadable.make({
    reason:
      "none are gathered on this machine. Run `bun run beep agents build-briefings`, which gathers them, also after an erase took them away."
  })

/** One condition on a message, with the values it is bound to. */
interface Condition {
  readonly sql: string
  readonly values: ReadonlyArray<DuckDBValue>
}

/** A text as the search compares it: letters without case or accent, and any space or line break as one space. */
const plain = (text: string): string => {
  const letters = A.reduce(
    sameLetters,
    `strip_accents(lower(${text}))`,
    (sql, [from, to]) => `replace(${sql}, '${from}', '${to}')`
  )
  return String.raw`regexp_replace(${letters}, '[\s\p{Z}]+', ' ', 'g')`
}

/** The conditions a message has to meet. Every value is bound, so no character of a word acts as a pattern. */
const conditions = (query: MessageQuery): ReadonlyArray<Condition> => [
  ...A.map(query.words, (word) => ({
    sql: `contains(${plain("p.message.text")}, ${plain("?")})`,
    values: [word]
  })),
  ...A.getSomes([
    O.map(query.by, (kind) => ({ sql: "p.message.author.kind = ?", values: [kind] })),
    O.map(query.session, (session) => ({ sql: "p.message.session.sessionId = ?", values: [session] })),
    O.map(query.since, (since) => ({ sql: "p.message.at >= ?", values: [DateTime.formatIso(since)] }))
  ])
]

const senderKey =
  "concat_ws('/', lower(p.message.writer.person), p.message.writer.machine, p.message.session.harness, p.message.session.sessionId)"

/** Every other session that a message has behind it, by the harness of its own. */
const behindKeys = "list_transform(p.message.behind, lambda other: concat_ws('/', p.message.session.harness, other))"

const listed = `from_json(?::JSON, '["VARCHAR"]')`

/** The search as one statement, so that the total and the messages come from one reading of the table. */
const statement = (wanted: ReadonlyArray<Condition>): string =>
  "WITH hits AS NOT MATERIALIZED (SELECT p.thread, p.message FROM read_parquet(?) p " +
  `WHERE ${A.join(
    A.map(wanted, ({ sql }) => sql),
    " AND "
  )}) ` +
  "SELECT (SELECT count(*) FROM hits)::INTEGER AS total, to_json(h)::VARCHAR AS found FROM hits h " +
  "ORDER BY h.message.at DESC NULLS LAST, h.message.file, h.message.place DESC LIMIT ?"

/**
 * The search over the messages in one store's folder.
 *
 * **Details**
 *
 * A message of a session that the list refuses is neither given nor counted, and neither is one that names it or came
 * through it. The list matters where another machine erased the session, since an erase on this one removes the
 * table.
 *
 * @category constructors
 */
export const makeMessageSearch = Effect.fn("agents.makeMessageSearch")(function* (input: {
  readonly folder: string
  readonly refused: Pick<RefusedSessions, "entries">
}): Effect.fn.Return<MessageSearchShape, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const table = yield* messagesTable(input.folder)
  const find: MessageSearchShape["find"] = Effect.fn("MessageSearch.find")(function* (
    query
  ): Effect.fn.Return<MessagesFound, MessagesUnreadable, Scope.Scope> {
    const isThere = yield* fs.exists(table).pipe(Effect.mapError(unreadable))
    if (!isThere) return yield* absent()
    const connection = yield* openParquet().pipe(Effect.mapError(unreadable))
    const rowsOf = ({ sql, values }: Condition) =>
      Effect.tryPromise({
        try: () => connection.runAndReadAll(sql, A.copy(values)),
        catch: unreadable
      }).pipe(Effect.map((reader) => reader.getRowObjects()))
    const listing = ({ keys, sql }: { readonly keys: ReadonlyArray<string>; readonly sql: string }) =>
      UnknownValue.FromJson.encodeEffect(keys).pipe(
        Effect.mapBoth({ onFailure: unreadable, onSuccess: (list): Condition => ({ sql, values: [list] }) })
      )
    const wanted = [
      ...conditions(query),
      yield* listing({ keys: refusedKeys(input.refused), sql: `NOT list_contains(${listed}, ${senderKey})` }),
      yield* listing({ keys: refusedSources(input.refused), sql: `NOT list_has_any(${listed}, ${behindKeys})` })
    ]
    const notes = yield* rowsOf({
      sql: "SELECT decode(value) AS coverage FROM parquet_kv_metadata(?) WHERE decode(key) = 'coverage'",
      values: [table]
    })
    const rows = yield* rowsOf({
      sql: statement(wanted),
      values: [table, ...A.flatMap(wanted, ({ values }) => values), query.limit]
    })
    const coverage = yield* pipe(
      A.head(notes),
      O.map((row) => String(row.coverage)),
      Effect.fromOption(unreadable),
      Effect.flatMap(MessageCoverage.FromJson.decodeEffect),
      Effect.mapError(unreadable)
    )
    const messages = yield* Effect.forEach(rows, (row) => FoundMessage.FromJson.decodeEffect(String(row.found)), {
      concurrency: 1
    }).pipe(Effect.mapError(unreadable))
    return MessagesFound.make({
      total: O.match(A.head(rows), { onNone: () => 0, onSome: (row) => Number(row.total) }),
      messages,
      coverage
    })
  }, Effect.scoped)
  return { find }
})
