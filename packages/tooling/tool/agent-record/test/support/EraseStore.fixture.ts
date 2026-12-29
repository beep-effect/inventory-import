/**
 * An invented store on a local Worker, with a home folder and a private list, for the erase command to work on.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { DuckDBInstance } from "@duckdb/node-api"
import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import { UnknownValue } from "@beep/schema/Wire"

import { eraseCommand } from "../../src/Erase.command.ts"
import { refusedCommand } from "../../src/Refused.command.ts"
import { RefusedSessions } from "../../src/RefusedSessions.schema.ts"
import { withLines } from "./Lines.fixture.ts"
import { effectfulSpawner, saidFailure } from "./Processes.fixture.ts"
import { listOn, listReference, opOver, refusedText } from "./Refused.fixture.ts"
import { workerScript } from "./Worker.fixture.ts"

const credentials = {
  AGENT_RECORD_ADMIN: "synthetic-admin-credential",
  AGENT_RECORD_ERASE: "synthetic-erase-credential",
  AGENT_RECORD_REBUILD: "synthetic-rebuild-credential"
}
const capturedAt = "2031-01-01T00:00:00Z"
const writer = { person: "invented", machine: "untrusted", account: { kind: "Unknown" } }
const source = {
  harness: "ClaudeCode",
  repository: "example/project",
  root: "/invented",
  capture: { kind: "AppendOnly" }
}

/** The run that a planted file belongs to when the test names none. */
export const plantedRun = "2031-01-01T00-00-00-000Z-000001"

/** One turn of an invented session, as Claude Code writes it. */
export const turnOf = (session: string) =>
  `{"type":"user","sessionId":"${session}","timestamp":"${capturedAt}","message":{"content":"invented"}}\n`

type Answer = Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError>

/** What happens to a request on its way: its own answer, or what the test puts before, after or in place of it. */
export type OnTheWay = (sent: {
  readonly answer: Answer
  readonly request: HttpClientRequest.HttpClientRequest
}) => Answer

/** Change what happens on one route, and leave every other request alone. */
export const onRoute =
  (input: { readonly method: string; readonly path: string; readonly change: OnTheWay }): OnTheWay =>
  (sent) =>
    sent.request.method === input.method && new URL(sent.request.url).pathname === input.path
      ? input.change(sent)
      : sent.answer

/** The answer of a Worker that could not finish. */
export const unavailable = (request: HttpClientRequest.HttpClientRequest) =>
  HttpClientResponse.fromWeb(request, new Response(null, { status: 503 }))

/** The answer of a Worker that refuses what it was asked. */
export const conflicting = (request: HttpClientRequest.HttpClientRequest) =>
  HttpClientResponse.fromWeb(
    request,
    new Response('{"_tag":"Conflict"}', { status: 409, headers: { "content-type": "application/json" } })
  )

interface Planted {
  readonly machine: string
  readonly files: ReadonlyArray<{ readonly file: string; readonly text: string }>
  readonly run?: string
  /** False leaves the run without its manifest, as an upload that has not ended does. */
  readonly whole?: boolean
}

interface Erasing {
  readonly args: ReadonlyArray<string>
  readonly config?: R.ReadonlyRecord<string, string>
  readonly onTheWay?: OnTheWay
  readonly op?: ReturnType<typeof opOver>
}

type Bucket = Awaited<ReturnType<Miniflare["getR2Bucket"]>>

