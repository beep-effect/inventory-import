/**
 * The pure reading of a window's refusals: edit-hook lines and CI jobs become one report, with the late checks' median
 * counting a refusal whose write or read is unknown as over the limit.
 *
 * **Details**
 *
 * An edit that refused is one refusal per law that refused, timed from the call's start to its end: the record is
 * written as the call returns, and the agent reads the hook's answer then. A failed or timed-out CI job is one
 * refusal named by the job, refused when the job ended, with the write unknown. Its read is when the tell sent its
 * refusal lines to the session that owns the pull request, the session's first sight of the log; a job the tell's
 * record does not hold as sent keeps the read unknown. Without a write, a late CI refusal counts as over the limit. A
 * job is late when any check its name joins is a late check, a partition, or a workflow job whose name is written in
 * `ci.yml` and that holds a refusing step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { CensusSpan, WorkflowJob } from "../Ci/Census.schema.ts"
import { Conclusion } from "../Ci/Census.schema.ts"
import type { EditRecord } from "../Hook/EditOnce.schema.ts"
import { EditOutcome } from "../Hook/EditOnce.schema.ts"
import { staticLateJobs } from "../Laws/LateChecks.check.ts"
import type { ToldEntry } from "../Orchestrator/Tell.schema.ts"
import { ToldOutcome } from "../Orchestrator/Tell.schema.ts"
import type { Partition } from "./CiPartition.schema.ts"
import { PartitionWork, bareJobName, checksInJob } from "./CiPartition.schema.ts"
import { previousPartitionNames } from "./CiPartitions.data.ts"
import { answersBeforePush, reasonWords } from "./JobReasons.rules.ts"
import { ByFileLaw } from "./LawsByFile.schema.ts"
import {
  DiagnosticTiming,
  EditStage,
  FirstDiagnostic,
  JobReason,
  LateReading,
  LateTime,
  PressureReport,
  PressureShare,
  PressureStage,
  PressureTake,
  Refusal
} from "./Pressure.schema.ts"

/** Laws that ran as by-file ledger laws at the baseline before their ledgers were worked down and removed. */
const baselineGraduatedLaws: ReadonlyArray<string> = ["comment-paths"]

/** The name `hook edit` refuses a type error under. The type-check ran only in CI at the baseline. */
const typeCheckName = "types"

/** The late checks `hook edit` answers for, by the names it refuses under. */
const lateAtEdit: ReadonlyArray<string> = A.flatten([ByFileLaw.literals, baselineGraduatedLaws, [typeCheckName]])

/**
 * The names a refusal is late under: the committed late checks, the partition names GitHub shows for matrix jobs, and
 * the workflow jobs whose names are written beside a refusing step. At the December 10 baseline the ledger laws and
 * the type-check ran only in CI. Keep counting them when the edit stage reports them by their own names.
 *
 * @category converting
 */
export const lateNamesOf = (input: {
  readonly workflow: string
  readonly listed: ReadonlyArray<string>
  readonly partitions: ReadonlyArray<string>
}): HashSet.HashSet<string> =>
  HashSet.fromIterable(
    A.flatten([
      input.listed,
      input.partitions,
      A.map(previousPartitionNames, (previous) => previous.name),
      lateAtEdit,
      staticLateJobs(input.workflow)
    ])
  )

/**
 * The names of the late checks that can answer before a push: those `hook edit` runs on the written file, and the law
 * partitions, which the pre-push hook runs before anything leaves the machine.
 *
 * **Details**
 *
 * No other name settles it. The slow tests, the journeys, the proofs and Fallow answer only in CI. A package check may
 * have failed on a type error or on a test, so its job's reason decides. A former partition name counts when any
 * partition that took over its work is a law partition.
 *
 * @category converting
 */
export const answerableNamesOf = (table: ReadonlyArray<Partition>): HashSet.HashSet<string> => {
  const laws = A.filter(table, (partition) => PartitionWork.guards.Laws(partition.work))
  const isLaw = (id: Partition["id"]) => A.some(laws, (partition) => partition.id === id)
  const former = A.filter(previousPartitionNames, (previous) => A.some(previous.ids, isLaw))
  return HashSet.fromIterable(
    A.flatten([lateAtEdit, A.map(laws, (partition) => partition.name), A.map(former, (previous) => previous.name)])
  )
}

