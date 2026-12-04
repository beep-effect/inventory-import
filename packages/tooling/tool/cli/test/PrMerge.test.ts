/**
 * The merge gate, told as the merges of step 2's table: it merges at once when the pull request's run tested the
 * `main` there is now, waits for a run only when asked, refuses on a red `main` unless the pull request mends it,
 * checks the head merged with a `main` that moved (#451 and #452, which met on one line), and checks again when
 * `main` moves under it. Where `main` has a merge queue, a `main` that moved is the queue's to check, not the
 * workstation's; and a merge request GitHub turns down only because a check has not reported is asked again with
 * `--wait`. GitHub and the workstation are stand-ins, so nothing is merged.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import { MergeCheck } from "../src/commands/Pr/MergeCheck.service.ts"
import { MergeGitHub } from "../src/commands/Pr/MergeGitHub.service.ts"
import {
  TESTED_MAIN_STEP,
  checksNotReported,
  jobStateOf,
  mendsOf,
  mergeVerdict,
  testedMainOf
} from "../src/commands/Pr/PrMerge.rules.ts"
import type { MainLanding } from "../src/commands/Pr/PrMerge.schema.ts"
import {
  CiJob,
  MainRun,
  MergeInput,
  MergeSubmission,
  MergeTarget,
  MergeVerdict,
  PrRun,
  RecheckOutcome
} from "../src/commands/Pr/PrMerge.schema.ts"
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

/**
 * A scripted GitHub and workstation: each list is answered in order, its last answer repeated. `main` takes merges
 * directly unless `landing` says it has a merge queue, and GitHub merges at `MERGE_COMMIT` unless `submissions` says
 * otherwise.
 */
interface World {
  readonly target: MergeTarget
  readonly mains: ReadonlyArray<string>
  readonly mainRun: MainRun
  readonly runs: ReadonlyArray<PrRun>
  readonly recheck: RecheckOutcome
  readonly landing?: MainLanding
  readonly submissions?: ReadonlyArray<MergeSubmission>
}

