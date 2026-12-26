/**
 * Publish the replacement tables only after DuckDB has closed every partition.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { Claim } from "@beep/agent-record-model/Claim"
import type { GitHubLogin, Harness, MachineName, RepositoryName } from "@beep/agent-record-model/Common"
import { Harness as HarnessKind, Sha256, TextSetting, Writer, harnessNames } from "@beep/agent-record-model/Common"
import { Segment } from "@beep/agent-record-model/Evidence"
import { Coverage, Cursor, Manifest, Receipt } from "@beep/agent-record-model/Evidence"
import { ParserVersion, WitnessRow, WitnessTable, WitnessUnread } from "@beep/agent-record-model/Witness"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RebuildStopped } from "./AgentRecordTool.errors.ts"
import type { ObservedFile } from "./Claims.rules.ts"
import { observeFile, relateFiles } from "./Claims.rules.ts"
import type { DatedRows, TranscriptPart } from "./ClaudeWitness.task.ts"
import { readTranscript, witnessRows } from "./ClaudeWitness.task.ts"
import { codexThreadOf } from "./CodexCapture.schema.ts"
import { codexParserVersion, parseCodex } from "./CodexWitness.task.ts"
import type { CopyCounts } from "./CopiedLines.rules.ts"
import { addCounts, copiesNotice, countCopies, noCopies } from "./CopiedLines.rules.ts"
import { makeCopyReader } from "./CopiedLines.task.ts"
import { grokParserVersion, grokSessionOf, parseGrok } from "./GrokWitness.task.ts"
import { messagesIn } from "./MessageRows.rules.ts"
import type { MessageStage } from "./Messages.task.ts"
import { openParquet, writePartition } from "./Parquet.task.ts"
import type { LeftOut } from "./RefusedSessions.rules.ts"
import { refusesEvidence, withoutRefusedName } from "./RefusedSessions.rules.ts"
import { unpackSegment } from "./SegmentBytes.rules.ts"
import { t3ThreadFile, t3ThreadOf } from "./T3Capture.schema.ts"
import { parseT3, t3ParserVersion } from "./T3Witness.task.ts"

type Failure = PlatformError.PlatformError | S.SchemaError | RebuildStopped
type Needs = FileSystem.FileSystem | Path.Path | Digest.Digest
/**
 * One stored range, and the folder of the run that holds it
 *
 * @category models
 */
export interface Located {
  readonly segment: Segment
  readonly folder: string
}
/**
 * One opened range, and the hash of its text
 *
 * **Details**
 *
 * The hash stays the same however the text was stored. It is the stored hash when the range cannot be opened.
 *
 * @category models
 */
export interface LoadedPart extends TranscriptPart {
  readonly text: string
}
const offset = ({ segment }: Pick<Located, "segment">) =>
  Cursor.match(segment.cursor, {
    Bytes: (cursor) => cursor.from,
    Changes: (cursor) => cursor.after,
    Whole: () => 0
  })
const byOffset = Order.mapInput(Num.Order, offset)
const placeOf = (part: LoadedPart) => `${part.segment.file}:${offset(part)}`

/** Readings from one place: the one that reaches further into the file last, then the newer, then by their text. */
const byReach = Order.combineAll<LoadedPart>([
  Order.mapInput(Num.Order, ({ segment }) => (Cursor.guards.Bytes(segment.cursor) ? segment.cursor.to : 0)),
  Order.mapInput(DateTime.Order, ({ segment }) => segment.capturedAt),
  Order.mapInput(Str.Order, ({ text }) => text)
])

/**
 * Whether a range that can be read holds the lines of another from the same place: it reaches at least as far and was
 * captured no earlier. A transcript only grows, so a newer reading that ends sooner is of another file at that path.
 */
