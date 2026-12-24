/**
 * Route a cleanup invocation to the exclusive session owner that holds the journal and request budget.
 * @packageDocumentation
 */

import * as Net from "node:net"
import * as Os from "node:os"

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

import { FileType } from "@beep/schema/FileType"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RecordJournalError } from "./RecordJournal.service.ts"
import { RecordJournal } from "./RecordJournal.service.ts"
import { RecordList, Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

const item = S.NonEmptyString
/**
 * What one cleanup removed, retained and left pending
 *
 * **Details**
 *
 * Completed removals and the records or requests the owner left for inspection.
 *
 * @see {@link CleanupReport.Encoded} for fields such as `target` and `removed`
 * @category models
 */
export class CleanupReport extends S.Opaque<CleanupReport, { readonly brand: unique symbol }>()(
  S.Struct({
    target: Target.fields.id,
    removed: S.Array(item).pipe(S.annotateKey({ description: "IDs with confirmed deletion replies" })),
    retained: S.Array(S.Struct({ id: item, reason: item })).pipe(
      S.annotateKey({ description: "Records left for review" })
    ),
    pending: S.Array(RecordList.entry.cases.Pending).pipe(S.annotateKey({ description: "Outstanding write intents" }))
  }).pipe($I.annotate("CleanupReport", { description: "What one cleanup removed, retained and left pending" }))
) {
  static readonly FromJson = S.fromJsonString(CleanupReport).pipe(
    withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace CleanupReport {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CleanupReport} for the schema that checks the target, removals, retained records and pending requests
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly removed: ReadonlyArray<string>
    readonly retained: ReadonlyArray<{ readonly id: string; readonly reason: string }>
    readonly pending: ReadonlyArray<{
      readonly _tag: "Pending"
      readonly requestId: string
      readonly operation: string
      readonly name?: string
      readonly ids?: ReadonlyArray<string>
    }>
  }
}

/**
 * A cleanup request for one exact policy
 *
 * **Details**
 *
 * The one line the command sends: the digest of the exact policy it asks the owner to clean.
 *
 * @see {@link CleanupRequest.Encoded} for the `policy` field
 * @category models
 */
export class CleanupRequest extends S.Opaque<CleanupRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    policy: S.NonEmptyString.pipe(S.annotateKey({ description: "Digest of the encoded target policy" }))
  }).pipe($I.annotate("CleanupRequest", { description: "A cleanup request for one exact policy" }))
) {
  static readonly FromJson = S.fromJsonString(CleanupRequest).pipe(
    withStatics((codec) => ({ decodeOption: S.decodeOption(codec), encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace CleanupRequest {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CleanupRequest} for the schema that checks the `policy` field
   * @category models
   */
  export interface Encoded {
    readonly policy: string
  }
}

/**
 * The owner's answer to one cleanup request
 *
 * **Details**
 *
 * The one line the owner answers with before it closes the connection.
 *
 * @see {@link CleanupReply.Encoded} for the cases tagged `Done` and `BadRequest` among others
 * @category models
 */
export const CleanupReply = S.TaggedUnion({
  Done: { report: CleanupReport },
  BadRequest: {},
  Busy: {},
  Failed: {}
}).pipe(
  $I.annotate("CleanupReply", { description: "The owner's answer to one cleanup request" }),
  withStatics((reply) => ({
    FromJson: S.fromJsonString(reply).pipe(
      withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
    )
  }))
)

export type CleanupReply = typeof CleanupReply.Type

export declare namespace CleanupReply {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CleanupReply} for the schema that checks the cases tagged `Done` and `BadRequest` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Done"; readonly report: CleanupReport.Encoded }
    | { readonly _tag: "BadRequest" }
    | { readonly _tag: "Busy" }
    | { readonly _tag: "Failed" }
}

const digest = (text: string) => bytesToHex(sha256(utf8ToBytes(text)))
const requestLimit = 4096
// Below the shortest platform limit for a Unix socket address.
const socketPathLimit = 100
const unconfirmed = "The verified capture owner did not confirm cleanup. Inspect the journal before retrying."

interface Endpoint {
  readonly socketPath: string
  readonly policy: string
}

// An owner-only directory under the user's runtime directory, or the temporary directory when that path is too long.
const socketDirectory = Effect.fn("Map.cleanupSocketDirectory")(function* (
  name: string
): Effect.fn.Return<string, string, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const runtime = yield* Config.option(Config.String("XDG_RUNTIME_DIR")).pipe(
    Effect.mapError(() => "Could not read the runtime directory setting")
  )
  const uid = process.getuid?.()
  const folder = uid === undefined ? "app-map" : "app-map-" + uid
  const bases = A.appendAll(runtime.pipe(O.filter(Str.isNonEmpty), O.toArray), [Os.tmpdir(), "/tmp"])
  const fits = A.findFirst(bases, (base) => Str.length(paths.join(base, folder, name)) <= socketPathLimit)
  if (O.isNone(fits)) return yield* Effect.fail("No directory gives the cleanup socket a short enough path")
  const directory = paths.join(fits.value, folder)
  yield* fs.makeDirectory(directory, { mode: 0o700 }).pipe(
    Effect.catchReason("PlatformError", "AlreadyExists", () => Effect.void),
    Effect.mapError(() => "Could not create the cleanup socket directory")
  )
  const info = yield* fs.lstat(directory).pipe(Effect.mapError(() => "Could not inspect the cleanup socket directory"))
  if (!FileType.is.Directory(info.type) || O.getOrUndefined(info.uid) !== uid || (info.mode & 0o077) !== 0)
    return yield* Effect.fail("The cleanup socket directory is not private to this user")
  return directory
})

const endpoint = Effect.fn("Map.cleanupEndpoint")(function* (
  target: Target
): Effect.fn.Return<Endpoint, string | RecordJournalError, FileSystem.FileSystem | Path.Path> {
  const journal = yield* RecordJournal.location(target)
  const paths = yield* Path.Path
  const policy = yield* Target.FromJson.encodeEffect(target).pipe(Effect.mapError(() => "Invalid cleanup target"))
  const name = "cleanup-" + Str.slice(0, 24)(digest(journal)) + ".sock"
  const directory = yield* socketDirectory(name)
  return { socketPath: paths.join(directory, name), policy: digest(policy) }
})

const refusesConnections = (path: string) =>
  Effect.callback<boolean>((resume) => {
    const socket = Net.connect(path)
    socket.once("connect", () => {
      socket.destroy()
      resume(Effect.succeed(false))
    })
    socket.once("error", (error) =>
      resume(Effect.succeed(P.hasProperty(error, "code") && error.code === "ECONNREFUSED"))
    )
  })

// The same file: the device and inode match, so nothing replaced it.
const sameFile: {
  (earlier: FileSystem.File.Info): (current: FileSystem.File.Info) => boolean
  (current: FileSystem.File.Info, earlier: FileSystem.File.Info): boolean
} = dual(
  2,
  (current: FileSystem.File.Info, earlier: FileSystem.File.Info): boolean =>
    current.dev === earlier.dev && O.getOrUndefined(current.ino) === O.getOrUndefined(earlier.ino)
)

// A socket this user owns, the only kind cleanup may reclaim.
const ownSocket = (info: FileSystem.File.Info) =>
  FileType.is.Socket(info.type) && O.getOrUndefined(info.uid) === process.getuid?.()

// A killed owner can leave a filesystem socket. Never unlink a live listener or a replacement inode.
const clearStaleSocket = Effect.fn("Map.clearStaleSocket")(function* (
  path: string
): Effect.fn.Return<void, string, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const reclaim = Effect.gen(function* () {
    const previous = yield* fs.lstat(path).pipe(
      Effect.asSome,
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone)
    )
    if (O.isNone(previous)) return
    if (!ownSocket(previous.value)) return yield* Effect.fail("Unexpected socket path")
    const refused = yield* refusesConnections(path)
    if (!refused) return yield* Effect.fail("Socket in use")
    const current = yield* fs.lstat(path)
    if (!sameFile(current, previous.value)) return yield* Effect.fail("Socket changed")
    yield* fs.remove(path)
  })
  return yield* reclaim.pipe(
    Effect.mapError(() => "Could not reclaim the previous cleanup socket under the target lease")
  )
})

