/**
 * Scan complete objects and the ranges of one sender's file as one text. The one thing not to break: every stored
 * object is read, by one pass or the other, and one that cannot be read stops the erase. Two readings of one place that
 * disagree are both read, since the secret may be in only one of them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"

import { TextSetting } from "@beep/agent-record-model/Common"
import { EraseEdit } from "@beep/agent-record-model/EraseApi"
import { Cursor, Manifest } from "@beep/agent-record-model/Evidence"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import { storiesOf } from "./CaptureRanges.rules.ts"
import type { StoredCapture } from "./Erase.rules.ts"
import type { EraseSnapshot, LocalEvidence } from "./EraseSnapshot.task.ts"
import type { Fingerprint } from "./Fingerprint.schema.ts"
import { scanChunks } from "./Fingerprint.task.ts"
import { unpackSegment } from "./SegmentBytes.rules.ts"

/** A segment as its manifest names it, with where its bytes are stored. */
interface Named {
  readonly sender: StoredCapture["sender"]
  readonly segment: Manifest["segments"][number]
  readonly prefix: string
  readonly index: number
  readonly key: string
}

/** One captured range of a file: `key` is its place in a manifest, `text` is equal when two ranges hold one text. */
interface Range {
  readonly key: string
  readonly source: string
  readonly file: string
  readonly from: number
  readonly to: number
  readonly size: ByteSize.ByteSize
  readonly text: string
  readonly object: LocalEvidence
}

/** A stretch of a file's text, with every range that holds it. */
interface Chunk {
  readonly key: string
  readonly bytes: Uint8Array
  readonly owners: ReadonlyArray<string>
}

/** One text of a place as it was read: where it ends, its last few bytes and the ranges that hold the secret. */
interface Read {
  readonly to: number
  readonly suffix: ReadonlyArray<Chunk>
  readonly matched: HashSet.HashSet<string>
}

/** How far one file was read: its last few bytes in each text of them, what matched and the holes passed. */
interface Walk {
  readonly end: number
  readonly suffixes: ReadonlyArray<ReadonlyArray<Chunk>>
  readonly matched: HashSet.HashSet<string>
  readonly gaps: ReadonlyArray<string>
}

type Failure = PlatformError.PlatformError | RebuildStopped
type Needs = FileSystem.FileSystem | Digest.Digest

const byOffset = Order.mapInput(Num.Order, (starts: A.NonEmptyReadonlyArray<Range>) => A.headNonEmpty(starts).from)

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

/** The refusal at a segment no manifest names: its size is unknown, so its text cannot be read. */
const unnamed = (key: string) =>
  RebuildStopped.make({
    reason:
      `A stored segment has no manifest at ${key}. A run may still be on its way: run \`agents send\` on that ` +
      "machine, then rerun this. No erase started."
  })

/** The refusal at two ranges of one file that share a part but not their start. */
const crossing = (key: string) =>
  RebuildStopped.make({
    reason:
      `Two captured ranges of one file overlap in a way a retry does not explain, at ${key}. ` +
      "Erase that session instead. No erase started."
  })

const prefixOf = ({ sender, run }: StoredCapture): string => `evidence/${sender.person}/${sender.machine}/${run}`

/** Every segment that the manifests name, in their order. */
const namedSegments = (captures: ReadonlyArray<StoredCapture>): ReadonlyArray<Named> =>
  A.flatMap(captures, (capture) => {
    const prefix = prefixOf(capture)
    return A.map(capture.manifest.segments, (segment, index) => ({
      sender: capture.sender,
      segment,
      index,
      prefix,
      key: `${prefix}/segments/${segment.sha256}.seg`
    }))
  })

/** A segment's bytes as they were captured. One that does not open to its size could hide the secret. */
const openSegment = Effect.fnUntraced(function* ({
  object,
  size
}: {
  readonly object: LocalEvidence
  readonly size: ByteSize.ByteSize
}): Effect.fn.Return<Uint8Array, Failure, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const stored = yield* fs.readFile(object.path)
  return yield* Effect.fromOption(unpackSegment({ stored, size }), () => incomplete(object.key))
})