const storeAt = (input: {
  readonly url: string
  readonly home: string
  readonly bucket: Bucket
  readonly field: Ref.Ref<O.Option<string>>
  readonly digest: Digest.Digest["Service"]
}) => {
  const { url, home, bucket, field, digest } = input
  const base = { HOME: home, AGENT_RECORD_WORKER: url, AGENT_RECORD_ERASE_PAUSE: "0 millis", ...credentials }
  const atHome = Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(base))
  const host = Str.replaceAll(":", "_")(new URL(url).host)
  const keys = (prefix: string) =>
    Effect.promise(() => bucket.list({ prefix })).pipe(Effect.map((page) => A.map(page.objects, ({ key }) => key)))
  const hashOf = (text: string) => digest.digestHex(Digest.sha256, new TextEncoder().encode(text)).pipe(Effect.orDie)
  const textOf = (key: string) =>
    Effect.promise(() => bucket.get(key)).pipe(
      Effect.flatMap((object) => (object === null ? Effect.succeed("") : Effect.promise(() => object.text())))
    )
  return {
    url,
    home,
    bucket,
    field,
    atHome,
    keys,
    hashOf,
    /** Where this machine keeps the evidence of the store. */
    kept: `${home}/.cache/agent-record/evidence/${host}`,
    /** Where this machine keeps the messages of the store's sessions. */
    messages: `${home}/.cache/agent-record/messages/${host}`,
    /** This machine's copy of the list. */
    copy: `${home}/.config/agent-record/refused/${host}.json`,
    /** Set the list up on this machine. */
    setUp: Command.runWith(refusedCommand, { version: "0.0.0" })(["--worker", url, "--reference", listReference]).pipe(
      listOn(field),
      atHome
    ),
    /** The ids on the list in 1Password, in order, and how many erases hold the store. */
    list: Ref.get(field).pipe(
      Effect.flatMap(Effect.fromOption),
      Effect.flatMap(RefusedSessions.FromJson.decodeEffect),
      Effect.map(({ entries, holds }) => ({
        ids: A.sort(
          A.map(entries, ({ sessionId }) => sessionId),
          Str.Order
        ),
        holds: holds.length
      })),
      Effect.orDie
    ),
    /** Every manifest in the store, as one text. */
    manifests: keys("evidence/").pipe(
      Effect.map(A.filter(Str.endsWith("/manifest.json"))),
      Effect.flatMap((found) => Effect.forEach(found, textOf, { concurrency: 1 })),
      Effect.map(A.join("\n"))
    ),
    /** Put a run in the store as if its machine had sent it. */
    plant: Effect.fnUntraced(function* ({
      machine,
      files,
      run = plantedRun,
      whole = true
    }: Planted): Effect.fn.Return<void> {
      const where = `evidence/example/${machine}/${run}`
      const segments = yield* Effect.forEach(
        files,
        ({ file, text }) => {
          const bytes = new TextEncoder().encode(text)
          return hashOf(text).pipe(
            Effect.tap((sha256) => Effect.promise(() => bucket.put(`${where}/segments/${sha256}.seg`, bytes))),
            Effect.map((sha256) => ({
              source,
              writer,
              capturedAt,
              file,
              size: bytes.length,
              sha256,
              cursor: { kind: "Bytes", from: 0, to: bytes.length }
            }))
          )
        },
        { concurrency: 1 }
      )
      if (!whole) return
      const manifest = { writer, createdAt: capturedAt, redactions: [], segments }
      const text = yield* UnknownValue.FromJson.encodeEffect(manifest).pipe(Effect.orDie)
      yield* Effect.promise(() => bucket.put(`${where}/manifest.json`, text))
    }),
    /** Run `agents erase` in process, and give how it ended with the lines it printed. */
    erase: ({ args, config = {}, onTheWay = ({ answer }) => answer, op = opOver(field) }: Erasing) =>
      Command.runWith(eraseCommand, { version: "0.0.0" })(args).pipe(
        Effect.updateService(HttpClient.HttpClient, (client) =>
          HttpClient.transform(client, (answer, request) => onTheWay({ answer, request }))
        ),
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, effectfulSpawner(op)),
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(Struct.assign(base, config))),
        Effect.result,
        Effect.map(saidFailure),
        withLines
      )
  }
}

/** A running Worker's address and the bucket behind it. */
export interface LocalWorkerShape {
  readonly origin: string
  readonly bucket: Bucket
}