const outgrows = ({ later, earlier }: { readonly later: LoadedPart; readonly earlier: LoadedPart }): boolean =>
  A.every([later, earlier], ({ segment, bytes }) => Cursor.guards.Bytes(segment.cursor) && O.isSome(bytes)) &&
  DateTime.isGreaterThanOrEqualTo(later.segment.capturedAt, earlier.segment.capturedAt) &&
  Order.isGreaterThan(byReach)(later, earlier)

/**
 * Leave out each range that another one outgrows. A capture that stopped before it wrote its ledger leaves its range
 * stored, and the next one reads the same lines again with those added since. Its text may differ in the lines they
 * share, when the redactor changed in between. For the same reason a file that was replaced by one at least as long
 * looks like a file that grew: a range stores its offsets and its time, and nothing that names the file behind the path.
 */
const withoutRetries = (parts: ReadonlyArray<LoadedPart>) => {
  const places = A.groupBy(parts, placeOf)
  return A.filter(parts, (earlier) => !A.some(places[placeOf(earlier)] ?? [], (later) => outgrows({ later, earlier })))
}
type ObserveUnread = (input: { readonly repository: RepositoryName; readonly source: string }) => void
const manifestJson = S.fromJsonString(Manifest).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
const receiptsJson = Receipt.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
const rowsJson = WitnessRow.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
const encodeKey = (values: ReadonlyArray<string>) =>
  A.join(
    A.map(values, (s) => `${s.length}:${s}`),
    ""
  )
const sourceFile = ({ segment, file }: { readonly segment: Segment; readonly file: string }) =>
  encodeKey([
    segment.writer.person,
    segment.writer.machine,
    segment.writer.account.kind,
    ...(TextSetting.guards.Known(segment.writer.account) ? [segment.writer.account.value] : []),
    segment.source.harness,
    segment.source.repository,
    segment.source.root,
    file
  ])
const evidenceAdapter = HarnessKind.matchOrElse(
  {
    T3Code: () =>
      O.some({
        parsedBy: t3ParserVersion,
        sessionFile: (file: string) => t3ThreadFile(t3ThreadOf(file)),
        parse: parseT3
      }),
    Codex: () =>
      O.some({
        parsedBy: codexParserVersion,
        sessionFile: (file: string) => `${codexThreadOf(file)}.codex-state.json`,
        parse: parseCodex
      }),
    Grok: () =>
      O.some({
        parsedBy: grokParserVersion,
        sessionFile: (file: string) => `${grokSessionOf(file)}/summary.json`,
        parse: parseGrok
      })
  },
  () => O.none()
)

const fileKey = ({ segment }: Located) =>
  sourceFile({
    segment,
    file: evidenceAdapter(segment.source.harness).pipe(
      O.map((adapter) => adapter.sessionFile(segment.file)),
      O.getOrElse(() => segment.file)
    )
  })

const captureDay = ({
  manifest,
  receipts,
  run
}: {
  readonly manifest: O.Option<Manifest>
  readonly receipts: O.Option<ReadonlyArray<Receipt>>
  readonly run: string
}) => {
  const stamp = manifest.pipe(
    O.map((m) => m.createdAt),
    O.orElse(() =>
      receipts.pipe(
        O.flatMap(A.head),
        O.map((r) => r.ranAt)
      )
    )
  )
  return O.isSome(stamp)
    ? DateTime.formatIsoDateUtc(stamp.value)
    : O.getOrElse(O.fromUndefinedOr(/(?:^|\.)(\d{4}-\d{2}-\d{2})T/.exec(run)?.[1]), () => "1970-01-01")
}

const expectsManifest = ({
  names,
  entries,
  receipts
}: {
  readonly names: ReadonlyArray<string>
  readonly entries: ReadonlyArray<string>
  readonly receipts: O.Option<ReadonlyArray<Receipt>>
}) => {
  const idle = O.exists(
    receipts,
    (rs) => A.isReadonlyArrayNonEmpty(rs) && !A.some(rs, (r) => Coverage.guards.Covered(r.coverage))
  )

  return !idle || A.contains(names, "manifest.json") || A.isReadonlyArrayNonEmpty(entries)
}