/** The objects that hold the secret on their own: everything but the segments that are ranges of a file. */
const scanObjects = Effect.fnUntraced(function* ({
  snapshot,
  segments,
  target
}: {
  readonly snapshot: EraseSnapshot
  readonly segments: ReadonlyArray<Named>
  readonly target: Fingerprint
}): Effect.fn.Return<HashSet.HashSet<string>, Failure, FileSystem.FileSystem | Digest.Digest> {
  const fs = yield* FileSystem.FileSystem
  const sizes = HashMap.fromIterable(A.map(segments, ({ key, segment }) => [key, segment.size] as const))
  const complete = HashSet.fromIterable(
    A.map(
      A.filter(segments, ({ segment }) => !Cursor.guards.Bytes(segment.cursor)),
      ({ key }) => key
    )
  )
  const alone = snapshot.objects.pipe(
    HashMap.values,
    Iterable.filter(({ key }) => !HashMap.has(sizes, key) || HashSet.has(complete, key))
  )
  return yield* Effect.reduce(
    alone,
    HashSet.empty<string>,
    Effect.fnUntraced(function* (matched, object): Effect.fn.Return<HashSet.HashSet<string>, Failure, Needs> {
      const size = HashMap.get(sizes, object.key)
      if (O.isNone(size) && Str.endsWith(object.key, ".seg")) return yield* unnamed(object.key)
      const bytes = O.isSome(size) ? yield* openSegment({ object, size: size.value }) : yield* fs.readFile(object.path)
      const matches = yield* scanChunks({ target, chunks: [{ bytes, key: object.key }] })
      return HashSet.union(matched, matches)
    })
  )
})

