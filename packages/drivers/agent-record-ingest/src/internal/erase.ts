/**
 * A conditional R2 journal serializes erases. Each checked edit is repeatable after an interrupted request. Once the
 * evidence edits are done, the erase deletes the agent loop's replay candidates cut from what it removed, under the
 * same erase credential, and marks the session or segments so the loop's door keeps no candidate of them again.
 *
 * @see {@link eraseHandlers} for the routes that resume a journaled erase
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Hex from "effect/encoding/Hex"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiError from "effect/http-api/HttpApiError"

import type { R2ObjectBody } from "@cloudflare/workers-types"

import { Sha256, Writer } from "@beep/agent-record-model/Common"
import { EraseBatch, EraseStatus } from "@beep/agent-record-model/EraseApi"
import type { ErasedSession } from "@beep/agent-record-model/Evidence"
import { Erased, Manifest, Segment, Tombstone } from "@beep/agent-record-model/Evidence"
import { IngestApi } from "@beep/agent-record-model/IngestApi"
import {
  ReplayCandidate,
  erasedSegmentMark,
  erasedSessionMark,
  loopPrefix,
  sessionName
} from "@beep/agent-record-model/ReplayCandidate"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { IngestBindings } from "./bucket.ts"
import { authorizeCredential, listKeys } from "./bucket.ts"

const journal = "erase/current"
// The state the journal object's metadata records: Active while a batch runs, Complete once it has finished.
const JournalState = LiteralKit(["Active", "Complete"])
const failed = () => HttpApiError.InternalServerError.make({})
const conflict = () => HttpApiError.Conflict.make({})
const keyListJson = S.Array(S.String).pipe(
  S.fromJsonString,
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
const deletedSegment = /\/segments\/([a-f0-9]{64})\.seg$/
const textOf = (object: R2ObjectBody) => Effect.tryPromise({ try: () => object.text(), catch: failed })
const hashOf = (object: R2ObjectBody) =>
  Effect.tryPromise({
    try: () => object.arrayBuffer(),
    catch: failed
  }).pipe(
    Effect.flatMap((bytes) => Effect.tryPromise({ try: () => crypto.subtle.digest("SHA-256", bytes), catch: failed })),
    Effect.map((digest) => Hex.encode(new Uint8Array(digest)))
  )

/**
 * Starting, replaying or finishing this journal requires the configured erase secret and a valid operator identity.
 *
 * @see {@link EraseBatch} for the edits submitted for one erase
 * @category constructors
 */