/**
 * Whether any of the checks one refusal's name joins is among the names.
 *
 * @category predicates
 */
export const holdsAnyOf =
  (names: HashSet.HashSet<string>) =>
  (check: string): boolean =>
    A.some(checksInJob(check), (part) => HashSet.has(names, part))

/**
 * The value at a percentile of a sorted list, by nearest rank: `ceil(p / 100 * n) - 1`.
 *
 * **Details**
 *
 * The same rank as the baseline's "27th of 30" for the 90th percentile. None when the list is empty.
 *
 * @category getters
 */
export const nearestRank = <Value>(input: {
  readonly sorted: ReadonlyArray<Value>
  readonly percentile: number
}): O.Option<Value> => {
  if (A.isReadonlyArrayEmpty(input.sorted)) return O.none()
  return A.get(input.sorted, rankOf({ count: input.sorted.length, percentile: input.percentile }) - 1)
}

/** The one-based nearest rank of a percentile among `count` values; zero when there are none. */
const rankOf = (input: { readonly count: number; readonly percentile: number }): number =>
  Math.ceil((input.percentile / 100) * input.count)

const ranked = (input: {
  readonly durations: ReadonlyArray<Duration.Duration>
  readonly percentile: number
}): O.Option<Duration.Duration> =>
  O.map(
    nearestRank({
      sorted: A.sort(A.map(input.durations, Duration.toMillis), Order.Number),
      percentile: input.percentile
    }),
    Duration.millis
  )

/** The time from the write to the read, when both are known. */
const spanOf = (refusal: Pick<Refusal, "written" | "read">): O.Option<Duration.Duration> =>
  O.flatMap(refusal.written, (written) => O.map(refusal.read, (read) => DateTime.distance(written, read)))

/** The goal's limits for the time from the write to the read of a late refusal. */
const lateLimits = { median: Duration.seconds(40), p90: Duration.minutes(3) }

/** Nearest rank over a whole group: the known times in order, then every refusal missing an end. */
const lateTimeOf = (input: {
  readonly refusals: ReadonlyArray<Refusal>
  readonly percentile: number
  readonly limit: Duration.Duration
}): LateTime => {
  const spans = A.map(input.refusals, spanOf)
  const known = A.getSomes(spans)
  const times = A.map(A.sort(known, Duration.Order), (time): LateTime => LateTime.cases.Known.make({ time }))
  const over = A.map(A.filter(spans, O.isNone), (): LateTime => LateTime.cases.Over.make({ limit: input.limit }))
  return O.getOrElse(nearestRank({ sorted: A.appendAll(times, over), percentile: input.percentile }), () =>
    LateTime.cases.NoRefusal.make({})
  )
}

const lateReadingOf = (refusals: ReadonlyArray<Refusal>): LateReading => {
  const onlyCi = A.length(A.filter(refusals, (one) => PressureStage.is.ci(one.stage)))
  return LateReading.make({
    beforePush: refusals.length - onlyCi,
    onlyCi,
    timed: A.length(A.getSomes(A.map(refusals, spanOf))),
    p90Rank: rankOf({ count: refusals.length, percentile: 90 }),
    median: lateTimeOf({ refusals, percentile: 50, limit: lateLimits.median }),
    p90: lateTimeOf({ refusals, percentile: 90, limit: lateLimits.p90 })
  })
}

const highest = (peaks: ReadonlyArray<ByteSize.ByteSize>): O.Option<ByteSize.ByteSize> =>
  A.last(A.sort(peaks, ByteSize.Order))

const byCount = Order.mapInput(Order.Number, (share: PressureShare) => -share.count)
const byName = Order.mapInput(Order.String, (share: PressureShare) => share.check)

