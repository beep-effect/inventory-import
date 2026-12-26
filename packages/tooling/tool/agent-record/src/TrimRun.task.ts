/**
 * Take the sessions a store refuses out of a queued run before any of it is sent. The one thing not to break: a trim
 * that stops anywhere is finished by running it again, and until then the run cannot be sent with a gap in it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import type { Segment, Source } from "@beep/agent-record-model/Evidence"
import { CaptureMethod, Coverage, Covered, Idle, Manifest, Receipt, Unparsed } from "@beep/agent-record-model/Evidence"

import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"
import { refusesFile, withoutRefusedName } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import { saysSomeKept } from "./StillKept.rules.ts"

const stop = (reason: string) => TransferStopped.make({ reason })

type Refused = Pick<RefusedSessions, "entries">
type Failure = TransferStopped | PlatformError.PlatformError

/** How a source is captured, with the table and column where one database holds several sources. */
const captureKey = (capture: CaptureMethod): ReadonlyArray<string> =>
  CaptureMethod.guards.SqliteChanges(capture) ? [capture.kind, capture.table, capture.column] : [capture.kind]

/** What a run holds of each source is told apart by all that names the source. */
const sourceKey = (source: Pick<Source, "capture" | "harness" | "repository" | "root">): string =>
  A.join([source.harness, source.repository, ...captureKey(source.capture), source.root], "\n")

const segmentFile = (segment: Pick<Segment, "sha256">): string => `${segment.sha256}.seg`

/** What a source's receipt says of the segments that are left. */
const coverageOf = (segments: ReadonlyArray<Segment>): Coverage =>
  A.match(segments, {
    onEmpty: () => Idle.make({}),
    onNonEmpty: (kept) =>
      Covered.make({
        segments: kept.length,
        size: ByteSize.bytes(A.reduce(kept, 0, (total, { size }) => total + Number(ByteSize.toBigInt(size))))
      })
  })

/**
 * The receipts of a run as they read once the refused sessions are gone from it.
 *
 * A source is counted again from what the manifest names, since a trim that stopped may have rewritten its receipt
 * without the manifest. One that counts segments although the manifest names none of them is `Idle`, unless the run
 * `isLost`, which means it has segment files and no manifest. Any other with nothing in the manifest keeps its own.
 */
const receiptsWithout = ({
  receipts,
  segments,
  kept,
  isLost,
  refused
}: {
  readonly receipts: ReadonlyArray<Receipt>
  readonly segments: ReadonlyArray<Segment>
  readonly kept: ReadonlyArray<Segment>
  readonly isLost: boolean
  readonly refused: Refused
}): ReadonlyArray<Receipt> => {
  const bySource = A.groupBy(({ source }: Segment) => sourceKey(source))
  const held = bySource(segments)
  const left = bySource(kept)
  const reasonOf = withoutRefusedName(refused)
  const coverage = (receipt: Receipt): Coverage => {
    const found = receipt.coverage
    if (Coverage.guards.Unparsed(found)) return Unparsed.make({ reason: reasonOf(found.reason) })
    const key = sourceKey(receipt.source)
    return held[key] === undefined && (isLost || !Coverage.guards.Covered(found)) ? found : coverageOf(left[key] ?? [])
  }
  return A.map(receipts, (receipt) => Receipt.make(Struct.assign(receipt, { coverage: coverage(receipt) })))
}

/** The run's manifest, or nothing when the run captured nothing. */
const manifestOf = Effect.fn("agents.queuedManifest")(function* (
  file: string
): Effect.fn.Return<O.Option<Manifest>, Failure, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(file).pipe(
    Effect.asSome,
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone)
  )
  return yield* text.pipe(
    O.map(Manifest.FromJson.decodeEffect),
    Effect.transposeOption,
    Effect.mapError(() => stop("The manifest of a queued run cannot be read; the run stays in the outbox."))
  )
})

const segmentsIn = (manifest: O.Option<Manifest>): ReadonlyArray<Segment> =>
  O.match(manifest, { onNone: () => [], onSome: ({ segments }) => segments })

