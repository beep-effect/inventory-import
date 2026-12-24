/**
 * Record writes for the exclusive capture session before releasing them to the transport.
 *
 * @packageDocumentation
 */

import * as Os from "node:os"

import * as NodeFileSystem from "@effect/platform-node-shared/NodeFileSystem"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Semaphore from "effect/Semaphore"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { FileType } from "@beep/schema/FileType"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Decision } from "./Guard.rules.ts"
import { openRequests } from "./RecordList.rules.ts"
import { RecordList, Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

const selectedIds = S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "Selected record identifier" }))).pipe(
  withStatics((ids) => ({ decodeEffect: S.decodeEffect(ids) }))
)
const receiptId = S.NonEmptyString.pipe(S.annotateKey({ description: "Identifier returned by the target" }))
const confirmedReply = S.NonEmptyArray(
  S.Struct({
    id: receiptId,
    version: S.NonEmptyString.pipe(S.annotateKey({ description: "Version returned by the target" }))
  }).pipe(S.annotateKey({ description: "Confirmed record and version" }))
).pipe(withStatics((reply) => ({ decodeUnknownEffect: S.decodeUnknownEffect(reply) })))
const removedReply = S.NonEmptyArray(
  S.Struct({ id: receiptId }).pipe(S.annotateKey({ description: "Confirmed removal" }))
).pipe(withStatics((reply) => ({ decodeUnknownEffect: S.decodeUnknownEffect(reply) })))