const sharesOf = (late: ReadonlyArray<Refusal>): ReadonlyArray<PressureShare> => {
  const grouped = A.groupBy(late, (one) => one.check)
  const rows = R.collect(grouped, (check, ones) => PressureShare.make({ check, count: ones.length, of: late.length }))
  return A.sort(rows, Order.combine(byCount, byName))
}

/** One refusal per law an edit line refused, timed across the call. */
const refusalsOfRecord = (record: EditRecord): ReadonlyArray<Refusal> => {
  if (!EditOutcome.is.Refused(record.outcome)) return A.empty()
  const refused = DateTime.addDuration(record.at, Duration.millis(record.ms.total))
  const laws = A.filter(record.laws, (law) => law.refusedLines > 0)
  const checks = A.match(laws, {
    onEmpty: () => A.of("edit"),
    onNonEmpty: (named) => A.map(named, (law) => law.law)
  })
  return A.map(checks, (check) =>
    Refusal.make({
      check,
      stage: "edit",
      harness: record.harness,
      written: O.some(record.at),
      refused,
      read: O.some(refused)
    })
  )
}

/** The key a job and a told line share: the job's name and the instant it ended. */
const jobKey = (input: { readonly name: string; readonly ended: DateTime.Utc }): string =>
  `${DateTime.toEpochMillis(input.ended)} ${input.name}`

/**
 * When the tell first sent each job's refusal lines, keyed by the job's name and its end.
 *
 * **Details**
 *
 * Only a line the record holds as `Sent` counts: an `Unreachable` job reached no session. The earliest send wins.
 *
 * @category converting
 */
export const toldReads = (told: ReadonlyArray<ToldEntry>): HashMap.HashMap<string, DateTime.Utc> =>
  A.reduce(
    A.filter(told, (entry) => ToldOutcome.is.Sent(entry.outcome)),
    HashMap.empty<string, DateTime.Utc>(),
    (reads, entry) => {
      const key = jobKey({ name: entry.job, ended: entry.endedAt })
      const kept = HashMap.get(reads, key)
      return O.isSome(kept) && DateTime.isLessThanOrEqualTo(kept.value, entry.toldAt)
        ? reads
        : HashMap.set(reads, key, entry.toldAt)
    }
  )

/**
 * Whether a job has failed or run out of time.
 *
 * @category predicates
 */
export const hasFailed = (job: Pick<WorkflowJob, "conclusion">): boolean =>
  O.exists(job.conclusion, Conclusion.anyOf(["failure", "timed_out"]))

/** The reason read for a job whose name does not settle it: unknown when none was read, none when the name says enough. */
const reasonOfJob = (input: {
  readonly job: WorkflowJob
  readonly reasons: HashMap.HashMap<number, JobReason>
  readonly unsettled: (check: string) => boolean
}): O.Option<JobReason> =>
  input.unsettled(input.job.name)
    ? input.job.id.pipe(
        O.flatMap((id) => HashMap.get(input.reasons, id)),
        O.getOrElse(() => JobReason.cases.Unknown.make({})),
        O.some
      )
    : O.none()

/** A failed or timed-out job that has ended. The write is unknown; the read is the tell's send, when there was one. */
const refusalOfJob =
  (input: {
    readonly reads: HashMap.HashMap<string, DateTime.Utc>
    readonly reasonOf: (job: WorkflowJob) => O.Option<JobReason>
  }) =>
  (job: WorkflowJob): O.Option<Refusal> => {
    const ended = hasFailed(job)
    // Group both workflow generations together. The tell still identifies the exact job GitHub named.
    const check = bareJobName(job.name)
    if (!ended || O.isNone(job.completed_at) || Str.isEmpty(check)) return O.none()
    const completed = job.completed_at.value
    return O.some(
      Refusal.make({
        check,
        stage: "ci",
        harness: O.none(),
        written: O.none(),
        refused: completed,
        read: HashMap.get(input.reads, jobKey({ name: job.name, ended: completed })),
        jobId: job.id,
        reason: input.reasonOf(job)
      })
    )
  }

const byRefused: Order.Order<Refusal> = Order.mapInput(DateTime.Order, (refusal) => refusal.refused)