const startWorker = Effect.fnUntraced(function* (): Effect.fn.Return<LocalWorkerShape, never, Scope.Scope> {
  const script = yield* workerScript
  const worker = yield* Effect.acquireRelease(
    Effect.sync(
      () =>
        new Miniflare(
          convertV4MiniflareOptions({
            modules: true,
            script,
            compatibilityDate: "2026-11-01",
            compatibilityFlags: ["nodejs_compat"],
            r2Buckets: ["EVIDENCE"],
            bindings: {
              ...credentials,
              AGENT_LOOP: "synthetic-loop",
              ERASE_PERSON: "operator",
              ERASE_MACHINE: "control"
            }
          })
        )
    ),
    (mf) => Effect.promise(() => mf.dispose())
  )
  const { origin } = yield* Effect.promise(() => worker.ready)
  return { origin, bucket: yield* Effect.promise(() => worker.getR2Bucket("EVIDENCE")) }
})

/**
 * The local Worker of a test file. Starting one takes longer than most tests, so the file's tests share it, one after
 * the other, and `eraseStore` empties its bucket for each. The Worker keeps nothing outside the bucket.
 */
export class LocalWorker extends Context.Service<LocalWorker, LocalWorkerShape>()(
  "@beep/agent-record/test/support/EraseStore.fixture/LocalWorker"
) {
  static readonly layer = Layer.effect(LocalWorker, startWorker())
}

const emptied = Effect.fnUntraced(function* (bucket: Bucket): Effect.fn.Return<void> {
  const { objects, truncated } = yield* Effect.promise(() => bucket.list())
  if (A.isArrayEmpty(objects)) return
  yield* Effect.promise(() => bucket.delete(A.map(objects, ({ key }) => key)))
  if (truncated) yield* emptied(bucket)
})

/** An empty store on the local Worker, and a machine whose 1Password field holds an empty list that is not set up yet. */
export const eraseStore = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReturnType<typeof storeAt>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Digest.Digest | LocalWorker | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const digest = yield* Digest.Digest
  const home = yield* fs.makeTempDirectoryScoped()
  const { origin, bucket } = yield* LocalWorker
  yield* emptied(bucket)
  const empty = yield* refusedText({ entries: [] })
  const field = yield* Ref.make(O.some(empty))
  return storeAt({ url: origin, home, bucket, field, digest })
})

/** The sessions in the shared tables that are published now, each with the machine that sent it. */
export const sessionsBuilt = Effect.fnUntraced(function* (
  store: Pick<ReturnType<typeof storeAt>, "bucket" | "keys" | "home">
): Effect.fn.Return<
  ReadonlyArray<ReadonlyArray<unknown>>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Scope.Scope
> {
  const { bucket, keys, home } = store
  const fs = yield* FileSystem.FileSystem
  const pointer = yield* Effect.promise(() => bucket.get("witness/current"))
  if (pointer === null) return []
  const generation = yield* Effect.promise(() => pointer.text())
  const built = yield* keys(`witness/${generation}/`)
  const parts = A.filter(built, (key) => Str.includes("/session/date=")(key) && !Str.includes("/reader/")(key))
  if (A.isReadonlyArrayEmpty(parts)) return []
  const directory = yield* fs.makeTempDirectoryScoped({ directory: home })
  for (const [index, key] of parts.entries()) {
    const part = yield* Effect.promise(() => bucket.get(key))
    if (part === null) continue
    const bytes = yield* Effect.promise(() => part.arrayBuffer())
    yield* fs.writeFile(`${directory}/${index}.parquet`, new Uint8Array(bytes))
  }
  const db = yield* Effect.acquireRelease(
    Effect.promise(() => DuckDBInstance.create(":memory:")),
    (opened) => Effect.sync(() => opened.closeSync())
  )
  const connection = yield* Effect.acquireRelease(
    Effect.promise(() => db.connect()),
    (opened) => Effect.sync(() => opened.closeSync())
  )
  const rows = yield* Effect.promise(() =>
    connection.runAndReadAll("SELECT session.sessionId, writer.machine FROM read_parquet(?) ORDER BY 1, 2", [
      `${directory}/*.parquet`
    ])
  )
  return rows.getRows()
})