const receiptNotices = ({
  receipts,
  run,
  refused
}: {
  readonly receipts: O.Option<ReadonlyArray<Receipt>>
  readonly run: string
  readonly refused: RebuildInput["refused"]
}): ReadonlyArray<WitnessUnread> =>
  receipts.pipe(
    O.getOrElse(() => A.empty<Receipt>()),
    A.filterMap(
      Filter.fromPredicateOption(({ source, coverage }) =>
        Coverage.guards.Unparsed(coverage)
          ? O.map(evidenceAdapter(source.harness), ({ parsedBy }) =>
              WitnessUnread.make({
                parsedBy,
                harness: source.harness,
                file: `${run}/receipts.json`,
                evidence: [],
                reason: withoutRefusedName(refused ?? { entries: [] })(coverage.reason)
              })
            )
          : O.none()
      )
    )
  )

/** A Claude Code problem with one file of a run, named under the run's folder. */
const unreadIn = (problem: {
  readonly run: string
  readonly file: string
  readonly reason: string
  readonly evidence: ReadonlyArray<Sha256>
}): WitnessUnread =>
  WitnessUnread.make({
    reason: problem.reason,
    evidence: problem.evidence,
    parsedBy: ParserVersion.make("claude-code@1"),
    harness: "ClaudeCode",
    file: `${problem.run}/${problem.file}`
  })

/** Tells the observer about every receipt of a run whose capture was not parsed. */
const observeUnparsedReceipts = ({
  receipts,
  run,
  observeUnread
}: {
  readonly receipts: O.Option<ReadonlyArray<Receipt>>
  readonly run: string
  readonly observeUnread: ObserveUnread | undefined
}): void => {
  if (observeUnread === undefined) return
  for (const receipt of O.getOrElse(receipts, () => A.empty<Receipt>())) {
    if (!Coverage.guards.Unparsed(receipt.coverage)) continue
    const { repository, harness, root } = receipt.source
    observeUnread({ repository, source: encodeKey([run, harness, root]) })
  }
}

/** The run's files that are there but could not be read: its receipts, its segment folder or its manifest. */
const runProblems = ({
  run,
  names,
  entries,
  manifest,
  receipts,
  segmentNames
}: {
  readonly run: string
  readonly names: ReadonlyArray<string>
  readonly entries: ReadonlyArray<string>
  readonly manifest: O.Option<Manifest>
  readonly receipts: O.Option<ReadonlyArray<Receipt>>
  readonly segmentNames: O.Option<ReadonlyArray<string>>
}): ReadonlyArray<WitnessUnread> =>
  A.getSomes([
    A.contains(names, "receipts.json") && O.isNone(receipts)
      ? O.some(unreadIn({ run, file: "receipts.json", reason: "unreadable or invalid capture receipts", evidence: [] }))
      : O.none(),
    O.isNone(segmentNames) && A.contains(names, "segments")
      ? O.some(unreadIn({ run, file: "segments", reason: "segment directory cannot be read", evidence: [] }))
      : O.none(),
    O.isNone(manifest) && expectsManifest({ names, entries, receipts })
      ? O.some(unreadIn({ run, file: "manifest.json", reason: "missing or invalid capture manifest", evidence: [] }))
      : O.none()
  ])

/** What was read of one run. */
interface RunRead {
  readonly run: string
  readonly segments: ReadonlyArray<Located>
  readonly notice: DatedRows
  /** Whether it should have a manifest and none can be read, so that nothing says what it holds. */
  readonly isUnlisted: boolean
}