const merged = MergeSubmission.cases.Merged.make({ commit: MERGE_COMMIT })
const queued = MergeSubmission.cases.Queued.make({})
const notReported = MergeSubmission.cases.ChecksPending.make({
  said: "GraphQL: Auto merge is not allowed for this repository (enablePullRequestAutoMerge)"
})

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
  const submitted = yield* Ref.make(0)
  const merges = yield* Ref.make(A.empty<string>())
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
        landing: Effect.fn("landing")(() =>
          Effect.succeed(O.getOrElse(O.fromUndefinedOr(world.landing), (): MainLanding => "Direct"))
        ),
        watch: Effect.fn("watch")(() => Ref.update(watched, (n) => n + 1)),
        merge: Effect.fn("merge")(({ number, head }) =>
          Ref.update(merges, A.append(`#${number} at ${head}`)).pipe(
            Effect.andThen(
              nth({
                list: O.getOrElse(O.fromUndefinedOr(world.submissions), (): ReadonlyArray<MergeSubmission> => [merged]),
                counter: submitted
              })
            )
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
    merges: yield* Ref.get(merges),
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
          submissions: [queued]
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

describe("the merge gate, where main has a merge queue", () => {
  it.effect(
    "submits to the queue at once, with no check here, when main moved since the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_B],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: RecheckOutcome.cases.Red.make({ code: 1 }),
          landing: "Queue",
          submissions: [queued]
        },
        wait: false,
        head: O.some(HEAD)
      })
      expect(seen.accepted).toBe(true)
      expect(seen.rechecks).toEqual([])
      expect(seen.merges).toEqual([`#452 at ${HEAD}`])
      expect(seen.said).toBe(
        "pr merge: Submitted #452 at head dddddddd. GitHub still shows it open. Check the merge queue for the result."
      )
    })
  )

  it.effect(
    "submits to the queue, with no check here, a run that names no main",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [PrRun.cases.Found.make({ runId: 2, jobs: required, testedMain: O.none() })],
          recheck: passed,
          landing: "Queue",
          submissions: [queued]
        },
        wait: false,
        head: O.none()
      })
      expect(seen.rechecks).toEqual([])
      expect(seen.merges).toEqual([`#452 at ${HEAD}`])
    })
  )

  it.effect(
    "says a merge GitHub landed directly, not through the queue, was not checked against the current main",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_B],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue",
          submissions: [merged]
        },
        wait: false,
        head: O.none()
      })
      expect(seen.accepted).toBe(true)
      expect(seen.rechecks).toEqual([])
      expect(seen.said).toBe(
        "pr merge: #452 merged at eeeeeeee, but directly, not through the merge queue: nothing checked dddddddd merged with main (bbbbbbbb) before it landed. Watch main's next run."
      )
    })
  )

  it.effect(
    "still refuses a red main, a red run, a run still running and a head other than the one named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const world = {
        target: target(),
        mains: [MAIN_B],
        mainRun: greenMain,
        runs: [passedOn(MAIN_A)],
        recheck: passed,
        landing: "Queue" as const
      }
      const redMain = yield* gate({
        world: {
          ...world,
          mainRun: MainRun.cases.Found.make({ runId: 1, head: MAIN_A, jobs: [red("Check, test and build")] })
        },
        wait: false,
        head: O.none()
      })
      const redRun = yield* gate({
        world: {
          ...world,
          runs: [PrRun.cases.Found.make({ runId: 2, jobs: [...required, red("Docs")], testedMain: O.some(MAIN_A) })]
        },
        wait: false,
        head: O.none()
      })
      const stillRunning = yield* gate({
        world: {
          ...world,
          runs: [PrRun.cases.Found.make({ runId: 2, jobs: [running("Docs")], testedMain: O.some(MAIN_A) })]
        },
        wait: false,
        head: O.none()
      })
      const noRun = yield* gate({ world: { ...world, runs: [PrRun.cases.None.make({})] }, wait: false, head: O.none() })
      const otherHead = yield* gate({ world, wait: false, head: O.some(MAIN_C) })
      expect(A.map([redMain, redRun, stillRunning, noRun, otherHead], (seen) => seen.accepted)).toEqual([
        false,
        false,
        false,
        false,
        false
      ])
      expect(A.flatMap([redMain, redRun, stillRunning, noRun, otherHead], (seen) => seen.merges)).toEqual([])
      expect(redMain.said).toContain("main is red")
      expect(redRun.said).toContain('is red on "Docs"')
      expect(stillRunning.said).toContain("still running")
      expect(noRun.said).toContain("has no CI run on its head")
      expect(otherHead.said).toContain("it was pushed since")
    })
  )
})

describe("the merge gate, when a check of the pull request has not reported", () => {
  it.effect(
    "without --wait, says so plainly and stops after one request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue",
          submissions: [notReported, queued]
        },
        wait: false,
        head: O.none()
      })
      expect(seen.accepted).toBe(false)
      expect(seen.merges).toEqual([`#452 at ${HEAD}`])
      expect(seen.said).toContain("it is not ready for the merge queue")
      expect(seen.said).toContain("pass --wait")
    })
  )

  it.effect(
    "with --wait, asks again a minute later and reports the submission",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const fiber = yield* Effect.forkChild(
        gate({
          world: {
            target: target(),
            mains: [MAIN_A],
            mainRun: greenMain,
            runs: [passedOn(MAIN_A)],
            recheck: passed,
            landing: "Queue",
            submissions: [notReported, queued]
          },
          wait: true,
          head: O.none()
        })
      )
      yield* TestClock.adjust("1 minute")
      const seen = yield* Fiber.join(fiber)
      expect(seen.accepted).toBe(true)
      expect(seen.merges).toEqual([`#452 at ${HEAD}`, `#452 at ${HEAD}`])
      expect(seen.said).toBe(
        "pr merge: Submitted #452 at head dddddddd. GitHub still shows it open. Check the merge queue for the result."
      )
    })
  )

  it.effect(
    "with --wait, stops after five requests and says how many it made",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const fiber = yield* Effect.forkChild(
        gate({
          world: {
            target: target(),
            mains: [MAIN_A],
            mainRun: greenMain,
            runs: [passedOn(MAIN_A)],
            recheck: passed,
            landing: "Queue",
            submissions: [notReported]
          },
          wait: true,
          head: O.none()
        })
      )
      yield* TestClock.adjust("10 minutes")
      const seen = yield* Fiber.join(fiber)
      expect(seen.accepted).toBe(false)
      expect(seen.merges).toHaveLength(5)
      expect(seen.said).toContain("It asked 5 times, a minute apart")
    })
  )

  // gh merges directly where the base has no queue and never falls back to auto-merge there, so this guards a path
  // GitHub is not known to take: if it ever does, the check here is not run twice on the same main.
  it.effect(
    "where main has no queue, does not check here again when it asks again on the same main",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const fiber = yield* Effect.forkChild(
        gate({
          world: {
            target: target(),
            mains: [MAIN_B],
            mainRun: greenMain,
            runs: [passedOn(MAIN_A)],
            recheck: passed,
            submissions: [notReported, merged]
          },
          wait: true,
          head: O.none()
        })
      )
      yield* TestClock.adjust("1 minute")
      const seen = yield* Fiber.join(fiber)
      expect(seen.rechecks).toEqual([`${MAIN_A} to ${MAIN_B}`])
      expect(seen.merges).toEqual([`#452 at ${HEAD}`, `#452 at ${HEAD}`])
      expect(seen.said).toBe("pr merge: #452 merged at eeeeeeee.")
    })
  )
})

