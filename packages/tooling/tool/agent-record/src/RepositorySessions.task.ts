/**
 * Read session evidence for a single repository from the local Witness generation.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { WitnessSession } from "@beep/agent-record-model/Witness"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { openParquet } from "./Parquet.task.ts"

/**
 * Decode only the enrolled repository's session witnesses from one pinned table generation.
 *
 * @category programs
 */
export const repositorySessions = Effect.fn("Witness.repositorySessions")(function* (input: {
  readonly tables: string
  readonly repository: string
}): Effect.fn.Return<ReadonlyArray<WitnessSession>, ViewStopped, Scope.Scope> {
  const unavailable = () => ViewStopped.make({ reason: "The session Witness partition could not be read." })
  const db = yield* openParquet().pipe(Effect.mapError(unavailable))
  const directory = pipe(input.tables, Str.replace(/\[/g, "[[]"), Str.replace(/\?/g, "[?]"), Str.replace(/\*/g, "[*]"))
  const glob = directory + "/session/date=*/*.parquet"
  const files = yield* Effect.tryPromise({
    try: () => db.runAndReadAll("SELECT file FROM glob(?) LIMIT 1", [glob]),
    catch: unavailable
  })
  if (files.currentRowCount === 0) return []
  const result = yield* Effect.tryPromise({
    try: () =>
      db.runAndReadAll(
        "SELECT to_json(p)::VARCHAR FROM read_parquet(?, union_by_name=true) p WHERE p.repository = ? ORDER BY p.session.harness, p.session.sessionId",
        [glob, input.repository]
      ),
    catch: unavailable
  })
  return yield* Effect.forEach(
    result.getRows(),
    (row) => S.decodeUnknownEffect(S.fromJsonString(WitnessSession))(row[0]).pipe(Effect.mapError(unavailable)),
    { concurrency: 1 }
  )
})
