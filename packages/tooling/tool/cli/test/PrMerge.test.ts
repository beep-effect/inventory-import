/**
 * The merge gate, told as the merges of step 2's table: it merges at once when the pull request's run tested the
 * `main` there is now, waits for a run only when asked, refuses on a red `main` unless the pull request mends it,
 * checks the head merged with a `main` that moved (#451 and #452, which met on one line), and checks again when
 * `main` moves under it. GitHub and the workstation are stand-ins, so nothing is merged.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"

import { MergeCheck } from "../src/commands/Pr/MergeCheck.service.ts"
import { MergeGitHub } from "../src/commands/Pr/MergeGitHub.service.ts"
import { TESTED_MAIN_STEP, jobStateOf, mendsOf, testedMainOf } from "../src/commands/Pr/PrMerge.rules.ts"
import { CiJob, MainRun, MergeTarget, PrRun, RecheckOutcome } from "../src/commands/Pr/PrMerge.schema.ts"
import { mergeThroughGate } from "../src/commands/Pr/PrMerge.task.ts"

const sha = (letter: string) => Str.repeat(40)(letter)
const MAIN_A = sha("a")
const MAIN_B = sha("b")
const MAIN_C = sha("c")
const HEAD = sha("d")
const MERGE_COMMIT = sha("e")

const passing = (name: string) => CiJob.make({ name, state: "Passed" })
const red = (name: string) => CiJob.make({ name, state: "Red" })
const running = (name: string) => CiJob.make({ name, state: "Running" })
const required = [passing("Check, test and build"), passing("Proofs and search of the model")]

const target = (body = "") =>
  MergeTarget.make({ number: 452, head: HEAD, body, open: true, draft: false, base: "main" })
const passedOn = (main: string) => PrRun.cases.Found.make({ runId: 2, jobs: required, testedMain: O.some(main) })
const greenMain = MainRun.cases.Found.make({ runId: 1, head: MAIN_A, jobs: required })

/** A scripted GitHub and workstation: each list is answered in order, its last answer repeated. */
interface World {
  readonly target: MergeTarget
  readonly mains: ReadonlyArray<string>
  readonly mainRun: MainRun
  readonly runs: ReadonlyArray<PrRun>
  readonly recheck: RecheckOutcome
  readonly mergeCommit?: O.Option<string>
}

const passed = RecheckOutcome.cases.Passed.make({})

/** What the gate did in a world: what it answered or refused, and what it merged, checked and waited for. */
interface Seen {
  readonly accepted: boolean
  readonly said: string
  readonly merges: ReadonlyArray<string>
  readonly rechecks: ReadonlyArray<string>
  readonly watches: number
}

const gate = Effect.fn("gate")(function* (run: {
  readonly world: World
  readonly wait: boolean
  readonly head: O.Option<string>
}): Effect.fn.Return<Seen> {
  const { world, wait } = run
  const mains = yield* Ref.make(0)
  const runs = yield* Ref.make(0)
  const merged = yield* Ref.make(A.empty<string>())
  const checked = yield* Ref.make(A.empty<string>())
  const watched = yield* Ref.make(0)
  const nth = <T>(answers: { readonly list: ReadonlyArray<T>; readonly counter: Ref.Ref<number> }) =>
    Ref.getAndUpdate(answers.counter, (n) => n + 1).pipe(
      Effect.map((n) => O.getOrThrow(O.orElse(A.get(answers.list, n), () => A.last(answers.list))))
    )
  const answer = yield* mergeThroughGate({ number: world.target.number, wait, head: run.head }).pipe(
    Effect.map((said) => ({ accepted: true, said })),
    Effect.catchTag("RepoError", (error) => Effect.succeed({ accepted: false, said: error.message })),
    Effect.provideService(
      MergeGitHub,
      MergeGitHub.of({
        target: Effect.fn("target")(() => Effect.succeed(world.target)),
        prRun: Effect.fn("prRun")(() => nth({ list: world.runs, counter: runs })),
        mainRun: Effect.succeed(world.mainRun),
        watch: Effect.fn("watch")(() => Ref.update(watched, (n) => n + 1)),
        merge: Effect.fn("merge")(({ number, head }) =>
          Ref.update(merged, A.append(`#${number} at ${head}`)).pipe(
            Effect.as(O.getOrElse(O.fromUndefinedOr(world.mergeCommit), () => O.some(MERGE_COMMIT)))
          )
        )
      })
    ),
    Effect.provideService(
      MergeCheck,
      MergeCheck.of({
        mainNow: nth({ list: world.mains, counter: mains }),
        recheck: Effect.fn("recheck")(({ from, to }) =>
          Ref.update(checked, A.append(`${O.getOrElse(from, () => "none")} to ${to}`)).pipe(Effect.as(world.recheck))
        )
      })
    )
  )
  return {
    ...answer,
    merges: yield* Ref.get(merged),
    rechecks: yield* Ref.get(checked),
    watches: yield* Ref.get(watched)
  }
})