describe("the gate's sentence when main moved since the run", () => {
  const input = (given: { readonly landing: MainLanding; readonly run: PrRun }) =>
    MergeInput.make({
      number: 452,
      head: HEAD,
      run: given.run,
      main: greenMain,
      mainNow: MAIN_B,
      landing: given.landing
    })

  it("with a merge queue: the run passed on main as it was, main is at X now, and the queue checks the merge", () => {
    const verdict = mergeVerdict(input({ landing: "Queue", run: passedOn(MAIN_A) }))
    expect(MergeVerdict.guards.Queue(verdict)).toBe(true)
    expect(verdict.sentence).toBe(
      "#452's run 2 passed on main as it was (aaaaaaaa); main is at bbbbbbbb now, and the merge queue checks dddddddd merged with it before it lands."
    )
    const unnamed = mergeVerdict(
      input({ landing: "Queue", run: PrRun.cases.Found.make({ runId: 2, jobs: required, testedMain: O.none() }) })
    )
    expect(unnamed.sentence).toBe(
      "#452's run 2 passed, but it does not name the main it tested: the merge queue checks dddddddd merged with main (bbbbbbbb) before it lands."
    )
  })

  it("with no merge queue: the check here, as before", () => {
    const verdict = mergeVerdict(input({ landing: "Direct", run: passedOn(MAIN_A) }))
    expect(MergeVerdict.guards.Recheck(verdict)).toBe(true)
    expect(verdict.sentence).toBe(
      "#452's run 2 passed on main as it was (aaaaaaaa); main is at bbbbbbbb now: checking dddddddd merged with it here first."
    )
  })

  it("on the main there is now, merges whichever way main takes a merge", () => {
    expect(MergeVerdict.guards.Merge(mergeVerdict(input({ landing: "Queue", run: passedOn(MAIN_B) })))).toBe(true)
    expect(MergeVerdict.guards.Merge(mergeVerdict(input({ landing: "Direct", run: passedOn(MAIN_B) })))).toBe(true)
  })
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

  it("tells a merge request turned down only because a check has not reported from any other refusal", () => {
    expect(
      checksNotReported("GraphQL: Auto merge is not allowed for this repository (enablePullRequestAutoMerge)")
    ).toBe(true)
    expect(checksNotReported("Pull request is not mergeable: the merge commit cannot be cleanly created.")).toBe(false)
    expect(checksNotReported("Head branch was modified. Review and try the merge again.")).toBe(false)
    expect(checksNotReported("GraphQL: Head sha didn't match expected head sha (enablePullRequestAutoMerge)")).toBe(
      false
    )
    expect(
      checksNotReported("GraphQL: Pull request Pull request is in dirty status (enablePullRequestAutoMerge)")
    ).toBe(false)
  })

  it("reads each line Mends main: <job> of a body", () => {
    expect(
      mendsOf("Fixes it.\r\nMends main: The root laws\n  Mends main:  The model's proofs  \nmends main: no")
    ).toEqual(["The root laws", "The model's proofs"])
  })
})
