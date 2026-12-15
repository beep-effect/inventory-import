/**
 * A refusal's report: an old edit line still decodes, nearest rank matches the baseline's "27th of 30", and a window
 * of fixture lines and jobs keeps a CI refusal out of the median.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { PressureTake } from "../src/commands/Check/Pressure.schema.ts"
import { nearestRank, pressureLines, reportOf } from "../src/commands/Check/Pressure.task.ts"
import { WorkflowJob } from "../src/commands/Ci/Census.schema.ts"
import { EditRecord, EditTimes, LawCount } from "../src/commands/Hook/EditOnce.schema.ts"
import { LateChecksFinding, lateCheckFindings } from "../src/commands/Laws/LateChecks.check.ts"
import { ToldEntry } from "../src/commands/Orchestrator/Tell.schema.ts"

const at = DateTime.makeUnsafe

const oldLine =
  '{"v":1,"at":"2026-12-05T10:00:00.000Z","hook":"edit","outcome":"Passed","fixEnd":"NotRun","passes":0,"deferred":0,"failed":[],"laws":[],"ms":{"fix":0,"total":10}}'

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
      expect(line.harness).toEqual(O.none())
      expect(line.peak).toEqual(O.none())
      expect(line.ms.total).toBe(10)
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
      late: (check) => HashSet.has(late, check)
    })
    expect(A.map(report.refusals, (one) => one.check)).toEqual(["shapes", "Fallow audit"])
    expect(report.lateComplete).toBe(1)
    expect(report.lateIncomplete).toBe(1)
    expect(O.map(report.lateMedian, Duration.toMillis)).toEqual(O.some(900))
    expect(O.map(report.lateP90, Duration.toMillis)).toEqual(O.some(900))
    expect(O.map(A.head(report.refusals), (one) => one.read)).toEqual(
      began.pipe(DateTime.addDuration(Duration.millis(900)), O.some, O.some)
    )
    expect(A.map(report.shares, (share) => [share.check, share.count, share.of])).toEqual([
      ["Fallow audit", 1, 2],
      ["shapes", 1, 2]
    ])
    const lines = pressureLines(PressureTake.make({ report, complete: true, note: O.none() }))
    expect(A.some(lines, (line) => line === "shapes  edit  claude-code  900ms")).toBe(true)
    expect(A.some(lines, (line) => line === "Fallow audit  ci  ci  write or read unknown")).toBe(true)
    expect(A.some(lines, (line) => line === "late median: 900ms")).toBe(true)
  })

  it("reads a CI refusal when the tell first sent it, and leaves its write unknown", () => {
    const ended = at("2026-12-10T12:14:00.000Z")
    const job = (name: string) =>
      WorkflowJob.make({
        name,
        conclusion: O.some("failure"),
        created_at: at("2026-12-10T12:10:00.000Z"),
        started_at: O.some(at("2026-12-10T12:12:00.000Z")),
        completed_at: O.some(ended)
      })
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
      jobs: [job("The root laws"), job("Fallow audit"), job("Check, test and build")],
      told: [
        told({ job: "The root laws", toldAt: "2026-12-10T12:15:00.000Z", outcome: "Sent" }),
        told({ job: "The root laws", toldAt: "2026-12-10T12:14:40.000Z", outcome: "Sent" }),
        told({ job: "Fallow audit", toldAt: "2026-12-10T12:14:30.000Z", outcome: "Unreachable" })
      ],
      late: () => true
    })
    const reads = A.map(report.refusals, (one) => [one.check, O.map(one.read, DateTime.formatIso), one.written])
    expect(reads).toEqual([
      ["The root laws", O.some("2026-12-10T12:14:40.000Z"), O.none()],
      ["Fallow audit", O.none(), O.none()],
      ["Check, test and build", O.none(), O.none()]
    ])
    expect(report.lateComplete).toBe(0)
    expect(report.lateIncomplete).toBe(3)
    const lines = pressureLines(PressureTake.make({ report, complete: true, note: O.none() }))
    expect(A.some(lines, (line) => line === "The root laws  ci  ci  write unknown")).toBe(true)
    expect(A.some(lines, (line) => line === "Fallow audit  ci  ci  write or read unknown")).toBe(true)
    expect(A.some(lines, (line) => line === "late with an unknown end: 1 (write unknown)")).toBe(true)
  })

  it("holds a workflow whose refusing step is the late list and whose edit stage is the hook", () => {
    const held = lateCheckFindings({
      workflow,
      listed: ["The one check"],
      editStage: ["defaults"],
      hookSource: 'law: "defaults"'
    })
    expect(A.map(held, LateChecksFinding.guards.Held)).toEqual([true])
    const missing = lateCheckFindings({
      workflow,
      listed: ["The one check", "Not a step"],
      editStage: ["defaults"],
      hookSource: 'law: "defaults"'
    })
    expect(A.map(missing, LateChecksFinding.guards.Fail)).toEqual([true, false])
    expect(A.map(missing, LateChecksFinding.guards.Unknown)).toEqual([false, true])
  })
})