class CreateLookupReply extends S.Opaque<CreateLookupReply, { readonly brand: unique symbol }>()(
  S.Struct({
    exhaustive: S.Literal(true).pipe(S.annotateKey({ description: "The guarded lookup covered all matching records" })),
    matches: S.Array(
      S.Struct({
        id: receiptId,
        name: S.NonEmptyString.pipe(S.annotateKey({ description: "Full stored name returned by the target" })),
        createdVersion: S.NonEmptyString.pipe(
          S.annotateKey({ description: "Version attributable to the original create" })
        )
      })
    ).pipe(S.annotateKey({ description: "Records found by exact name in the original record type" }))
  }).pipe(
    $I.annotate("CreateLookupReply", {
      description: "What an exhaustive lookup found under a lost create's exact name"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(CreateLookupReply)
}
declare namespace CreateLookupReply {
  export interface Encoded {
    readonly exhaustive: true
    readonly matches: ReadonlyArray<{ readonly id: string; readonly name: string; readonly createdVersion: string }>
  }
}

/**
 * A journal operation could not be persisted, authorized or confirmed
 *
 * @see {@link RecordJournalError.Encoded} for fields such as `_tag` and `message`
 * @category errors
 */
export class RecordJournalError extends S.TaggedError<RecordJournalError, { readonly brand: unique symbol }>(
  $I.id("RecordJournalError")
)(
  "RecordJournalError",
  {
    message: S.NonEmptyString.pipe(S.annotateKey({ description: "Diagnostic without request or response data" })),
    decision: Decision.pipe(
      S.annotateKey({ description: "The guard's decision when it withheld the write" }),
      S.optionalKey
    )
  },
  { description: "A journal operation could not be persisted, authorized or confirmed" }
) {
  static readonly is = S.is(this)
}

export declare namespace RecordJournalError {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link RecordJournalError} for the schema that checks fields such as `_tag` and `message`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RecordJournalError"
    readonly message: string
    readonly decision?: Decision.Encoded
  }
}

interface JournalWrite<E, R> {
  readonly requestId: string
  readonly operation: string
  readonly action: Exclude<Target["rules"][number]["action"], (typeof Target.action.cases.Call)["Type"]>
  readonly ids: ReadonlyArray<string>
  readonly prepare: (input: { readonly records: RecordList; readonly name?: string }) => {
    readonly decision: Decision
    readonly send: Effect.Effect<unknown, E, R>
  }
}

interface CreateLookup<E, R> {
  readonly requestId: string
  readonly prepare: (input: { readonly records: RecordList; readonly name: string; readonly operation: string }) => {
    readonly decision: Decision
    readonly lookup: Effect.Effect<unknown, E, R>
  }
}

/**
 * The record journal for a single exclusive session owner.
 *
 * @category services
 */
export interface RecordJournalShape {
  /** Read the current record list, waiting for any write already in progress. */
  readonly read: Effect.Effect<RecordList, RecordJournalError>
  /**
   * Recover a lost create from a guarded, exhaustive lookup of its exact name in the original record type.
   * The adapter must establish the version at creation from the target's evidence and fail if that version is unknown.
   */
  readonly reconcileCreate: <E, R>(input: CreateLookup<E, R>) => Effect.Effect<RecordList, RecordJournalError | E, R>
  /**
   * Serialize authorization, the pending entry, the send, and completion.
   *
   * **Details**
   *
   * Use a stable request ID, the matched business-record action and operation, and the exact selected IDs
   * from the request. A create selects no IDs, and a child selects its one parent. Prepare the exact outgoing
   * request with the supplied name for a create and run the existing guard against the supplied record list.
   * Preparation is synchronous and performs no I/O. When the guard withholds a write, the error carries the
   * original decision so the owner can apply its hold or refusal handling. The send effect owns the deadline
   * and decodes a complete, successful target reply to an array of { id, version }, or { id } for a deletion.
   * A child reply identifies the new child. Fail the effect on any uncertain reply.
   */
  readonly write: <E, R>(input: JournalWrite<E, R>) => Effect.Effect<RecordList, RecordJournalError | E, R>
}

const failure = (message: string) => RecordJournalError.make({ message })
interface JournalDisk {
  readonly fs: FileSystem.FileSystem
  readonly paths: Path.Path
}

/**
 * A configured path with a leading `~/` read from the home directory; any other path is returned as it is.
 *
 * @category converting
 */
export const expandHome: {
  /**
   * Data-last: the configured path first, for a pipe over the path service.
   *
   * **Example** (A home path in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as Path from "effect/Path"
   * import * as Os from "node:os"
   * import { expandHome } from "./RecordJournal.service.ts"
   *
   * const paths = Path.Path.pipe(Effect.service, Effect.provide(Path.layer), Effect.runSync)
   * pipe(paths, expandHome("~/data/records.json")) === paths.join(Os.homedir(), "data/records.json")
   * // => true
   * ```
   */
  (configured: string): (paths: Path.Path) => string
  /**
   * Data-first: the path service and the configured path.
   *
   * **Example** (A path left as it is)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Path from "effect/Path"
   * import { expandHome } from "./RecordJournal.service.ts"
   *
   * const paths = Path.Path.pipe(Effect.service, Effect.provide(Path.layer), Effect.runSync)
   * expandHome(paths, "data/records.json")
   * // => "data/records.json"
   * ```
   */
  (paths: Path.Path, configured: string): string
} = dual(2, (paths: Path.Path, configured: string): string =>
  Str.startsWith(configured, "~/") ? paths.join(Os.homedir(), Str.slice(configured, 2)) : configured
)

/** An absolute path that names a file, never the file system root. */
const isRootedFile: {
  (path: string): (paths: Path.Path) => boolean
  (paths: Path.Path, path: string): boolean
} = dual(
  2,
  (paths: Path.Path, path: string): boolean => paths.isAbsolute(path) && paths.resolve(path) !== paths.parse(path).root
)

/** A directory owned by this process's user that no group or other user can reach. */
const isOwnerOnlyDirectory = (stat: FileSystem.File.Info): boolean =>
  FileType.is.Directory(stat.type) && (stat.mode & 0o077) === 0 && O.contains(stat.uid, process.getuid?.() ?? -1)

const exists: {
  (path: string): (disk: JournalDisk) => Effect.Effect<boolean, PlatformError.PlatformError>
  (disk: JournalDisk, path: string): Effect.Effect<boolean, PlatformError.PlatformError>
} = dual(2, (disk: JournalDisk, path: string): Effect.Effect<boolean, PlatformError.PlatformError> =>
  disk.fs.lstat(path).pipe(
    Effect.as(true),
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(false))
  )
)