const runEvidence = Effect.fn("agents.runEvidence")(function* (input: {
  readonly folder: string
  readonly run: string
  readonly sender: O.Option<{ readonly person: GitHubLogin; readonly machine: MachineName }>
  readonly observeUnread: ObserveUnread | undefined
  readonly refused: RebuildInput["refused"]
}): Effect.fn.Return<RunRead, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { folder, run } = input
  const names = yield* fs.readDirectory(folder)
  const manifest = yield* fs
    .readFileString(path.join(folder, "manifest.json"))
    .pipe(Effect.option, Effect.map(O.flatMap(manifestJson.decodeOption)))
  const receipts = yield* fs
    .readFileString(path.join(folder, "receipts.json"))
    .pipe(Effect.option, Effect.map(O.flatMap(receiptsJson.decodeOption)))
  observeUnparsedReceipts({ receipts, run, observeUnread: input.observeUnread })
  const receiptRows = receiptNotices({ receipts, run, refused: input.refused })
  const segmentNames = yield* fs.readDirectory(path.join(folder, "segments")).pipe(Effect.option)
  const entries = O.match(segmentNames, { onNone: () => [], onSome: (values) => A.sort(values, Str.Order) })
  const segments = O.match(manifest, {
    onNone: () => [],
    onSome: (m) =>
      A.map(m.segments, (segment) => ({
        segment: O.match(input.sender, {
          onNone: () => segment,
          onSome: (sender) =>
            Segment.make(Struct.assign(segment, { writer: Writer.make({ ...segment.writer, ...sender }) }))
        }),
        folder
      }))
  })
  const known = HashSet.fromIterable(A.map(segments, (s) => `${s.segment.sha256}.seg`))
  const problems = runProblems({ run, names, entries, manifest, receipts, segmentNames })
  const unknownSegments = A.flatMap(entries, (name) => {
    if (HashSet.has(known, name)) return []
    const digest = Sha256.decodeOption(Str.replace(/\.seg$/, "")(name))
    return [
      unreadIn({ run, file: `segments/${name}`, reason: "segment has no manifest entry", evidence: O.toArray(digest) })
    ]
  })
  return {
    run,
    segments,
    isUnlisted: O.isNone(manifest) && expectsManifest({ names, entries, receipts }),
    notice: { day: captureDay({ manifest, receipts, run }), rows: [...receiptRows, ...problems, ...unknownSegments] }
  }
})

/**
 * Who sent a run, as the store verified it
 *
 * @category models
 */
export interface Sender {
  readonly person: GitHubLogin
  readonly machine: MachineName
}

interface RebuildInput {
  readonly data: string
  readonly observeUnread?: ObserveUnread
  readonly keepSegment?: (part: {
    readonly segment: Segment
    readonly bytes: Uint8Array
  }) => Effect.Effect<void, PlatformError.PlatformError>
  readonly publishRepositoryPartition?: (input: {
    readonly repository: RepositoryName
    readonly table: WitnessTable
    readonly partition: string
    readonly file: string
  }) => Effect.Effect<void, Failure>
  readonly senders?: HashMap.HashMap<string, Sender>
  /** The erased sessions that are known. What they refuse is never opened or named, and the summary counts it. */
  readonly refused?: LeftOut
  /** Takes what was said in each transcript. A rebuild that is given none keeps no message. */
  readonly messages?: Pick<MessageStage, "take" | "fold">
}

/**
 * Set the segments of refused sessions apart from the rest, by the sender that the store verified.
 *
 * @category getters
 */
export const withoutRefused = ({
  segments,
  refused
}: {
  readonly segments: ReadonlyArray<Located>
  readonly refused: RebuildInput["refused"]
}): { readonly segments: ReadonlyArray<Located>; readonly stillStored: number } => {
  const refuses = refusesEvidence(refused ?? { entries: [] })
  const allowed = A.filter(
    segments,
    ({ segment }) => !refuses({ harness: segment.source.harness, file: segment.file, sender: segment.writer })
  )
  return { segments: allowed, stillStored: segments.length - allowed.length }
}