// Remove the listener's own socket file on exit, and nothing that replaced it.
const removeOwnSocket = Effect.fn("Map.removeOwnSocket")(function* (socket: {
  readonly path: string
  readonly bound: FileSystem.File.Info
}): Effect.fn.Return<void, never, FileSystem.FileSystem> {
  const { path, bound } = socket
  const fs = yield* FileSystem.FileSystem
  yield* Effect.gen(function* () {
    const current = yield* fs.lstat(path)
    if (sameFile(current, bound)) yield* fs.remove(path)
  }).pipe(Effect.ignore({ log: "Debug", message: "The cleanup socket file was not removed on exit" }))
})

/**
 * Serve cleanup inside an already verified session.
 *
 * **Details**
 *
 * The scoped listener accepts one request line naming the exact policy. Each invocation uses the owner's effect,
 * `clean`, which retains its browser, lock, journal and pace.
 *
 * @category programs
 */
export const serveCleanup = Effect.fn("Map.serveCleanup")(function* <E, R>(input: {
  readonly target: Target
  readonly clean: Effect.Effect<CleanupReport, E, R>
}): Effect.fn.Return<void, string | RecordJournalError, Scope.Scope | FileSystem.FileSystem | Path.Path | R> {
  const { target, clean } = input
  const fs = yield* FileSystem.FileSystem
  const address = yield* endpoint(target)
  yield* clearStaleSocket(address.socketPath)
  const encodeReply = (reply: CleanupReply) =>
    CleanupReply.FromJson.encodeEffect(reply).pipe(
      Effect.mapBoth({ onSuccess: (line) => line + "\n", onFailure: () => "Could not encode the cleanup reply" })
    )
  const badRequest = yield* encodeReply(CleanupReply.cases.BadRequest.make({}))
  const busy = yield* encodeReply(CleanupReply.cases.Busy.make({}))
  const failed = yield* encodeReply(CleanupReply.cases.Failed.make({}))
  const queue = yield* Queue.make<Net.Socket>({ capacity: 1 })
  const connections = MutableHashSet.empty<Net.Socket>()
  const server = Net.createServer((socket) => {
    // A socket is a class instance, which Effect would hash and compare field by field.
    MutableHashSet.add(connections, Eq.byReferenceUnsafe(socket))
    socket.once("close", () => MutableHashSet.remove(connections, socket))
    socket.on("error", () => socket.destroy())
    let buffered = ""
    const onData = (part: string) => {
      buffered += part
      const end = Str.indexOf("\n")(buffered)
      if (O.isNone(end)) {
        if (Str.length(buffered) > requestLimit) {
          socket.off("data", onData)
          socket.end(badRequest)
        }
        return
      }
      socket.off("data", onData)
      const request = CleanupRequest.FromJson.decodeOption(Str.slice(0, end.value)(buffered))
      // A trailing body after the request line is refused, as is any other policy.
      if (O.isNone(request) || request.value.policy !== address.policy || end.value + 1 !== Str.length(buffered)) {
        socket.end(badRequest)
        return
      }
      if (!Queue.offerUnsafe(queue, socket)) socket.end(busy)
    }
    socket.setEncoding("utf8").on("data", onData)
  })
  yield* Effect.acquireRelease(
    Effect.callback<void, string>((resume) => {
      const refuse = () => resume(Effect.fail("Could not open the cleanup socket in the private socket directory"))
      server.once("error", refuse)
      server.listen(address.socketPath, () => {
        server.off("error", refuse)
        resume(Effect.void)
      })
    }).pipe(
      Effect.andThen(fs.lstat(address.socketPath).pipe(Effect.mapError(() => "Could not inspect the cleanup socket")))
    ),
    (bound) =>
      Effect.callback<void>((resume) => {
        server.close(() => resume(Effect.void))
        for (const socket of connections) socket.destroy()
      }).pipe(Effect.andThen(removeOwnSocket({ path: address.socketPath, bound })))
  )
  yield* Effect.gen(function* () {
    const socket = yield* Queue.take(queue)
    if (socket.destroyed) return
    const result = yield* Effect.exit(
      clean.pipe(Effect.flatMap((report) => encodeReply(CleanupReply.cases.Done.make({ report }))))
    )
    socket.end(Exit.match(result, { onFailure: () => failed, onSuccess: (line) => line }))
  }).pipe(Effect.forever, Effect.forkScoped)
})

