/**
 * One capture run: for each source of the enrolled repositories, the bytes new since the last run, redacted, written
 * as segments to a run's folder in the local outbox, with a receipt for every source, covered, idle, could not be
 * read or absent, and a manifest when any segment was written. Nothing leaves the machine. The one thing not to
 * break: the ledger moves on only after the run's folder is written, so a run that fails is captured again whole.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Random from "effect/Random"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { Sha256, UnknownSetting, Writer } from "@beep/agent-record-model/Common"
import type { Source } from "@beep/agent-record-model/Evidence"
import { Coverage, Cursor } from "@beep/agent-record-model/Evidence"
import {
  Absent,
  Covered,
  Idle,
  Manifest,
  Receipt,
  RedactionCount,
  Segment,
  Unparsed
} from "@beep/agent-record-model/Evidence"
import { Redactor } from "@beep/agent-record-model/Redactor"
import type { SourceFiles } from "@beep/agent-record-model/SourceReader"
import { ReadRequest, SourceReader } from "@beep/agent-record-model/SourceReader"

import { CaptureInvariant, LedgerUnreadable, OutboxUnwritable } from "./AgentRecordTool.errors.ts"
import { CaptureLedger, LedgerEntry, lastCapture, record } from "./CaptureLedger.schema.ts"
import { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { refusesFile } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import { packSegment } from "./SegmentBytes.rules.ts"
import { stillKept } from "./StillKept.rules.ts"
import { removeUnnamed } from "./TrimRun.task.ts"
import { $I } from "./internal/identity.ts"

const $Natural = S.Natural

/**
 * What a capture run did
 *
 * **Details**
 *
 * What a capture run did, counted by receipt, with what it could not judge beside it.
 *
 * @see {@link CaptureSummary.Encoded} for fields such as `run` and `covered`
 * @category models
 */
export class CaptureSummary extends S.Opaque<CaptureSummary, { readonly brand: unique symbol }>()(
  S.Struct({
    run: S.NonEmptyString.pipe(S.annotateKey({ description: "The run's folder in the outbox" })),
    covered: $Natural.pipe(S.annotateKey({ description: "Sources that held new bytes" })),
    idle: $Natural.pipe(S.annotateKey({ description: "Sources read that held nothing new" })),
    unparsed: $Natural.pipe(S.annotateKey({ description: "Sources with a file that could not be read" })),
    absent: $Natural.pipe(S.annotateKey({ description: "Sources not on the machine" })),
    segments: $Natural.pipe(S.annotateKey({ description: "Segments written" })),
    size: S.ByteSizeFromNumber.pipe(S.annotateKey({ description: "Bytes captured in segments, before compression" })),
    unjudged: $Natural.pipe(S.annotateKey({ description: "Sessions left out: their repository could not be told" })),
    refused: $Natural.pipe(S.annotateKey({ description: "Files left out: their session was erased from the store" })),
    withheld: $Natural.pipe(
      S.annotateKey({ description: "Sessions left out: a launcher ran them whose words are kept nowhere" })
    ),
    sourceGone: $Natural.pipe(
      S.annotateKey({ description: "Sessions held back: one whose words they hold is not on this machine" })
    ),
    waiting: $Natural.pipe(S.annotateKey({ description: "Sessions held back: no line of them names a model yet" })),
    unread: S.Array(S.NonEmptyString).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "What could not be read and why, for the person at this machine alone" })
    )
  }).pipe($I.annotate("CaptureSummary", { description: "What a capture run did" }))
) {
  /** Counts what the run captured and reports the sources it could not judge. */
  static readonly sentence = (self: CaptureSummary): string =>
    `Captured ${self.segments} segment${self.segments === 1 ? "" : "s"} (${ByteSize.format(self.size)}) into ${self.run}. ` +
    `Sources: ${self.covered} covered, ${self.idle} idle, ${self.unparsed} could not be read, ${self.absent} absent. ` +
    `Sessions left out because their repository could not be told: ${self.unjudged}. ` +
    (self.refused === 0 ? "" : `Files of erased sessions left out: ${self.refused}. `) +
    `${A.join(leftOutSentences(self), " ")} Nothing left the machine.`
}

