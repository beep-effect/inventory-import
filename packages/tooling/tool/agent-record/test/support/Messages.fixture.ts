/**
 * Read a table of messages as a test wants to compare it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Path from "effect/Path"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { MessageCoverage } from "@beep/agent-record-model/MessageSearch"
import type { RebuildStopped } from "@beep/agent-record/AgentRecordTool"

import { messagesTable } from "../../src/Messages.task.ts"
import { openParquet } from "../../src/Parquet.task.ts"

/** The thread, session and words of each message in a store's folder, in the order of the sessions and their lines. */
export const messagesKept = Effect.fnUntraced(function* (
  folder: string
): Effect.fn.Return<ReadonlyArray<ReadonlyArray<unknown>>, RebuildStopped, Path.Path | Scope.Scope> {
  const table = yield* messagesTable(folder)
  const connection = yield* openParquet()
  const rows = yield* Effect.promise(() =>
    connection.runAndReadAll(
      "SELECT thread, message.session.sessionId, message.text FROM read_parquet(?) ORDER BY 2, message.place",
      [table]
    )
  )
  return rows.getRows()
})

/** What a store's folder says is missing from its messages. */
export const coverageKept = Effect.fnUntraced(function* (
  folder: string
): Effect.fn.Return<MessageCoverage, RebuildStopped | S.SchemaError, Path.Path | Scope.Scope> {
  const table = yield* messagesTable(folder)
  const connection = yield* openParquet()
  const rows = yield* Effect.promise(() =>
    connection.runAndReadAll(
      "SELECT decode(value) AS coverage FROM parquet_kv_metadata(?) WHERE decode(key) = 'coverage'",
      [table]
    )
  )
  const [text] = A.map(rows.getRowObjects(), ({ coverage }) => String(coverage))
  return yield* MessageCoverage.FromJson.decodeEffect(text ?? "")
})