export const eraseHandlers = (env: IngestBindings) => {
  const bucket = env.EVIDENCE
  const read = (key: string) =>
    Effect.tryPromise({ try: () => bucket.get(key), catch: failed }).pipe(Effect.map(O.fromNullOr))
  const head = (key: string) =>
    Effect.tryPromise({ try: () => bucket.head(key), catch: failed }).pipe(Effect.map(O.fromNullOr))
  const put = (input: { readonly key: string; readonly text: string }) =>
    Effect.tryPromise({ try: () => bucket.put(input.key, input.text), catch: failed })
  const drop = (key: string) => Effect.tryPromise({ try: () => bucket.delete(key), catch: failed })
  const operator = Effect.fn("erase.operator")(function* (
    header: string | undefined
  ): Effect.fn.Return<Writer, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
    const secret = O.fromUndefinedOr(env.AGENT_RECORD_ERASE).pipe(O.filter(Str.isNonEmpty))
    const supplied = O.fromUndefinedOr(header)
    if (O.isNone(secret) || O.isNone(supplied)) return yield* HttpApiError.Unauthorized.make({})
    yield* authorizeCredential({
      expected: Redacted.make(`Bearer ${secret.value}`),
      supplied: Redacted.make(supplied.value)
    })
    return yield* Writer.decodeUnknownEffect({
      person: env.ERASE_PERSON,
      machine: env.ERASE_MACHINE,
      account: { kind: "Unknown" }
    }).pipe(Effect.mapError(failed))
  })
  const revision = Effect.fn("erase.revision")(function* (): Effect.fn.Return<
    Sha256,
    HttpApiError.InternalServerError
  > {
    const pages = Stream.paginate(O.none<string>(), (cursor) =>
      Effect.tryPromise({
        try: () => bucket.list({ prefix: "evidence/", ...(O.isNone(cursor) ? {} : { cursor: cursor.value }) }),
        catch: failed
      }).pipe(Effect.map((page) => [[page.objects], page.truncated ? O.some(O.some(page.cursor)) : O.none()]))
    )
    const stamp = yield* Stream.runFoldEffect(
      pages,
      () => "",
      Effect.fnUntraced(function* (stamp, objects): Effect.fn.Return<string, HttpApiError.InternalServerError> {
        const entries = A.join(
          A.map(objects, (entry) => `${entry.key.length}:${entry.key}:${entry.etag}`),
          "\n"
        )
        const bytes = new TextEncoder().encode(stamp + entries)
        const hashed = yield* Effect.tryPromise({ try: () => crypto.subtle.digest("SHA-256", bytes), catch: failed })
        return Hex.encode(new Uint8Array(hashed))
      })
    )
    return Sha256.make(stamp)
  })
  const active = Effect.fn("erase.active")(function* (): Effect.fn.Return<
    O.Option<{ readonly batch: EraseBatch; readonly object: R2ObjectBody }>,
    HttpApiError.InternalServerError
  > {
    const object = yield* read(journal)
    if (O.isNone(object) || JournalState.is.Complete(object.value.customMetadata?.state)) return O.none()
    const batch = yield* textOf(object.value).pipe(
      Effect.flatMap(EraseBatch.FromJson.decodeEffect),
      Effect.mapError(failed)
    )
    if (yield* head(`erase/complete/${batch.operation}`).pipe(Effect.map(O.isSome))) return O.none()
    return O.some({ batch, object: object.value })
  })
  const listAll = Effect.fn("erase.listAll")(function* (
    prefix: string
  ): Effect.fn.Return<ReadonlyArray<string>, HttpApiError.InternalServerError> {
    return yield* listKeys({ bucket, prefix })
  })
  const candidateMatches = Effect.fnUntraced(function* (
    batch: EraseBatch
  ): Effect.fn.Return<ReadonlyArray<string>, HttpApiError.InternalServerError> {
    const prefix = `${loopPrefix}candidates/`
    if (Erased.guards.Session(batch.erased)) {
      yield* put({ key: erasedSessionMark(batch.erased), text: batch.operation })
      const keys = yield* listAll(prefix)
      return A.filter(keys, Str.endsWith(`/${sessionName(batch.erased)}.json`))
    }
    const deleted = A.filterMap(
      batch.edits,
      Filter.fromPredicateOption((edit) =>
        O.isNone(O.fromUndefinedOr(edit.retained))
          ? Str.match(deletedSegment)(edit.key).pipe(O.flatMap((hit) => O.fromUndefinedOr(hit[1])))
          : O.none()
      )
    )
    if (A.isReadonlyArrayEmpty(deleted)) return []
    const removed = HashSet.fromIterable(deleted)
    for (const sha256 of deleted) yield* put({ key: erasedSegmentMark(Sha256.make(sha256)), text: batch.operation })
    const keys = yield* listAll(prefix)
    const selected = yield* Effect.forEach(
      keys,
      Effect.fnUntraced(function* (key): Effect.fn.Return<O.Option<string>, HttpApiError.InternalServerError> {
        const object = yield* read(key)
        if (O.isNone(object)) return O.none()
        const candidate = yield* textOf(object.value).pipe(
          Effect.flatMap(ReplayCandidate.FromJson.decodeEffect),
          Effect.mapError(failed)
        )
        return A.some(candidate.segments, (sha256) => HashSet.has(removed, sha256)) ? O.some(key) : O.none()
      }),
      { concurrency: 1 }
    )
    return A.getSomes(selected)
  })
  /** Delete the loop's candidates of an erased session, or cut from a deleted segment; the list is kept to resume. */
  const eraseCandidates = Effect.fn("erase.candidates")(function* (
    batch: EraseBatch
  ): Effect.fn.Return<number, HttpApiError.InternalServerError> {
    const listKey = `erase/candidates/${batch.operation}`
    const recorded = yield* read(listKey)
    let found: ReadonlyArray<string>
    if (O.isSome(recorded))
      found = yield* textOf(recorded.value).pipe(Effect.flatMap(keyListJson.decodeEffect), Effect.mapError(failed))
    else {
      const matches = yield* candidateMatches(batch)
      const encoded = yield* keyListJson.encodeEffect(matches).pipe(Effect.mapError(failed))
      yield* put({ key: listKey, text: encoded })
      found = matches
    }
    for (const key of found) {
      yield* put({ key: `erase/sealed/${key}`, text: batch.operation })
      yield* drop(key)
    }
    return found.length
  })
  const checkRetained = Effect.fnUntraced(function* ({
    key,
    retained
  }: {
    readonly key: string
    readonly retained: Manifest
  }): Effect.fn.Return<void, HttpApiError.Conflict | HttpApiError.InternalServerError> {
    const original = yield* read(key)
    if (O.isNone(original)) return yield* conflict()
    const manifest = yield* textOf(original.value).pipe(
      Effect.flatMap(Manifest.FromJson.decodeEffect),
      Effect.mapError(conflict)
    )
    const kept = retained.segments
    const index = A.reduce(manifest.segments, 0, (index, entry) => {
      const next = O.fromUndefinedOr(kept[index])
      return O.isSome(next) && Segment.equivalence(entry, next.value) ? index + 1 : index
    })
    if (
      index !== kept.length ||
      kept.length >= manifest.segments.length ||
      !Manifest.equivalence(Manifest.make(Struct.assign(manifest, { segments: kept })), retained)
    )
      return yield* conflict()
  })
  const validateEdit = Effect.fnUntraced(function* ({
    edit,
    sender
  }: {
    readonly edit: EraseBatch["edits"][number]
    readonly sender: O.Option<NonNullable<ErasedSession["sender"]>>
  }): Effect.fn.Return<void, HttpApiError.Conflict | HttpApiError.InternalServerError> {
    const retained = O.fromUndefinedOr(edit.retained)
    if (O.exists(sender, (owner) => !Str.startsWith(edit.key, `evidence/${owner.person}/${owner.machine}/`)))
      return yield* conflict()
    if (O.isSome(retained) && !Str.endsWith(edit.key, "/manifest.json")) return yield* conflict()
    const old = yield* read(edit.key)
    if (O.isNone(old) || (yield* hashOf(old.value)) !== edit.before) return yield* conflict()
    if (O.isSome(retained)) yield* checkRetained({ key: edit.key, retained: retained.value })
  })
  const validateEdits = Effect.fnUntraced(function* (
    payload: EraseBatch
  ): Effect.fn.Return<void, HttpApiError.Conflict | HttpApiError.InternalServerError> {
    const sender = Erased.guards.Session(payload.erased) ? O.fromUndefinedOr(payload.erased.sender) : O.none()
    if (Erased.guards.Session(payload.erased) && O.isNone(sender)) return yield* conflict()
    yield* Effect.forEach(payload.edits, (edit) => validateEdit({ edit, sender }), {
      concurrency: 1,
      discard: true
    })
  })
  const load = (operation: string) =>
    active().pipe(
      Effect.flatMap(
        O.match({
          onNone: () => Effect.fail(conflict()),
          onSome: (entry) => (entry.batch.operation === operation ? Effect.succeed(entry) : Effect.fail(conflict()))
        })
      )
    )
  /** Rewrites a manifest to list only its retained segments, unless an earlier attempt already wrote it. */
  const rewriteRetained = Effect.fnUntraced(function* ({
    edit,
    old,
    retained
  }: {
    readonly edit: EraseBatch["edits"][number]
    readonly old: O.Option<R2ObjectBody>
    readonly retained: NonNullable<EraseBatch["edits"][number]["retained"]>
  }): Effect.fn.Return<void, HttpApiError.Conflict | HttpApiError.InternalServerError> {
    if (O.isNone(old)) return yield* conflict()
    const encoded = yield* Manifest.FromJson.encodeEffect(Manifest.make(retained)).pipe(Effect.mapError(failed))
    const current = yield* textOf(old.value)
    if (current === encoded) return
    const digest = yield* Effect.tryPromise({
      try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(current)),
      catch: failed
    })
    if (Hex.encode(new Uint8Array(digest)) !== edit.before) return yield* conflict()
    const replaced = yield* Effect.tryPromise({
      try: () =>
        bucket.put(edit.key, encoded, {
          onlyIf: { etagMatches: old.value.etag },
          customMetadata: { ...old.value.customMetadata }
        }),
      catch: failed
    })
    if (O.isNone(O.fromNullOr(replaced))) return yield* conflict()
  })
  /** Seals a removed object's key under the erase and deletes it, when what is stored is what was checked. */
  const sealRemoved = Effect.fnUntraced(function* ({
    edit,
    old,
    operation
  }: {
    readonly edit: EraseBatch["edits"][number]
    readonly old: O.Option<R2ObjectBody>
    readonly operation: string
  }): Effect.fn.Return<void, HttpApiError.Conflict | HttpApiError.InternalServerError> {
    if (O.isSome(old) && (yield* hashOf(old.value)) !== edit.before) return yield* conflict()
    yield* put({ key: `erase/sealed/${edit.key}`, text: operation })
    yield* drop(edit.key)
  })
  /** Applies one checked edit: a retained manifest is rewritten, any other object is sealed and deleted. */
  const applyEdit = Effect.fnUntraced(function* ({
    edit,
    operation
  }: {
    readonly edit: EraseBatch["edits"][number]
    readonly operation: string
  }): Effect.fn.Return<void, HttpApiError.Conflict | HttpApiError.InternalServerError> {
    const retained = O.fromUndefinedOr(edit.retained)
    const old = yield* read(edit.key)
    if (O.isSome(retained)) return yield* rewriteRetained({ edit, old, retained: retained.value })
    yield* sealRemoved({ edit, old, operation })
  })
  /** Records how many edits are applied, conditional on the progress the attempt read. */
  const saveProgress = Effect.fnUntraced(function* ({
    key,
    progress,
    next
  }: {
    readonly key: string
    readonly progress: O.Option<R2ObjectBody>
    readonly next: number
  }): Effect.fn.Return<void, HttpApiError.InternalServerError> {
    const onlyIf = O.isSome(progress) ? { etagMatches: progress.value.etag } : { etagDoesNotMatch: "*" }
    yield* Effect.tryPromise({ try: () => bucket.put(key, String(next), { onlyIf }), catch: failed })
  })
  /** Deletes the loop's candidates of the erase, then writes its tombstone. */
  const writeTombstone = Effect.fnUntraced(function* ({
    batch,
    by,
    object
  }: {
    readonly batch: EraseBatch
    readonly by: Writer
    readonly object: R2ObjectBody
  }): Effect.fn.Return<void, HttpApiError.InternalServerError> {
    const candidates = yield* eraseCandidates(batch)
    const tombstone = Tombstone.make({
      erased: batch.erased,
      reason: batch.reason,
      by,
      erasedAt: DateTime.fromDateUnsafe(object.uploaded),
      objects: A.filter(batch.edits, (edit) => O.isNone(O.fromUndefinedOr(edit.retained))).length,
      candidates
    })
    const encoded = yield* Tombstone.FromJson.encodeEffect(tombstone).pipe(Effect.mapError(failed))
    yield* put({ key: `erase/tombstones/${batch.operation}`, text: encoded })
  })
  /** When the published witness names the generation and came after the erase started, the time it was published. */
  const publishedSince = Effect.fnUntraced(function* ({
    generation,
    started
  }: {
    readonly generation: string
    readonly started: R2ObjectBody
  }): Effect.fn.Return<DateTime.Utc, HttpApiError.Conflict | HttpApiError.InternalServerError> {
    const current = yield* read("witness/current")
    if (
      O.isNone(current) ||
      (yield* textOf(current.value)) !== generation ||
      DateTime.isLessThan(DateTime.fromDateUnsafe(current.value.uploaded), DateTime.fromDateUnsafe(started.uploaded))
    )
      return yield* conflict()
    return DateTime.fromDateUnsafe(current.value.uploaded)
  })
  /** Deletes every witness object of another generation published before this one. */
  const dropOlderWitness = Effect.fnUntraced(function* ({
    generation,
    publishedAt
  }: {
    readonly generation: string
    readonly publishedAt: DateTime.Utc
  }): Effect.fn.Return<void, HttpApiError.InternalServerError> {
    let cursor = O.none<string>()
    do {
      const page = yield* Effect.tryPromise({
        try: () => bucket.list({ prefix: "witness/", ...(O.isSome(cursor) ? { cursor: cursor.value } : {}) }),
        catch: failed
      })
      const old = A.filter(
        page.objects,
        (part) =>
          /^witness\/[0-9a-f-]{36}\//.test(part.key) &&
          !Str.startsWith(part.key, `witness/${generation}/`) &&
          DateTime.isLessThan(DateTime.fromDateUnsafe(part.uploaded), publishedAt)
      )
      if (A.isReadonlyArrayNonEmpty(old))
        yield* Effect.tryPromise({ try: () => bucket.delete(A.map(old, (part) => part.key)), catch: failed })
      cursor = page.truncated ? O.some(page.cursor) : O.none()
    } while (O.isSome(cursor))
  })
  return HttpApiBuilder.group(IngestApi, "erase", (handlers) =>
    handlers
      .handle(
        "status",
        Effect.fnUntraced(function* ({
          request
        }): Effect.fn.Return<EraseStatus, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
          yield* operator(request.headers.authorization)
          const entry = yield* active()
          const stamp = O.isNone(entry) ? { revision: yield* revision() } : {}
          return EraseStatus.make(
            O.isSome(entry) ? { request: entry.value.batch.request, operation: entry.value.batch.operation } : stamp
          )
        })
      )
      .handle(
        "start",
        Effect.fnUntraced(function* ({
          payload,
          request
        }): Effect.fn.Return<
          void,
          HttpApiError.Unauthorized | HttpApiError.InternalServerError | HttpApiError.Conflict
        > {
          yield* operator(request.headers.authorization)
          const previous = yield* head(journal)
          if (
            (yield* active().pipe(Effect.map(O.isSome))) ||
            (yield* head(`erase/complete/${payload.operation}`).pipe(Effect.map(O.isSome)))
          )
            return yield* conflict()
          if ((yield* revision()) !== payload.revision) return yield* conflict()
          yield* validateEdits(payload)
          const encoded = yield* EraseBatch.FromJson.encodeEffect(payload).pipe(Effect.mapError(failed))
          const onlyIf = O.isNone(previous) ? { etagDoesNotMatch: "*" } : { etagMatches: previous.value.etag }
          const stored = yield* Effect.tryPromise({
            try: () =>
              bucket.put(journal, encoded, {
                onlyIf,
                customMetadata: { state: "Active", operation: payload.operation }
              }),
            catch: failed
          })
          if (O.isNone(O.fromNullOr(stored))) return yield* conflict()
        })
      )
      .handle(
        "apply",
        Effect.fnUntraced(function* ({
          params,
          request
        }): Effect.fn.Return<
          boolean,
          HttpApiError.Unauthorized | HttpApiError.InternalServerError | HttpApiError.Conflict
        > {
          const by = yield* operator(request.headers.authorization)
          const { batch, object } = yield* load(params.operation)
          if (yield* head(`erase/tombstones/${batch.operation}`).pipe(Effect.map(O.isSome))) return true
          const progressKey = `erase/progress/${batch.operation}`
          const progress = yield* read(progressKey)
          const first = O.isSome(progress) ? yield* textOf(progress.value).pipe(Effect.map(Number)) : 0
          const edits = A.take(A.drop(batch.edits, first), 12)
          for (const edit of edits) yield* applyEdit({ edit, operation: batch.operation })
          const next = first + edits.length
          if (next < batch.edits.length) {
            yield* saveProgress({ key: progressKey, progress, next })
            return false
          }
          yield* writeTombstone({ batch, by, object })
          return true
        })
      )
      .handle(
        "finish",
        Effect.fnUntraced(function* ({
          params,
          query,
          request
        }): Effect.fn.Return<
          void,
          HttpApiError.Unauthorized | HttpApiError.InternalServerError | HttpApiError.Conflict
        > {
          yield* operator(request.headers.authorization)
          const { batch, object } = yield* load(params.operation)
          if (yield* head(`erase/tombstones/${batch.operation}`).pipe(Effect.map(O.isNone))) return yield* conflict()
          const publishedAt = yield* publishedSince({ generation: query.generation, started: object })
          yield* dropOlderWitness({ generation: query.generation, publishedAt })
          yield* put({ key: `erase/complete/${batch.operation}`, text: query.generation })
          yield* Effect.tryPromise({
            try: () =>
              bucket.put(journal, batch.operation, {
                onlyIf: { etagMatches: object.etag },
                customMetadata: { state: "Complete" }
              }),
            catch: failed
          })
        })
      )
  )
}