/**
 * The directory or one of its ancestors is a git checkout (it holds `.git`) or is itself a git directory (HEAD,
 * objects and refs).
 */
const insideGit: {
  (dir: string): (disk: JournalDisk) => Effect.Effect<boolean, PlatformError.PlatformError>
  (disk: JournalDisk, dir: string): Effect.Effect<boolean, PlatformError.PlatformError>
} = dual(
  2,
  Effect.fnUntraced(function* (disk: JournalDisk, dir: string): Effect.fn.Return<boolean, PlatformError.PlatformError> {
    let ancestor = dir
    while (true) {
      const has = (name: string) => exists(disk, disk.paths.join(ancestor, name))
      if ((yield* has(".git")) || ((yield* has("HEAD")) && (yield* has("objects")) && (yield* has("refs")))) return true
      const parent = disk.paths.dirname(ancestor)
      if (parent === ancestor) return false
      ancestor = parent
    }
  })
)

const journalPath: {
  (configured: string): (disk: JournalDisk) => Effect.Effect<string, RecordJournalError | PlatformError.PlatformError>
  (disk: JournalDisk, configured: string): Effect.Effect<string, RecordJournalError | PlatformError.PlatformError>
} = dual(
  2,
  Effect.fn("RecordJournal.path")(function* (
    disk: JournalDisk,
    configured: string
  ): Effect.fn.Return<string, RecordJournalError | PlatformError.PlatformError> {
    const { fs, paths } = disk
    const path = expandHome(paths, configured)
    if (!isRootedFile(paths, path)) return yield* failure("The journal needs an absolute file path")
    const dir = yield* fs.realPath(paths.dirname(path))
    const stat = yield* fs.stat(dir)
    if (!isOwnerOnlyDirectory(stat)) return yield* failure("Use an owner-only directory for the record journal")
    if (yield* insideGit(disk, dir)) return yield* failure("The record journal must be outside git")
    return paths.join(dir, paths.basename(path))
  })
)

/** A regular file with a single link, owned by this process's user, that no group or other user can reach. */
const isOwnerOnlyJournalFile = (stat: FileSystem.File.Info): boolean =>
  FileType.is.File(stat.type) &&
  (stat.mode & 0o077) === 0 &&
  O.contains(stat.nlink, 1n) &&
  O.contains(stat.uid, process.getuid?.() ?? -1)

/** The whole of an open journal file as UTF-8 text, read in 64 KiB pieces. */
const readAllText = Effect.fnUntraced(function* (file: FileSystem.File): Effect.fn.Return<string, RecordJournalError> {
  const decoder = new TextDecoder()
  let text = ""
  while (true) {
    const chunk = yield* file
      .readAlloc(64 * 1024)
      .pipe(Effect.mapError(() => failure("Could not read the record journal")))
    if (O.isNone(chunk)) return text + decoder.decode()
    text += decoder.decode(chunk.value, { stream: true })
  }
})

const load = Effect.fn("RecordJournal.load")(function* (input: {
  readonly path: string
  readonly target: string
}): Effect.fn.Return<RecordList | undefined, RecordJournalError> {
  const contents = yield* Effect.scoped(
    Effect.gen(function* () {
      const file = yield* NodeFileSystem.openReadOnlyNoFollow(input.path).pipe(
        Effect.catchReason("PlatformError", "NotFound", () => Effect.undefined),
        Effect.mapError(() => failure("Could not open the record journal"))
      )
      if (file === undefined) return undefined
      const stat = yield* file.stat.pipe(Effect.mapError(() => failure("Could not inspect the record journal")))
      if (!isOwnerOnlyJournalFile(stat)) return yield* failure("Use an owner-only regular file for the record journal")
      return yield* readAllText(file)
    })
  )
  if (contents === undefined) return undefined
  const records = yield* RecordList.FromJson.decodeEffect(contents, { onExcessProperty: "error" }).pipe(
    Effect.mapError(() => failure("The existing record journal is invalid"))
  )
  if (records.target !== input.target) return yield* failure("The record journal belongs to another target")
  return records
})

