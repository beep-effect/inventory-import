/**
 * A run stays in the outbox until every file in it has been acknowledged.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { EvidenceFile, RunName } from "@beep/agent-record-model/Ingest"
import { IngestApi } from "@beep/agent-record-model/IngestApi"

import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { LocalEnrollment } from "./LocalEnrollment.schema.ts"

const stop = (reason: string) => TransferStopped.make({ reason })

/**
 * A typed Worker client authenticated for the supplied operation.
 *
 * @category programs
 */
export const remote = (input: { readonly url: string; readonly credential: Redacted.Redacted<string> }) =>
  Effect.flatMap(HttpClient.HttpClient, (httpClient) =>
    HttpApiClient.makeWith(IngestApi, {
      baseUrl: input.url,
      httpClient: httpClient.pipe(HttpClient.mapRequest(HttpClientRequest.bearerToken(input.credential)))
    })
  )

const save = Effect.fn("agents.save")(function* (input: {
  readonly file: string
  readonly text: string
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = path.dirname(input.file)
  yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 })
  const temp = yield* fs.makeTempFileScoped({ directory })
  yield* fs.chmod(temp, 0o600)
  yield* fs.writeFileString(temp, input.text)
  yield* fs.rename(temp, input.file)
})

/**
 * Issue a credential and persist only the machine's local configuration.
 *
 * @category programs
 */
export const enroll = Effect.fn("agents.enroll")(function* (input: {
  readonly local: LocalEnrollment
  readonly url: string
  readonly admin: Redacted.Redacted<string>
  readonly tokenFile: string
  readonly enrollmentFile: string
}): Effect.fn.Return<
  void,
  TransferStopped | PlatformError.PlatformError,
  HttpClient.HttpClient | FileSystem.FileSystem | Path.Path
> {
  const path = yield* Path.Path
  if (path.resolve(input.tokenFile) === path.resolve(input.enrollmentFile))
    return yield* stop("Give different paths for the token and enrollment files.")
  const local = LocalEnrollment.make(Struct.assign(input.local, { worker: input.url }))
  const text = yield* LocalEnrollment.FromJson.encodeEffect(local).pipe(
    Effect.mapError(() => stop("Invalid local enrollment."))
  )
  const client = yield* remote({ url: input.url, credential: input.admin })
  const token = yield* client.ingest
    .issue({ payload: LocalEnrollment.toEnrollment(local) })
    .pipe(Effect.mapError(() => stop("The Worker could not issue a writer credential.")))
  yield* Effect.scoped(save({ file: input.tokenFile, text: Redacted.value(token) }))
  yield* Effect.scoped(save({ file: input.enrollmentFile, text }))
})

/**
 * Counts include every acknowledged object, including one kept on a previous attempt.
 *
 * @category models
 */
export interface Sent {
  readonly runs: number
  readonly objects: number
  readonly bytes: number
}

/**
 * Upload complete capture folders in capture order, committing each with its manifest.
 *
 * @category programs
 */
export const send = Effect.fn("agents.send")(function* (input: {
  readonly data: string
  readonly url: string
  readonly tokenFile: string
}): Effect.fn.Return<
  Sent,
  TransferStopped | PlatformError.PlatformError,
  HttpClient.HttpClient | FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const credential = yield* fs.readFileString(input.tokenFile).pipe(Effect.map(Redacted.make))
  const client = yield* remote({ url: input.url, credential })
  const outbox = path.join(input.data, "outbox")
  const sent = path.join(input.data, "sent")
  const folders = yield* fs
    .readDirectory(outbox)
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())))
  return yield* Effect.reduce(
    A.sort(folders, Order.String),
    () => ({ runs: 0, objects: 0, bytes: 0 }),
    Effect.fnUntraced(function* (total, folder): Effect.fn.Return<Sent, TransferStopped | PlatformError.PlatformError> {
      const run = yield* RunName.decodeEffect(folder).pipe(
        Effect.mapError(() => stop("Unexpected run folder in the outbox."))
      )
      const dir = path.join(outbox, run)
      const entries = yield* fs.readDirectory(dir)
      if (A.some(entries, (name) => name !== "segments" && name !== "manifest.json" && name !== "receipts.json"))
        return yield* stop(`Unexpected file in ${run}; the run stays in the outbox.`)
      const segments = yield* fs.readDirectory(path.join(dir, "segments"))
      const files = A.append(
        A.map(A.sort(segments, Order.String), (name) => `segments/${name}`),
        "receipts.json"
      )
      const hasManifest = A.contains(entries, "manifest.json")
      if (A.isReadonlyArrayNonEmpty(segments) && !hasManifest)
        return yield* stop("A capture with segments is missing its manifest.")
      const sentFiles = yield* Effect.reduce(
        hasManifest ? A.append(files, "manifest.json") : files,
        () => total,
        Effect.fnUntraced(function* (counts, name): Effect.fn.Return<
          Sent,
          TransferStopped | PlatformError.PlatformError
        > {
          const file = yield* EvidenceFile.decodeEffect(name).pipe(
            Effect.mapError(() => stop("Unexpected evidence file in the outbox."))
          )
          const payload = yield* fs.readFile(path.join(dir, file))
          yield* client.ingest.append({ params: { run }, query: { file }, payload }).pipe(
            Effect.catchTag("Conflict", () => Effect.void),
            Effect.mapError(() => stop(`The Worker did not acknowledge ${run}/${file}.`))
          )
          return { ...counts, objects: counts.objects + 1, bytes: counts.bytes + payload.byteLength }
        })
      )
      yield* fs.makeDirectory(sent, { recursive: true })
      yield* fs.rename(dir, path.join(sent, run))
      return O.getOrThrow(R.modify(sentFiles, "runs", Num.increment))
    })
  )
})
