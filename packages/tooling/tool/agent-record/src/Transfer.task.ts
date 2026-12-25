/**
 * A run stays in the outbox until every file in it has been acknowledged.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as Struct from "effect/Struct"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { EvidenceFile, RunName } from "@beep/agent-record-model/Ingest"
import { IngestApi } from "@beep/agent-record-model/IngestApi"

import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"
import { heldUntil } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import { trimRun } from "./TrimRun.task.ts"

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
  yield* savePrivateFile({ file: input.tokenFile, text: Redacted.value(token) })
  yield* savePrivateFile({ file: input.enrollmentFile, text })
})

/**
 * What one sending did. Counts include every acknowledged object, including one kept on a previous attempt.
 *
 * @category models
 */
export interface Sent {
  readonly runs: number
  readonly objects: number
  readonly bytes: number
  /** When an erase holds the queue: the time at which it ends at the latest. The runs left wait for the next sending. */
  readonly heldUntil: O.Option<DateTime.Utc>
}

type SendFailure = TransferStopped | PlatformError.PlatformError
type Files = FileSystem.FileSystem | Path.Path

/**
 * Make a run ready for its first upload, and note that its sending begins.
 *
 * **Details**
 *
 * A run whose sending began before is left as it is, or a part already stored would have no manifest that names it.
 * Before the first note there is no telling, so the oldest run counts as begun.
 */
const beginRun = Effect.fn("agents.beginRun")(function* (input: {
  readonly data: string
  readonly dir: string
  readonly run: string
  readonly oldest: string
  readonly refused: O.Option<RefusedSessions>
}): Effect.fn.Return<void, SendFailure, Files> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { data, dir, run, oldest, refused } = input
  const note = path.join(data, "sending")
  const noted = yield* fs.readFileString(note).pipe(
    Effect.asSome,
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone)
  )
  const begun = O.getOrElse(noted, () => oldest) === run
  if (!begun && O.isSome(refused)) yield* trimRun({ dir, staging: data, refused: refused.value })
  if (!O.contains(noted, run)) yield* savePrivateFile({ file: note, text: run })
})

/** The files of a run in the order they are sent, the manifest last, once the folder holds what a run should. */
const runFiles = Effect.fn("agents.runFiles")(function* (input: {
  readonly dir: string
  readonly run: string
}): Effect.fn.Return<ReadonlyArray<string>, SendFailure, Files> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { dir, run } = input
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
  return hasManifest ? A.append(files, "manifest.json") : files
})

/** Upload every file of one run, and give the counts with them added. */
const uploadRun = Effect.fn("agents.uploadRun")(function* (input: {
  readonly client: Effect.Success<ReturnType<typeof remote>>
  readonly dir: string
  readonly run: RunName
  readonly files: ReadonlyArray<string>
  readonly total: Sent
}): Effect.fn.Return<Sent, SendFailure, Files> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { client, dir, run, files, total } = input
  return yield* Effect.reduce(
    files,
    () => total,
    Effect.fnUntraced(function* (counts, name): Effect.fn.Return<Sent, SendFailure> {
      const file = yield* EvidenceFile.decodeEffect(name).pipe(
        Effect.mapError(() => stop("Unexpected evidence file in the outbox."))
      )
      const payload = yield* fs.readFile(path.join(dir, file))
      yield* client.ingest.append({ params: { run }, query: { file }, payload }).pipe(
        Effect.catchTag("Conflict", () => Effect.void),
        Effect.mapError(() =>
          stop(`The Worker did not acknowledge ${run}/${file}, or an erase is running; the run stays in the outbox.`)
        )
      )
      return { ...counts, objects: counts.objects + 1, bytes: counts.bytes + payload.byteLength }
    })
  )
})

/**
 * Upload complete capture folders in capture order, committing each with its manifest.
 *
 * **Details**
 *
 * `refusals` gives the store's list of erased sessions. It is asked again before each run: a run not begun is sent
 * without the sessions on it, and nothing more is sent while an erase holds the queue. With no list, runs go as they
 * were captured.
 *
 * @category programs
 */
export const send = Effect.fn("agents.send")(function* <E = never, R = never>(input: {
  readonly data: string
  readonly url: string
  readonly tokenFile: string
  readonly refusals: Effect.Effect<O.Option<RefusedSessions>, E, R>
}): Effect.fn.Return<Sent, SendFailure | E, HttpClient.HttpClient | Files | R> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { data, refusals } = input
  const credential = yield* fs.readFileString(input.tokenFile).pipe(Effect.map(Redacted.make))
  const client = yield* remote({ url: input.url, credential })
  const outbox = path.join(data, "outbox")
  const sent = path.join(data, "sent")
  const listed = yield* fs
    .readDirectory(outbox)
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())))
  const folders = A.sort(listed, Order.String)
  const oldest = O.getOrElse(A.head(folders), () => "")
  return yield* Effect.reduce(
    folders,
    (): Sent => ({ runs: 0, objects: 0, bytes: 0, heldUntil: O.none() }),
    Effect.fnUntraced(function* (total, folder): Effect.fn.Return<Sent, SendFailure | E, Files | R> {
      if (O.isSome(total.heldUntil)) return total
      const run = yield* RunName.decodeEffect(folder).pipe(
        Effect.mapError(() => stop("Unexpected run folder in the outbox."))
      )
      const refused = yield* refusals
      const now = yield* DateTime.now
      const held = O.flatMap(refused, (list) => heldUntil({ list, now }))
      if (O.isSome(held)) return { ...total, heldUntil: held }
      const dir = path.join(outbox, run)
      yield* beginRun({ data, dir, run, oldest, refused })
      const files = yield* runFiles({ dir, run })
      const counts = yield* uploadRun({ client, dir, run, files, total })
      yield* fs.makeDirectory(sent, { recursive: true })
      yield* fs.rename(dir, path.join(sent, run))
      return { ...counts, runs: counts.runs + 1 }
    })
  )
})
