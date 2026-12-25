/**
 * Scan complete objects and contiguous ranges of one sender's file. Keep the original file boundaries for deletion.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"

import { TextSetting } from "@beep/agent-record-model/Common"
import { EraseEdit } from "@beep/agent-record-model/EraseApi"
import { Cursor, Manifest } from "@beep/agent-record-model/Evidence"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import type { EraseSnapshot, LocalEvidence } from "./EraseSnapshot.task.ts"
import type { Fingerprint } from "./Fingerprint.task.ts"
import { scanChunks } from "./Fingerprint.task.ts"
import { unpackSegment } from "./SegmentBytes.rules.ts"

interface Range {
  readonly key: string
  readonly source: string
  readonly from: number
  readonly to: number
  readonly object: LocalEvidence
}
const byOffset = Order.mapInput(Num.Order, (range: Range) => range.from)

/**
 * The refusal of an erase by fingerprint that cannot read every byte around the object at this key.
 *
 * @see {@link fingerprintEdits} for the plan it stops
 * @category constructors
 */
export const incomplete = (key: string) =>
  RebuildStopped.make({
    reason: `A capture range is missing or ambiguous at ${key}. Its boundary could not be scanned. No erase started.`
  })

/**
 * Include every physical replica of a matching range without joining different snapshots, people or files.
 *
 * @category getters
 */