const labelOf = (value: O.Option<string>) => O.getOrElse(value, () => "unknown")

const harnessWord = (refusal: Pick<Refusal, "stage" | "harness">): string =>
  PressureStage.is.ci(refusal.stage) ? "ci" : labelOf(refusal.harness)

const unknownReply = (refusal: Refusal) => FirstDiagnostic.make({ refusal, useful: O.none() })

// An edit may refuse several laws at once. All arrive in the same reply, in display order.
// Keep the original per-law breakdown alongside this one-per-edit measure.
const firstOf = (input: {
  readonly record: EditRecord
  readonly refusals: ReadonlyArray<Refusal>
}): O.Option<FirstDiagnostic> => {
  const { record, refusals } = input
  const first = A.head(refusals)
  if (O.isNone(first)) return O.none()
  const measurement = record.diagnostic
  if (O.isNone(measurement)) return O.some(unknownReply(first.value))
  const { written, delivered, first: law } = measurement.value
  if (DateTime.isLessThan(delivered, written)) return O.some(unknownReply(first.value))
  const selected = O.match(law, {
    onNone: () => first,
    onSome: (name) => A.findFirst(refusals, (refusal) => refusal.check === name)
  })
  if (O.isNone(selected)) return O.some(unknownReply(first.value))
  return O.some(
    FirstDiagnostic.make({
      refusal: Refusal.make(Struct.assign(selected.value, { written: O.some(written), read: O.some(delivered) })),
      useful: O.some(O.isSome(law))
    })
  )
}

const timingOf = (observations: ReadonlyArray<FirstDiagnostic>): DiagnosticTiming => {
  const measured = A.filter(observations, (one) => O.contains(one.useful, true))
  const durations = A.getSomes(A.map(measured, (one) => spanOf(one.refusal)))
  const generic = A.filter(observations, (one) => O.contains(one.useful, false)).length
  return DiagnosticTiming.make({
    samples: durations.length,
    generic,
    unknown: observations.length - durations.length - generic,
    median: ranked({ durations, percentile: 50 }),
    p90: ranked({ durations, percentile: 90 })
  })
}

const groupedTiming = (observations: ReadonlyArray<FirstDiagnostic>) => {
  const groups = A.groupBy(observations, ({ refusal }) => `${harnessWord(refusal)} ${refusal.check}`)
  return R.collect(groups, (_, group) => {
    const { refusal } = A.headNonEmpty(group)
    return { check: refusal.check, harness: harnessWord(refusal), timing: timingOf(group) }
  })
}

const editCost = (records: ReadonlyArray<EditRecord>) => ({
  editCalls: records.length,
  editP95: ranked({
    durations: A.map(records, (record) => Duration.millis(record.ms.total)),
    percentile: 95
  }),
  editPeak: highest(A.getSomes(A.map(records, (record) => record.peak)))
})

/** Keep older lines separate from files whose measured size was zero. */
const fileBand = (record: EditRecord): string => {
  if (O.isNone(record.fileBytes)) return "unknown"
  const smaller = Order.isLessThan(ByteSize.Order)
  if (smaller(record.fileBytes.value, ByteSize.kibibytes(16))) return "<16 KiB"
  if (smaller(record.fileBytes.value, ByteSize.kibibytes(128))) return "16 to <128 KiB"
  return ">=128 KiB"
}

/** Nearest rank over measured process sizes only. */
const memoryRank = (at: { readonly sizes: ReadonlyArray<ByteSize.ByteSize>; readonly percentile: number }) =>
  nearestRank({ sorted: A.sort(at.sizes, ByteSize.Order), percentile: at.percentile })

/** The time of one part of a call, none when the call did not run it or did not record it. */
const stageMs = (at: { readonly ms: EditRecord["ms"]; readonly stage: EditStage }): O.Option<number> => {
  const { ms } = at
  return EditStage.match(at.stage, {
    Fix: () => O.some(ms.fix),
    Format: () => ms.format,
    Laws: () => ms.laws,
    Types: () => ms.types,
    Advice: () => ms.advice
  })
}