/** The segments of a run that belong to no refused session. */
const keptOf = ({
  segments,
  refused
}: {
  readonly segments: ReadonlyArray<Segment>
  readonly refused: Refused
}): ReadonlyArray<Segment> => {
  const refuses = refusesFile(refused)
  return A.filter(segments, ({ source, file }) => !refuses({ harness: source.harness, file }))
}

/**
 * How many segments of refused sessions one queued run holds.
 *
 * @category getters
 */
export const countRefused = Effect.fn("agents.countRefused")(function* (input: {
  readonly dir: string
  readonly refused: Refused
}): Effect.fn.Return<number, Failure, FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path
  if (A.isReadonlyArrayEmpty(input.refused.entries)) return 0
  const manifest = yield* manifestOf(path.join(input.dir, "manifest.json"))
  const segments = segmentsIn(manifest)
  return segments.length - keptOf({ segments, refused: input.refused }).length
})

/** The names of a run's segment files. A run that captured nothing may have no folder for them. */
const storedIn = Effect.fn("agents.queuedSegments")(function* (
  dir: string
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return yield* fs
    .readDirectory(path.join(dir, "segments"))
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())))
})

const receiptsUnread = () => stop("The receipts of a queued run cannot be read; the run stays in the outbox.")

/** What the receipts file of a run says of each source. */
const receiptsOf = Effect.fn("agents.queuedReceipts")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<Receipt>, Failure, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(file)
  return yield* Receipt.Collection.FromJson.decodeEffect(text).pipe(Effect.mapError(receiptsUnread))
})

/** Rewrite the run's receipts when the refused sessions change what they say. */
const trimReceipts = Effect.fn("agents.trimReceipts")(function* (input: {
  readonly file: string
  readonly staging: string
  readonly segments: ReadonlyArray<Segment>
  readonly kept: ReadonlyArray<Segment>
  readonly isLost: boolean
  readonly refused: Refused
}): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Path.Path> {
  const { file, staging, segments, kept, isLost, refused } = input
  const receipts = yield* receiptsOf(file)
  const encode = (values: ReadonlyArray<Receipt>) =>
    Receipt.Collection.FromJson.encodeEffect(values).pipe(Effect.mapError(receiptsUnread))
  const before = yield* encode(receipts)
  const after = yield* encode(receiptsWithout({ receipts, segments, kept, isLost, refused }))
  if (after !== before) yield* savePrivateFile({ file, text: after, staging })
})

/** Rewrite the manifest with the segments that are left, once each of them is known to be in the run. */
const trimManifest = Effect.fn("agents.trimManifest")(function* (input: {
  readonly file: string
  readonly staging: string
  readonly manifest: Manifest
  readonly kept: A.NonEmptyReadonlyArray<Segment>
  readonly stored: ReadonlyArray<string>
}): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Path.Path> {
  const { file, staging, manifest, kept, stored } = input
  const present = HashSet.fromIterable(stored)
  if (!A.every(kept, (segment) => HashSet.has(present, segmentFile(segment))))
    return yield* stop("A queued run misses a segment that its manifest names; the run stays in the outbox.")
  if (kept.length === manifest.segments.length) return
  const text = yield* Manifest.FromJson.encodeEffect(Manifest.make(Struct.assign(manifest, { segments: kept }))).pipe(
    Effect.mapError(() => stop("The manifest of a queued run could not be written as text."))
  )
  yield* savePrivateFile({ file, text, staging })
})

/** The files of a run's segments that belong to none of the segments it keeps. */
const unnamed = ({
  stored,
  kept
}: {
  readonly stored: ReadonlyArray<string>
  readonly kept: ReadonlyArray<Segment>
}): ReadonlyArray<string> => {
  const named = HashSet.fromIterable(A.map(kept, segmentFile))
  return A.filter(stored, (name) => !HashSet.has(named, name))
}

