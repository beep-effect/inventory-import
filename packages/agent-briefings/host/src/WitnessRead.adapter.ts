/**
 * Download only the authorized current generation into a private directory owned by the command.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import type { Briefing, BriefingSubject } from "@beep/agent-record-model/Briefing"
import type { RepositoryName } from "@beep/agent-record-model/Common"
import { IngestApi } from "@beep/agent-record-model/IngestApi"
import { WitnessPartition } from "@beep/agent-record-model/WitnessReadApi"
import type { WitnessSqlResult, WitnessSqlShape } from "@beep/agent-record-model/WitnessSql"
import { WitnessSql, WitnessSqlRefused } from "@beep/agent-record-model/WitnessSql"
import { materializeWitnessSnapshot } from "@beep/duckdb/WitnessSnapshot"
import { witnessSqlLayer } from "@beep/duckdb/WitnessSql"

const unavailable = () =>
  WitnessSqlRefused.make({
    reason: "Could not read this repository's Witness snapshot. Check enrollment, the worker, and the read token."
  })
const restart = () =>
  WitnessSqlRefused.make({ reason: "The Witness generation changed. Restart the MCP server to open it." })

/**
 * Wait for {@link materializeWitnessSnapshot} to build the authorized repository snapshot before accepting SQL.
 * Check that the generation is still current before passing each local query to {@link WitnessSql}.
 * For a {@link BriefingSubject}, fetch the {@link Briefing} from the worker for that same generation.
 *
 * @category programs
 */
export const openWitness = Effect.fn("witness.open")(function* (input: {
  readonly repository: RepositoryName
  readonly worker: string
  readonly token: Redacted.Redacted<string>
}): Effect.fn.Return<
  WitnessSqlShape & {
    readonly briefing: (subject: BriefingSubject) => Effect.Effect<Briefing, WitnessSqlRefused>
  },
  WitnessSqlRefused,
  FileSystem.FileSystem | Path.Path | HttpClient.HttpClient | Scope.Scope
> {
  const http = yield* HttpClient.HttpClient
  const client = yield* HttpApiClient.makeWith(IngestApi, {
    baseUrl: input.worker,
    httpClient: http.pipe(HttpClient.mapRequest(HttpClientRequest.bearerToken(input.token)))
  })
  const witness = client.witness
  const current = witness.current({ query: { repository: input.repository } }).pipe(Effect.mapError(unavailable))
  const published = yield* current
  const active = O.fromUndefinedOr(published.generation)
  if (O.isNone(active)) return yield* WitnessSqlRefused.make({ reason: "No Witness generation has been published." })
  const generation = active.value
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.mapError(unavailable))
  const tables = path.join(root, "tables")
  const snapshot = path.join(root, "witness.duckdb")
  yield* fs.makeDirectory(tables).pipe(Effect.mapError(unavailable))
  let cursor = O.none<string>()
  do {
    const query = { repository: input.repository, generation }
    const page = yield* witness
      .list({ query: O.match(cursor, { onNone: () => query, onSome: (cursor) => ({ ...query, cursor }) }) })
      .pipe(Effect.mapError(unavailable))
    for (const key of page.keys) {
      const [table, ...remaining] = Str.split(key, "/")
      const entry = yield* WitnessPartition.decodeUnknownEffect({ table, partition: A.join(remaining, "/") }).pipe(
        Effect.mapError(unavailable)
      )
      const target = path.join(tables, entry.table, entry.partition)
      const bytes = yield* witness
        .read({ query: Struct.assign({ repository: input.repository, generation }, entry) })
        .pipe(Effect.mapError(unavailable))
      yield* fs.makeDirectory(path.dirname(target), { recursive: true }).pipe(Effect.mapError(unavailable))
      yield* fs.writeFile(target, bytes).pipe(Effect.mapError(unavailable))
    }
    cursor = O.fromUndefinedOr(page.cursor)
  } while (O.isSome(cursor))
  yield* materializeWitnessSnapshot({ source: tables, target: snapshot, repository: input.repository })
  const context = yield* Layer.build(witnessSqlLayer(snapshot))
  const reader = Context.get(context, WitnessSql)
  return {
    briefing: (subject) =>
      witness.briefing({ query: Struct.assign({ repository: input.repository, generation }, subject) }).pipe(
        Effect.mapError((error) => {
          if (S.is(HttpApiError.Conflict)(error)) return restart()
          if (S.is(HttpApiError.NotFound)(error))
            return WitnessSqlRefused.make({ reason: "No briefing has been built for that package or skill." })
          return unavailable()
        })
      ),
    query: Effect.fn("witness.query")(function* (request): Effect.fn.Return<WitnessSqlResult, WitnessSqlRefused> {
      const published = yield* current
      if (published.generation !== generation) return yield* restart()
      return yield* reader.query(request)
    })
  }
})