describe("the merge gate", () => {
  it.effect(
    "merges at once, with no check here, when the run tested the main there is now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed
        },
        wait: false,
        head: O.none()
      })
      expect(seen.accepted).toBe(true)
      expect(seen.merges).toEqual([`#452 at ${HEAD}`])
      expect(seen.rechecks).toEqual([])
      expect(seen.said).toBe("pr merge: #452 merged at eeeeeeee.")
    })
  )

  it.effect(
    "reports an open pull request after GitHub accepts its merge request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          mergeCommit: O.none()
        },
        wait: false,
        head: O.none()
      })
      expect(seen.merges).toEqual([`#452 at ${HEAD}`])
      expect(seen.accepted).toBe(true)
      expect(seen.said).toBe(
        "pr merge: Submitted #452 at head dddddddd. GitHub still shows it open. Check the merge queue for the result."
      )
    })
  )

  it.effect(
    "#451 and #452: main moved since #452's run, the check here goes red, and nothing is merged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // #452's run started before #451 merged, so it tested main without #451. Both added `byName` to one
      // GroupDecided.Event.make; merged, the catalog's type check stops on TS1117, an affected task here.
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_B],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: RecheckOutcome.cases.Red.make({ code: 1 })
        },
        wait: false,
        head: O.none()
      })
      expect(seen.accepted).toBe(false)
      expect(seen.rechecks).toEqual([`${MAIN_A} to ${MAIN_B}`])
      expect(seen.merges).toEqual([])
      expect(seen.said).toContain("fails the check here")
    })
  )

  it.effect(
    "merges after the check here passes, when main has not moved since",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_B],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed
        },
        wait: false,
        head: O.none()
      })
      expect(seen.merges).toEqual([`#452 at ${HEAD}`])
      expect(seen.rechecks).toEqual([`${MAIN_A} to ${MAIN_B}`])
    })
  )

  it.effect(
    "checks again when main moves during the check, from the main the run tested to the new one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_B, MAIN_C, MAIN_C],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed
        },
        wait: false,
        head: O.none()
      })
      expect(seen.rechecks).toEqual([`${MAIN_A} to ${MAIN_B}`, `${MAIN_A} to ${MAIN_C}`])
      expect(seen.merges).toEqual([`#452 at ${HEAD}`])
    })
  )

  it.effect(
    "checks here a run that names no main, counted from where the head and main meet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [PrRun.cases.Found.make({ runId: 2, jobs: required, testedMain: O.none() })],
          recheck: passed
        },
        wait: false,
        head: O.none()
      })
      expect(seen.rechecks).toEqual([`none to ${MAIN_A}`])
      expect(seen.accepted).toBe(true)
    })
  )

  it.effect(
    "refuses on a conflict with main, naming the files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_B],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: RecheckOutcome.cases.Conflict.make({ files: ["bun.lock"] })
        },
        wait: false,
        head: O.none()
      })
      expect(seen.accepted).toBe(false)
      expect(seen.said).toContain("bun.lock")
    })
  )

  it.effect(
    "refuses a run red on any job, the ones the rule on main does not require too (rows 18 and 24)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [
            PrRun.cases.Found.make({
              runId: 2,
              jobs: [...required, red("Two reviewers on one draft")],
              testedMain: O.some(MAIN_A)
            })
          ],
          recheck: passed
        },
        wait: false,
        head: O.none()
      })
      expect(seen.accepted).toBe(false)
      expect(seen.said).toContain('"Two reviewers on one draft"')
      expect(seen.rechecks).toEqual([])
    })
  )

  it.effect(
    "stops on a run still running, and with --wait waits for it, then merges",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const stillRunning = PrRun.cases.Found.make({
        runId: 2,
        jobs: [running("Check, test and build")],
        testedMain: O.some(MAIN_A)
      })
      const world = {
        target: target(),
        mains: [MAIN_A],
        mainRun: greenMain,
        runs: [stillRunning, passedOn(MAIN_A)],
        recheck: passed
      }
      const stopped = yield* gate({ world, wait: false, head: O.none() })
      expect(stopped.accepted).toBe(false)
      expect(stopped.said).toContain("--wait")
      const waited = yield* gate({ world, wait: true, head: O.none() })
      expect(waited.watches).toBe(1)
      expect(waited.merges).toEqual([`#452 at ${HEAD}`])
    })
  )

  it.effect(
    "refuses on a red main (row 24, #443), unless the pull request says it mends that job",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const fold = "The model against the review region, and a sample of its mutants"
      const redMain = MainRun.cases.Found.make({ runId: 1, head: MAIN_A, jobs: [...required, red(fold)] })
      const world = { target: target(), mains: [MAIN_A], mainRun: redMain, runs: [passedOn(MAIN_A)], recheck: passed }
      const refused = yield* gate({ world, wait: false, head: O.none() })
      expect(refused.accepted).toBe(false)
      expect(refused.said).toContain("main is red")
      const mends = yield* gate({
        world: { ...world, target: target(`Fixes the fold.\nMends main: ${fold}\n`) },
        wait: false,
        head: O.none()
      })
      expect(mends.merges).toEqual([`#452 at ${HEAD}`])
    })
  )

  it.effect(
    "refuses when the pull request was pushed since the head that was checked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const world = { target: target(), mains: [MAIN_A], mainRun: greenMain, runs: [passedOn(MAIN_A)], recheck: passed }
      const moved = yield* gate({ world, wait: false, head: O.some(MAIN_C) })
      expect(moved.merges).toEqual([])
      expect(moved.said).toContain("it was pushed since")
      const same = yield* gate({ world, wait: false, head: O.some(HEAD) })
      expect(same.merges).toEqual([`#452 at ${HEAD}`])
    })
  )

  it.effect(
    "refuses a draft, a closed pull request and one into another branch before reading any run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const world = { mains: [MAIN_A], mainRun: greenMain, runs: [passedOn(MAIN_A)], recheck: passed }
      const draft = yield* gate({
        world: { ...world, target: MergeTarget.make({ ...target(), draft: true }) },
        wait: false,
        head: O.none()
      })
      const closed = yield* gate({
        world: { ...world, target: MergeTarget.make({ ...target(), open: false }) },
        wait: false,
        head: O.none()
      })
      const release = yield* gate({
        world: { ...world, target: MergeTarget.make({ ...target(), base: "release/0.7" }) },
        wait: false,
        head: O.none()
      })
      expect([draft.said, closed.said, release.said]).toEqual([
        "#452 is a draft: mark it ready for review first (gh pr ready 452).",
        "#452 is not open.",
        "#452 merges into release/0.7; the gate merges only into main."
      ])
    })
  )
})