/** Remove segment files of a run. One that is gone already is no failure. */
const removeSegments = Effect.fn("agents.removeSegments")(function* (input: {
  readonly dir: string
  readonly names: ReadonlyArray<string>
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  yield* Effect.forEach(input.names, (name) => fs.remove(path.join(input.dir, "segments", name), { force: true }), {
    concurrency: 1,
    discard: true
  })
})

/**
 * Remove the segment files of a capture that belong to none of the segments it kept.
 *
 * **When to use**
 *
 * Before the run is queued. A file that could not be read to its end leaves the pieces written until then, and they
 * are captured again with the rest of it.
 *
 * @category programs
 */
export const removeUnnamed = Effect.fn("agents.removeUnnamed")(function* (input: {
  readonly dir: string
  readonly kept: ReadonlyArray<Segment>
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const { dir, kept } = input
  const stored = yield* storedIn(dir)
  yield* removeSegments({ dir, names: unnamed({ stored, kept }) })
})

/**
 * Whether all that a queued run holds is what a failed read left behind: segment files, no manifest, and no receipt
 * that says a segment of its source was kept.
 *
 * **Details**
 *
 * With such a receipt the run did have a manifest and lost it, and the capture does not read those lines again.
 *
 * @category predicates
 */
export const isLeftBehind = Effect.fn("agents.isLeftBehind")(function* (
  dir: string
): Effect.fn.Return<boolean, Failure, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  if (yield* fs.exists(path.join(dir, "manifest.json"))) return false
  const stored = yield* storedIn(dir)
  if (A.isReadonlyArrayEmpty(stored)) return false
  const receipts = yield* receiptsOf(path.join(dir, "receipts.json"))
  return !A.some(receipts, ({ coverage }) =>
    Coverage.guards.Unparsed(coverage) ? saysSomeKept(coverage.reason) : Coverage.guards.Covered(coverage)
  )
})

/** Trim a run around the segment files in `stuck`, which could not be removed and which its manifest does not name. */
const trimAround = Effect.fn("agents.trimAround")(function* (input: {
  readonly dir: string
  readonly staging: string
  readonly refused: Refused
  readonly stuck: ReadonlyArray<string>
}): Effect.fn.Return<number, Failure, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { dir, staging, refused, stuck } = input
  const file = path.join(dir, "manifest.json")
  const manifest = yield* manifestOf(file)
  const segments = segmentsIn(manifest)
  const kept = keptOf({ segments, refused })
  const stored = yield* storedIn(dir)
  const isLost = O.isNone(manifest) && A.isReadonlyArrayNonEmpty(stored)
  yield* trimReceipts({ file: path.join(dir, "receipts.json"), staging, segments, kept, isLost, refused })
  // Segments with no manifest at all are for the sender to stop on.
  if (O.isNone(manifest)) return 0
  if (A.isReadonlyArrayNonEmpty(kept)) yield* trimManifest({ file, staging, manifest: manifest.value, kept, stored })
  yield* removeSegments({ dir, names: A.difference(unnamed({ stored, kept }), stuck) })
  // With a file still there the manifest stays too: without it, nothing tells the next clearing whose that file is.
  if (A.isReadonlyArrayEmpty([...kept, ...stuck])) yield* fs.remove(file)
  return segments.length - kept.length
})

/**
 * Take the refused sessions out of one queued run, and give how many of its segments that removed.
 *
 * **When to use**
 *
 * Only before the first upload of a run. Once a part of it is stored, a segment taken out here would stay in the store
 * with no manifest that names it.
 *
 * **Details**
 *
 * A run that keeps some segments gets its new manifest first. Then every segment file that this manifest does not name
 * is removed, which also finishes a trim that stopped, and takes a file that a failed read left behind. A run that keeps
 * none loses its segments first and its manifest last. `staging` holds the files being written, since a run with an
 * unknown file in it is not sent.
 *
 * @category programs
 */
export const trimRun = (input: {
  readonly dir: string
  readonly staging: string
  readonly refused: Refused
}): Effect.Effect<number, Failure, FileSystem.FileSystem | Path.Path> => trimAround({ ...input, stuck: [] })