export declare namespace CaptureSummary {
  /**
   * The run identifier and counts for coverage, absence, parsing, bytes and stored segments.
   *
   * @see {@link CaptureSummary} for the schema that checks fields such as `run` and `covered`
   * @category models
   */
  export interface Encoded {
    readonly run: string
    readonly covered: number
    readonly idle: number
    readonly unparsed: number
    readonly absent: number
    readonly segments: number
    readonly size: number
    readonly unjudged: number
    readonly refused: number
    readonly withheld: number
    readonly sourceGone: number
    readonly waiting: number
    readonly unread: ReadonlyArray<string>
  }
}

/**
 * What was left out of a run by what its lines show, one sentence for each kind. That of the private launcher is there
 * also when there are none, so that a list that fits no name is seen.
 *
 * @category converting
 */
export const leftOutSentences = (
  counts: Pick<CaptureSummary, "withheld" | "sourceGone" | "waiting">
): ReadonlyArray<string> => [
  `Sessions of the private launcher left out: ${counts.withheld}.`,
  ...(counts.sourceGone === 0
    ? []
    : [`Sessions held back because one whose words they hold is not here: ${counts.sourceGone}.`]),
  ...(counts.waiting === 0 ? [] : [`Sessions held back until a line names their model: ${counts.waiting}.`])
]

/** What capturing one source gave, and how much of it was left out by each reason. The receipt is sent; those counts are not. */
interface SourceCapture extends Pick<SourceFiles, "unjudged" | "withheld" | "sourceGone" | "waiting"> {
  readonly receipt: Receipt
  readonly segments: ReadonlyArray<Segment>
  readonly redactions: ReadonlyArray<RedactionCount>
  readonly entries: ReadonlyArray<LedgerEntry>
  readonly refused: number
  /** The places of what could not be read, with the reasons. The receipt only says how many there are. */
  readonly unread: ReadonlyArray<string>
}

const ledgerIn = (at: { readonly data: string; readonly path: Path.Path }) => at.path.join(at.data, "ledger.json")

/**
 * What was captured before of each file, by the ledger in the capture folder, or an empty ledger before the first run.
 *
 * @category programs
 */
export const readLedger = Effect.fn("agents.readLedger")(function* (
  data: string
): Effect.fn.Return<CaptureLedger, LedgerUnreadable | OutboxUnwritable, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const file = ledgerIn({ data, path: yield* Path.Path })
  const isThere = yield* fs.exists(file).pipe(Effect.mapError(OutboxUnwritable.fromError(file)))
  if (!isThere) return CaptureLedger.make({ entries: [] })
  return yield* fs
    .readFileString(file)
    .pipe(Effect.flatMap(CaptureLedger.FromJson.decodeEffect), Effect.mapError(LedgerUnreadable.fromError(file)))
})

/** The form of a run's own folder, which no other folder is taken for. */
const runFolder = /^\d{4}-\d{2}-\d{2}T[\d-]+Z-[0-9a-f]{6}$/

/** How long a run's folder has to stand unchanged before it counts as left behind. No run takes that long over a file. */
const leftBehind = Duration.days(1)

/** Removes what runs that failed left in the folder they gather their segments in. One that may still go on is kept. */
const removeLeftBehind = Effect.fn("capture.removeLeftBehind")(function* (
  capturing: string
): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const now = yield* DateTime.now
  if (!(yield* fs.exists(capturing).pipe(Effect.orElseSucceed(() => false)))) return
  const names = yield* fs.readDirectory(capturing)
  yield* Effect.forEach(
    A.filter(names, (name) => runFolder.test(name)),
    Effect.fnUntraced(function* (name): Effect.fn.Return<void, PlatformError.PlatformError> {
      const folder = path.join(capturing, name)
      // A segment is written into the folder below, which leaves the time of the one above as it was.
      const changed = yield* Effect.forEach(
        [folder, path.join(folder, "segments")],
        (at) =>
          fs.stat(at).pipe(
            Effect.map(({ mtime }) => mtime),
            Effect.orElseSucceed(O.none)
          ),
        { concurrency: 1 }
      )
      const times = A.getSomes(changed)
      const isOld = A.every(times, (at) =>
        Duration.isGreaterThan(pipe(at, DateTime.fromDateUnsafe, DateTime.distance(now)), leftBehind)
      )
      if (isOld && A.isReadonlyArrayNonEmpty(times)) yield* fs.remove(folder, { recursive: true })
    }),
    { discard: true, concurrency: 1 }
  )
})