describe("what the gate reads", () => {
  it("counts a success, a skip and a neutral end as passed, any other end as red, and the rest as running", () => {
    expect(
      A.map(
        [
          { status: "completed", conclusion: "success" },
          { status: "completed", conclusion: "skipped" },
          { status: "completed", conclusion: "neutral" },
          { status: "completed", conclusion: "failure" },
          { status: "completed", conclusion: "cancelled" },
          { status: "in_progress", conclusion: "" },
          { status: "queued", conclusion: "" }
        ],
        jobStateOf
      )
    ).toEqual(["Passed", "Passed", "Passed", "Red", "Red", "Running", "Running"])
  })

  it("reads the main a run tested from its step's name, and only a full commit", () => {
    expect(testedMainOf(["Run actions/checkout@v4", `${TESTED_MAIN_STEP}${MAIN_A}`])).toEqual(O.some(MAIN_A))
    expect(testedMainOf([`${TESTED_MAIN_STEP}`])).toEqual(O.none())
    expect(testedMainOf(["Which main this run tested"])).toEqual(O.none())
  })

  it("reads each line Mends main: <job> of a body", () => {
    expect(
      mendsOf("Fixes it.\r\nMends main: The root laws\n  Mends main:  The model's proofs  \nmends main: no")
    ).toEqual(["The root laws", "The model's proofs"])
  })
})