/** What the summary says when an erased session came back into the store, and nothing when none did. */
const refusedNotice = (stillStored: number): string =>
  stillStored === 0
    ? ""
    : ` Segments of erased sessions still stored and left out here: ${stillStored}. Rerun the erase to remove them.`

/**
 * Collect the stored ranges of every run in both queues, by what each run's manifest says.
 *
 * @see {@link makeFileOpener} for the text of the ranges
 * @category programs
 */
export const collectEvidence = Effect.fn("agents.collectEvidence")(function* ({
  data,
  senders,
  observeUnread,
  refused
}: RebuildInput): Effect.fn.Return<
  {
    readonly segments: ReadonlyArray<Located>
    readonly notices: ReadonlyArray<DatedRows>
    /** The runs of which nothing says what they hold. */
    readonly unlisted: ReadonlyArray<string>
  },
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const queues = yield* Effect.forEach(
    ["outbox", "sent"],
    Effect.fnUntraced(function* (queue): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError> {
      const directory = path.join(data, queue)
      return (yield* fs.exists(directory)) ? yield* fs.readDirectory(directory) : []
    }),
    { concurrency: 1 }
  )
  const runs = yield* Effect.forEach(
    A.sort(A.dedupe(A.flatten(queues)), Str.Order),
    Effect.fnUntraced(function* (run): Effect.fn.Return<
      RunRead,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path
    > {
      const sender = senders === undefined ? O.none() : HashMap.get(senders, run)
      const sent = path.join(data, "sent", run)
      const evidence = (yield* fs.exists(sent))
        ? yield* runEvidence({ folder: sent, run, sender, observeUnread, refused })
        : yield* runEvidence({ folder: path.join(data, "outbox", run), run, sender, observeUnread, refused }).pipe(
            Effect.result,
            Effect.flatMap((attempt) =>
              fs
                .exists(sent)
                .pipe(
                  Effect.flatMap((moved) =>
                    moved
                      ? runEvidence({ folder: sent, run, sender, observeUnread, refused })
                      : Effect.fromResult(attempt)
                  )
                )
            )
          )
      return evidence
    }),
    { concurrency: 1 }
  )
  return {
    segments: A.flatMap(runs, (evidence) => evidence.segments),
    notices: A.flatMap(runs, ({ notice }) => (A.isReadonlyArrayNonEmpty(notice.rows) ? [notice] : [])),
    unlisted: A.flatMap(runs, ({ run, isUnlisted }) => (isUnlisted ? [run] : []))
  }
})

/**
 * Open the stored ranges of one file, from whichever copy of a run holds them whole.
 *
 * **Details**
 *
 * They come in the order of the file, each once however often it was stored. Of equal ones the first in the group is
 * kept, with its capture time. `keep` is given every range that is read.
 *
 * @see {@link collectEvidence} for the ranges to open
 * @category constructors
 */