interface JournalSave {
  readonly path: string
  readonly records: RecordList
}

const persist: {
  (save: JournalSave): (disk: JournalDisk) => Effect.Effect<void, RecordJournalError | PlatformError.PlatformError>
  (disk: JournalDisk, save: JournalSave): Effect.Effect<void, RecordJournalError | PlatformError.PlatformError>
} = dual(
  2,
  Effect.fn("RecordJournal.persist")(function* (
    { fs, paths }: JournalDisk,
    save: JournalSave
  ): Effect.fn.Return<void, RecordJournalError | PlatformError.PlatformError, Scope.Scope> {
    const contents = yield* RecordList.FromJson.encodeEffect(save.records).pipe(
      Effect.mapError(() => failure("Could not encode the record journal"))
    )
    const dir = paths.dirname(save.path)
    const staging = yield* fs.makeTempDirectoryScoped({ directory: dir, prefix: ".records-" })
    const temp = paths.join(staging, "journal")
    yield* Effect.scoped(
      Effect.gen(function* () {
        const file = yield* fs.open(temp, { flag: "wx", mode: 0o600 })
        yield* file.writeAll(new TextEncoder().encode(contents))
        yield* file.sync
      })
    )
    yield* fs.rename(temp, save.path)
    const directory = yield* fs.open(dir, { flag: "r" })
    yield* directory.sync
  }, Effect.scoped)
)

const append = (input: { readonly records: RecordList; readonly entries: RecordList["entries"] }) =>
  RecordList.make({ target: input.records.target, entries: [...input.records.entries, ...input.entries] })

const complete = Effect.fn("RecordJournal.complete")(function* (
  input: Pick<JournalWrite<never, never>, "requestId" | "operation" | "action" | "ids"> & { readonly reply: unknown }
): Effect.fn.Return<RecordList["entries"], RecordJournalError> {
  const { requestId, operation, action, ids, reply } = input
  const invalidReply = () => failure("The target reply did not confirm the write")
  const entries = Target.action.guards.Delete(action)
    ? yield* removedReply.decodeUnknownEffect(reply).pipe(
        Effect.mapBoth({
          onFailure: invalidReply,
          onSuccess: A.map(({ id }) => RecordList.entry.cases.Removed.make({ requestId, id }))
        })
      )
    : yield* confirmedReply.decodeUnknownEffect(reply).pipe(
        Effect.mapBoth({
          onFailure: invalidReply,
          onSuccess: A.map(({ id, version }) =>
            RecordList.entry.cases.Confirmed.make({ requestId, operation, id, version })
          )
        })
      )
  const returned = A.map(entries, (entry) => entry.id)
  const newRecord = Target.action.guards.Create(action) || Target.action.guards.Child(action)
  const complete = newRecord
    ? returned.length === 1 && !A.some(returned, (id) => A.contains(ids, id))
    : returned.length === ids.length && A.every(ids, (id) => A.contains(returned, id))
  if (!complete) return yield* invalidReply()
  return entries
})

type WriteAction = JournalWrite<never, never>["action"]

/** Distinct identifiers: none for a create, exactly one parent for a child, at least one otherwise. */
const idsFitAction: {
  (ids: ReadonlyArray<string>): (action: WriteAction) => boolean
  (action: WriteAction, ids: ReadonlyArray<string>): boolean
} = dual(
  2,
  (action: WriteAction, ids: ReadonlyArray<string>): boolean =>
    A.dedupe(ids).length === ids.length &&
    Target.action.guards.Create(action) !== A.isReadonlyArrayNonEmpty(ids) &&
    (!Target.action.guards.Child(action) || ids.length === 1)
)