/** What capturing one file gave: its segments, their redaction counts, and its ledger entry when it moved on. */
interface FileCapture {
  readonly segments: ReadonlyArray<Segment>
  readonly redactions: ReadonlyArray<RedactionCount>
  readonly entry: O.Option<LedgerEntry>
}

/**
 * One capture run of the enrolled repositories' sources into the outbox under `data`.
 *
 * @category programs
 */
export const capture = Effect.fn("capture")(function* (input: {
  /** The machine's enrollment. */
  readonly enrollment: LocalEnrollment
  /** The folder the outbox and the ledger are kept in. */
  readonly data: string
  /** The store's list of erased sessions. Nothing of them is captured, and only the summary on this machine counts their files. */
  readonly refused?: Pick<RefusedSessions, "entries">
  /** What must hold once all is read and before anything is kept. */
  readonly mayKeep?: Effect.Effect<void, OutboxUnwritable>
}): Effect.fn.Return<
  CaptureSummary,
  LedgerUnreadable | OutboxUnwritable | SourceUnreadable,
  FileSystem.FileSystem | Path.Path | Digest.Digest | SourceReader | Redactor
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const digest = yield* Digest.Digest
  const reader = yield* SourceReader
  const redactor = yield* Redactor
  const now = yield* DateTime.now
  const refuses = refusesFile(input.refused ?? { entries: [] })

  const sha256 = (bytes: Uint8Array) =>
    Effect.flatMap(digest.digestHex(Digest.sha256, bytes), (hex) =>
      Sha256.decodeEffect(hex).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.die(CaptureInvariant.make({ message: `the digest ${hex} is not 64 hex digits` }))
        )
      )
    )

  const ledgerFile = ledgerIn({ data: input.data, path })
  const ledger = yield* readLedger(input.data)
  const index = CaptureLedger.byFile(ledger)
  const lastOf = lastCapture(index)
  const capturing = path.join(input.data, "capturing")
  yield* removeLeftBehind(capturing).pipe(Effect.mapError(OutboxUnwritable.fromError(capturing)))

  const draw = yield* Random.nextIntBetween(0, 0xffffff)
  const suffix = Str.padStart(6, "0")(draw.toString(16))
  const stamp = now.pipe(DateTime.formatIso, Str.replace(/[:.]/g, "-"))
  const run = path.join(input.data, "outbox", `${stamp}-${suffix}`)
  const staging = path.join(capturing, path.basename(run))
  const segmentsFolder = path.join(staging, "segments")
  yield* fs
    .makeDirectory(segmentsFolder, { recursive: true })
    .pipe(Effect.mapError(OutboxUnwritable.fromError(segmentsFolder)))

  const writer = Writer.make({
    person: input.enrollment.person,
    machine: input.enrollment.machine,
    account: UnknownSetting.make({})
  })

  /** Keeps one chunk: redacted, compressed, written under the hash of what is stored, and described. */
  const keep = Effect.fn("capture.keep")(function* (part: {
    readonly source: Source
    readonly file: string
    readonly cursor: Cursor
    readonly bytes: Uint8Array
  }): Effect.fn.Return<
    { readonly segment: Segment; readonly redactions: ReadonlyArray<RedactionCount> },
    OutboxUnwritable
  > {
    const { source, file, cursor, bytes } = part
    const redacted = yield* redactor.redact(bytes)
    const stored = packSegment(redacted.bytes)
    const hash = yield* sha256(stored)
    const target = path.join(segmentsFolder, `${hash}.seg`)
    yield* fs.writeFile(target, stored).pipe(Effect.mapError(OutboxUnwritable.fromError(target)))
    return {
      segment: Segment.make({
        source,
        writer,
        file,
        cursor,
        sha256: hash,
        size: ByteSize.bytes(redacted.bytes.length),
        capturedAt: now
      }),
      redactions: redacted.redactions
    }
  })

  /** Every new part of one file, from where its last capture ended. */
  const captureFile = Effect.fn("capture.file")(function* (part: {
    readonly source: Source
    readonly file: string
  }): Effect.fn.Return<FileCapture, SourceUnreadable | OutboxUnwritable> {
    const { source, file } = part
    const last = lastOf({ root: source.root, file })
    const chunks = yield* Stream.paginate(
      O.map(last, (entry) => entry.cursor),
      Effect.fnUntraced(function* (after): Effect.fn.Return<
        readonly [
          ReadonlyArray<{
            readonly segment: Segment
            readonly redactions: ReadonlyArray<RedactionCount>
            readonly entry: LedgerEntry
          }>,
          O.Option<O.Option<Cursor>>
        ],
        SourceUnreadable | OutboxUnwritable
      > {
        const chunk = yield* reader.read(ReadRequest.make({ source, file, after }))
        if (O.isNone(chunk)) return [[], O.none<O.Option<Cursor>>()] as const
        const read = yield* sha256(chunk.value.bytes)
        // A file rewritten whole is kept again only when its bytes changed.
        const { cursor, isLast, changedAt } = chunk.value
        if (Cursor.guards.Whole(cursor) && O.exists(last, (previous) => previous.read === read))
          return [[], O.none<O.Option<Cursor>>()] as const
        const kept = yield* keep({ source, file, cursor, bytes: chunk.value.bytes })
        const entry = LedgerEntry.make({ root: source.root, file, cursor, read, changedAt })
        // Lines written after the last read wait for the next run. A longer file is read in windows, and its size is
        // looked up again at each, so a run that is tried again may end elsewhere but starts at the same places.
        return [[{ ...kept, entry }], isLast ? O.none<O.Option<Cursor>>() : O.some(O.some(cursor))] as const
      })
    ).pipe(Stream.runCollect)
    return {
      segments: A.map(chunks, (one) => one.segment),
      redactions: A.flatMap(chunks, (one) => one.redactions),
      entry: O.map(A.last(chunks), (one) => one.entry)
    }
  })

  /** One source: its receipt, and what it captured. */
  const captureSource = Effect.fn("capture.source")(function* (
    source: Source
  ): Effect.fn.Return<SourceCapture, OutboxUnwritable> {
    const receipt = (coverage: Coverage) => Receipt.make({ source, writer, ranAt: now, coverage })
    const nothing = {
      segments: A.empty<Segment>(),
      redactions: A.empty<RedactionCount>(),
      entries: A.empty<LedgerEntry>(),
      unjudged: 0,
      refused: 0,
      withheld: 0,
      sourceGone: 0,
      waiting: 0,
      unread: A.empty<string>()
    }
    const isThere = yield* fs.exists(source.root).pipe(Effect.orElseSucceed(() => false))
    const listed: Result.Result<SourceFiles, SourceUnreadable> = yield* Effect.result(reader.files(source))
    // Files of a folder that was cleared away can still be read from their copies in another place.
    const isElsewhere = Result.isSuccess(listed) && A.isReadonlyArrayNonEmpty(listed.success.files)
    if (!isThere && !isElsewhere) {
      return { ...nothing, receipt: receipt(Absent.make({})) }
    }
    if (Result.isFailure(listed)) {
      return {
        ...nothing,
        receipt: receipt(Unparsed.make({ reason: "Its files could not be listed." })),
        unread: [listed.failure.message]
      }
    }
    const allowed = A.filter(listed.success.files, (file) => !refuses({ harness: source.harness, file }))
    const results = yield* Effect.forEach(
      allowed,
      (file) =>
        // A file that cannot be read is counted on the receipt; an outbox that cannot be written stops the run.
        captureFile({ source, file }).pipe(
          Effect.map(Result.succeed),
          Effect.catchTag("SourceUnreadable", (error) => error.pipe(Result.fail, Effect.succeed))
        ),
      { concurrency: 1 }
    )
    const captured = A.getSuccesses(results)
    const failed = [...listed.success.unread, ...A.getFailures(results)]
    const segments = A.flatMap(captured, (one) => one.segments)
    const redactions = A.flatMap(captured, (one) => one.redactions)
    const entries = A.filterMap(
      captured,
      Filter.fromPredicateOption((one) => one.entry)
    )
    const size = A.reduce(segments, 0, (total, segment) => total + Number(ByteSize.toBigInt(segment.size)))
    const coverage = A.match(failed, {
      onEmpty: () =>
        A.isReadonlyArrayNonEmpty(segments)
          ? Covered.make({ segments: segments.length, size: ByteSize.bytes(size) })
          : Idle.make({}),
      onNonEmpty: (failures) =>
        Unparsed.make({
          reason:
            `${failures.length} file${failures.length === 1 ? "" : "s"} could not be read` + stillKept(segments.length)
        })
    })
    return {
      segments,
      redactions,
      entries,
      receipt: receipt(coverage),
      unjudged: listed.success.unjudged,
      withheld: listed.success.withheld,
      sourceGone: listed.success.sourceGone,
      waiting: listed.success.waiting,
      refused: listed.success.files.length - allowed.length,
      unread: A.map(failed, ({ message }) => message)
    }
  })

  const sources = yield* reader.sources(LocalEnrollment.toEnrollment(input.enrollment))
  const bySource = yield* Effect.forEach(sources, captureSource, { concurrency: 1 })

  const receipts = A.map(bySource, (one) => one.receipt)
  const segments = A.flatMap(bySource, (one) => one.segments)
  const totals = A.reduce(
    A.flatMap(bySource, (one) => one.redactions),
    HashMap.empty<RedactionCount["kind"], number>(),
    (acc, count) =>
      HashMap.set(
        acc,
        count.kind,
        acc.pipe(
          HashMap.get(count.kind),
          O.getOrElse(() => 0)
        ) + count.count
      )
  )

  const receiptsFile = path.join(staging, "receipts.json")
  const receiptsText = yield* Receipt.Collection.FromJson.encodeEffect(receipts).pipe(
    Effect.catchTag("SchemaError", () =>
      Effect.die(CaptureInvariant.make({ message: "a record of the capture did not encode as ReceiptsJson" }))
    )
  )
  yield* fs.writeFileString(receiptsFile, receiptsText).pipe(Effect.mapError(OutboxUnwritable.fromError(receiptsFile)))
  // A file that failed after its first piece is captured again from where it stood, so that piece goes.
  yield* removeUnnamed({ dir: staging, kept: segments }).pipe(
    Effect.mapError(OutboxUnwritable.fromError(segmentsFolder))
  )
  if (A.isReadonlyArrayNonEmpty(segments)) {
    const manifest = Manifest.make({
      writer,
      createdAt: now,
      segments,
      redactions: totals.pipe(
        A.fromIterable,
        A.map(([kind, count]) => RedactionCount.make({ kind, count }))
      )
    })
    const manifestFile = path.join(staging, "manifest.json")
    const manifestText = yield* Manifest.FromJson.encodeEffect(manifest).pipe(
      Effect.catchTag("SchemaError", () =>
        Effect.die(CaptureInvariant.make({ message: "a record of the capture did not encode as ManifestJson" }))
      )
    )
    yield* fs
      .writeFileString(manifestFile, manifestText)
      .pipe(Effect.mapError(OutboxUnwritable.fromError(manifestFile)))
  }

  yield* fs.makeDirectory(path.dirname(run), { recursive: true }).pipe(Effect.mapError(OutboxUnwritable.fromError(run)))
  yield* input.mayKeep ?? Effect.void
  yield* fs.rename(staging, run).pipe(Effect.mapError(OutboxUnwritable.fromError(run)))

  // The ledger moves on last, written whole beside itself and then renamed over the old one.
  const nextLedger = record(index)(A.flatMap(bySource, (one) => one.entries))
  const ledgerText = yield* CaptureLedger.FromJson.encodeEffect(nextLedger).pipe(
    Effect.catchTag("SchemaError", () =>
      Effect.die(CaptureInvariant.make({ message: "the capture ledger did not encode" }))
    )
  )
  const pending = `${ledgerFile}.pending`
  yield* fs.writeFileString(pending, ledgerText).pipe(Effect.mapError(OutboxUnwritable.fromError(pending)))
  yield* fs.rename(pending, ledgerFile).pipe(Effect.mapError(OutboxUnwritable.fromError(ledgerFile)))

  const count = (is: (coverage: Coverage) => boolean) => A.filter(receipts, (one) => is(one.coverage)).length
  return CaptureSummary.make({
    run,
    covered: count(Coverage.guards.Covered),
    idle: count(Coverage.guards.Idle),
    unparsed: count(Coverage.guards.Unparsed),
    absent: count(Coverage.guards.Absent),
    segments: segments.length,
    size: ByteSize.bytes(A.reduce(segments, 0, (total, segment) => total + Number(ByteSize.toBigInt(segment.size)))),
    unjudged: A.reduce(bySource, 0, (total, one) => total + one.unjudged),
    refused: A.reduce(bySource, 0, (total, one) => total + one.refused),
    withheld: A.reduce(bySource, 0, (total, one) => total + one.withheld),
    sourceGone: A.reduce(bySource, 0, (total, one) => total + one.sourceGone),
    waiting: A.reduce(bySource, 0, (total, one) => total + one.waiting),
    unread: A.flatMap(bySource, (one) => one.unread)
  })
})
