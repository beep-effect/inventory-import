/**
 * Route a cleanup invocation to the exclusive session owner that holds the journal and request budget.
 * @packageDocumentation
 */

import * as Crypto from "node:crypto"
import * as Fs from "node:fs/promises"
import * as Http from "node:http"
import * as Net from "node:net"
import * as Path from "node:path"

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as EffectPath from "effect/Path"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { RecordJournal, type RecordJournalError } from "./RecordJournal.service.ts"
import { RecordList, Target } from "./Target.schema.ts"

const item = S.NonEmptyString
/** Completed removals and the records or requests the owner left for inspection.
 * @category models
 */
export const CleanupReport = S.Struct({
  target: Target.fields.id,
  removed: S.Array(item).pipe(S.annotateKey({ description: "IDs with confirmed deletion replies" })),
  retained: S.Array(S.Struct({ id: item, reason: item })).pipe(
    S.annotateKey({ description: "Records left for review" })
  ),
  pending: S.Array(RecordList.entry.cases.Pending).pipe(S.annotateKey({ description: "Outstanding write intents" }))
})
const reportJson = S.fromJsonString(CleanupReport)
const digest = (text: string) => Crypto.createHash("sha256").update(text).digest("hex")

// A directory descriptor keeps long external journal paths within Linux's Unix socket address limit.
const endpoint = Effect.fn("Map.cleanupEndpoint")(function* (target: Target) {
  const journal = yield* RecordJournal.location(target)
  const policy = yield* S.encodeEffect(S.fromJsonString(Target))(target).pipe(
    Effect.mapError(() => "Invalid cleanup target")
  )
  const directory = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () => Fs.open(Path.dirname(journal), "r"),
      catch: () => "Could not open the journal directory"
    }),
    (handle) => Effect.promise(() => handle.close())
  )
  return {
    socketPath: "/proc/self/fd/" + directory.fd + "/cleanup-" + digest(Path.basename(journal)).slice(0, 24) + ".sock",
    path: "/cleanup/" + digest(policy)
  }
})

// A killed owner can leave a filesystem socket. Never unlink a live listener or a replacement inode.
const clearStaleSocket = (path: string) =>
  Effect.tryPromise({
    try: async () => {
      const previous = await Fs.lstat(path).catch((error: unknown) => {
        if (P.hasProperty(error, "code") && error.code === "ENOENT") return undefined
        throw error
      })
      if (previous === undefined) return
      if (!previous.isSocket() || previous.uid !== process.getuid?.()) throw new Error("Unexpected socket path")
      const refused = await new Promise<boolean>((resolve) => {
        const socket = Net.connect(path)
        socket.once("connect", () => {
          socket.destroy()
          resolve(false)
        })
        socket.once("error", (error) => resolve(P.hasProperty(error, "code") && error.code === "ECONNREFUSED"))
      })
      if (!refused) throw new Error("Socket in use")
      const current = await Fs.lstat(path)
      if (current.dev !== previous.dev || current.ino !== previous.ino) throw new Error("Socket changed")
      await Fs.unlink(path)
    },
    catch: () => "Could not reclaim the previous cleanup socket under the target lease"
  })

/**
 * Serve cleanup inside an already verified session. The scoped listener accepts one bodyless command for
 * the exact policy. Each invocation uses the owner's effect, which retains its browser, lock, journal and pace.
 * @category programs
 */
export const serveCleanup = Effect.fn("Map.serveCleanup")(function* <E, R>(
  target: Target,
  clean: Effect.Effect<typeof CleanupReport.Type, E, R>
): Effect.fn.Return<void, string | RecordJournalError, Scope.Scope | FileSystem.FileSystem | EffectPath.Path | R> {
  const address = yield* endpoint(target)
  yield* clearStaleSocket(address.socketPath)
  const queue = yield* Queue.make<Http.ServerResponse>({ capacity: 1 })
  const server = Http.createServer((request, reply) => {
    if (
      request.method !== "POST" ||
      request.url !== address.path ||
      request.headers["transfer-encoding"] !== undefined ||
      (request.headers["content-length"] ?? "0") !== "0"
    ) {
      reply.writeHead(400).end()
      return
    }
    if (!Queue.offerUnsafe(queue, reply)) reply.writeHead(409).end()
  })
  yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        new Promise<void>((resolve, reject) => {
          server.once("error", reject)
          server.listen(address.socketPath, () => {
            server.off("error", reject)
            resolve()
          })
        }),
      catch: () => "Could not open the cleanup socket in the private journal directory"
    }),
    () =>
      Effect.promise(
        () =>
          new Promise<void>((resolve) => {
            server.close(() => resolve())
            server.closeAllConnections()
          })
      )
  )
  yield* Effect.gen(function* () {
    const reply = yield* Queue.take(queue)
    if (reply.destroyed) return
    const result = yield* Effect.exit(clean.pipe(Effect.flatMap((report) => S.encodeEffect(reportJson)(report))))
    if (result._tag === "Failure") reply.writeHead(503).end()
    else reply.writeHead(200, { "content-type": "application/json" }).end(result.value)
  }).pipe(Effect.forever, Effect.forkScoped)
})

/** Ask the running owner to clean its own journal using its signed-in session.
 * @category programs
 */
export const requestCleanup = Effect.fn("Map.requestCleanup")(function* (target: Target) {
  const address = yield* endpoint(target)
  const body = yield* Effect.tryPromise({
    try: (signal) =>
      new Promise<string>((resolve, reject) => {
        const request = Http.request({ ...address, method: "POST", signal }, (response) => {
          if (response.statusCode !== 200) {
            response.resume()
            reject(new Error("Cleanup unavailable"))
            return
          }
          let body = ""
          response.setEncoding("utf8").on("data", (part: string) => {
            body += part
          })
          response.once("end", () => resolve(body))
          response.once("error", reject)
        })
        request.once("error", reject)
        request.end()
      }),
    catch: () => "The verified capture owner did not confirm cleanup. Inspect the journal before retrying."
  })
  const report = yield* S.decodeEffect(reportJson)(body).pipe(Effect.mapError(() => "The cleanup report was invalid"))
  if (report.target !== target.id) return yield* Effect.fail("The cleanup report belongs to another target")
  return report
})