/** The pending entry for a write; a create also gets a fresh name under the target's prefix. */
const pendingEntry = (options: {
  readonly input: Pick<JournalWrite<never, never>, "requestId" | "operation" | "action">
  readonly ids: ReadonlyArray<string>
  readonly prefix: string
}) =>
  RecordList.entry.cases.Pending.makeEffect({
    operation: options.input.operation,
    requestId: options.input.requestId,
    ids: options.ids,
    ...(Target.action.guards.Create(options.input.action) ? { name: options.prefix + SecureRandom.uuidV4Unsafe() } : {})
  }).pipe(Effect.mapError(() => failure("Invalid write intent")))

/**
 * The name and operation of the open create a request started: a pending entry with a name under the target's prefix
 * and no record identifiers.
 */
const pendingCreate = Effect.fnUntraced(function* (input: {
  readonly records: RecordList
  readonly requestId: string
  readonly prefix: string
}): Effect.fn.Return<
  { readonly name: string; readonly operation: RecordList.Pending["operation"] },
  RecordJournalError
> {
  const request = HashMap.get(openRequests(input.records), input.requestId)
  if (O.isNone(request)) return yield* failure("No pending create matches the request ID")
  const { name, ids, operation } = request.value
  if (name === undefined || !Str.startsWith(name, input.prefix) || ids === undefined || A.isReadonlyArrayNonEmpty(ids))
    return yield* failure("The pending entry does not identify a named create")
  return { name, operation }
})

/**
 * The one record a lookup found under the pending create's full name, which the journal must not already hold as a
 * receipt.
 */
const recoveredMatch = Effect.fnUntraced(function* (input: {
  readonly records: RecordList
  readonly reply: CreateLookupReply
  readonly name: string
}): Effect.fn.Return<CreateLookupReply["matches"][number], RecordJournalError> {
  const { records, reply, name } = input
  const [match] = reply.matches
  if (reply.matches.length !== 1 || match?.name !== name)
    return yield* failure("The lookup did not identify exactly one record with the full pending name")
  if (A.some(records.entries, (entry) => !RecordList.entry.guards.Pending(entry) && entry.id === match.id))
    return yield* failure("The recovered identifier already appears in the journal")
  return match
})

/**
 * Open a journal within the exclusive capture session.
 *
 * **Details**
 *
 * Acquire the target's session lock before building this layer, share it across request handlers, and stop
 * those handlers before releasing the lock. The owner prepares the private parent directory in advance.
 * Use a fresh layer on reopening. An existing file must decode and match the target before it can be used.
 *
 * @category services
 */
export class RecordJournal extends Context.Service<RecordJournal, RecordJournalShape>()($I.id("RecordJournal")) {
  /** Resolve the owner-only external journal location used for session control. */
  static readonly location = Effect.fn("RecordJournal.location")(function* (
    target: Target
  ): Effect.fn.Return<string, RecordJournalError, FileSystem.FileSystem | Path.Path> {
    if (target.folders.records === undefined) return yield* failure("No record journal is configured for this target")
    const storage = { fs: yield* FileSystem.FileSystem, paths: yield* Path.Path }
    return yield* journalPath(storage, target.folders.records).pipe(
      Effect.catchTag("PlatformError", () => Effect.fail(failure("Could not check the record journal path")))
    )
  })

  /** Read one atomic snapshot of an existing journal without acquiring a session or creating a file. */
  static readonly inspect = Effect.fn("RecordJournal.inspect")(function* (
    target: Target
  ): Effect.fn.Return<RecordList, RecordJournalError, FileSystem.FileSystem | Path.Path> {
    const path = yield* RecordJournal.location(target)
    const records = yield* load({ path, target: target.id })
    if (records === undefined) return yield* failure("The configured record journal does not exist")
    return records
  })

