/**
 * The merge gate's schemas generate only valid values (SF-7), and its answer holds for any pull request and any
 * `main`: it merges only when nothing of `main` is red but what the pull request mends, every job of the pull
 * request's run passed, and that run tested the `main` there is now; it never merges past a red job of its own run.
 * Where `main` has a merge queue, the queue takes the place of the check here and nothing else changes.
 *
 * @packageDocumentation
 */

import { expect, prop } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { mergeVerdict } from "../src/commands/Pr/PrMerge.rules.ts"
import {
  CiJob,
  MainLanding,
  MainRun,
  MergeInput,
  MergeSubmission,
  MergeTarget,
  MergeVerdict,
  PrRun,
  QueueStanding,
  RecheckOutcome
} from "../src/commands/Pr/PrMerge.schema.ts"

const generates = (named: { readonly name: string; readonly schema: S.Constraint }) =>
  prop(`${named.name} generates only valid values`, [Arbitrary.schema(named.schema)], ([value]) => {
    expect(S.is(named.schema)(value)).toBe(true)
  })

generates({ name: "CiJob", schema: CiJob })
generates({ name: "PrRun", schema: PrRun })
generates({ name: "MainRun", schema: MainRun })
generates({ name: "MergeTarget", schema: MergeTarget })
generates({ name: "MergeInput", schema: MergeInput })
generates({ name: "MergeVerdict", schema: MergeVerdict })
generates({ name: "RecheckOutcome", schema: RecheckOutcome })
generates({ name: "MainLanding", schema: MainLanding })
generates({ name: "MergeSubmission", schema: MergeSubmission })
generates({ name: "QueueStanding", schema: QueueStanding })

const redOf = (jobs: ReadonlyArray<CiJob>) => A.filter(jobs, (job) => job.state === "Red")

prop(
  "the gate merges only on a main it may land on, a run all passed, and that run on the main there is now",
  [Arbitrary.schema(MergeInput)],
  ([input]) => {
    const verdict = mergeVerdict(input)
    if (!MergeVerdict.guards.Merge(verdict)) return
    const mainRed = MainRun.match(input.main, { None: () => [], Found: (main) => redOf(main.jobs) })
    expect(A.isReadonlyArrayEmpty(mainRed) || A.some(mainRed, (job) => A.contains(input.mends, job.name))).toBe(true)
    expect(PrRun.guards.Found(input.run)).toBe(true)
    if (!PrRun.guards.Found(input.run)) return
    expect(A.isReadonlyArrayNonEmpty(input.run.jobs)).toBe(true)
    expect(A.every(input.run.jobs, (job) => job.state === "Passed")).toBe(true)
    expect(O.contains(input.run.testedMain, input.mainNow)).toBe(true)
  }
)

prop(
  "a red nightly run of everything is main red: no merge and no queue past it unless the pull request mends a red job",
  [Arbitrary.schema(MergeInput)],
  ([input]) => {
    const verdict = mergeVerdict(input)
    if (!MergeVerdict.guards.Merge(verdict) && !MergeVerdict.guards.Queue(verdict)) return
    const nightRed = MainRun.match(input.night, { None: () => [], Found: (night) => redOf(night.jobs) })
    expect(A.isReadonlyArrayEmpty(nightRed) || A.some(nightRed, (job) => A.contains(input.mends, job.name))).toBe(true)
  }
)

prop(
  "a red job of the pull request's own run is never merged past, nor checked again here",
  [Arbitrary.schema(MergeInput)],
  ([input]) => {
    if (!PrRun.guards.Found(input.run) || A.isReadonlyArrayEmpty(redOf(input.run.jobs))) return
    expect(MergeVerdict.guards.Refuse(mergeVerdict(input))).toBe(true)
  }
)

prop(
  "a check here is always of the head merged with the main there is now, counted from the main the run named",
  [Arbitrary.schema(MergeInput)],
  ([input]) => {
    const verdict = mergeVerdict(input)
    if (!MergeVerdict.guards.Recheck(verdict)) return
    expect(verdict.to).toBe(input.mainNow)
    expect(PrRun.guards.Found(input.run)).toBe(true)
    if (PrRun.guards.Found(input.run)) expect(verdict.from).toEqual(input.run.testedMain)
  }
)

prop(
  "a check here only where main takes merges directly, and the merge queue only where main has one",
  [Arbitrary.schema(MergeInput)],
  ([input]) => {
    const verdict = mergeVerdict(input)
    if (MergeVerdict.guards.Recheck(verdict)) expect(MainLanding.is.Direct(input.landing)).toBe(true)
    if (MergeVerdict.guards.Queue(verdict)) expect(MainLanding.is.Queue(input.landing)).toBe(true)
  }
)

prop(
  "the queue takes a pull request only on a main it may land on, a run all passed, and that run on an older main or none named",
  [Arbitrary.schema(MergeInput)],
  ([input]) => {
    const verdict = mergeVerdict(input)
    if (!MergeVerdict.guards.Queue(verdict)) return
    const mainRed = MainRun.match(input.main, { None: () => [], Found: (main) => redOf(main.jobs) })
    expect(A.isReadonlyArrayEmpty(mainRed) || A.some(mainRed, (job) => A.contains(input.mends, job.name))).toBe(true)
    expect(PrRun.guards.Found(input.run)).toBe(true)
    if (!PrRun.guards.Found(input.run)) return
    expect(A.isReadonlyArrayNonEmpty(input.run.jobs)).toBe(true)
    expect(A.every(input.run.jobs, (job) => job.state === "Passed")).toBe(true)
    expect(O.contains(input.run.testedMain, input.mainNow)).toBe(false)
    expect(verdict.to).toBe(input.mainNow)
    expect(verdict.from).toEqual(input.run.testedMain)
  }
)

prop(
  "a merge queue changes only the check here into the queue's: every other answer is the same either way",
  [Arbitrary.schema(MergeInput)],
  ([input]) => {
    const queued = mergeVerdict(MergeInput.make(Struct.assign(input, { landing: "Queue" } as const)))
    const direct = mergeVerdict(MergeInput.make(Struct.assign(input, { landing: "Direct" } as const)))
    expect(MergeVerdict.guards.Queue(queued)).toBe(MergeVerdict.guards.Recheck(direct))
    if (MergeVerdict.guards.Queue(queued) && MergeVerdict.guards.Recheck(direct)) {
      expect([queued.from, queued.to]).toEqual([direct.from, direct.to])
      return
    }
    expect(queued).toEqual(direct)
  }
)