/** A named segment as a range of its file, or nothing when it is not one. */
const rangeOf = Effect.fnUntraced(function* ({
  named,
  objects
}: {
  readonly named: Named
  readonly objects: EraseSnapshot["objects"]
}): Effect.fn.Return<O.Option<Range>, RebuildStopped> {
  const { sender, segment, index, prefix, key } = named
  if (!Cursor.guards.Bytes(segment.cursor)) return O.none<Range>()
  const object = yield* Effect.fromOption(HashMap.get(objects, key), () => incomplete(key))
  const account = segment.writer.account
  // Not the repository: the file is the same one after its enrollment is given another name.
  const source = A.join(
    A.map(
      [
        sender.person,
        sender.machine,
        account.kind,
        ...(TextSetting.guards.Known(account) ? [account.value] : []),
        segment.source.harness,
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
    file: `${sender.person}/${sender.machine} ${segment.file}`,
    from: segment.cursor.from,
    to: segment.cursor.to,
    size: segment.size,
    text: `${object.digest}:${segment.size}`,
    object
  })
})

/** One reading of a place in a file, with every range that holds the same stored text. */
const readingOf = Effect.fnUntraced(function* (
  copies: A.NonEmptyReadonlyArray<Range>
): Effect.fn.Return<
  { readonly owner: ReadonlyArray<string>; readonly to: number; readonly bytes: Uint8Array },
  Failure,
  FileSystem.FileSystem
> {
  const first = A.headNonEmpty(copies)
  const bytes = yield* openSegment(first)
  return { owner: A.map(copies, ({ key }) => key), to: first.to, bytes }
})

/** The last `length` bytes of these chunks, each still with its owners. */
const lastOf = ({
  chunks,
  length
}: {
  readonly chunks: ReadonlyArray<Chunk>
  readonly length: number
}): ReadonlyArray<Chunk> =>
  A.reverse(
    A.unfold({ index: chunks.length - 1, left: length }, ({ index, left }) => {
      const chunk = chunks[index]
      if (chunk === undefined || left === 0) return O.none()
      // A copy, so that the few bytes kept do not hold the whole segment in memory.
      const bytes = new Uint8Array(chunk.bytes.subarray(Math.max(0, chunk.bytes.length - left)))
      return O.some([
        { key: chunk.key, owners: chunk.owners, bytes },
        { index: index - 1, left: left - bytes.length }
      ] as const)
    })
  )

/** Read one text of a place, each stretch of it once, on from the last bytes before it. */
const readStory = Effect.fnUntraced(function* ({
  place,
  story,
  suffix,
  target
}: {
  readonly place: string
  readonly story: {
    readonly to: number
    readonly pieces: ReadonlyArray<{
      readonly owners: ReadonlyArray<ReadonlyArray<string>>
      readonly bytes: Uint8Array
    }>
  }
  readonly suffix: ReadonlyArray<Chunk>
  readonly target: Fingerprint
}): Effect.fn.Return<Read, never, Digest.Digest> {
  return yield* Effect.reduce(
    story.pieces,
    (): Read => ({ to: story.to, suffix, matched: HashSet.empty() }),
    Effect.fnUntraced(function* (state, { owners, bytes }, at): Effect.fn.Return<Read, never, Digest.Digest> {
      const chunks: ReadonlyArray<Chunk> = A.append(state.suffix, {
        key: `${place}:${at}`,
        bytes,
        owners: A.flatten(owners)
      })
      const touched = yield* scanChunks({ target, chunks })
      const hit = A.filter(chunks, ({ key }) => HashSet.has(touched, key))
      return {
        to: state.to,
        suffix: lastOf({ chunks, length: target.byteLength - 1 }),
        matched: HashSet.union(state.matched, HashSet.fromIterable(A.flatMap(hit, (chunk) => chunk.owners)))
      }
    })
  )
})

const keysOf = (chunks: ReadonlyArray<Chunk>): string =>
  A.join(
    A.map(chunks, ({ key }) => key),
    " "
  )

/** Read the ranges that begin at one place, every text of them, on from each way the file was read up to there. */
const walkOn = Effect.fnUntraced(function* ({
  walk,
  starts,
  target
}: {
  readonly walk: Walk
  readonly starts: A.NonEmptyReadonlyArray<Range>
  readonly target: Fingerprint
}): Effect.fn.Return<Walk, Failure, Needs> {
  const { from, file, object } = A.headNonEmpty(starts)
  const backwards = A.findFirst(starts, ({ to }) => to < from)
  if (O.isSome(backwards)) return yield* incomplete(backwards.value.object.key)
  if (from < walk.end) return yield* crossing(object.key)
  const readings = yield* Effect.forEach(R.values(A.groupBy(starts, ({ to, text }) => `${to}:${text}`)), readingOf, {
    concurrency: 1
  })
  const stories = A.map(storiesOf(readings), (story, at) => ({ story, place: `${from}:${at}` }))
  const hole = from > walk.end
  const before = hole ? A.of(A.empty<Chunk>()) : walk.suffixes
  const reads = yield* Effect.forEach(
    A.cartesian(stories, before),
    ([{ story, place }, suffix]) => readStory({ place, story, suffix, target }),
    { concurrency: 1 }
  )
  const end = A.reduce(starts, from, (furthest, { to }) => Math.max(furthest, to))
  // The next range begins at the end, so a text that stops before it is not what comes before that range.
  const last = A.map(
    A.filter(reads, ({ to }) => to === end),
    ({ suffix }) => suffix
  )
  return {
    end,
    suffixes: A.dedupeWith(last, (one, other) => keysOf(one) === keysOf(other)),
    matched: A.reduce(reads, walk.matched, (all, { matched }) => HashSet.union(all, matched)),
    gaps: hole ? A.append(walk.gaps, file) : walk.gaps
  }
})

/** Read one file from its first captured byte to its last, across its ranges. */
const walkFile = Effect.fnUntraced(function* ({
  ranges,
  target
}: {
  readonly ranges: ReadonlyArray<Range>
  readonly target: Fingerprint
}): Effect.fn.Return<Walk, Failure, Needs> {
  const starts = A.sort(R.values(A.groupBy(ranges, ({ from }) => `${from}`)), byOffset)
  return yield* Effect.reduce(
    starts,
    (): Walk => ({ end: 0, suffixes: A.of(A.empty()), matched: HashSet.empty(), gaps: A.empty() }),
    (walk, group) => walkOn({ walk, starts: group, target })
  )
})

/** The edits of one capture: the segments that hold the secret go, and its manifest keeps the others. */
const captureEdits = Effect.fnUntraced(function* ({
  snapshot,
  capture,
  objects,
  ranges
}: {
  readonly snapshot: EraseSnapshot
  readonly capture: StoredCapture
  readonly objects: HashSet.HashSet<string>
  readonly ranges: HashSet.HashSet<string>
}): Effect.fn.Return<ReadonlyArray<EraseEdit>, RebuildStopped> {
  const { manifest } = capture
  const prefix = prefixOf(capture)
  const key = `${prefix}/manifest.json`
  const old = yield* Effect.fromOption(HashMap.get(snapshot.objects, key), () => incomplete(key))
  const retained = A.filter(
    manifest.segments,
    (segment, index) =>
      !HashSet.has(objects, `${prefix}/segments/${segment.sha256}.seg`) && !HashSet.has(ranges, `${prefix}:${index}`)
  )
  if (HashSet.has(objects, key) && A.isReadonlyArrayNonEmpty(retained))
    return yield* RebuildStopped.make({
      reason: "The fingerprint matches a manifest that also describes surviving evidence. No erase started."
    })
  if (retained.length === manifest.segments.length) return A.empty()
  const kept = HashSet.fromIterable(A.map(retained, (segment) => segment.sha256))
  const blobs = yield* Effect.forEach(
    A.filter(manifest.segments, (segment) => !HashSet.has(kept, segment.sha256)),
    (segment) =>
      Effect.fromOption(HashMap.get(snapshot.objects, `${prefix}/segments/${segment.sha256}.seg`), () =>
        incomplete(key)
      ).pipe(Effect.map((blob) => EraseEdit.make({ key: blob.key, before: blob.digest }))),
    { concurrency: 1 }
  )
  const replacement = A.match(retained, {
    onEmpty: () => ({}),
    onNonEmpty: (segments) => ({ retained: Manifest.make(Struct.assign(manifest, { segments })) })
  })
  return A.append(blobs, EraseEdit.make({ key, before: old.digest, ...replacement }))
})

/**
 * Plan the edits that remove a secret: every stored copy of each range or object that holds a part of it.
 *
 * **Details**
 *
 * `gaps` names the file of each hole that was passed, where no earlier range is stored for that machine and file. The
 * text on one side is never joined to the text on the other.
 *
 * **Gotchas**
 *
 * A part of the secret at the edge of a hole is not found, because its other part is what the hash also needs.
 *
 * Where two readings of a place disagree, the ranges that spell the secret out are the ones removed. A reading that ends
 * inside the secret, or hides the rest of it, keeps the part that it holds.
 *
 * @see {@link incomplete} for what stops it
 * @category getters
 */
export const fingerprintEdits = Effect.fn("erase.fingerprintEdits")(function* (input: {
  readonly snapshot: EraseSnapshot
  readonly target: Fingerprint
}): Effect.fn.Return<
  { readonly edits: ReadonlyArray<EraseEdit>; readonly gaps: ReadonlyArray<string> },
  Failure,
  Needs
> {
  const { snapshot, target } = input
  const segments = namedSegments(snapshot.captures)
  const objects = yield* scanObjects({ snapshot, segments, target })
  const found = yield* Effect.forEach(segments, (named) => rangeOf({ named, objects: snapshot.objects }), {
    concurrency: 1
  })
  const files = R.values(A.groupBy(A.getSomes(found), ({ source }) => source))
  const walks = yield* Effect.forEach(files, (ranges) => walkFile({ ranges, target }), { concurrency: 1 })
  const ranges = A.reduce(walks, HashSet.empty<string>(), (all, { matched }) => HashSet.union(all, matched))
  const alone = snapshot.objects.pipe(
    HashMap.values,
    Iterable.filter(({ key }) => HashSet.has(objects, key)),
    Iterable.map(({ key, digest }) => EraseEdit.make({ key, before: digest }))
  )
  const changed = yield* Effect.forEach(
    snapshot.captures,
    (capture) => captureEdits({ snapshot, capture, objects, ranges }),
    { concurrency: 1 }
  )
  // Both passes may name an object, and it is edited once.
  const edits = HashMap.fromIterable(A.map([...alone, ...A.flatten(changed)], (edit) => [edit.key, edit] as const))
  return { edits: edits.pipe(HashMap.values, A.fromIterable), gaps: A.flatMap(walks, ({ gaps }) => gaps) }
})