export const makeFileOpener = Effect.fn("agents.makeFileOpener")(function* (
  data: string
): Effect.fn.Return<
  (input: {
    readonly group: ReadonlyArray<Located>
    readonly keep?: RebuildInput["keepSegment"]
  }) => Effect.Effect<ReadonlyArray<LoadedPart>, PlatformError.PlatformError>,
  never,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const digest = yield* Digest.Digest
  const hash = (bytes: Uint8Array) => digest.digestHex(Digest.sha256, bytes)
  const openPart = Effect.fnUntraced(function* ({
    locations,
    keep
  }: {
    readonly locations: A.NonEmptyReadonlyArray<Located>
    readonly keep: RebuildInput["keepSegment"]
  }): Effect.fn.Return<LoadedPart, PlatformError.PlatformError> {
    const { segment } = A.headNonEmpty(locations)
    const file = path.join("segments", `${segment.sha256}.seg`)
    const replicas = A.flatMap(locations, ({ folder }) => [folder, path.join(data, "sent", path.basename(folder))])
    for (const directory of A.dedupe(replicas)) {
      const bytes = yield* fs.readFile(path.join(directory, file)).pipe(Effect.option)
      if (O.isNone(bytes) || (yield* hash(bytes.value)) !== segment.sha256) continue
      if (keep !== undefined) yield* keep({ segment, bytes: bytes.value })
      const opened = unpackSegment({ stored: bytes.value, size: segment.size })
      const text = O.isSome(opened) ? yield* hash(opened.value) : segment.sha256
      return { segment, bytes: opened, text }
    }
    return { segment, bytes: O.none(), text: segment.sha256 }
  })
  return Effect.fnUntraced(function* ({
    group,
    keep
  }: {
    readonly group: ReadonlyArray<Located>
    readonly keep?: RebuildInput["keepSegment"]
  }): Effect.fn.Return<ReadonlyArray<LoadedPart>, PlatformError.PlatformError> {
    const replicas = A.groupBy(
      A.sort(group, byOffset),
      (location) => `${location.segment.file}:${offset(location)}:${location.segment.sha256}`
    )
    const copies = yield* Effect.forEach(R.values(replicas), (locations) => openPart({ locations, keep }), {
      concurrency: 1
    })
    // One range kept plain and compressed, or by two versions of the compressor, is still one range.
    return withoutRetries(A.map(R.values(A.groupBy(copies, (copy) => `${placeOf(copy)}:${copy.text}`)), A.headNonEmpty))
  })
})

/**
 * Rebuild from both queues, including runs whose only output was an idle receipt.
 *
 * @category programs
 */
