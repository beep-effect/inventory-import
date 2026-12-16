/**
 * The schemas of the check records, of the process table and of the baseline generate only valid values (schema-first
 * SF-7). A line's durations are milliseconds on the wire, so a duration finer than a millisecond is not kept: the
 * codec is lossy there on purpose, and `CheckRecord.test.ts` decodes and encodes lines by case instead of a round trip.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { BaselineCase } from "../src/commands/Check/CheckBaseline.schema.ts"
import {
  CheckRecordLine,
  CoveredPaths,
  CpuUsage,
  HistoryFilter,
  HistoryRun,
  HostLoad,
  HostSpan,
  LawShard,
  MemoryUsage,
  MeterReading,
  ProgramPeak,
  PushCheckout,
  PushVia,
  RecordId,
  RecordWidth,
  RecordingProcess,
  RunKind,
  RunLabel,
  RunOutcome,
  RunStart,
  RunSubject,
  TurboCounts,
  TurboNote,
  TurboRunCounts
} from "../src/commands/Check/CheckRecord.schema.ts"
import { RootRun } from "../src/commands/Check/CheckTier.schema.ts"
import { HostSample, ProcMemory, ProcStat } from "../src/commands/Check/ProcessTable.schema.ts"

describe("the check records' schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(RecordId).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunLabel).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LawShard).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PushVia).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PushCheckout).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunKind).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RootRun).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunSubject).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RecordWidth).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TurboCounts).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TurboRunCounts).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TurboNote).arbitrary().verifyGeneration()
    new TestSchema.Asserts(HostLoad).arbitrary().verifyGeneration()
    new TestSchema.Asserts(HostSpan).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ProgramPeak).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CpuUsage).arbitrary().verifyGeneration()
    new TestSchema.Asserts(MemoryUsage).arbitrary().verifyGeneration()
    new TestSchema.Asserts(MeterReading).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunOutcome).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CoveredPaths).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CheckRecordLine).arbitrary().verifyGeneration()
    new TestSchema.Asserts(HistoryRun).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RecordingProcess).arbitrary().verifyGeneration()
    new TestSchema.Asserts(HistoryFilter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunStart).arbitrary().verifyGeneration()
    new TestSchema.Asserts(BaselineCase).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ProcStat).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ProcMemory).arbitrary().verifyGeneration()
    new TestSchema.Asserts(HostSample).arbitrary().verifyGeneration()
  })
})
