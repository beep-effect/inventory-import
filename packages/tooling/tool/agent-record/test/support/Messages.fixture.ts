/**
 * Leave invented transcripts for a rebuild, and read its table of messages as a test wants to compare it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { MessageCoverage } from "@beep/agent-record-model/MessageSearch"
import type { RebuildStopped } from "@beep/agent-record/AgentRecordTool"
import { UnknownValue } from "@beep/schema/Wire"

import { messagesTable } from "../../src/Messages.task.ts"
import { openParquet } from "../../src/Parquet.task.ts"
import { runNamed } from "./Queue.fixture.ts"
import { part, store } from "./Stored.fixture.ts"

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

/** In how many groups a store's folder holds its messages. Each group was in memory as a whole when it was written. */
export const groupsKept = Effect.fnUntraced(function* (
  folder: string
): Effect.fn.Return<number, RebuildStopped, Path.Path | Scope.Scope> {
  const table = yield* messagesTable(folder)
  const connection = yield* openParquet()
  const rows = yield* Effect.promise(() =>
    connection.runAndReadAll("SELECT count(DISTINCT row_group_id)::INTEGER AS groups FROM parquet_metadata(?)", [table])
  )
  return A.reduce(rows.getRowObjects(), 0, (sum, { groups }) => sum + Number(groups))
})

type Unkept = PlatformError.PlatformError | S.SchemaError | RebuildStopped

interface Copied {
  readonly sessionId: string
  readonly messageUuid: string
}

/** What a person typed at the prompt. The line has no id where none is given, as in some old transcripts. */
export const typed = (input: {
  readonly session: string
  readonly uuid?: string
  readonly says: string
  readonly from?: Copied
  readonly at?: string
}) => ({
  type: "user",
  sessionId: input.session,
  entrypoint: "cli",
  timestamp: input.at ?? "2031-01-01T00:00:00Z",
  message: { role: "user", content: input.says },
  ...(input.uuid === undefined ? {} : { uuid: input.uuid }),
  ...(input.from === undefined ? {} : { forkedFrom: input.from })
})

/** Leave each transcript in the outbox as a run of its own. */
export const keep = Effect.fnUntraced(function* (input: {
  readonly data: string
  readonly files: ReadonlyArray<{ readonly file: string; readonly lines: ReadonlyArray<object | string> }>
}): Effect.fn.Return<void, Unkept, Digest.Digest | FileSystem.FileSystem | Path.Path> {
  yield* Effect.forEach(
    input.files,
    Effect.fnUntraced(function* (
      { file, lines },
      index
    ): Effect.fn.Return<void, Unkept, Digest.Digest | FileSystem.FileSystem | Path.Path> {
      const texts = yield* Effect.forEach(
        lines,
        (line) => (Str.isString(line) ? Effect.succeed(line) : UnknownValue.FromJson.encodeEffect(line)),
        { concurrency: 1 }
      )
      const { segment, bytes } = yield* part({ file, text: `${A.join(texts, "\n")}\n`, from: 0 })
      yield* store({ data: input.data, run: runNamed(index + 1), machine: "one", segment, stored: bytes })
    }),
    { concurrency: 1, discard: true }
  )
})