const stageCosts = (calls: ReadonlyArray<EditRecord>) =>
  A.map(EditStage.literals, (stage) => {
    const durations = A.map(A.getSomes(A.map(calls, ({ ms }) => stageMs({ ms, stage }))), Duration.millis)
    return { stage, samples: durations.length, p95: ranked({ durations, percentile: 95 }) }
  })

/** Pool harnesses for the version ceiling and split measured peaks by original file size. */
const costsByDigest = (records: ReadonlyArray<EditRecord>): PressureReport["byDigest"] =>
  R.collect(
    A.groupBy(records, (record) => labelOf(record.hookDigest)),
    (_, calls) => {
      const { editCalls, editP95 } = editCost(calls)
      const peaks = A.getSomes(A.map(calls, (call) => call.peak))
      const starts = A.getSomes(A.map(calls, (call) => call.startRss))
      const bySize = R.collect(A.groupBy(calls, fileBand), (band, files) => {
        const measured = A.getSomes(A.map(files, (file) => file.peak))
        return { band, samples: measured.length, peakP95: memoryRank({ sizes: measured, percentile: 95 }) }
      })
      return {
        hookDigest: A.headNonEmpty(calls).hookDigest,
        editCalls,
        editP95,
        peakP95: memoryRank({ sizes: peaks, percentile: 95 }),
        startMedian: memoryRank({ sizes: starts, percentile: 50 }),
        stages: stageCosts(calls),
        programsBuilt: A.length(A.filter(calls, (call) => O.contains(call.programBuilt, true))),
        programsKnown: A.length(A.filter(calls, (call) => O.isSome(call.programBuilt))),
        bySize
      }
    }
  )

const costsByHook = (records: ReadonlyArray<EditRecord>) => {
  const groups = A.groupBy(records, (record) => `${labelOf(record.hookDigest)} ${labelOf(record.harness)}`)
  return R.collect(groups, (_, calls) => {
    const { hookDigest, harness } = A.headNonEmpty(calls)
    return { hookDigest, harness, ...editCost(calls) }
  })
}

/**
 * The report of edit lines and CI jobs already chosen for the window.
 *
 * **Details**
 *
 * `unsettled` picks the jobs whose name does not say whether a type check failed. Each is judged by its reason in
 * `reasons`, by job id, and counts as answerable before a push when none is there.
 *
 * @category converting
 */
export const reportOf = (input: {
  readonly records: ReadonlyArray<EditRecord>
  readonly jobs: ReadonlyArray<WorkflowJob>
  readonly told: ReadonlyArray<ToldEntry>
  readonly late: (check: string) => boolean
  readonly answerable: (check: string) => boolean
  readonly unsettled: (check: string) => boolean
  readonly reasons: HashMap.HashMap<number, JobReason>
}): PressureReport => {
  const { reasons, unsettled } = input
  const ofJob = refusalOfJob({
    reads: toldReads(input.told),
    reasonOf: (job) => reasonOfJob({ job, reasons, unsettled })
  })
  const answers = (one: Refusal) => input.answerable(one.check) || O.exists(one.reason, answersBeforePush)
  const edits = A.map(input.records, (record) => ({ record, refusals: refusalsOfRecord(record) }))
  const jobs = A.getSomes(A.map(input.jobs, ofJob))
  const refusals = A.sort(
    A.appendAll(
      A.flatMap(edits, (edit) => edit.refusals),
      jobs
    ),
    byRefused
  )
  const diagnostics = A.appendAll(A.getSomes(A.map(edits, firstOf)), A.map(jobs, unknownReply))
  const late = A.filter(refusals, (one) => input.late(one.check))
  const complete = A.getSomes(A.map(late, spanOf))
  return PressureReport.make({
    diagnostics,
    useful: timingOf(diagnostics),
    lateUseful: timingOf(A.filter(diagnostics, (one) => input.late(one.refusal.check))),
    byCheck: groupedTiming(diagnostics),
    refusals,
    lateComplete: complete.length,
    lateIncomplete: late.length - complete.length,
    every: lateReadingOf(late),
    answerable: lateReadingOf(A.filter(late, answers)),
    shares: sharesOf(late),
    byDigest: costsByDigest(input.records),
    byHook: costsByHook(input.records),
    ...editCost(input.records)
  })
}

