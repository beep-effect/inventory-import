/**
 * Record writes for the exclusive capture session before releasing them to the transport.
 *
 * @packageDocumentation
 */

import * as Crypto from "node:crypto"
import * as Fs from "node:fs"
import * as FsPromises from "node:fs/promises"
import * as Os from "node:os"
import * as Path from "node:path"

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"
import * as Str from "effect/String"

import { Decision } from "./Guard.rules.ts"
import { openRequests } from "./RecordList.rules.ts"
import { RecordList, Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

const journalJson = S.fromJsonString(RecordList)
const selectedIds = S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "Selected record identifier" })))
const receiptId = S.NonEmptyString.pipe(S.annotateKey({ description: "Identifier returned by the target" }))
const confirmedReply = S.NonEmptyArray(
  S.Struct({
    id: receiptId,
    version: S.NonEmptyString.pipe(S.annotateKey({ description: "Version returned by the target" }))
  }).pipe(S.annotateKey({ description: "Confirmed record and version" }))
)
const removedReply = S.NonEmptyArray(
  S.Struct({ id: receiptId }).pipe(S.annotateKey({ description: "Confirmed removal" }))
)

const createLookupReply = S.Struct({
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
})

/**
 * A journal operation could not be persisted, authorized or confirmed.
 *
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
) {}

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

const failure = (message: string) => new RecordJournalError({ message })
const disk = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: () => failure("Could not access the record journal") })
const missing = (cause: unknown) => P.hasProperty(cause, "code") && cause.code === "ENOENT"

const close = (file: FsPromises.FileHandle) => disk(() => file.close()).pipe(Effect.ignore)

const journalPath = Effect.fn("RecordJournal.path")(function* (
  configured: string
): Effect.fn.Return<string, RecordJournalError> {
  const path = Str.startsWith(configured, "~/") ? Path.join(Os.homedir(), Str.slice(configured, 2)) : configured
  if (!Path.isAbsolute(path) || Path.resolve(path) === Path.parse(path).root)
    return yield* failure("The journal needs an absolute file path")
  const dir = yield* disk(() => FsPromises.realpath(Path.dirname(path)))
  const stat = yield* disk(() => FsPromises.stat(dir))
  if (!stat.isDirectory() || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.())
    return yield* failure("Use an owner-only directory for the record journal")
  const inRepository = yield* Effect.try({
    try: () => {
      let ancestor = dir
      while (true) {
        const exists = (name: string) =>
          Fs.lstatSync(Path.join(ancestor, name), { throwIfNoEntry: false }) !== undefined
        if (exists(".git") || (exists("HEAD") && exists("objects") && exists("refs"))) return true
        const parent = Path.dirname(ancestor)
        if (parent === ancestor) return false
        ancestor = parent
      }
    },
    catch: () => failure("Could not verify that the record journal is outside git")
  })
  if (inRepository) return yield* failure("The record journal must be outside git")
  return Path.join(dir, Path.basename(path))
})

const load = Effect.fn("RecordJournal.load")(function* (input: {
  readonly path: string
  readonly target: string
}): Effect.fn.Return<RecordList | undefined, RecordJournalError> {
  const contents = yield* Effect.acquireUseRelease(
    Effect.tryPromise({
      try: () => FsPromises.open(input.path, Fs.constants.O_RDONLY | Fs.constants.O_NOFOLLOW | Fs.constants.O_NONBLOCK),
      catch: (cause) => (missing(cause) ? undefined : failure("Could not open the record journal"))
    }).pipe(Effect.catchIf(P.isUndefined, () => Effect.succeed(undefined))),
    (file) =>
      Effect.gen(function* () {
        if (file === undefined) return undefined
        const stat = yield* disk(() => file.stat())
        if (!stat.isFile() || (stat.mode & 0o077) !== 0 || stat.nlink !== 1 || stat.uid !== process.getuid?.())
          return yield* failure("Use an owner-only regular file for the record journal")
        return yield* disk(() => file.readFile("utf8"))
      }),
    (file) => (file === undefined ? Effect.void : close(file))
  )
  if (contents === undefined) return undefined
  const records = yield* S.decodeEffect(journalJson, { onExcessProperty: "error" })(contents).pipe(
    Effect.mapError(() => failure("The existing record journal is invalid"))
  )
  if (records.target !== input.target) return yield* failure("The record journal belongs to another target")
  return records
})

const persist = Effect.fn("RecordJournal.persist")(function* (input: {
  readonly path: string
  readonly records: RecordList
}): Effect.fn.Return<void, RecordJournalError> {
  const contents = yield* S.encodeEffect(journalJson)(input.records).pipe(
    Effect.mapError(() => failure("Could not encode the record journal"))
  )
  const dir = Path.dirname(input.path)
  yield* Effect.acquireUseRelease(
    disk(() => FsPromises.mkdtemp(Path.join(dir, ".records-"))),
    (staging) =>
      Effect.gen(function* () {
        const temp = Path.join(staging, "journal")
        yield* Effect.acquireUseRelease(
          disk(() => FsPromises.open(temp, "wx", 0o600)),
          (file) => disk(() => file.writeFile(contents)).pipe(Effect.andThen(disk(() => file.sync()))),
          close
        )
        yield* disk(() => FsPromises.rename(temp, input.path))
        yield* Effect.acquireUseRelease(
          disk(() => FsPromises.open(dir, "r")),
          (file) => disk(() => file.sync()),
          close
        )
      }),
    (staging) => disk(() => FsPromises.rm(staging, { recursive: true, force: true })).pipe(Effect.ignore)
  )
})

const append = (input: { readonly records: RecordList; readonly entries: RecordList["entries"] }) =>
  RecordList.make({ target: input.records.target, entries: [...input.records.entries, ...input.entries] })

const complete = Effect.fn("RecordJournal.complete")(function* (
  input: Pick<JournalWrite<never, never>, "requestId" | "operation" | "action" | "ids"> & { readonly reply: unknown }
): Effect.fn.Return<RecordList["entries"], RecordJournalError> {
  const { requestId, operation, action, ids, reply } = input
  const invalidReply = () => failure("The target reply did not confirm the write")
  const entries = Target.action.guards.Delete(action)
    ? A.map(yield* S.decodeUnknownEffect(removedReply)(reply).pipe(Effect.mapError(invalidReply)), ({ id }) =>
        RecordList.entry.cases.Removed.make({ requestId, id })
      )
    : A.map(
        yield* S.decodeUnknownEffect(confirmedReply)(reply).pipe(Effect.mapError(invalidReply)),
        ({ id, version }) => RecordList.entry.cases.Confirmed.make({ requestId, operation, id, version })
      )
  const returned = A.map(entries, (entry) => entry.id)
  const newRecord = Target.action.guards.Create(action) || Target.action.guards.Child(action)
  const complete = newRecord
    ? returned.length === 1 && !A.some(returned, (id) => A.contains(ids, id))
    : returned.length === ids.length && A.every(ids, (id) => A.contains(returned, id))
  if (!complete) return yield* invalidReply()
  return entries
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
  static readonly location = (target: Target): Effect.Effect<string, RecordJournalError> =>
    target.folders.records === undefined
      ? Effect.fail(failure("No record journal is configured for this target"))
      : journalPath(target.folders.records)

  /** Read one atomic snapshot of an existing journal without acquiring a session or creating a file. */
  static readonly inspect = Effect.fn("RecordJournal.inspect")(function* (
    target: Target
  ): Effect.fn.Return<RecordList, RecordJournalError> {
    const path = yield* RecordJournal.location(target)
    const records = yield* load({ path, target: target.id })
    if (records === undefined) return yield* failure("The configured record journal does not exist")
    return records
  })

  /** Open the target's configured journal, creating it only when absent. */
  static readonly layer = (target: Target): Layer.Layer<RecordJournal, RecordJournalError> =>
    Layer.effect(
      RecordJournal,
      Effect.gen(function* () {
        const prefix = target.prefix
        if (prefix === undefined || target.folders.records === undefined)
          return yield* failure("The target needs a record prefix and journal path")
        const path = yield* journalPath(target.folders.records)
        const location = { path, target: target.id }
        if ((yield* load(location)) === undefined)
          yield* persist({ path, records: RecordList.make({ target: target.id, entries: [] }) })
        const gate = yield* Semaphore.make(1)
        const current = load(location).pipe(
          Effect.flatMap((list) =>
            list === undefined ? failure("The record journal disappeared") : Effect.succeed(list)
          )
        )
        const read: RecordJournalShape["read"] = gate.withPermit(current)
        const write: RecordJournalShape["write"] = Effect.fn("RecordJournal.write")(function* <E, R>(
          input: JournalWrite<E, R>
        ): Effect.fn.Return<RecordList, RecordJournalError | E, R> {
          return yield* gate.withPermit(
            Effect.uninterruptibleMask((restore) =>
              Effect.gen(function* () {
                const records = yield* current
                if (A.some(records.entries, (entry) => entry.requestId === input.requestId))
                  return yield* failure("The request already has a journal entry")
                const ids = yield* S.decodeUnknownEffect(selectedIds)(input.ids).pipe(
                  Effect.mapError(() => failure("Invalid selected record identifiers"))
                )
                const create = Target.action.guards.Create(input.action)
                const child = Target.action.guards.Child(input.action)
                if (
                  A.dedupe(ids).length !== ids.length ||
                  (create ? A.isReadonlyArrayNonEmpty(ids) : !A.isReadonlyArrayNonEmpty(ids)) ||
                  (child && ids.length !== 1)
                )
                  return yield* failure("The selected record identifiers do not match the write")
                const pending = yield* S.decodeUnknownEffect(RecordList.entry.cases.Pending)({
                  _tag: "Pending",
                  operation: input.operation,
                  requestId: input.requestId,
                  ids,
                  ...(create ? { name: prefix + Crypto.randomUUID() } : {})
                }).pipe(Effect.mapError(() => failure("Invalid write intent")))
                const prepared = input.prepare({
                  records,
                  ...(pending.name === undefined ? {} : { name: pending.name })
                })
                if (!Decision.guards.Pass(prepared.decision))
                  return yield* new RecordJournalError({
                    message: "The guard did not release the write",
                    decision: prepared.decision
                  })
                const started = append({ records, entries: [pending] })
                yield* persist({ path, records: started })
                const reply = yield* restore(prepared.send)
                const entries = yield* complete({ ...input, ids, reply })
                const finished = append({ records: started, entries })
                yield* persist({ path, records: finished })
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
                const request = HashMap.get(openRequests(records), input.requestId)
                if (O.isNone(request)) return yield* failure("No pending create matches the request ID")
                const { name, ids, operation } = request.value
                if (name === undefined || !Str.startsWith(name, prefix) || ids?.length !== 0)
                  return yield* failure("The pending entry does not identify a named create")
                const prepared = input.prepare({ records, name, operation })
                if (!Decision.guards.Pass(prepared.decision))
                  return yield* new RecordJournalError({
                    message: "The guard withheld the record lookup",
                    decision: prepared.decision
                  })
                const reply = yield* S.decodeUnknownEffect(createLookupReply)(yield* prepared.lookup).pipe(
                  Effect.mapError(() => failure("The lookup did not establish a complete result and creation version"))
                )
                const [match] = reply.matches
                if (reply.matches.length !== 1 || match?.name !== name)
                  return yield* failure("The lookup did not identify exactly one record with the full pending name")
                if (
                  A.some(records.entries, (entry) => !RecordList.entry.guards.Pending(entry) && entry.id === match.id)
                )
                  return yield* failure("The recovered identifier already appears in the journal")
                const receipt = RecordList.entry.cases.Confirmed.make({
                  requestId: input.requestId,
                  operation,
                  id: match.id,
                  version: match.createdVersion
                })
                const finished = append({ records, entries: [receipt] })
                return yield* persist({ path, records: finished }).pipe(Effect.as(finished), Effect.uninterruptible)
              })
            )
          }
        )
        return RecordJournal.of({ read, write, reconcileCreate })
      }).pipe(Effect.uninterruptible)
    )
}
