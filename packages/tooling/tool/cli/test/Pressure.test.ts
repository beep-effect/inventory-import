/**
 * A refusal's report: an old edit line still decodes, nearest rank matches the baseline's "27th of 30", and a window
 * of fixture lines and jobs counts a CI refusal as over the limit.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { UnknownValue } from "@beep/schema/Wire"

import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import {
  LateStep,
  firstFailedSteps,
  lateChecks,
  lateRefusals,
  lateRemainder,
  lateSteps
} from "../src/commands/Check/LateChecks.data.ts"
import { ByFileLaw } from "../src/commands/Check/LawsByFile.schema.ts"
import type { JobReason, PressureHarness } from "../src/commands/Check/Pressure.schema.ts"
import { LateReading, LateTime, PressureTake } from "../src/commands/Check/Pressure.schema.ts"
import {
  answerableNamesOf,
  holdsAnyOf,
  lateNamesOf,
  nearestRank,
  pressureLines,
  pressureTakeOf,
  reportOf
} from "../src/commands/Check/Pressure.task.ts"
import { CensusSpan, WorkflowJob } from "../src/commands/Ci/Census.schema.ts"
import { EditRecord, EditTimes, LawCount } from "../src/commands/Hook/EditOnce.schema.ts"
import { sessionReport } from "../src/commands/Hook/HookSessions.task.ts"
import {
  LateChecksFinding,
  lateCheckFindings,
  refusingChecks,
  staticLateJobs
} from "../src/commands/Laws/LateChecks.check.ts"
import { ToldEntry } from "../src/commands/Orchestrator/Tell.schema.ts"

const at = DateTime.makeUnsafe

const week = {
  repository: "owner/name",
  asOf: at("2026-12-17T00:00:00Z"),
  span: CensusSpan.make({ since: at("2026-12-10T00:00:00Z"), until: at("2026-12-17T00:00:00Z") }),
  note: O.none<string>()
}

/** Jobs whose names all say what failed. */
const named = { unsettled: () => false, reasons: HashMap.empty<number, JobReason>() }

const known = (ms: number): LateTime => LateTime.cases.Known.make({ time: Duration.millis(ms) })
const over = (limit: Duration.Duration): LateTime => LateTime.cases.Over.make({ limit })

const oldLine =
  '{"v":1,"at":"2026-12-05T10:00:00.000Z","hook":"edit","outcome":"Passed","fixEnd":"NotRun","passes":0,"deferred":0,"failed":[],"laws":[],"ms":{"fix":0,"total":10}}'

/** The parts of a call on lines that recorded only the fixing. */
const stagesOf = (fix: { readonly samples: number; readonly p95: number }) => [
  { stage: "Fix", ...fix },
  ...A.map(["Format", "Laws", "Types", "Advice"], (stage) => ({ stage, samples: 0 }))
]

const workflow = `jobs:
  one:
    name: The one check
    steps:
      - name: The one check
        run: bun run beep check
`

