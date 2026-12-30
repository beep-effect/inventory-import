/**
 * Serve one built inventory app for a cold-start rehearsal. Closing the scope stops Alchemy and its children
 * before removing their private runtime directory. No development profile or shared database is opened.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { $I } from "../../../../src/internal/identity.ts"
import { App } from "../../App.service.ts"
import { seedLocalPeople } from "../Seeds/LocalFounding.task.ts"
import { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { catalogOrigin, serverLimit } from "./Journey.rules.ts"
import { Journey, waitForServer } from "./Journey.service.ts"

/** Shared inventory records in the isolated local database */
class SharedCounts extends S.Opaque<SharedCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    drafts: S.Int.annotateKey({ description: "Shared import drafts" }),
    uploads: S.Int.annotateKey({ description: "Uploads begun on the server" }),
    chunks: S.Int.annotateKey({ description: "Upload and assembled import chunks together" }),
    items: S.Int.annotateKey({ description: "Stored inventory items" }),
    activity: S.Int.annotateKey({ description: "Activity records" })
  }).pipe($I.annotate("SharedCounts", { description: "Shared inventory records in the isolated local database" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/** One statement observes both unassembled upload chunks and the chunks of assembled drafts. */
const countsIn = (file: string) =>
  Effect.try({
    try: () => {
      using db = new DatabaseSync(file, { readOnly: true })
      return db
        .prepare(`SELECT
        (SELECT count(*) FROM importDraft) AS drafts,
        (SELECT count(*) FROM importUpload) AS uploads,
        (SELECT count(*) FROM importUploadChunk) + (SELECT count(*) FROM importChunk) AS chunks,
        (SELECT count(*) FROM itemRow) AS items,
        (SELECT count(*) FROM activity) + (SELECT count(*) FROM importLineRow) AS activity`)
        .get()
    },
    catch: StepThrew.fromCause
  }).pipe(Effect.flatMap(SharedCounts.decodeUnknownEffect), Effect.catchTag("SchemaError", StepThrew.fromCause))

/** Changes of every organization that the relay has not yet had acknowledged and pruned. */
class Outbox extends S.Opaque<Outbox, { readonly brand: unique symbol }>()(
  S.Struct({
    waiting: S.Int.annotateKey({ description: "Entries of the change log" })
  }).pipe($I.annotate("Outbox", { description: "What the change log of the isolated local database still holds" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const outboxIn = (file: string) =>
  Effect.try({
    try: () => {
      using db = new DatabaseSync(file, { readOnly: true })
      return db.prepare("SELECT count(*) AS waiting FROM changeLogEntry").get()
    },
    catch: StepThrew.fromCause
  }).pipe(
    Effect.flatMap(Outbox.decodeUnknownEffect),
    Effect.map(({ waiting }) => waiting),
    Effect.catchTag("SchemaError", StepThrew.fromCause)
  )

const readFrom =
  (file: string) =>
  <Out>(query: (db: DatabaseSync) => Out) =>
    Effect.try({
      try: () => {
        using db = new DatabaseSync(file, { readOnly: true, timeout: 5000 })
        return query(db)
      },
      catch: StepThrew.fromCause
    })

const writeTo =
  (file: string) =>
  <Out>(change: (db: DatabaseSync) => Out) =>
    Effect.try({
      try: () => {
        using db = new DatabaseSync(file, { timeout: 5000 })
        return change(db)
      },
      catch: StepThrew.fromCause
    })

/**
 * Start the journey's local Worker and expose a repeatable read of its shared records. The local D1 provider
 * keeps one SQLite file per database beside its own metadata. Refuse an ambiguous or missing database.
 *
 * `outbox` counts the changes the inventory feed's relay has still to take. `read` asks the database file for what a
 * journey counts besides. `write` changes the file itself, behind the app's back, and is for injected faults alone.
 *
 * @category programs
 */
export const offlineApp = Effect.gen(function* () {
  const port = yield* (yield* Journey).freePort
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const home = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-offline-" }).pipe(StepThrew.mapError())
  const cli = yield* app.installed("alchemy/bin/cli.js").pipe(StepThrew.mapError())
  const entry = app.file("../../packages/infra/src/internal/inventoryOffline.ts")
  const path = yield* Config.String("PATH").pipe(StepThrew.mapError())
  const feed = yield* Config.option(Config.String("INVENTORY_FEED")).pipe(StepThrew.mapError())
  const sharing = yield* Config.option(Config.String("INVENTORY_SHARING")).pipe(StepThrew.mapError())
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const handle = yield* spawner
    .spawn(
      ChildProcess.make(
        "bun",
        ["--no-env-file", cli, "dev", entry, "--stage", `dev_offline${port}`, "--no-input", "--env-file", "/dev/null"],
        {
          cwd: app.file("../.."),
          stdin: "ignore",
          detached: true,
          forceKillAfter: "5 seconds",
          extendEnv: false,
          env: {
            HOME: home,
            PATH: path,
            ALCHEMY_DIR: `${home}/state`,
            ALCHEMY_TELEMETRY_DISABLED: "1",
            INVENTORY_OFFLINE_ROOT: app.dir,
            INVENTORY_OFFLINE_PORT: `${port}`,
            NO_COLOR: "1",
            // Absent, the preview offers neither the inventory feed nor the sharing of an offline draft.
            ...R.getSomes({ INVENTORY_FEED: feed, INVENTORY_SHARING: sharing })
          }
        }
      )
    )
    .pipe(StepThrew.mapError())
  const exited = handle.exitCode.pipe(Effect.orElseSucceed(() => -1))
  // Alchemy announces localhost even when the socket binds only IPv4. The trusted origin uses the explicit IP.
  const origin = yield* waitForServer({
    server: {
      said: handle.all.pipe(Stream.decodeText, Stream.ignore({ log: "Warn" })),
      exited
    },
    port,
    originFrom: (said) =>
      catalogOrigin(said).pipe(
        O.filter((url) => url === `http://localhost:${port}`),
        O.as(`http://127.0.0.1:${port}`)
      )
  }).pipe(
    // Alchemy output may include private settings. Report only the startup outcome.
    Effect.mapError((error) =>
      JourneyFailed.make({
        message:
          error._tag === "ServerStopped"
            ? `The isolated preview exited with code ${error.code} before it was ready.`
            : `The isolated preview did not announce its assigned port within ${serverLimit}.`
      })
    )
  )
  yield* seedLocalPeople(origin).pipe(Effect.mapError(({ message }) => JourneyFailed.make({ message })))
  const directory = `${home}/state/local/d1/cloudflare-runtime-D1DatabaseObject`
  // An edit to the stack makes Alchemy reload with a fresh database. Never report the old one's counts.
  const database = Effect.gen(function* () {
    const names = yield* fs.readDirectory(directory).pipe(StepThrew.mapError())
    const databases = A.filter(names, (name) => /^[0-9a-f]{64}\.sqlite$/.test(name))
    if (databases.length !== 1) return yield* StepThrew.make({ thrown: "Expected one isolated local D1 database" })
    return `${directory}/${databases[0]}`
  })
  const counts = database.pipe(Effect.flatMap(countsIn))
  const outbox = database.pipe(Effect.flatMap(outboxIn))
  const read = <Out>(query: (db: DatabaseSync) => Out) => Effect.flatMap(database, (file) => readFrom(file)(query))
  const write = <Out>(change: (db: DatabaseSync) => Out) => Effect.flatMap(database, (file) => writeTo(file)(change))
  return { origin, counts, outbox, read, write, exited }
}).pipe(Effect.withSpan("Journey.offlineApp"))