export const rebuild = Effect.fn("agents.rebuild")(function* (
  input: RebuildInput
): Effect.fn.Return<string, Failure, Needs | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { data, publishRepositoryPartition, observeUnread } = input
  const stage = O.fromUndefinedOr(input.messages)
  const digest = yield* Digest.Digest
  const hash = (bytes: Uint8Array) => digest.digestHex(Digest.sha256, bytes)
  const { segments: stored, notices } = yield* collectEvidence(input)
  const { segments, stillStored } = withoutRefused({ segments: stored, refused: input.refused })
  yield* fs.makeDirectory(data, { recursive: true })
  const staging = yield* fs.makeTempDirectoryScoped({ directory: data, prefix: ".rebuild-" })
  const tables = path.join(staging, "tables")
  yield* fs.makeDirectory(tables)
  const initial = {
    counts: R.map(WitnessTable.Enum, (): number => 0),
    unreadByHarness: R.map(HarnessKind.Enum, (): number => 0),
    witnessedHarnesses: HashSet.empty<Harness>()
  }
  const connection = yield* openParquet()
  const write = Effect.fnUntraced(function* (input: {
    readonly state: typeof initial
    readonly key: string
    readonly batch: DatedRows
    readonly repository?: RepositoryName
  }): Effect.fn.Return<typeof initial, Failure> {
    const { batch, key } = input
    const publication = O.all({
      repository: O.fromUndefinedOr(input.repository),
      publish: O.fromUndefinedOr(publishRepositoryPartition)
    })
    const grouped = A.groupBy(batch.rows, (row) => row.kind)
    if (input.repository !== undefined && grouped.unread !== undefined)
      observeUnread?.({ repository: input.repository, source: key })
    /** The harnesses this batch witnessed and its unread rows counted by harness, added to the state's. */
    const coverageOfBatch = () => {
      const witnessedHarnesses = A.reduce(
        A.filter(grouped.session ?? [], WitnessRow.guards.session),
        input.state.witnessedHarnesses,
        (harnesses, row) => HashSet.add(harnesses, row.session.harness)
      )
      return A.reduce(
        A.filter(grouped.unread ?? [], WitnessRow.guards.unread),
        {
          witnessedHarnesses,
          unreadByHarness: input.state.unreadByHarness
        },
        (state, row) => ({
          witnessedHarnesses: HashSet.add(state.witnessedHarnesses, row.harness),
          unreadByHarness: O.getOrThrow(R.modify(state.unreadByHarness, row.harness, Num.increment))
        })
      )
    }
    const coverage = coverageOfBatch()
    for (const table of WitnessTable.literals) {
      const rows = grouped[table]
      if (rows === undefined) continue
      const directory = path.join(tables, table, `date=${batch.day}`)
      yield* fs.makeDirectory(directory, { recursive: true })
      const json = yield* rowsJson.encodeEffect(rows)
      const suffix = yield* hash(new TextEncoder().encode(encodeKey([key, json])))
      const file = path.join(directory, `part-${suffix}.parquet`)
      yield* writePartition({ connection, table, json, file })
      yield* O.match(publication, {
        onNone: () => Effect.void,
        onSome: ({ repository, publish }) =>
          publish({ repository, table, partition: `date=${batch.day}/${path.basename(file)}`, file })
      })
    }
    return {
      ...coverage,
      counts: R.map(input.state.counts, (count, table) => count + (grouped[table]?.length ?? 0))
    }
  })
  const withNotices = yield* Effect.reduce(
    notices,
    () => initial,
    (state, batch, index) => write({ state, key: String(index), batch })
  )
  const openFile = yield* makeFileOpener(data)
  const transcripts = A.groupBy(
    A.filter(segments, ({ segment }) => HarnessKind.is.ClaudeCode(segment.source.harness)),
    ({ segment }) => segment.file
  )
  const readCopies = yield* makeCopyReader({
    refused: O.fromUndefinedOr(input.refused),
    open: (file) =>
      Effect.map(
        Effect.forEach(R.values(A.groupBy(transcripts[file] ?? [], fileKey)), (group) => openFile({ group }), {
          concurrency: 1
        }),
        A.flatten
      )
  })
  /** The rows of one Claude Code transcript, without the copies of lines that another one holds. */
  const readClaude = Effect.fnUntraced(function* (
    parts: A.NonEmptyReadonlyArray<LoadedPart>
  ): Effect.fn.Return<{ readonly batch: DatedRows; readonly copies: CopyCounts }, Failure> {
    const lines = readTranscript(parts)
    const copies = yield* readCopies({ segment: A.headNonEmpty(parts).segment, lines })
    yield* stage.pipe(
      O.flatMap(({ take }) => O.map(messagesIn({ lines, copies }), take)),
      Effect.transposeOption
    )
    return { batch: witnessRows({ parts, lines, copies }), copies: countCopies(copies) }
  })
  const rebuilt = yield* Effect.reduce(
    R.values(A.groupBy(segments, fileKey)),
    () => ({
      stats: withNotices,
      copies: countCopies(noCopies),
      observations: Chunk.empty<ObservedFile>(),
      sessionDays: HashMap.empty<string, string>(),
      unreadFiles: Chunk.empty<{ readonly segment: Segment; readonly batch: DatedRows }>()
    }),
    Effect.fnUntraced(function* (state, group): Effect.fn.Return<
      {
        readonly stats: typeof initial
        readonly copies: CopyCounts
        readonly observations: Chunk.Chunk<ObservedFile>
        readonly sessionDays: HashMap.HashMap<string, string>
        readonly unreadFiles: Chunk.Chunk<{ readonly segment: Segment; readonly batch: DatedRows }>
      },
      Failure
    > {
      const loaded = yield* openFile({ group, keep: input.keepSegment })
      if (!A.isReadonlyArrayNonEmpty(loaded)) return state
      const location = A.headNonEmpty(group)
      const key = fileKey(location)
      const { segment } = location
      const adapter = evidenceAdapter(segment.source.harness)
      const { batch, copies: met } = yield* O.match(adapter, {
        onNone: () => readClaude(loaded),
        onSome: (reader) => Effect.succeed({ batch: reader.parse(loaded), copies: countCopies(noCopies) })
      })
      const copies = addCounts({ left: state.copies, right: met })
      const observations = O.isNone(adapter)
        ? Chunk.append(
            state.observations,
            observeFile({ key, scope: sourceFile({ segment, file: "" }), segment, batch, parts: loaded })
          )
        : state.observations
      if (!A.some(batch.rows, WitnessRow.guards.session))
        return { ...state, copies, observations, unreadFiles: Chunk.append(state.unreadFiles, { segment, batch }) }
      const stats = yield* write({ state: state.stats, key, batch, repository: segment.source.repository })
      return { ...state, stats, copies, observations, sessionDays: HashMap.set(state.sessionDays, key, batch.day) }
    })
  )
  yield* stage.pipe(
    O.map(({ fold }) => fold(rebuilt.copies)),
    Effect.transposeOption
  )
  const { counts, unreadByHarness, witnessedHarnesses } = yield* Effect.reduce(
    rebuilt.unreadFiles,
    () => rebuilt.stats,
    (state, { segment, batch }) => {
      const root = A.headNonEmpty(Str.split(segment.file, "/"))
      const owners = [Str.replace(/\.meta\.json$/, ".jsonl")(segment.file), `${root}.jsonl`]
      const sessionDay = A.findFirst(owners, (file) => HashMap.get(rebuilt.sessionDays, sourceFile({ segment, file })))
      return write({
        state,
        key: sourceFile({ segment, file: segment.file }),
        repository: segment.source.repository,
        batch: { ...batch, day: O.isSome(sessionDay) ? sessionDay.value : batch.day }
      })
    }
  )
  const { claims, unmatched } = rebuilt.observations.pipe(A.fromIterable, relateFiles)
  for (const [day, entries] of R.toEntries(A.groupBy(claims, (entry) => entry.day))) {
    const rows = A.map(entries, (entry) => entry.claim)
    const json = yield* Claim.Collection.FromJson.encodeEffect(rows)
    const directory = path.join(tables, "claim", `date=${day}`)
    yield* fs.makeDirectory(directory, { recursive: true })
    yield* writePartition({
      connection,
      table: "claim",
      json,
      file: path.join(directory, `part-${yield* hash(new TextEncoder().encode(json))}.parquet`)
    })
  }
  const target = path.join(data, "tables")
  const generation = Str.replace(/^\.rebuild-/, ".witness-")(path.basename(staging))
  const destination = path.join(data, generation)
  const link = path.join(staging, "next")
  yield* fs.symlink(generation, link)
  const previous = yield* fs.readLink(target).pipe(Effect.option)
  yield* Effect.uninterruptible(
    fs.rename(tables, destination).pipe(
      Effect.andThen(fs.rename(link, target)),
      Effect.tapError(() => fs.remove(destination, { recursive: true, force: true }))
    )
  )
  if (O.isSome(previous) && /^\.witness-[A-Za-z0-9]+$/.test(previous.value))
    yield* fs.remove(path.join(data, previous.value), { recursive: true, force: true })
  const tally = A.join(
    A.map(WitnessTable.literals, (table) => `${table} ${counts[table]}`),
    ", "
  )
  const unreadTally = A.join(
    A.map(
      A.filter(HarnessKind.literals, (harness) => harness !== "ClaudeCode" && HashSet.has(witnessedHarnesses, harness)),
      (harness) => `${harnessNames[harness]} ${unreadByHarness[harness]}`
    ),
    ", "
  )
  const byHarness = Str.isNonEmpty(unreadTally) ? ` Unread by harness: ${unreadTally}.` : ""
  return `Read ${counts.session} ${counts.session === 1 ? "session" : "sessions"} (${tally}), with ${counts.unread} unread ${counts.unread === 1 ? "row" : "rows"}. Wrote ${claims.length} claims; ${unmatched} sub-agent or workflow files without a resolved parent.${byHarness}${copiesNotice(rebuilt.copies)}${refusedNotice(stillStored)}`
})