/**
 * What a clearing did to the copy of one sent run.
 *
 * **Details**
 *
 * `removed` counts the segments of refused sessions that it took away. `left` is why a segment file could not be
 * removed, and then the copy may still hold their text. `unfinished` is why the receipts or the manifest could not be
 * rewritten once the files of those sessions were gone, and they may still name them.
 *
 * @category models
 */
export interface ClearedCopy {
  readonly removed: number
  readonly left: O.Option<Failure>
  readonly unfinished: O.Option<Failure>
}

/**
 * The segment files of a run without a manifest, which are left over when its receipts say that it holds none. Any other
 * receipts leave it open whose they are: one of a source that could not be read whole may have kept some.
 */
const leftOver = Effect.fn("agents.leftOverSegments")(function* (
  dir: string
): Effect.fn.Return<ReadonlyArray<string>, Failure, FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path
  const names = yield* storedIn(dir)
  if (A.isReadonlyArrayEmpty(names)) return names
  const receipts = yield* receiptsOf(path.join(dir, "receipts.json"))
  if (A.every(receipts, ({ coverage }) => Coverage.guards.Idle(coverage) || Coverage.guards.Absent(coverage)))
    return names
  return yield* stop("A sent run has segment files and no manifest, so nothing tells whose they are.")
})

/**
 * Take the refused sessions out of this machine's copy of one sent run.
 *
 * **When to use**
 *
 * Only for a run that was sent whole. In a queued run the manifest has to change first, which `trimRun` does.
 *
 * **Details**
 *
 * The refused segments go first and the manifest that names them last. A clearing that stops is seen by the next one,
 * and a run whose receipts cannot be read has lost their text all the same. So a refused segment that cannot be removed
 * stops it before the manifest. It fails when it cannot tell what the copy holds, before it removed anything.
 *
 * A read that failed can leave a segment file that no manifest names, and nothing tells whose it is. A list with any
 * session on it takes such files too, also from a run that names none of its sessions. One that cannot be removed does
 * not keep the manifest from being rewritten. When the run keeps no segment, its manifest stays as it is until that file
 * is gone. A run that has segment files and no manifest keeps them, and the clearing fails, unless each of its receipts
 * says that its source gave none.
 *
 * @category programs
 */
export const clearCopy = Effect.fn("agents.clearCopy")(function* (input: {
  readonly dir: string
  readonly staging: string
  readonly refused: Refused
}): Effect.fn.Return<ClearedCopy, Failure, FileSystem.FileSystem | Path.Path> {
  const { dir, refused } = input
  const path = yield* Path.Path
  if (A.isReadonlyArrayEmpty(refused.entries)) return { removed: 0, left: O.none(), unfinished: O.none() }
  const manifest = yield* manifestOf(path.join(dir, "manifest.json"))
  const segments = segmentsIn(manifest)
  const stored = O.isNone(manifest) ? yield* leftOver(dir) : yield* storedIn(dir)
  // Only files that are there are counted: a copy whose receipts stay broken comes back at each sending.
  const [gone, failed] = yield* Effect.partition(
    unnamed({ stored, kept: keptOf({ segments, refused }) }),
    (name) =>
      removeSegments({ dir, names: [name] }).pipe(
        Effect.mapBoth({ onSuccess: () => name, onFailure: (failure) => ({ name, failure }) })
      ),
    { concurrency: 1 }
  )
  const taken = HashSet.fromIterable(gone)
  const removed = A.filter(segments, (segment) => HashSet.has(taken, segmentFile(segment))).length
  const left = O.map(A.head(failed), ({ failure }) => failure)
  const stuck = A.map(failed, ({ name }) => name)
  if (A.isReadonlyArrayNonEmpty(A.intersection(stuck, A.map(segments, segmentFile))))
    return { removed, left, unfinished: O.none() }
  const trimmed = yield* Effect.result(trimAround({ ...input, stuck }))
  return { removed, left, unfinished: Result.getFailure(trimmed) }
})