const shown = (duration: O.Option<Duration.Duration>): string =>
  O.match(duration, { onNone: () => "none", onSome: Duration.format })

const unknownWhy = (refusal: Refusal): string => {
  const write = O.isNone(refusal.written)
  const read = O.isNone(refusal.read)
  if (write && read) return "write or read unknown"
  if (write) return "write unknown"
  return "read unknown"
}

const timeWord = (refusal: Refusal): string =>
  O.match(spanOf(refusal), { onNone: () => unknownWhy(refusal), onSome: Duration.format })

interface Reading {
  readonly repository: string
  readonly span: CensusSpan
  readonly asOf: DateTime.Utc
  readonly report: PressureReport
  readonly note: O.Option<string>
}

/** The fewest calls of one hook version, and the fewest timed late refusals, a window is read from. */
const fewestRuns = 20

const hasEnoughCalls = (report: PressureReport): boolean =>
  A.some(report.byDigest, (row) => O.isSome(row.hookDigest) && row.editCalls >= fewestRuns)

const sampleOf = ({ span, asOf, report, note }: Reading): PressureTake["sample"] => {
  if (DateTime.isGreaterThan(span.until, asOf)) return "OpenWindow"
  if (O.isSome(note)) return "PartialCensus"
  if (!hasEnoughCalls(report)) return "TooFewCalls"
  if (report.lateComplete < fewestRuns) return "TooFewTimedLate"
  if (report.useful.samples === 0) return "NoUsefulReplies"
  if (report.lateUseful.samples === 0) return "NoUsefulLateReplies"
  return "Measured"
}

/**
 * Keep the requested window and the census start with the observed counts.
 * A complete census alone cannot establish a useful sample.
 *
 * @category converting
 */
export const pressureTakeOf = (reading: Reading): PressureTake =>
  PressureTake.make({ ...reading, complete: O.isNone(reading.note), sample: sampleOf(reading) })

const timingLine = (timing: PressureReport["useful"]): string =>
  `useful ${timing.samples}  generic ${timing.generic}  unknown ${timing.unknown}  median of useful ${shown(timing.median)}  p90 of useful ${shown(timing.p90)}`

const lateTimeWord = (time: LateTime): string =>
  LateTime.match(time, {
    NoRefusal: () => "none",
    Known: (known) => Duration.format(known.time),
    Over: (over) => `over ${Duration.format(over.limit)}`
  })

const shareWord = (at: { readonly count: number; readonly of: number }): string =>
  at.of === 0 ? "0 of 0" : `${at.count} of ${at.of} (${((at.count / at.of) * 100).toFixed(1)}%)`

const readingLines = (at: {
  readonly name: string
  readonly reading: PressureReport["every"]
}): ReadonlyArray<string> => {
  const { beforePush, onlyCi, timed, p90Rank, median, p90 } = at.reading
  const of = beforePush + onlyCi
  return [
    `${at.name}: caught before a push ${shareWord({ count: beforePush, of })}  seen only in CI ${shareWord({ count: onlyCi, of })}`,
    `${at.name}: median ${lateTimeWord(median)}  p90 ${lateTimeWord(p90)}, an unknown write counted as over the limit`,
    `${at.name}: the 90th percentile falls on rank ${p90Rank} of ${of}, with ${timed} known times`
  ]
}

/** The late CI jobs whose name does not say what failed: one line a reason with its count, then one line a job. */
const reasonLines = (late: ReadonlyArray<Refusal>): ReadonlyArray<string> => {
  const read = A.getSomes(
    A.map(late, (one) => O.map(one.reason, (reason) => ({ one, words: reasonWords(reason), reason })))
  )
  const groups = R.toEntries(A.groupBy(read, (row) => row.words))
  const counted = A.map(groups, ([words, rows]) => {
    const place = answersBeforePush(A.headNonEmpty(rows).reason) ? "could answer before a push" : "only CI answers"
    return `${words}: ${rows.length} (${place})`
  })
  const idWord = (one: Refusal) => O.match(one.jobId, { onNone: () => "without an id", onSome: String })
  const jobs = A.flatMap(groups, ([words, rows]) =>
    A.map(rows, ({ one }) => `job ${idWord(one)}  ${one.check}  ${words}`)
  )
  return A.appendAll(counted, jobs)
}