  /** Open the target's configured journal, creating it only when absent. */
  static readonly layer = (
    target: Target
  ): Layer.Layer<RecordJournal, RecordJournalError, FileSystem.FileSystem | Path.Path> =>
    Layer.effect(
      RecordJournal,
      Effect.gen(function* () {
        const prefix = yield* Effect.fromNullishOr(
          target.folders.records === undefined ? undefined : target.prefix
        ).pipe(Effect.mapError(() => failure("The target needs a record prefix and journal path")))
        const storage = { fs: yield* FileSystem.FileSystem, paths: yield* Path.Path }
        const path = yield* RecordJournal.location(target)
        const save = (records: RecordList) =>
          persist(storage, { path, records }).pipe(
            Effect.mapError(() => failure("Could not persist the record journal"))
          )
        const location = { path, target: target.id }
        if ((yield* load(location)) === undefined) yield* save(RecordList.make({ target: target.id, entries: [] }))
        const gate = yield* Semaphore.make(1)
        const current = load(location).pipe(
          Effect.filterOrFail(P.isNotUndefined, () => failure("The record journal disappeared"))
        )
        const read: RecordJournalShape["read"] = gate.withPermit(current)
        const write: RecordJournalShape["write"] = Effect.fn("RecordJournal.write")(function* <E, R>(
          input: JournalWrite<E, R>
        ): Effect.fn.Return<RecordList, RecordJournalError | E, R> {
          return yield* gate.withPermit(
            Effect.uninterruptibleMask(
              Effect.fnUntraced(function* (
                restore: <AX, EX, RX>(effect: Effect.Effect<AX, EX, RX>) => Effect.Effect<AX, EX, RX>
              ): Effect.fn.Return<RecordList, RecordJournalError | E, R> {
                const records = yield* current
                if (A.some(records.entries, (entry) => entry.requestId === input.requestId))
                  return yield* failure("The request already has a journal entry")
                const ids = yield* selectedIds
                  .decodeEffect(input.ids)
                  .pipe(Effect.mapError(() => failure("Invalid selected record identifiers")))
                if (!idsFitAction(input.action, ids))
                  return yield* failure("The selected record identifiers do not match the write")
                const pending = yield* pendingEntry({ input, ids, prefix })
                const prepared = input.prepare({
                  records,
                  ...(pending.name === undefined ? {} : { name: pending.name })
                })
                if (!Decision.guards.Pass(prepared.decision))
                  return yield* RecordJournalError.make({
                    message: "The guard did not release the write",
                    decision: prepared.decision
                  })
                const started = append({ records, entries: [pending] })
                yield* save(started)
                const reply = yield* restore(prepared.send)
                const entries = yield* complete({ ...input, ids, reply })
                const finished = append({ records: started, entries })
                yield* save(finished)
                return finished
              })
            )
          )
        })
        const reconcileCreate: RecordJournalShape["reconcileCreate"] = Effect.fn("RecordJournal.reconcileCreate")(
          function* <E, R>(input: CreateLookup<E, R>): Effect.fn.Return<RecordList, RecordJournalError | E, R> {
            return yield* gate.withPermit(
              Effect.gen(function* () {
                const records = yield* current
                const { name, operation } = yield* pendingCreate({ records, requestId: input.requestId, prefix })
                const prepared = input.prepare({ records, name, operation })
                if (!Decision.guards.Pass(prepared.decision))
                  return yield* RecordJournalError.make({
                    message: "The guard withheld the record lookup",
                    decision: prepared.decision
                  })
                const found = yield* prepared.lookup
                const reply = yield* CreateLookupReply.decodeUnknownEffect(found).pipe(
                  Effect.mapError(() => failure("The lookup did not establish a complete result and creation version"))
                )
                const match = yield* recoveredMatch({ records, reply, name })
                const receipt = RecordList.entry.cases.Confirmed.make({
                  requestId: input.requestId,
                  operation,
                  id: match.id,
                  version: match.createdVersion
                })
                const finished = append({ records, entries: [receipt] })
                return yield* save(finished).pipe(Effect.as(finished), Effect.uninterruptible)
              })
            )
          }
        )
        return RecordJournal.of({ read, write, reconcileCreate })
      }).pipe(Effect.uninterruptible)
    )
}