describe("a window's refusals", () => {
  it.effect(
    "reads an edit line written before the harness and the peak",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const line = yield* EditRecord.FromJson.decodeEffect(oldLine)
      expect(line.hookDigest).toEqual(O.none())
      expect(line.sessionHash).toEqual(O.none())
      expect(line.hookRevision).toEqual(O.none())
      expect(line.hookRoute).toEqual(O.none())
      expect(line.harness).toEqual(O.none())
      expect(line.peak).toEqual(O.none())
      expect(line.fileBytes).toEqual(O.none())
      expect(line.startRss).toEqual(O.none())
      expect(line.programBuilt).toEqual(O.none())
      expect(line.ms).toEqual(EditTimes.make({ fix: 0, total: 10 }))
      expect([line.ms.format, line.ms.laws, line.ms.types, line.ms.advice]).toEqual(A.makeBy(4, () => O.none()))
    })
  )

  it.effect(
    "reports the latest route and the last pass by time without assigning old lines to a session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const old = yield* EditRecord.FromJson.decodeEffect(oldLine)
      const sessionHash = O.some(Str.repeat(64)("a"))
      const passed = EditRecord.make(Struct.assign(old, { sessionHash }))
      const refused = EditRecord.make(
        Struct.assign(passed, {
          at: DateTime.makeUnsafe("2026-12-05T11:00:00.000Z"),
          outcome: "Refused" as const,
          hookRoute: O.some("Local" as const)
        })
      )
      const report = sessionReport([refused, old, passed])
      expect(report).toContain("Unattributed file records: 1")
      expect(report).toContain(
        "aaaaaaaaaaaa  2026-12-05T11:00:00.000Z  Refused  Local  unknown  unknown  2026-12-05T10:00:00.000Z"
      )
    })
  )

  it.effect(
    "separates hook costs by implementation and harness without dropping old calls from the total",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const old = yield* EditRecord.FromJson.decodeEffect(oldLine)
      const digest = Str.repeat(64)("a")
      const other = Str.repeat(64)("b")
      const call = (input: { readonly version: string; readonly harness: PressureHarness; readonly total: number }) =>
        EditRecord.make(
          Struct.assign(old, {
            hookDigest: O.some(input.version),
            harness: O.some(input.harness),
            ms: EditTimes.make({ fix: 0, total: input.total })
          })
        )
      const report = reportOf({
        records: [
          old,
          call({ version: digest, harness: "codex", total: 20 }),
          call({ version: digest, harness: "codex", total: 50 }),
          call({ version: digest, harness: "cursor", total: 70 }),
          call({ version: other, harness: "codex", total: 200 })
        ],
        jobs: [],
        told: [],
        late: () => false,
        answerable: () => false,
        ...named
      })
      expect(report.editCalls).toBe(5)
      expect(O.map(report.editP95, Duration.toMillis)).toEqual(O.some(200))
      const rows = A.map(report.byHook, (row) => [
        row.hookDigest,
        row.harness,
        row.editCalls,
        O.map(row.editP95, Duration.toMillis),
        row.editPeak
      ])
      expect(rows).toHaveLength(4)
      expect(rows).toContainEqual([O.none(), O.none(), 1, O.some(10), O.none()])
      expect(rows).toContainEqual([O.some(digest), O.some("codex"), 2, O.some(50), O.none()])
      expect(rows).toContainEqual([O.some(digest), O.some("cursor"), 1, O.some(70), O.none()])
      expect(rows).toContainEqual([O.some(other), O.some("codex"), 1, O.some(200), O.none()])
    })
  )

  it.effect(
    "times each part of the hook over the files that ran it, and counts the programs built",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const old = yield* EditRecord.FromJson.decodeEffect(oldLine)
      const call = (at: Pick<EditRecord, "ms" | "programBuilt">) => EditRecord.make(Struct.assign(old, at))
      const records = [
        old,
        call({
          ms: EditTimes.make({ fix: 40, format: O.some(80), laws: O.some(300), types: O.some(90), total: 600 }),
          programBuilt: O.some(false)
        }),
        call({
          ms: EditTimes.make({ fix: 50, format: O.some(70), laws: O.some(200), advice: O.some(900), total: 1300 }),
          programBuilt: O.some(true)
        })
      ]
      const report = reportOf({ records, jobs: [], told: [], late: () => false, answerable: () => false, ...named })
      expect(
        A.map(report.byDigest, (row) => [
          A.map(row.stages, ({ stage, samples, p95 }) => [stage, samples, O.map(p95, Duration.toMillis)]),
          row.programsBuilt,
          row.programsKnown
        ])
      ).toEqual([
        [
          [
            ["Fix", 3, O.some(50)],
            ["Format", 2, O.some(80)],
            ["Laws", 2, O.some(300)],
            ["Types", 1, O.some(90)],
            ["Advice", 1, O.some(900)]
          ],
          1,
          2
        ]
      ])
      const said = A.join(pressureLines(pressureTakeOf({ ...week, report })), "\n")
      expect(said).toMatch(
        /  fix p95 .+ \(3\)  format p95 .+ \(2\)  laws .+ \(1\)  advice p95 .+ \(1\)  programs 1 of 2/
      )
    })
  )

  it.effect(
    "pools harnesses by digest and separates file sizes without counting missing measurements as zero",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const old = yield* EditRecord.FromJson.decodeEffect(oldLine)
      const digest = Str.repeat(64)("a")
      const records = A.map(A.range(1, 20), (n) =>
        EditRecord.make(
          Struct.assign(old, {
            hookDigest: O.some(digest),
            harness: O.some<PressureHarness>(n === 20 ? "cursor" : "codex"),
            fileBytes: O.some(ByteSize.kibibytes(n === 20 ? 128 : 0)),
            startRss: O.some(ByteSize.bytes(n)),
            peak: O.some(ByteSize.bytes(100 + n)),
            ms: EditTimes.make({ fix: 0, total: n })
          })
        )
      )
      const report = reportOf({
        records: [old, ...records],
        jobs: [],
        told: [],
        late: () => false,
        answerable: () => false,
        ...named
      })
      const take = pressureTakeOf({ ...week, report })
      const encoded = yield* PressureTake.FromJson.encodeEffect(take)
      const decoded = yield* UnknownValue.FromJson.decodeEffect(encoded)
      expect(decoded).toMatchObject({
        report: {
          byDigest: expect.arrayContaining([
            {
              hookDigest: digest,
              editCalls: 20,
              editP95: 19,
              peakP95: 119,
              startMedian: 10,
              stages: stagesOf({ samples: 20, p95: 0 }),
              programsBuilt: 0,
              programsKnown: 0,
              bySize: expect.arrayContaining([
                { band: "<16 KiB", samples: 19, peakP95: 119 },
                { band: ">=128 KiB", samples: 1, peakP95: 120 }
              ])
            },
            {
              editCalls: 1,
              editP95: 10,
              stages: stagesOf({ samples: 1, p95: 0 }),
              programsBuilt: 0,
              programsKnown: 0,
              bySize: [{ band: "unknown", samples: 0 }]
            }
          ])
        }
      })
      expect(A.join(pressureLines(take), "\n")).toContain("file >=128 KiB  samples 1  peak p95")
    })
  )

  it.effect(
    "keeps Antigravity refusals and costs separate from unlabelled edits",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const old = yield* EditRecord.FromJson.decodeEffect(oldLine)
      const edit = EditRecord.make(
        Struct.assign(old, {
          harness: O.some<PressureHarness>("antigravity"),
          outcome: "Refused",
          laws: [LawCount.make({ law: "shapes", fixed: 0, refusedLines: 1 })],
          diagnostic: O.some({
            written: old.at,
            delivered: DateTime.addDuration(old.at, Duration.millis(10)),
            first: O.some("shapes")
          })
        } satisfies Partial<EditRecord>)
      )
      const line = yield* EditRecord.FromJson.encodeEffect(edit)
      const decoded = yield* EditRecord.FromJson.decodeEffect(line)
      const report = reportOf({
        records: [old, decoded],
        jobs: [],
        told: [],
        late: () => true,
        answerable: () => true,
        ...named
      })
      const encoded = yield* PressureTake.FromJson.encodeEffect(pressureTakeOf({ ...week, report }))
      const take = yield* UnknownValue.FromJson.decodeEffect(encoded)
      expect(take).toMatchObject({
        report: {
          refusals: [{ harness: "antigravity" }],
          byCheck: [{ check: "shapes", harness: "antigravity", timing: { samples: 1 } }]
        }
      })
      const costs = A.map(report.byHook, (row) => [row.harness, row.editCalls])
      expect(costs).toHaveLength(2)
      expect(costs).toContainEqual([O.some("antigravity"), 1])
      expect(costs).toContainEqual([O.none(), 1])
    })
  )

  it("takes the 90th percentile at the 27th of 30", () => {
    expect(nearestRank({ sorted: A.range(1, 30), percentile: 90 })).toEqual(O.some(27))
    expect(nearestRank({ sorted: [], percentile: 90 })).toEqual(O.none())
  })

  it("times an edit refusal across the call and leaves a CI job's ends unknown", () => {
    const began = at("2026-12-10T12:00:00.000Z")
    const record = EditRecord.make({
      v: 1,
      at: began,
      hook: "edit",
      ending: O.some("ts"),
      outcome: "Refused",
      fixEnd: "Settled",
      passes: 1,
      deferred: 0,
      failed: [],
      laws: [LawCount.make({ law: "shapes", fixed: 0, refusedLines: 2 })],
      ms: EditTimes.make({ fix: 40, total: 900 }),
      harness: O.some("claude-code"),
      peak: O.none()
    })
    const job = WorkflowJob.make({
      name: "Fallow audit",
      conclusion: O.some("failure"),
      created_at: at("2026-12-10T12:10:00.000Z"),
      started_at: O.some(at("2026-12-10T12:12:00.000Z")),
      completed_at: O.some(at("2026-12-10T12:14:00.000Z"))
    })
    const late = HashSet.fromIterable(["shapes", "Fallow audit"])
    const report = reportOf({
      records: [record],
      jobs: [job],
      told: [],
      late: holdsAnyOf(late),
      answerable: () => false,
      ...named
    })
    expect(A.map(report.refusals, (one) => one.check)).toEqual(["shapes", "Fallow audit"])
    expect(report.lateComplete).toBe(1)
    expect(report.lateIncomplete).toBe(1)
    expect(report.useful).toMatchObject({ samples: 0, unknown: 2, generic: 0 })
    expect(report.every).toEqual(
      LateReading.make({
        beforePush: 1,
        onlyCi: 1,
        timed: 1,
        p90Rank: 2,
        median: known(900),
        p90: over(Duration.minutes(3))
      })
    )
    expect(O.map(A.head(report.refusals), (one) => one.read)).toEqual(
      began.pipe(DateTime.addDuration(Duration.millis(900)), O.some, O.some)
    )
    expect(A.map(report.shares, (share) => [share.check, share.count, share.of])).toEqual([
      ["Fallow audit", 1, 2],
      ["shapes", 1, 2]
    ])
    const lines = pressureLines(pressureTakeOf({ ...week, report }))
    expect(A.some(lines, (line) => line === "shapes  edit  claude-code  900ms")).toBe(true)
    expect(A.some(lines, (line) => line === "Fallow audit  ci  ci  write or read unknown")).toBe(true)
    expect(A.some(lines, Str.startsWith("every late check: median 900ms  p90 over 3m,"))).toBe(true)
  })

  it("counts just the first correction in a batch reply and keeps generic or unmeasured failures out of the distribution", () => {
    const written = at("2026-12-12T09:25:00Z")
    const record = EditRecord.make({
      v: 1,
      at: written,
      hook: "edit",
      ending: O.some("ts"),
      outcome: "Refused",
      fixEnd: "Settled",
      passes: 1,
      deferred: 0,
      failed: [],
      laws: A.map(["defaults", "comment-paths", "unions"], (law) => LawCount.make({ law, fixed: 0, refusedLines: 2 })),
      ms: EditTimes.make({ fix: 12, total: 20 }),
      harness: O.some("codex"),
      peak: O.none()
    })
    const observed = (ms: number) => (first: O.Option<string>) =>
      EditRecord.make(
        Struct.assign(record, {
          diagnostic: O.some({ written, delivered: DateTime.addDuration(written, Duration.millis(ms)), first })
        })
      )
    const late = lateNamesOf({ workflow, listed: ["The root laws"], partitions: [] })
    const unions = observed(450)(O.some("unions"))
    const report = reportOf({
      records: [
        observed(500)(O.some("comment-paths")),
        observed(8000)(O.some("comment-paths")),
        observed(650)(O.some("comment-paths")),
        observed(9)(O.none()),
        record,
        observed(300)(O.some("unreported")),
        observed(-100)(O.some("comment-paths")),
        EditRecord.make(Struct.assign(unions, { harness: O.some<PressureHarness>("cursor") }))
      ],
      jobs: [],
      told: [],
      late: holdsAnyOf(late),
      answerable: () => false,
      ...named
    })
    expect(report.refusals).toHaveLength(24)
    expect(report.diagnostics).toHaveLength(8)
    expect(report.useful).toMatchObject({ samples: 4, generic: 1, unknown: 3 })
    expect(report.lateUseful.samples).toBe(3)
    expect(O.map(report.lateUseful.median, Duration.toMillis)).toEqual(O.some(650))
    expect(O.map(report.lateUseful.p90, Duration.toMillis)).toEqual(O.some(8000))
    expect(report.byCheck).toContainEqual(
      expect.objectContaining({ check: "comment-paths", harness: "codex", timing: report.lateUseful })
    )
    expect(report.byCheck).toContainEqual(expect.objectContaining({ check: "unions", harness: "cursor" }))
    const unread = pressureTakeOf({ ...week, report, note: O.some("one run unread") })
    expect(unread).toMatchObject({ complete: false, sample: "PartialCensus" })
    const partial = pressureLines(unread)
    expect(A.some(partial, Str.includes("p90"))).toBe(false)
  })

  it.effect(
    "records the requested window even when the census is complete but time or observations are missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const report = reportOf({ records: [], jobs: [], told: [], late: () => true, answerable: () => true, ...named })
      const future = pressureTakeOf({ ...week, report, asOf: at("2026-12-16T23:59:59.999Z") })
      expect(future).toMatchObject({ complete: true, sample: "OpenWindow" })
      const take = pressureTakeOf({ ...week, report })
      const encoded = yield* PressureTake.FromJson.encodeEffect(take)
      const read = yield* UnknownValue.FromJson.decodeEffect(encoded)
      const expected: Partial<PressureTake.Encoded> = {
        repository: week.repository,
        span: { since: "2026-12-10T00:00:00.000Z", until: "2026-12-17T00:00:00.000Z" },
        asOf: "2026-12-17T00:00:00.000Z",
        complete: true,
        sample: "TooFewCalls"
      }
      expect(read).toMatchObject(expected)
    })
  )

  it("does not assign a percentile to an empty window", () => {
    const report = reportOf({ records: [], jobs: [], told: [], late: () => true, answerable: () => true, ...named })
    expect(report.useful.samples).toBe(0)
    expect(report.useful.median).toEqual(O.none())
    expect(report.useful.p90).toEqual(O.none())
    const none = LateTime.cases.NoRefusal.make({})
    expect(report.every).toEqual(
      LateReading.make({ beforePush: 0, onlyCi: 0, timed: 0, p90Rank: 0, median: none, p90: none })
    )
    expect(report.byCheck).toEqual([])
  })

  const ended = at("2026-12-10T12:14:00.000Z")
  const failedJob = (name: string) =>
    WorkflowJob.make({
      name,
      conclusion: O.some("failure"),
      created_at: at("2026-12-10T12:10:00.000Z"),
      started_at: O.some(at("2026-12-10T12:12:00.000Z")),
      completed_at: O.some(ended)
    })

  const lateNames = lateNamesOf({
    workflow,
    listed: A.map(lateChecks, (row) => row.check),
    partitions: A.map(partitions, (partition) => partition.name)
  })

  /** Refused edits of one hook version, each read 900 ms after its write. */
  const refusedEdits = (input: { readonly count: number; readonly law: string }): ReadonlyArray<EditRecord> =>
    A.map(A.range(1, input.count), (second) => {
      const written = DateTime.addDuration(at("2026-12-10T12:00:00.000Z"), Duration.seconds(second))
      return EditRecord.make({
        v: 1,
        at: written,
        hook: "edit",
        ending: O.some("ts"),
        outcome: "Refused",
        fixEnd: "Settled",
        passes: 1,
        deferred: 0,
        failed: [],
        laws: [LawCount.make({ law: input.law, fixed: 0, refusedLines: 1 })],
        ms: EditTimes.make({ fix: 40, total: 900 }),
        harness: O.some("claude-code"),
        hookDigest: O.some(Str.repeat(64)("a")),
        diagnostic: O.some({
          written,
          delivered: DateTime.addDuration(written, Duration.millis(900)),
          first: O.some(input.law)
        }),
        peak: O.none()
      })
    })

  const lateReport = (input: { readonly records: ReadonlyArray<EditRecord>; readonly jobs: ReadonlyArray<string> }) =>
    reportOf({
      records: input.records,
      jobs: A.map(input.jobs, failedJob),
      told: [],
      late: holdsAnyOf(lateNames),
      answerable: holdsAnyOf(answerableNamesOf(partitions)),
      ...named
    })

  it("keeps counting a law that moved to the edit as late, and leaves out one that was never late", () => {
    const moved = lateReport({ records: refusedEdits({ count: 2, law: "tags" }), jobs: [] })
    expect([moved.lateComplete, moved.lateUseful.samples]).toEqual([2, 2])
    const early = lateReport({ records: refusedEdits({ count: 2, law: "shapes" }), jobs: [] })
    expect([early.lateComplete, early.lateUseful.samples]).toEqual([0, 0])
  })

  it("counts a type error refused at the edit as late", () => {
    const report = lateReport({ records: refusedEdits({ count: 1, law: "types" }), jobs: [] })
    expect(report.lateComplete).toBe(1)
    expect(report.answerable).toMatchObject({ beforePush: 1, onlyCi: 0 })
  })

  it("counts a job that joins several checks as one late refusal when any of them is late", () => {
    const joined = "The root laws, the ledgers + The root laws, the code"
    const report = lateReport({
      records: [],
      jobs: [joined, `Fleet / Unlisted job + The model's proofs`, "Unlisted job + Another"]
    })
    expect(A.map(report.shares, (share) => share.check)).toHaveLength(2)
    expect(report.every).toMatchObject({ beforePush: 0, onlyCi: 2 })
    expect(report.answerable).toMatchObject({ beforePush: 0, onlyCi: 1 })
  })

  it("prints no 90th percentile inside three minutes when half the late refusals came only from CI", () => {
    const report = lateReport({
      records: refusedEdits({ count: 20, law: "readonly" }),
      jobs: A.map(A.range(1, 20), () => "The root laws, the code")
    })
    const half = LateReading.make({
      beforePush: 20,
      onlyCi: 20,
      timed: 20,
      p90Rank: 36,
      median: known(900),
      p90: over(Duration.minutes(3))
    })
    expect(report.every).toEqual(half)
    expect(report.answerable).toEqual(half)
    const lines = pressureLines(pressureTakeOf({ ...week, report }))
    expect(lines).toContain("every late check: caught before a push 20 of 40 (50.0%)  seen only in CI 20 of 40 (50.0%)")
    const ofOneCheck = (line: string) =>
      Str.includes("  claude-code  useful ")(line) || Str.includes("  ci  useful ")(line)
    const totals = A.filter(lines, (line) => Str.includes("p90")(line) && !ofOneCheck(line))
    expect(totals).toHaveLength(2)
    expect(A.every(totals, Str.includes("p90 over 3m,"))).toBe(true)
  })

  it("leaves checks that only CI can answer out of the second reading and keeps them in the first", () => {
    const report = lateReport({
      records: refusedEdits({ count: 18, law: "readonly" }),
      jobs: [
        "The root laws, the three longest",
        "The model's proofs",
        "Fallow audit",
        "The app's slow tests, the first set"
      ]
    })
    expect(report.every).toMatchObject({ beforePush: 18, onlyCi: 4, p90: over(Duration.minutes(3)) })
    expect(report.answerable).toMatchObject({ beforePush: 18, onlyCi: 1, p90: known(900) })
  })

  it("reads a window of any length once one hook version has 20 calls and 20 late refusals are timed", () => {
    const sample = (records: ReadonlyArray<EditRecord>) =>
      pressureTakeOf({
        ...week,
        span: CensusSpan.make({ since: at("2026-12-10T00:00:00Z"), until: at("2026-12-11T00:00:00Z") }),
        report: lateReport({ records, jobs: [] })
      }).sample
    const enough = refusedEdits({ count: 20, law: "readonly" })
    const fewer = refusedEdits({ count: 19, law: "readonly" })
    const early = refusedEdits({ count: 1, law: "defaults" })
    const unversioned = A.map(early, (record) => EditRecord.make(Struct.assign(record, { hookDigest: O.none() })))
    expect(sample(enough)).toBe("Measured")
    expect(sample(fewer)).toBe("TooFewCalls")
    expect(sample([...fewer, ...unversioned])).toBe("TooFewCalls")
    expect(sample([...fewer, ...early])).toBe("TooFewTimedLate")
  })

  it("counts failures under both former root law names as late even without a write time", () => {
    const late = lateNamesOf({
      workflow,
      listed: A.map(lateChecks, (row) => row.check),
      partitions: A.map(partitions, (partition) => partition.name)
    })
    const ledgers = "The root laws, the three longest"
    const scratch = "The root laws, the scratchpad's tests"
    const report = reportOf({
      records: [],
      jobs: [failedJob(ledgers), failedJob(`Fleet / ${scratch}`), failedJob("Unlisted job")],
      told: [],
      late: holdsAnyOf(late),
      answerable: () => false,
      ...named
    })
    expect(report.lateIncomplete).toBe(2)
    expect(report.every).toMatchObject({ median: over(Duration.seconds(40)), p90: over(Duration.minutes(3)) })
    expect(report.shares).toHaveLength(2)
    for (const check of [ledgers, scratch]) {
      expect(report.shares).toContainEqual(expect.objectContaining({ check, count: 1, of: 2 }))
    }
  })

  it("groups Fleet and earlier refusals by check but keeps each job's first delivery and unknown write", () => {
    const told = (input: { readonly job: string; readonly toldAt: string; readonly outcome: "Sent" | "Unreachable" }) =>
      ToldEntry.make({
        jobId: 1,
        pull: 1,
        job: input.job,
        endedAt: ended,
        toldAt: at(input.toldAt),
        outcome: input.outcome
      })
    const report = reportOf({
      records: [],
      jobs: [
        failedJob("The root laws"),
        failedJob("Fleet / The root laws"),
        failedJob("Fallow audit"),
        failedJob("Check, test and build")
      ],
      told: [
        told({ job: "The root laws", toldAt: "2026-12-10T12:15:00.000Z", outcome: "Sent" }),
        told({ job: "The root laws", toldAt: "2026-12-10T12:14:40.000Z", outcome: "Sent" }),
        told({ job: "Fleet / The root laws", toldAt: "2026-12-10T12:14:50.000Z", outcome: "Sent" }),
        told({ job: "Fallow audit", toldAt: "2026-12-10T12:14:30.000Z", outcome: "Unreachable" })
      ],
      late: () => true,
      answerable: () => true,
      ...named
    })
    const reads = A.map(report.refusals, (one) => [one.check, O.map(one.read, DateTime.formatIso), one.written])
    expect(reads).toEqual([
      ["The root laws", O.some("2026-12-10T12:14:40.000Z"), O.none()],
      ["The root laws", O.some("2026-12-10T12:14:50.000Z"), O.none()],
      ["Fallow audit", O.none(), O.none()],
      ["Check, test and build", O.none(), O.none()]
    ])
    expect(report.lateComplete).toBe(0)
    expect(report.lateIncomplete).toBe(4)
    expect(report.shares).toHaveLength(3)
    expect(report.shares).toContainEqual(expect.objectContaining({ check: "The root laws", count: 2, of: 4 }))
    expect(report.byCheck).toContainEqual(
      expect.objectContaining({ check: "The root laws", timing: expect.objectContaining({ unknown: 2, samples: 0 }) })
    )
    const lines = pressureLines(pressureTakeOf({ ...week, report }))
    expect(A.some(lines, (line) => line === "The root laws  ci  ci  write unknown")).toBe(true)
    expect(A.some(lines, (line) => line === "Fallow audit  ci  ci  write or read unknown")).toBe(true)
    expect(A.some(lines, (line) => line === "late with an unknown end: 2 (write unknown)")).toBe(true)
  })

  const sourceOf = (laws: ReadonlyArray<string>) =>
    A.join(
      A.map(laws, (law) => `law: "${law}"`),
      "\n"
    )

  it("refuses a compared law missing from both the hook and the edit list and prints the entry", () => {
    const editStage = A.filter(ByFileLaw.literals, (law) => law !== "readonly")
    const findings = lateCheckFindings({
      jobs: [],
      workflow,
      listed: ["The one check"],
      editStage,
      hookSource: sourceOf(editStage)
    })
    expect(findings).toEqual([
      LateChecksFinding.cases.Fail.make({}),
      LateChecksFinding.cases.MissingByFile.make({ law: "readonly" })
    ])
    expect(A.map(findings, LateChecksFinding.lateChecksSentence)).toContainEqual(
      expect.objectContaining({ text: expect.stringContaining('Add "readonly",') })
    )
  })

  it("keeps the before week at job granularity and refuses new jobs and steps independently", () => {
    expect(lateChecks).toHaveLength(48)
    expect(A.reduce(lateChecks, 0, (sum, row) => sum + O.getOrElse(row.share, () => -1))).toBeCloseTo(1)
    const editStage = ByFileLaw.literals
    const findings = lateCheckFindings({
      workflow,
      listed: [],
      jobs: ["The root laws", "Unlisted job"],
      editStage,
      hookSource: sourceOf(editStage)
    })
    expect(findings).toEqual([
      LateChecksFinding.cases.Fail.make({}),
      LateChecksFinding.cases.Unlisted.make({ check: "Unlisted job" }),
      LateChecksFinding.cases.Unlisted.make({ check: "The one check" })
    ])
  })

  it("adds the step shares and the remainder up to every late refusal, job by job", () => {
    const counted = A.map([...lateSteps, lateRemainder], (row) => row.share * lateRefusals)
    expect(Num.sumAll(counted)).toBeCloseTo(2324)
    const byJob = A.map(lateChecks, (row) => ({
      job: row.check,
      count: A.reduce(firstFailedSteps, 0, (sum, [job, , , count]) => (job === row.check ? sum + count : sum))
    }))
    expect(byJob).toEqual(
      A.map(lateChecks, (row) => ({
        job: row.check,
        count: Math.round(O.getOrElse(row.share, () => -1) * lateRefusals)
      }))
    )
  })

  it("refuses a step row without a stage or without a share", () => {
    const read = S.decodeUnknownOption(LateStep)
    assertSome(
      read({ check: "The one check", stage: "ci", share: 0 }),
      LateStep.make({ check: "The one check", stage: "ci", share: 0 })
    )
    assertNone(read({ check: "The one check", share: 0 }))
    assertNone(read({ check: "The one check", stage: "ci" }))
  })

  it("refuses a workflow step that is on neither the committed step list nor the edit stage", () => {
    const step = (name: string) => `      - name: ${name}\n        run: bun run beep check packages`
    const committed = A.map(lateSteps, (row) => row.check)
    const editStage = ByFileLaw.literals
    const judged = (names: ReadonlyArray<string>) =>
      lateCheckFindings({
        jobs: [],
        workflow: A.join(["jobs:", "  parts:", "    steps:", ...A.map(names, step)], "\n"),
        listed: committed,
        editStage,
        hookSource: sourceOf(editStage)
      })
    expect(A.map(judged(committed), LateChecksFinding.guards.Held)).toEqual([true])
    expect(judged([...committed, "A new check"])).toEqual([
      LateChecksFinding.cases.Fail.make({}),
      LateChecksFinding.cases.Unlisted.make({ check: "A new check" })
    ])
  })

  it("refuses an unlisted job even when its only step repeats an existing check", () => {
    const shared = `jobs:
  root:
    name: The root laws
    steps:
      - name: The root laws
        run: bun run beep check laws --shard root
  extra:
    name: Unlisted job
    steps:
      - name: The root laws
        run: bun run beep check laws --shard root
`
    const editStage = ByFileLaw.literals
    expect(refusingChecks(shared)).toEqual([{ check: "The root laws", job: "The root laws" }])
    const jobs = staticLateJobs(shared)
    expect(jobs).toEqual(["The root laws", "Unlisted job"])
    expect(
      lateCheckFindings({
        workflow: shared,
        jobs,
        listed: ["The root laws"],
        editStage,
        hookSource: sourceOf(editStage)
      })
    ).toEqual([LateChecksFinding.cases.Fail.make({}), LateChecksFinding.cases.Unlisted.make({ check: "Unlisted job" })])
  })

  it("holds a workflow whose refusing step is the late list and whose edit stage is the hook", () => {
    const editStage = ["defaults", ...ByFileLaw.literals]
    const hookSource = sourceOf(editStage)
    const held = lateCheckFindings({
      jobs: [],
      workflow,
      listed: ["The one check"],
      editStage,
      hookSource
    })
    expect(A.map(held, LateChecksFinding.guards.Held)).toEqual([true])
    const missing = lateCheckFindings({
      jobs: [],
      workflow,
      listed: ["The one check", "Not a step"],
      editStage,
      hookSource
    })
    expect(A.map(missing, LateChecksFinding.guards.Fail)).toEqual([true, false])
    expect(A.map(missing, LateChecksFinding.guards.Unknown)).toEqual([false, true])
    const withSetup = A.join(
      [
        "jobs:",
        "  parts:",
        "    steps:",
        "      - name: Install Chromium for browser steps",
        "        if: ${{ contains(matrix.partitions, 'two-reviewers') }}",
        "        uses: ./.github/actions/setup-fleet-tools",
        "      - name: Whether the change reaches the app",
        "        run: bun run --silent beep check profile slow HEAD^1",
        "      - name: The one check",
        "        run: bun run beep check packages"
      ],
      "\n"
    )
    expect(
      A.map(
        lateCheckFindings({
          jobs: [],
          workflow: withSetup,
          listed: ["The one check"],
          editStage,
          hookSource
        }),
        LateChecksFinding.guards.Held
      )
    ).toEqual([true])
  })
})