/** An aggregate that leaves refusals out says so in place of a percentile, which would read as the whole window's. */
const aggregateLine = (timing: PressureReport["useful"]): string =>
  timing.unknown === 0
    ? timingLine(timing)
    : `useful ${timing.samples}  generic ${timing.generic}  unknown ${timing.unknown}  no percentile while some are unknown`

/**
 * The lines `check pressure` prints for one take.
 *
 * @category formatting
 */
export const pressureLines = (take: PressureTake): ReadonlyArray<string> => {
  const { report } = take
  const late = A.filter(report.refusals, (one) => A.some(report.shares, (share) => share.check === one.check))
  const reasons = A.groupBy(
    A.filter(late, (one) => O.isNone(spanOf(one))),
    unknownWhy
  )
  const refusalLines = A.match(report.refusals, {
    onEmpty: () => ["no refusal in the window"],
    onNonEmpty: (ones) => A.map(ones, (one) => `${one.check}  ${one.stage}  ${harnessWord(one)}  ${timeWord(one)}`)
  })
  const medianLines = take.complete
    ? [
        `first diagnostic  ${aggregateLine(report.useful)}`,
        `first diagnostic, late checks  ${aggregateLine(report.lateUseful)}`,
        ...A.map(report.byCheck, (row) => `${row.check}  ${row.harness}  ${timingLine(row.timing)}`),
        `late with both ends: ${report.lateComplete}`,
        ...readingLines({ name: "every late check", reading: report.every }),
        ...readingLines({ name: "late checks that can answer before a push", reading: report.answerable }),
        ...reasonLines(late),
        ...R.collect(reasons, (why, ones) => `late with an unknown end: ${ones.length} (${why})`)
      ]
    : ["The median is withheld until every run of the window is read."]
  const shareLines = A.map(report.shares, (share) => `share  ${share.check}  ${share.count} of ${share.of}`)
  const peak = (value: PressureReport["editPeak"]) =>
    O.match(value, { onNone: () => "not measured", onSome: ByteSize.format })
  const versions = A.flatMap(report.byDigest, (row) => [
    `version ${labelOf(row.hookDigest)}  calls ${row.editCalls}  p95 ${shown(row.editP95)}  peak p95 ${peak(row.peakP95)}  start RSS median ${peak(row.startMedian)}`,
    `  ${A.join(
      A.map(row.stages, ({ stage, samples, p95 }) => `${Str.toLowerCase(stage)} p95 ${shown(p95)} (${samples})`),
      "  "
    )}  programs ${row.programsBuilt} of ${row.programsKnown}`,
    ...A.map(row.bySize, (size) => `  file ${size.band}  samples ${size.samples}  peak p95 ${peak(size.peakP95)}`)
  ])
  const costs = A.map(
    report.byHook,
    (row) =>
      `hook ${labelOf(row.hookDigest)}  ${labelOf(row.harness)}  calls ${row.editCalls}  p95 ${shown(row.editP95)}  peak ${peak(row.editPeak)}`
  )
  return A.flatten([
    [
      `${take.repository}  ${DateTime.formatIso(take.span.since)} to ${DateTime.formatIso(take.span.until)}  sample: ${take.sample}`
    ],
    O.match(take.note, { onNone: () => A.empty<string>(), onSome: (note) => [note] }),
    refusalLines,
    medianLines,
    shareLines,
    versions,
    costs,
    [
      `edit calls: ${report.editCalls}`,
      `edit call time, 95th: ${shown(report.editP95)}`,
      `edit peak, highest: ${peak(report.editPeak)}`
    ]
  ])
}