export const fingerprintEdits = Effect.fn("erase.fingerprintEdits")(function* (input: {
  readonly snapshot: EraseSnapshot
  readonly target: Fingerprint
}): Effect.fn.Return<
  ReadonlyArray<EraseEdit>,
  PlatformError.PlatformError | RebuildStopped,
  FileSystem.FileSystem | Digest.Digest
> {
  const { snapshot, target } = input
  const fs = yield* FileSystem.FileSystem
  const segments = Iterable.flatMap(snapshot.captures, ({ sender, run, manifest }) => {
    const prefix = `evidence/${sender.person}/${sender.machine}/${run}`
    return Iterable.map(manifest.segments, (segment, index) => ({
      sender,
      segment,
      index,
      prefix,
      key: `${prefix}/segments/${segment.sha256}.seg`
    }))
  })
  const sizes = HashMap.fromIterable(Iterable.map(segments, ({ key, segment }) => [key, segment.size] as const))
  /**
   * An object's bytes as they were captured. A segment that no manifest names, or that does not open to the size its
   * manifest says, could hide the secret: it stops the erase.
   */
  const captured = Effect.fnUntraced(function* (
    object: LocalEvidence
  ): Effect.fn.Return<Uint8Array, PlatformError.PlatformError | RebuildStopped> {
    const stored = yield* fs.readFile(object.path)
    if (!Str.endsWith(object.key, ".seg")) return stored
    const opened = HashMap.get(sizes, object.key).pipe(O.flatMap((size) => unpackSegment({ stored, size })))
    return yield* Effect.fromOption(opened, () => incomplete(object.key))
  })
  const standalone = yield* Stream.runFoldEffect(
    Stream.fromIterable(HashMap.values(snapshot.objects), { chunkSize: 1 }),
    HashSet.empty<string>,
    Effect.fnUntraced(function* (matched, object): Effect.fn.Return<
      HashSet.HashSet<string>,
      PlatformError.PlatformError | RebuildStopped,
      Digest.Digest
    > {
      const bytes = yield* captured(object)
      const matches = yield* scanChunks({ target, chunks: [{ bytes, key: object.key }] })
      return HashSet.union(matched, matches)
    })
  )
  const ranges = yield* Stream.fromIterable(segments, { chunkSize: 1 }).pipe(
    Stream.mapEffect(
      Effect.fnUntraced(function* ({
        sender,
        segment,
        index,
        prefix,
        key
      }): Effect.fn.Return<O.Option<Range>, RebuildStopped> {
        if (!Cursor.guards.Bytes(segment.cursor)) return O.none<Range>()
        const object = HashMap.get(snapshot.objects, key)
        if (O.isNone(object)) return yield* incomplete(key)
        const account = segment.writer.account
        const source = A.join(
          A.map(
            [
              sender.person,
              sender.machine,
              account.kind,
              ...(TextSetting.guards.Known(account) ? [account.value] : []),
              segment.source.harness,
              segment.source.repository,
              segment.source.root,
              segment.file
            ],
            (value) => `${value.length}:${value}`
          ),
          ""
        )
        return O.some<Range>({
          key: `${prefix}:${index}`,
          source,
          from: segment.cursor.from,
          to: segment.cursor.to,
          object: object.value
        })
      })
    ),
    Stream.filterMap(Filter.fromPredicateOption((range) => range)),
    Stream.runCollect
  )
  const joined = yield* Effect.reduce(
    R.values(A.groupBy(ranges, (range) => range.source)),
    HashSet.empty<string>,
    Effect.fnUntraced(function* (joined, group): Effect.fn.Return<
      HashSet.HashSet<string>,
      PlatformError.PlatformError | RebuildStopped,
      Digest.Digest
    > {
      const aliases = A.groupBy(group, (range): string => `${range.from}:${range.to}`)
      const ordered = A.sort(
        R.collect(aliases, (_, group) => A.headNonEmpty(group)),
        byOffset
      )
      const initialSuffix: ReadonlyArray<{ readonly bytes: Uint8Array; readonly key: string }> = A.empty()
      const scanned = yield* Effect.reduce(
        ordered,
        () => ({ to: 0, suffix: initialSuffix, joined }),
        Effect.fnUntraced(function* (
          { to, suffix, joined },
          range
        ): Effect.fn.Return<
          {
            readonly to: number
            readonly suffix: ReadonlyArray<{ readonly bytes: Uint8Array; readonly key: string }>
            readonly joined: HashSet.HashSet<string>
          },
          PlatformError.PlatformError | RebuildStopped,
          Digest.Digest
        > {
          if (range.from !== to || range.to < range.from) return yield* incomplete(range.object.key)
          const bytes = yield* captured(range.object)
          const key = `${range.from}:${range.to}`
          // The same text may be stored under two hashes. Two different texts for one range are ambiguous.
          const copies = R.get(aliases, key).pipe(O.getOrElse(() => [range]))
          for (const { object } of A.dedupeWith(copies, (one, other) => one.object.digest === other.object.digest)) {
            if (object.digest === range.object.digest) continue
            const copy = yield* captured(object)
            if (!Eq.equals(copy, bytes)) return yield* incomplete(object.key)
          }
          // A crossing window needs at most length-1 new bytes and length-1 earlier bytes.
          const boundary = yield* scanChunks({
            target,
            chunks: [...suffix, { key, bytes: bytes.subarray(0, target.byteLength - 1) }]
          })
          const matches = Iterable.flatMap(boundary, (id) =>
            Iterable.map(R.get(aliases, id).pipe(O.getOrElse(() => [])), (occurrence) => occurrence.key)
          )
          const pieces = A.append(suffix, { key, bytes })
          const keep = A.unfold({ index: pieces.length - 1, left: target.byteLength - 1 }, ({ index, left }) => {
            const piece = pieces[index]
            if (piece === undefined || left === 0) return O.none()
            const tail = new Uint8Array(piece.bytes.subarray(Math.max(0, piece.bytes.length - left)))
            return O.some([
              { key: piece.key, bytes: tail },
              { index: index - 1, left: left - tail.length }
            ] as const)
          })
          return {
            to: range.to,
            suffix: A.reverse(keep),
            joined: Iterable.reduce(matches, joined, (all, match) => HashSet.add(all, match))
          }
        })
      )
      return scanned.joined
    })
  )
  const standaloneEdits = standalone.pipe(
    Iterable.filterMap(
      Filter.fromPredicateOption((key) =>
        snapshot.objects.pipe(
          HashMap.get(key),
          O.map((entry) => [key, EraseEdit.make({ key, before: entry.digest })] as const)
        )
      )
    ),
    HashMap.fromIterable
  )
  const edits = yield* Effect.reduce(
    snapshot.captures,
    () => standaloneEdits,
    Effect.fnUntraced(function* (
      edits,
      { sender, run, manifest }
    ): Effect.fn.Return<HashMap.HashMap<string, EraseEdit>, RebuildStopped> {
      const prefix = `evidence/${sender.person}/${sender.machine}/${run}`
      const key = `${prefix}/manifest.json`
      const old = yield* Effect.fromOption(HashMap.get(snapshot.objects, key), () => incomplete(key))
      const retained = A.filter(
        manifest.segments,
        (segment, index) =>
          !HashSet.has(standalone, `${prefix}/segments/${segment.sha256}.seg`) &&
          !HashSet.has(joined, `${prefix}:${index}`)
      )
      if (HashSet.has(standalone, key) && A.isReadonlyArrayNonEmpty(retained))
        return yield* RebuildStopped.make({
          reason: "The fingerprint matches a manifest that also describes surviving evidence. No erase started."
        })
      if (retained.length === manifest.segments.length) return edits
      const kept = HashSet.fromIterable(A.map(retained, (segment) => segment.sha256))
      const blobs = yield* Effect.reduce(
        manifest.segments,
        () => edits,
        Effect.fnUntraced(function* (edits, segment): Effect.fn.Return<
          HashMap.HashMap<string, EraseEdit>,
          RebuildStopped
        > {
          if (HashSet.has(kept, segment.sha256)) return edits
          const blob = HashMap.get(snapshot.objects, `${prefix}/segments/${segment.sha256}.seg`)
          if (O.isNone(blob)) return yield* incomplete(key)
          return HashMap.set(edits, blob.value.key, EraseEdit.make({ key: blob.value.key, before: blob.value.digest }))
        })
      )
      const replacement = A.match(retained, {
        onEmpty: () => ({}),
        onNonEmpty: (segments) => ({ retained: Manifest.make(Struct.assign(manifest, { segments })) })
      })
      return HashMap.set(blobs, key, EraseEdit.make({ key, before: old.digest, ...replacement }))
    })
  )
  return edits.pipe(HashMap.values, A.fromIterable)
})