/** Ask the running owner to clean its own journal using its signed-in session.
 * @category programs
 */
export const requestCleanup = Effect.fn("Map.requestCleanup")(function* (
  target: Target
): Effect.fn.Return<CleanupReport, string | RecordJournalError, FileSystem.FileSystem | Path.Path> {
  const address = yield* endpoint(target)
  const line = yield* CleanupRequest.FromJson.encodeEffect(CleanupRequest.make({ policy: address.policy })).pipe(
    Effect.mapError(() => "Invalid cleanup request")
  )
  const body = yield* Effect.callback<string, string>((resume) => {
    const socket = Net.connect(address.socketPath)
    let body = ""
    socket.setEncoding("utf8").on("data", (part: string) => {
      body += part
    })
    // An owner that exits before answering closes the connection without a reply.
    socket.once("end", () => resume(Str.isEmpty(body) ? Effect.fail(unconfirmed) : Effect.succeed(body)))
    socket.once("error", () => resume(Effect.fail(unconfirmed)))
    socket.write(line + "\n")
    // Interruption closes the connection, as aborting the request did.
    return Effect.sync(() => socket.destroy())
  })
  const reply = yield* CleanupReply.FromJson.decodeEffect(body).pipe(
    Effect.mapError(() => "The cleanup report was invalid")
  )
  if (!CleanupReply.guards.Done(reply)) return yield* Effect.fail(unconfirmed)
  if (reply.report.target !== target.id) return yield* Effect.fail("The cleanup report belongs to another target")
  return reply.report
})
