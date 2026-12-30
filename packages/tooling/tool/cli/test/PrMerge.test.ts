/**
 * The merge gate, told as the merges that once turned `main` red: it merges at once when the pull request's run tested the
 * `main` there is now, waits for a run only when asked, refuses on a red `main` unless the pull request mends it,
 * checks the head merged with a `main` that moved (two pull requests that met on one line), and checks again when
 * `main` moves under it. Where `main` has a merge queue, the gate adds the head to it with GitHub's enqueue and never
 * merges it itself, a `main` that moved is the queue's to check, not the workstation's, a pull request already in the
 * queue is left there, and one pushed since is refused naming both heads. The gate submits nothing while a check the
 * base requires is running or red, and an enqueue that does not end in the queue (refused, or interrupted) takes back
 * GitHub's auto-merge request and the queue entry. GitHub and the workstation are stand-ins, so nothing is merged.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { RepoError } from "../src/Cli.errors.ts"
import { toolAnswer } from "../src/Repo.service.ts"
import { TurboRun } from "../src/commands/Check/CheckSummary.schema.ts"
import { NO_RECORD_ENDING } from "../src/commands/Check/CheckSummary.task.ts"
import { MergeCheck } from "../src/commands/Pr/MergeCheck.service.ts"
import { MergeGitHub, MergeGitHubLive } from "../src/commands/Pr/MergeGitHub.service.ts"
import {
  TESTED_MAIN_STEP,
  WORK_STEP,
  earlierAttempts,
  jobKey,
  jobStateOf,
  keptTasksOf,
  mainRedFor,
  mainRunOf,
  mendsOf,
  mergeVerdict,
  readingsWanted,
  requiredHold,
  requiredStateOf,
  runsToRead,
  settledByStanding,
  sinceNight,
  speakingAttempt,
  stoppedAtWork,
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
  QueueStanding,
  RecheckOutcome,
  RequiredHold,
  RunAttempt
} from "../src/commands/Pr/PrMerge.schema.ts"
import { mergeThroughGate } from "../src/commands/Pr/PrMerge.task.ts"
import { inTree, json, repoRunLayer } from "./support/tree.ts"

const sha = (letter: string) => Str.repeat(40)(letter)
const MAIN_A = sha("a")
const MAIN_B = sha("b")
const MAIN_C = sha("c")
const HEAD = sha("d")
const MERGE_COMMIT = sha("e")
const NODE_ID = "PR_node_of_452"

const passing = (name: string) => CiJob.make({ name, state: "Passed" })
const red = (name: string) => CiJob.make({ name, state: "Red" })
const running = (name: string) => CiJob.make({ name, state: "Running" })
const required = [passing("Check, test and build"), passing("Proofs and search of the model")]

const target = (body = "") =>
  MergeTarget.make({ number: 452, id: NODE_ID, head: HEAD, body, open: true, draft: false, base: "main" })
const passedOn = (main: string) => PrRun.cases.Found.make({ runId: 2, jobs: required, testedMain: O.some(main) })
const greenMain = MainRun.cases.Found.make({ runId: 1, head: MAIN_A, jobs: required })

/**
 * A scripted GitHub and workstation: each list is answered in order, its last answer repeated. `main` takes merges
 * directly unless `landing` says it has a merge queue, and GitHub merges at `MERGE_COMMIT` unless `submissions` says
 * otherwise. Where it has a queue, the pull request stands at its head out of the queue unless `standings` says
 * otherwise, and GitHub enqueues it at place 2 unless `enqueueRefusal` gives the words it refuses with. Reading where
 * it stands fails from the read `standingFailsFrom` names (0 being the first) on, when it names one. The checks the
 * base requires are answered from `required` in order (none reported unless it says), and the enqueue is interrupted
 * after GitHub took it when `enqueueInterrupts` says so.
 */
interface World {
  readonly target: MergeTarget
  readonly mains: ReadonlyArray<string>
  readonly mainRun: MainRun
  readonly nightRun?: MainRun
  readonly nights?: ReadonlyArray<MainRun>
  readonly runs: ReadonlyArray<PrRun>
  readonly recheck: RecheckOutcome
  readonly landing?: MainLanding
  readonly submissions?: ReadonlyArray<MergeSubmission>
  readonly standings?: ReadonlyArray<QueueStanding>
  readonly enqueueRefusal?: string
  readonly standingFailsFrom?: number
  readonly required?: ReadonlyArray<ReadonlyArray<CiJob>>
  readonly enqueueInterrupts?: boolean
}

const merged = MergeSubmission.cases.Merged.make({ commit: MERGE_COMMIT })
const queued = MergeSubmission.cases.Queued.make({})

const outOfQueue = (head: string) => QueueStanding.make({ head, position: O.none() })
const inQueueAt = (position: number) => QueueStanding.make({ head: HEAD, position: O.some(position) })
/** Out of the queue, with the auto-merge request GitHub makes of an enqueue while a required check has not passed. */
const autoMerged = QueueStanding.make({ head: HEAD, position: O.none(), autoMerge: true })

const SIMILAR_CODE = "Fallow similar code review"
const INTERRUPTED = "interrupted"

const ENQUEUE_REFUSAL = "Adding #452 to the merge queue at dddddddd failed (gh exited 1): the merge queue is paused"
const STANDING_FAILURE = "Reading where #452 stands failed (gh exited 1): the connection was reset"
const IN_QUEUE_AT_TWO =
  "pr merge: #452 is in the merge queue at place 2, at head dddddddd: the queue checks it merged with main before it lands. Check the merge queue for the result."

const passed = RecheckOutcome.cases.Passed.make({})

/**
 * What the gate did in a world: what it answered or refused (`INTERRUPTED` when it was interrupted), what it merged
 * directly, what it asked the merge queue to take, what it took back after, and what it checked and waited for.
 */
interface Seen {
  readonly accepted: boolean
  readonly said: string
  readonly merges: ReadonlyArray<string>
  readonly enqueues: ReadonlyArray<string>
  readonly rechecks: ReadonlyArray<string>
  readonly watches: number
  readonly takenBack: ReadonlyArray<string>
  readonly requiredWatches: number
  readonly reads: ReadonlyArray<string>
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
  const stood = yield* Ref.make(0)
  const merges = yield* Ref.make(A.empty<string>())
  const enqueues = yield* Ref.make(A.empty<string>())
  const checked = yield* Ref.make(A.empty<string>())
  const watched = yield* Ref.make(0)
  const requiredReads = yield* Ref.make(0)
  const requiredWatched = yield* Ref.make(0)
  const tookBack = yield* Ref.make(A.empty<string>())
  const nights = yield* Ref.make(0)
  const reads = yield* Ref.make(A.empty<string>())
  const read = (what: string) => Ref.update(reads, A.append(what))
  const nth = <T>(answers: { readonly list: ReadonlyArray<T>; readonly counter: Ref.Ref<number> }) =>
    Ref.getAndUpdate(answers.counter, Num.increment).pipe(
      Effect.map((n) =>
        A.get(answers.list, n).pipe(
          O.orElse(() => A.last(answers.list)),
          O.getOrThrow
        )
      )
    )
  const answer = yield* mergeThroughGate({ number: world.target.number, wait, head: run.head }).pipe(
    Effect.map((said) => ({ accepted: true, said })),
    Effect.catchTag("RepoError", (error) => Effect.succeed({ accepted: false, said: error.message })),
    Effect.catchCause((cause) =>
      Effect.succeed({ accepted: false, said: Cause.hasInterrupts(cause) ? INTERRUPTED : Cause.pretty(cause) })
    ),
    Effect.provideService(
      MergeGitHub,
      MergeGitHub.of({
        target: Effect.fn("target")(() => Effect.succeed(world.target)),
        prRun: Effect.fn("prRun")(() => nth({ list: world.runs, counter: runs })),
        mainRun: read("main's push run").pipe(Effect.as(world.mainRun)),
        nightRun: Effect.andThen(
          read("main's night"),
          nth({
            list: O.fromUndefinedOr(world.nights).pipe(
              O.getOrElse((): ReadonlyArray<MainRun> => [
                O.fromUndefinedOr(world.nightRun).pipe(O.getOrElse((): MainRun => MainRun.cases.None.make({})))
              ])
            ),
            counter: nights
          })
        ),
        landing: Effect.fn("landing")(() =>
          O.fromUndefinedOr(world.landing).pipe(
            O.getOrElse((): MainLanding => "Direct"),
            Effect.succeed
          )
        ),
        watch: Effect.fn("watch")(() => Ref.update(watched, Num.increment)),
        standing: Effect.fn("standing")(() =>
          Ref.get(stood).pipe(
            Effect.flatMap((n): Effect.Effect<QueueStanding, RepoError> =>
              O.exists(O.fromUndefinedOr(world.standingFailsFrom), (from) => n >= from)
                ? Effect.fail(RepoError.make({ path: "gh", message: STANDING_FAILURE }))
                : nth({
                    list: O.getOrElse(O.fromUndefinedOr(world.standings), (): ReadonlyArray<QueueStanding> => [
                      outOfQueue(world.target.head)
                    ]),
                    counter: stood
                  })
            )
          )
        ),
        required: Effect.fn("required")(() =>
          nth({
            list: O.getOrElse(O.fromUndefinedOr(world.required), (): ReadonlyArray<ReadonlyArray<CiJob>> => [[]]),
            counter: requiredReads
          })
        ),
        watchRequired: Effect.fn("watchRequired")(() => Ref.update(requiredWatched, Num.increment)),
        disableAutoMerge: Effect.fn("disableAutoMerge")((id: string) =>
          Ref.update(tookBack, A.append(`the auto-merge request of ${id}`))
        ),
        dequeue: Effect.fn("dequeue")((id: string) => Ref.update(tookBack, A.append(`the queue entry of ${id}`))),
        enqueue: Effect.fn("enqueue")(({ number, id, head }) =>
          Ref.update(enqueues, A.append(`#${number} at ${head} as ${id}`)).pipe(
            Effect.andThen(
              O.contains(O.fromUndefinedOr(world.enqueueInterrupts), true)
                ? Effect.interrupt
                : O.match(O.fromUndefinedOr(world.enqueueRefusal), {
                    onNone: (): Effect.Effect<number, RepoError> => Effect.succeed(2),
                    onSome: (message): Effect.Effect<number, RepoError> =>
                      Effect.fail(RepoError.make({ path: "gh", message }))
                  })
            )
          )
        ),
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
        mainNow: Effect.andThen(read("main"), nth({ list: world.mains, counter: mains })),
        recheck: Effect.fn("recheck")(({ from, to }) =>
          Ref.update(checked, A.append(`${O.getOrElse(from, () => "none")} to ${to}`)).pipe(Effect.as(world.recheck))
        )
      })
    )
  )
  return {
    ...answer,
    merges: yield* Ref.get(merges),
    enqueues: yield* Ref.get(enqueues),
    rechecks: yield* Ref.get(checked),
    watches: yield* Ref.get(watched),
    takenBack: yield* Ref.get(tookBack),
    requiredWatches: yield* Ref.get(requiredWatched),
    reads: yield* Ref.get(reads)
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
      expect(seen.enqueues).toEqual([])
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
      // The second's run started before the first merged, so it tested main without it. Both added `byName` to one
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
    "after the check here, reads main's push run and its night again before main itself, then merges",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: { target: target(), mains: [MAIN_B], mainRun: greenMain, runs: [passedOn(MAIN_A)], recheck: passed },
        wait: false,
        head: O.none()
      })
      expect(seen.merges).toEqual([`#452 at ${HEAD}`])
      expect(A.takeRight(seen.reads, 3)).toEqual(["main's push run", "main's night", "main"])
    })
  )

  it.effect(
    "refuses after the check here passes when main's night went red during it, and merges nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const redNight = MainRun.cases.Found.make({ runId: 3, head: MAIN_B, jobs: [...required, red("The root laws")] })
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_B],
          mainRun: greenMain,
          nights: [greenMain, redNight],
          runs: [passedOn(MAIN_A)],
          recheck: passed
        },
        wait: false,
        head: O.none()
      })
      expect(seen.rechecks).toEqual([`${MAIN_A} to ${MAIN_B}`])
      expect(seen.accepted).toBe(false)
      expect(seen.said).toContain("main's nightly run of everything is red")
      expect(seen.merges).toEqual([])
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
      const fleetMain = MainRun.cases.Found.make({
        runId: 2,
        head: MAIN_A,
        jobs: [...required, red("Fleet / The root laws")]
      })
      const fleetWorld = {
        target: target(),
        mains: [MAIN_A],
        mainRun: fleetMain,
        runs: [passedOn(MAIN_A)],
        recheck: passed
      }
      const mendsBare = yield* gate({
        world: { ...fleetWorld, target: target("Fixes the laws.\nMends main: The root laws\n") },
        wait: false,
        head: O.none()
      })
      expect(mendsBare.merges).toEqual([`#452 at ${HEAD}`])
      const mendsPrefixed = yield* gate({
        world: { ...fleetWorld, target: target("Fixes the laws.\nMends main: Fleet / The root laws\n") },
        wait: false,
        head: O.none()
      })
      expect(mendsPrefixed.merges).toEqual([`#452 at ${HEAD}`])
    })
  )

  it.effect(
    "refuses on a red night (a red nightly run of everything is main red), unless the pull request mends that job",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const laws = "The root laws"
      const redNight = MainRun.cases.Found.make({ runId: 3, head: MAIN_A, jobs: [...required, red(laws)] })
      const world = {
        target: target(),
        mains: [MAIN_A],
        mainRun: greenMain,
        nightRun: redNight,
        runs: [passedOn(MAIN_A)],
        recheck: passed
      }
      const refused = yield* gate({ world, wait: false, head: O.none() })
      expect(refused.accepted).toBe(false)
      expect(refused.said).toContain("main's nightly run of everything is red")
      expect(refused.merges).toEqual([])
      const mends = yield* gate({
        world: { ...world, target: target(`Fixes the laws.\nMends main: ${laws}\n`) },
        wait: false,
        head: O.none()
      })
      expect(mends.merges).toEqual([`#452 at ${HEAD}`])
      const green = yield* gate({ world: { ...world, nightRun: greenMain }, wait: false, head: O.none() })
      expect(green.merges).toEqual([`#452 at ${HEAD}`])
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
        world: { ...world, target: MergeTarget.make(Struct.assign(target(), { draft: true })) },
        wait: false,
        head: O.none()
      })
      const closed = yield* gate({
        world: { ...world, target: MergeTarget.make(Struct.assign(target(), { open: false })) },
        wait: false,
        head: O.none()
      })
      const release = yield* gate({
        world: { ...world, target: MergeTarget.make(Struct.assign(target(), { base: "release/0.7" })) },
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
    "adds the head to the queue at once, with no check here, when main moved since the run, and never merges it itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_B],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: RecheckOutcome.cases.Red.make({ code: 1 }),
          landing: "Queue"
        },
        wait: false,
        head: O.some(HEAD)
      })
      expect(seen.accepted).toBe(true)
      expect(seen.rechecks).toEqual([])
      expect(seen.merges).toEqual([])
      expect(seen.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
      expect(seen.said).toBe(IN_QUEUE_AT_TWO)
      expect(seen.takenBack).toEqual([])
    })
  )

  it.effect(
    "adds the head to the queue, not a direct merge, when the run tested the main there is now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue"
        },
        wait: false,
        head: O.none()
      })
      expect(seen.accepted).toBe(true)
      expect(seen.merges).toEqual([])
      expect(seen.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
      expect(seen.said).toBe(IN_QUEUE_AT_TWO)
    })
  )

  it.effect(
    "adds to the queue, with no check here, a run that names no main",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [PrRun.cases.Found.make({ runId: 2, jobs: required, testedMain: O.none() })],
          recheck: passed,
          landing: "Queue"
        },
        wait: false,
        head: O.none()
      })
      expect(seen.rechecks).toEqual([])
      expect(seen.merges).toEqual([])
      expect(seen.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
    })
  )

  it.effect(
    "leaves a pull request already in the queue where it is, says its place, and asks nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue",
          standings: [inQueueAt(1)]
        },
        wait: false,
        head: O.some(HEAD)
      })
      expect(seen.accepted).toBe(true)
      expect(seen.enqueues).toEqual([])
      expect(seen.merges).toEqual([])
      expect(seen.said).toBe(
        "pr merge: #452 is in the merge queue at place 1, at head dddddddd: the queue checks it merged with main before it lands. Check the merge queue for the result."
      )
    })
  )

  it.effect(
    "says the queue's place when GitHub refuses the enqueue because the pull request was queued meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue",
          standings: [outOfQueue(HEAD), inQueueAt(3)],
          enqueueRefusal: ENQUEUE_REFUSAL
        },
        wait: false,
        head: O.none()
      })
      expect(seen.accepted).toBe(true)
      expect(seen.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
      expect(seen.said).toContain("in the merge queue at place 3")
    })
  )

  it.effect(
    "refuses, naming both heads, a pull request pushed since, before asking and when GitHub refuses the head",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const world = {
        target: target(),
        mains: [MAIN_A],
        mainRun: greenMain,
        runs: [passedOn(MAIN_A)],
        recheck: passed,
        landing: "Queue" as const
      }
      const before = yield* gate({ world: { ...world, standings: [outOfQueue(MAIN_C)] }, wait: false, head: O.none() })
      const refusedHead = yield* gate({
        world: { ...world, standings: [outOfQueue(HEAD), outOfQueue(MAIN_C)], enqueueRefusal: ENQUEUE_REFUSAL },
        wait: false,
        head: O.some(HEAD)
      })
      const pushed =
        "#452's head is cccccccc, not dddddddd: it was pushed since. Read it again, then run this with its new head."
      expect([before.accepted, refusedHead.accepted]).toEqual([false, false])
      expect([before.said, refusedHead.said]).toEqual([pushed, pushed])
      expect(before.enqueues).toEqual([])
      expect(refusedHead.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
      expect([...before.merges, ...refusedHead.merges]).toEqual([])
    })
  )

  it.effect(
    "refuses with GitHub's words any other refusal of the enqueue",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue",
          enqueueRefusal: ENQUEUE_REFUSAL
        },
        wait: true,
        head: O.none()
      })
      expect(seen.accepted).toBe(false)
      expect(seen.said).toBe(ENQUEUE_REFUSAL)
      expect(seen.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
      expect(seen.merges).toEqual([])
    })
  )

  it.effect(
    "says GitHub's words for a refused enqueue when reading where the pull request stands then fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue",
          enqueueRefusal: ENQUEUE_REFUSAL,
          standingFailsFrom: 1
        },
        wait: false,
        head: O.none()
      })
      expect(seen.accepted).toBe(false)
      expect(seen.said).toBe(ENQUEUE_REFUSAL)
      expect(seen.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
      expect(seen.merges).toEqual([])
    })
  )

  it.effect(
    "takes back the auto-merge request GitHub made of a refused enqueue, and says GitHub's words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue",
          standings: [outOfQueue(HEAD), autoMerged],
          enqueueRefusal: ENQUEUE_REFUSAL
        },
        wait: true,
        head: O.some(HEAD)
      })
      expect(seen.accepted).toBe(false)
      expect(seen.said).toBe(ENQUEUE_REFUSAL)
      expect(seen.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
      expect(seen.takenBack).toEqual([`the auto-merge request of ${NODE_ID}`])
    })
  )

  it.effect(
    "takes the pull request out of the queue and back its auto-merge request when the gate is interrupted during the enqueue",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue",
          standings: [outOfQueue(HEAD), QueueStanding.make({ head: HEAD, position: O.some(1), autoMerge: true })],
          enqueueInterrupts: true
        },
        wait: true,
        head: O.some(HEAD)
      })
      expect(seen.accepted).toBe(false)
      expect(seen.said).toBe(INTERRUPTED)
      expect(seen.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
      expect(seen.takenBack).toEqual([`the auto-merge request of ${NODE_ID}`, `the queue entry of ${NODE_ID}`])
    })
  )

  it.effect(
    "takes nothing back after a refused enqueue that left nothing, and nothing from a pull request queued before it asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const world = {
        target: target(),
        mains: [MAIN_A],
        mainRun: greenMain,
        runs: [passedOn(MAIN_A)],
        recheck: passed,
        landing: "Queue" as const
      }
      const refusedClean = yield* gate({
        world: { ...world, enqueueRefusal: ENQUEUE_REFUSAL },
        wait: false,
        head: O.none()
      })
      const queuedBefore = yield* gate({ world: { ...world, standings: [inQueueAt(1)] }, wait: false, head: O.none() })
      expect(refusedClean.accepted).toBe(false)
      expect(refusedClean.takenBack).toEqual([])
      expect(queuedBefore.accepted).toBe(true)
      expect(queuedBefore.enqueues).toEqual([])
      expect(queuedBefore.takenBack).toEqual([])
    })
  )

  it.effect(
    "submits nothing while a check the base requires is still running, and with --wait waits for it, then enqueues",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const world = {
        target: target(),
        mains: [MAIN_A],
        mainRun: greenMain,
        runs: [passedOn(MAIN_A)],
        recheck: passed,
        landing: "Queue" as const,
        required: [[running(SIMILAR_CODE)], [passing(SIMILAR_CODE)]]
      }
      const refusedNow = yield* gate({ world, wait: false, head: O.none() })
      const waited = yield* gate({ world, wait: true, head: O.none() })
      expect(refusedNow.accepted).toBe(false)
      expect(refusedNow.said).toContain(`required check "${SIMILAR_CODE}" on dddddddd is still running`)
      expect(refusedNow.enqueues).toEqual([])
      expect(refusedNow.requiredWatches).toBe(0)
      expect(waited.accepted).toBe(true)
      expect(waited.requiredWatches).toBe(1)
      expect(waited.enqueues).toEqual([`#452 at ${HEAD} as ${NODE_ID}`])
      expect(waited.said).toBe(IN_QUEUE_AT_TWO)
    })
  )

  it.effect(
    "refuses, with or without --wait, a check the base requires that is red, and submits nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* gate({
        world: {
          target: target(),
          mains: [MAIN_A],
          mainRun: greenMain,
          runs: [passedOn(MAIN_A)],
          recheck: passed,
          landing: "Queue",
          required: [[passing("Check, test and build"), red(SIMILAR_CODE)]]
        },
        wait: true,
        head: O.none()
      })
      expect(seen.accepted).toBe(false)
      expect(seen.said).toContain(`required check "${SIMILAR_CODE}" on dddddddd is red`)
      expect(seen.enqueues).toEqual([])
      expect(seen.requiredWatches).toBe(0)
      expect(seen.takenBack).toEqual([])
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
      const all = [redMain, redRun, stillRunning, noRun, otherHead]
      expect(A.map(all, (seen) => seen.accepted)).toEqual([false, false, false, false, false])
      expect(A.flatMap(all, (seen) => seen.merges)).toEqual([])
      expect(A.flatMap(all, (seen) => seen.enqueues)).toEqual([])
      expect(redMain.said).toContain("main is red")
      expect(redRun.said).toContain('is red on "Docs"')
      expect(stillRunning.said).toContain("still running")
      expect(noRun.said).toContain("has no CI run on its head")
      expect(otherHead.said).toContain("it was pushed since")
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

  it("reads a required check's bucket: pending is running, a pass or a skip passed, and any other end red", () => {
    expect(A.map(["pending", "pass", "skipping", "fail", "cancel"], requiredStateOf)).toEqual([
      "Running",
      "Passed",
      "Passed",
      "Red",
      "Red"
    ])
  })

  it.effect(
    "holds back on a red required check before a running one, and on nothing once every one has passed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const kindOf = Effect.fnUntraced(function* (
        checks: ReadonlyArray<CiJob>
      ): Effect.fn.Return<O.Option<RequiredHold.Encoded["kind"]>, S.SchemaError> {
        const hold = requiredHold({ number: 452, head: HEAD, checks })
        if (O.isNone(hold)) return O.none()
        const wire: RequiredHold.Encoded = yield* S.encodeEffect(RequiredHold)(hold.value)
        return O.some(wire.kind)
      })
      const redFirst = yield* kindOf([running("Check, test and build"), red(SIMILAR_CODE)])
      const stillRunning = yield* kindOf([passing("Check, test and build"), running(SIMILAR_CODE)])
      const allPassed = yield* kindOf([passing("Check, test and build"), passing(SIMILAR_CODE)])
      const noneReported = yield* kindOf([])
      expect(redFirst).toEqual(O.some("Red"))
      expect(stillRunning).toEqual(O.some("Running"))
      expect(allPassed).toEqual(O.none())
      expect(noneReported).toEqual(O.none())
    })
  )

  it("reads the main a run tested from its step's name, and only a full commit", () => {
    expect(testedMainOf(["Run actions/checkout@v4", `${TESTED_MAIN_STEP}${MAIN_A}`])).toEqual(O.some(MAIN_A))
    expect(testedMainOf([`${TESTED_MAIN_STEP}`])).toEqual(O.none())
    expect(testedMainOf(["Which main this run tested"])).toEqual(O.none())
  })

  it("settles from where the pull request stands: pushed since, in the queue already, or nothing yet", () => {
    expect(settledByStanding({ standing: outOfQueue(MAIN_C), head: HEAD })).toEqual(
      O.some(MergeSubmission.cases.HeadMoved.make({ head: MAIN_C }))
    )
    expect(
      settledByStanding({ standing: QueueStanding.make({ head: MAIN_C, position: O.some(1) }), head: HEAD })
    ).toEqual(O.some(MergeSubmission.cases.HeadMoved.make({ head: MAIN_C })))
    expect(settledByStanding({ standing: inQueueAt(4), head: HEAD })).toEqual(
      O.some(MergeSubmission.cases.Queued.make({ position: O.some(4) }))
    )
    expect(settledByStanding({ standing: outOfQueue(HEAD), head: HEAD })).toEqual(O.none())
  })

  it("reads each line Mends main: <job> of a body", () => {
    expect(
      mendsOf("Fixes it.\r\nMends main: The root laws\n  Mends main:  The model's proofs  \nmends main: no")
    ).toEqual(["The root laws", "The model's proofs"])
  })
})

/** An attempt of a run of `main`: still running, or ended as named, "cutOff" being cancelled with a job at its work. */
const night = (fields: {
  readonly runId: number
  readonly attempt: number
  readonly state: "running" | "success" | "failure" | "cancelled" | "cutOff"
}): RunAttempt =>
  RunAttempt.make({
    runId: fields.runId,
    head: MAIN_A,
    attempt: fields.attempt,
    finished: fields.state !== "running",
    cutOff: fields.state === "cutOff",
    conclusion: fields.state === "running" ? O.none() : O.some(fields.state === "cutOff" ? "cancelled" : fields.state)
  })

/** A job that passed, with no step kept. */
const endedJob = {
  name: "Fleet / The root laws",
  status: "completed",
  conclusion: "success",
  steps: A.empty<{ readonly name: string; readonly conclusion: string }>()
}

describe("how main stands, from its push runs newest first", () => {
  const ended = (name: string) => (conclusion: string) => ({ ...endedJob, name: `Fleet / ${name}`, conclusion })
  const domains = ended("Domain verification")
  const summary = ended("Check, test and build")
  /** The plan job, and how its step that runs the laws of a change of documents alone ended. */
  const plan = (conclusion: string) => (laws: string) => ({
    ...ended("The plan of this run")(conclusion),
    steps: [{ name: "The root laws", conclusion: laws }]
  })
  /** A push of code, whose laws have jobs of their own, and one of documents alone, whose plan job ran them. */
  const code = [plan("success")("skipped"), domains("success"), endedJob]
  const documents = [plan("success")("success"), domains("skipped")]
  const spoken = (runId: number) => (jobs: ReadonlyArray<typeof endedJob>) => ({
    attempt: night({
      runId,
      attempt: 1,
      state: A.some(jobs, (job) => job.conclusion === "failure") ? "failure" : "success"
    }),
    jobs
  })
  /** How main stands when no job's kept times were read. */
  const standing = (runs: Parameters<typeof mainRunOf>[0]["spoken"]) =>
    mainRunOf({ spoken: runs, kept: HashMap.empty() })
  const redOf = (run: MainRun) =>
    MainRun.match(run, {
      None: () => ({ runId: 0, red: A.empty<string>() }),
      Found: (found) => ({
        runId: found.runId,
        red: A.map(
          A.filter(found.jobs, (job) => job.state === "Red"),
          (job) => job.name
        )
      })
    })

  it("keeps a red browser journey in sight behind green pushes of documents alone, as after run 50762889910", () => {
    const journey = ended("Two reviewers on one draft")
    const red = spoken(1)([...code, journey("failure"), summary("failure")])
    const hidden = [spoken(3)(documents), spoken(2)(documents), red]
    expect(redOf(standing(hidden))).toEqual({ runId: 1, red: ["Fleet / Two reviewers on one draft"] })
    // A push of code whose plan leaves the journey out says as little of it, and one that skips it no more.
    expect(redOf(standing([spoken(4)([...code, journey("skipped")]), ...hidden]))).toEqual({
      runId: 1,
      red: ["Fleet / Two reviewers on one draft"]
    })
    // It is cleared where it passes, whichever job the plan packs it into.
    const packed = ended("The CLI's tests + Two reviewers on one draft")("success")
    expect(redOf(standing([spoken(5)(documents), spoken(4)([...code, packed]), ...hidden]))).toEqual({
      runId: 5,
      red: []
    })
  })

  it("keeps a packed job red until each of the checks it held has passed", () => {
    const both = spoken(1)([...code, ended("The model's proofs + A sample")("failure")])
    const first = spoken(2)([...code, ended("The model's proofs")("success")])
    expect(redOf(standing([first, both])).runId).toBe(1)
    expect(redOf(standing([spoken(3)([...code, ended("A sample")("success")]), first, both]))).toEqual({
      runId: 3,
      red: []
    })
  })

  it("keeps a red domain check in sight until the domains pass again", () => {
    const older = spoken(1)([plan("success")("skipped"), domains("failure"), endedJob])
    expect(redOf(standing([spoken(3)(documents), spoken(2)(documents), older]))).toEqual({
      runId: 1,
      red: ["Fleet / Domain verification"]
    })
    expect(redOf(standing([spoken(3)(documents), spoken(2)(code), older]))).toEqual({ runId: 3, red: [] })
  })

  it("names the newest run's own red first, whatever an older one holds", () => {
    const red = spoken(3)([...code, ended("The documentation laws")("failure")])
    expect(redOf(standing([red, spoken(2)([domains("failure")])]))).toEqual({
      runId: 3,
      red: ["Fleet / The documentation laws"]
    })
    expect(redOf(standing([]))).toEqual({ runId: 0, red: [] })
  })

  it("keeps a red plan of code in sight until the domains it never reached pass", () => {
    const unplanned = spoken(1)([plan("failure")("skipped"), domains("skipped"), ended("matrix.name")("skipped")])
    expect(redOf(standing([spoken(2)(documents), unplanned]))).toEqual({
      runId: 1,
      red: ["Fleet / The plan of this run"]
    })
    expect(redOf(standing([spoken(2)(code), unplanned]))).toEqual({ runId: 2, red: [] })
  })

  it("clears a law that failed on documents alone where that law passes again: in a plan job, or in its own", () => {
    const red = spoken(1)([plan("failure")("failure"), domains("skipped"), summary("failure")])
    expect(redOf(standing([red]))).toEqual({
      runId: 1,
      red: ["Fleet / The plan of this run", "Fleet / Check, test and build"]
    })
    expect(redOf(standing([spoken(2)(documents), red]))).toEqual({ runId: 2, red: [] })
    expect(redOf(standing([spoken(2)(code), red]))).toEqual({ runId: 2, red: [] })
    // The laws' own job, red on a push of code, is mended by documents alone too.
    const law = spoken(1)([plan("success")("skipped"), domains("success"), { ...endedJob, conclusion: "failure" }])
    expect(redOf(standing([spoken(2)(documents), law]))).toEqual({ runId: 2, red: [] })
    // The laws of the documentation have a step of their own there, which no plan asks for today. Were they to fail in
    // it, they would wait for that step or for their own job.
    const planned = (conclusion: string) => (documentation: string) => ({
      ...ended("The plan of this run")(conclusion),
      steps: [
        { name: "The root laws", conclusion: "success" },
        { name: "The documentation laws", conclusion: documentation }
      ]
    })
    const prose = spoken(1)([planned("failure")("failure"), domains("skipped")])
    expect(redOf(standing([spoken(2)(documents), prose])).runId).toBe(1)
    expect(redOf(standing([spoken(2)(code), prose])).runId).toBe(1)
    expect(redOf(standing([spoken(2)([planned("success")("success"), domains("skipped")]), prose])).runId).toBe(2)
    expect(redOf(standing([spoken(2)([...code, ended("The documentation laws")("success")]), prose])).runId).toBe(2)
    // One that failed after its laws had passed waits for both.
    const after = spoken(1)([planned("failure")("success"), domains("skipped")])
    expect(redOf(standing([spoken(2)(documents), after])).runId).toBe(1)
    expect(redOf(standing([spoken(2)([planned("success")("success"), domains("skipped")]), after])).runId).toBe(2)
    // A plan that passed without running the laws proves none of them.
    expect(redOf(standing([spoken(2)([plan("success")("skipped"), domains("success")]), law])).runId).toBe(1)
  })

  it("asks an older run nothing by the two names that only add up its jobs", () => {
    expect(redOf(standing([spoken(2)(documents), spoken(1)([...code, summary("failure")])]))).toEqual({
      runId: 2,
      red: []
    })
  })

  it("leaves out the night's jobs that only report", () => {
    const reading = ended("Reading for the weekly CI relevance report, step 2")("cancelled")
    expect(redOf(standing([spoken(1)([...code, reading])]))).toEqual({ runId: 1, red: [] })
  })

  it("asks nothing of a push before a green night, which ran every check since", () => {
    const pushes = A.map([9, 7, 3], (runId) => night({ runId, attempt: 1, state: "failure" }))
    const kept = (...nights: Parameters<typeof sinceNight>[0]["nights"]) =>
      A.map(sinceNight({ attempts: pushes, nights }), (run) => run.runId)
    expect(kept(spoken(5)(code))).toEqual([9, 7])
    // The newest push speaks for itself, and a red night clears nothing.
    expect(kept(spoken(12)(code))).toEqual([9])
    const redNight = [...code, ended("The model's proofs")("failure")]
    expect(kept(spoken(5)(redNight))).toEqual([9, 7, 3])
    expect(kept()).toEqual([9, 7, 3])
    // Nor does it take back what a green one before it cleared.
    expect(kept(spoken(8)(redNight), spoken(5)(code))).toEqual([9, 7])
    // One that failed only where it reports is as good as green, as it is where the gate reads the night itself.
    const report = ended("Fallow similar code, part 4 of 8")("failure")
    expect(kept(spoken(5)([...code, report]))).toEqual([9, 7])
    // One that failed and lists no red job says nothing: GitHub gives such a run when it cannot read the workflow.
    const failed = night({ runId: 5, attempt: 1, state: "failure" })
    expect(kept({ attempt: failed, jobs: [] })).toEqual([9, 7, 3])
    expect(kept({ attempt: failed, jobs: code })).toEqual([9, 7, 3])
    // A cancelled one shows the jobs it never came to as skipped, which says nothing.
    const cut = { attempt: night({ runId: 5, attempt: 1, state: "cancelled" }), jobs: [ended("The laws")("skipped")] }
    expect(kept(cut)).toEqual([9, 7, 3])
  })

  it("is red where the newest run ended red and lists no red job", () => {
    const failed = { attempt: night({ runId: 4, attempt: 1, state: "failure" }), jobs: [] }
    const red = ["the run itself, which lists no red job"]
    expect(redOf(standing([failed]))).toEqual({ runId: 4, red })
    expect(redOf(standing([{ ...failed, jobs: code }]))).toEqual({ runId: 4, red })
    // A later green push says nothing of what it would have checked.
    expect(redOf(standing([spoken(5)(code), failed]))).toEqual({ runId: 4, red })
  })

  it("reads back to the oldest red run, and the newest alone when none is", () => {
    const green = (runId: number) => night({ runId, attempt: 1, state: "success" })
    const red = (runId: number) => night({ runId, attempt: 1, state: "failure" })
    const read = (attempts: ReadonlyArray<ReturnType<typeof night>>) => A.map(runsToRead(attempts), (run) => run.runId)
    expect(read([green(4), green(3), green(2)])).toEqual([4])
    expect(read([green(5), red(4), green(3), night({ runId: 2, attempt: 1, state: "cutOff" }), green(1)])).toEqual([
      5, 4, 3, 2
    ])
    expect(read([])).toEqual([])
  })
})

/** One turbo run's summary, as turbo writes it: each task with its exit code, or with no end when turbo never came to it. */
const turboRun = (tasks: Readonly<Record<string, number | null>>): TurboRun.Encoded => {
  const failed = A.length(A.filter(R.values(tasks), (exitCode) => exitCode !== 0))
  return {
    execution: { exitCode: failed === 0 ? 0 : 1, attempted: R.size(tasks), failed },
    tasks: A.map(R.toEntries(tasks), ([taskId, exitCode]) => ({ taskId, directory: "", execution: { exitCode } }))
  }
}

describe("a red job at its turbo work, and the later green jobs of its checks", () => {
  const DRIVERS = "Check, test and build (drivers but github-actions)"
  const SCREENS = "Check and test the catalog's screens"
  const GRID = "Slow tests (app-map, small packages and the data grid)"
  const TYPING = "Type on the data grid"
  type Steps = ReadonlyArray<{ readonly name: string; readonly conclusion: string }>
  /** A job of `parts`: how its turbo work ended, and the steps beside it. */
  const part = (fields: {
    readonly name: string
    readonly conclusion: string
    readonly work: string
    readonly beside?: Steps
  }) => ({
    name: `Fleet / ${fields.name}`,
    status: "completed",
    conclusion: fields.conclusion,
    steps: [
      { name: "Set up job", conclusion: "success" },
      { name: WORK_STEP, conclusion: fields.work },
      ...O.getOrElse(O.fromUndefinedOr(fields.beside), (): Steps => [])
    ]
  })
  const redAtWork = (name: string) => part({ name, conclusion: "failure", work: "failure" })
  const green = (name: string) => part({ name, conclusion: "success", work: "success" })
  const spoken = (runId: number) => (jobs: ReadonlyArray<typeof endedJob>) => ({
    attempt: night({
      runId,
      attempt: 1,
      state: A.every(jobs, (job) => job.conclusion === "success") ? "success" : "failure"
    }),
    jobs
  })
  type Tasks = { readonly failed?: ReadonlyArray<string>; readonly passed?: ReadonlyArray<string> }
  /** What was read of one job's kept times, or, with no tasks named, that they could not be read. */
  const read = (at: { readonly runId: number; readonly name: string; readonly tasks?: Tasks }) =>
    [
      jobKey({ runId: at.runId, attempt: 1, name: `Fleet / ${at.name}` }),
      O.map(O.fromUndefinedOr(at.tasks), ({ failed = [], passed = [] }) => ({ failed, passed }))
    ] as const
  type Given = {
    readonly spoken: Parameters<typeof mainRunOf>[0]["spoken"]
    readonly kept: ReadonlyArray<ReturnType<typeof read>>
  }
  /** The run that speaks for main, its red jobs, and those that unread times keep red. */
  const stands = (given: Given) =>
    MainRun.match(mainRunOf({ spoken: given.spoken, kept: HashMap.fromIterable(given.kept) }), {
      None: () => ({ runId: 0, red: A.empty<string>(), unread: A.empty<string>() }),
      Found: ({ runId, jobs, unread }) => ({
        runId,
        red: A.map(
          A.filter(jobs, (job) => job.state === "Red"),
          (job) => job.name
        ),
        unread
      })
    })
  const wanted = (given: Given) =>
    A.map(
      readingsWanted({ spoken: given.spoken, kept: HashMap.fromIterable(given.kept) }),
      ({ runId, name }) => `${runId} ${name}`
    )
  const redDrivers = { runId: 1, name: DRIVERS, tasks: { failed: ["@beep/tika#test"], passed: ["@beep/csv#test"] } }
  const mended = (runId: number) => ({ runId, red: [], unread: [] })
  const stillRed = (name: string) => ({ runId: 1, red: [`Fleet / ${name}`], unread: [] })

  it("stay red behind a green one the plan gave another workspace, and clear where the failed task passed", () => {
    const runs = [spoken(2)([green(DRIVERS)]), spoken(1)([redAtWork(DRIVERS)])]
    const elsewhere = read({ runId: 2, name: DRIVERS, tasks: { passed: ["@beep/csv#test"] } })
    expect(stands({ spoken: runs, kept: [read(redDrivers), elsewhere] })).toEqual(stillRed(DRIVERS))
    const there = read({ runId: 2, name: DRIVERS, tasks: { passed: ["@beep/tika#test"] } })
    expect(stands({ spoken: runs, kept: [read(redDrivers), there] })).toEqual(mended(2))
  })

  it("clear once every failed task passed, in as many later jobs as it takes, a red one among them", () => {
    const failed = ["@beep/tika#check", "@beep/tika#test"]
    const kept = [
      read({ runId: 1, name: DRIVERS, tasks: { failed } }),
      read({ runId: 2, name: DRIVERS, tasks: { passed: A.take(failed, 1) } }),
      read({ runId: 3, name: DRIVERS, tasks: { passed: A.drop(failed, 1) } })
    ]
    const older = [spoken(2)([green(DRIVERS)]), spoken(1)([redAtWork(DRIVERS)])]
    expect(stands({ spoken: older, kept })).toEqual(stillRed(DRIVERS))
    expect(stands({ spoken: [spoken(3)([green(DRIVERS)]), ...older], kept })).toEqual(mended(3))
    // The push that mended these tasks broke another, and the push that mended that one ran it alone.
    const broke = read({ runId: 3, name: DRIVERS, tasks: { failed: ["@beep/csv#test"], passed: failed } })
    const alone = read({ runId: 4, name: DRIVERS, tasks: { passed: ["@beep/csv#test"] } })
    const runs = [spoken(4)([green(DRIVERS)]), spoken(3)([redAtWork(DRIVERS)]), ...older]
    expect(stands({ spoken: runs, kept: [...A.take(kept, 2), broke, alone] })).toEqual(mended(4))
    // The one between them could not be read, which changes nothing once a later one shows every task passed.
    expect(stands({ spoken: runs, kept: [...A.take(kept, 1), broke, alone] })).toEqual(mended(4))
  })

  it("clear a packed job by the check whose task failed, without the other check it held", () => {
    const packed = `${DRIVERS} + ${SCREENS}`
    const red = spoken(1)([redAtWork(packed)])
    const failed = read({ ...redDrivers, name: packed })
    const drivers = read({ runId: 2, name: DRIVERS, tasks: { passed: ["@beep/tika#test"] } })
    expect(stands({ spoken: [spoken(2)([green(DRIVERS)]), red], kept: [failed, drivers] })).toEqual(mended(2))
    const screens = read({ runId: 2, name: SCREENS, tasks: { passed: ["@beep/csv#test"] } })
    expect(stands({ spoken: [spoken(2)([green(SCREENS)]), red], kept: [failed, screens] })).toEqual(stillRed(packed))
  })

  it("owe a step that failed beside the turbo work, until a step of its name succeeds in a job of the check", () => {
    const typed = (conclusion: string) => (typing: string) =>
      part({ name: GRID, conclusion, work: "success", beside: [{ name: TYPING, conclusion: typing }] })
    const red = spoken(1)([typed("failure")("failure")])
    const skipped = [spoken(2)([typed("success")("skipped")]), red]
    expect(stands({ spoken: skipped, kept: [] })).toEqual(stillRed(GRID))
    expect(stands({ spoken: [spoken(3)([typed("success")("success")]), ...skipped], kept: [] })).toEqual(mended(3))
    // The step alone is owed, so no kept times are asked for.
    expect(wanted({ spoken: skipped, kept: [] })).toEqual([])
  })

  it("stay red when stopped at a step after the work, since the steps after it never ran and none says so", () => {
    const APP = "Check, test and build of the app"
    const packed = `${GRID} + ${APP}`
    const VERIFY = "Verify kit and Result controls in Chromium"
    const stopped = (conclusion: string) => (ends: readonly [string, string]) =>
      part({
        name: packed,
        conclusion,
        work: "success",
        beside: A.zipWith([VERIFY, TYPING], ends, (name, end) => ({ name, conclusion: end }))
      })
    const verified = part({
      name: APP,
      conclusion: "success",
      work: "success",
      beside: [
        { name: VERIFY, conclusion: "success" },
        { name: TYPING, conclusion: "skipped" }
      ]
    })
    const untold = { ...stillRed(packed), unread: [`Fleet / ${packed}`] }
    const cancelled = spoken(1)([stopped("cancelled")(["cancelled", "skipped"])])
    expect(stands({ spoken: [spoken(3)([verified]), cancelled], kept: [] })).toEqual(untold)
    // A lost runner leaves the step it was at with no end, and every step after it.
    const ends = (conclusion: string) => spoken(1)([stopped(conclusion)(["skipped", "skipped"])])
    // One cancelled between two steps shows none as cancelled: those it never came to read as skipped.
    expect(stands({ spoken: [spoken(3)([verified]), ends("cancelled")], kept: [] })).toEqual(untold)
    const lost = spoken(1)([stopped("failure")(["", ""])])
    expect(stands({ spoken: [spoken(3)([verified]), lost], kept: [] })).toEqual(untold)
  })

  it("owe their checks by name alone when they failed before their work, as a job of the laws does", () => {
    const setUp = spoken(1)([part({ name: DRIVERS, conclusion: "failure", work: "skipped" })])
    expect(stands({ spoken: [spoken(2)([endedJob]), setUp], kept: [] })).toEqual(stillRed(DRIVERS))
    const runs = [spoken(2)([green(DRIVERS)]), setUp]
    expect(stands({ spoken: runs, kept: [] })).toEqual(mended(2))
    expect(wanted({ spoken: runs, kept: [] })).toEqual([])
    const law = [spoken(2)([endedJob]), spoken(1)([{ ...endedJob, conclusion: "failure" }])]
    expect(stands({ spoken: law, kept: [] })).toEqual(mended(2))
    expect(wanted({ spoken: law, kept: [] })).toEqual([])
  })

  it("stay red, and say so, where kept times cannot be read: the red job's, a later one's, or a stopped job's", () => {
    const unread = { ...stillRed(DRIVERS), unread: [`Fleet / ${DRIVERS}`] }
    const runs = [spoken(2)([green(DRIVERS)]), spoken(1)([redAtWork(DRIVERS)])]
    const later = read({ runId: 2, name: DRIVERS, tasks: { passed: ["@beep/tika#test"] } })
    expect(stands({ spoken: runs, kept: [read({ runId: 1, name: DRIVERS }), later] })).toEqual(unread)
    expect(stands({ spoken: runs, kept: [read(redDrivers), read({ runId: 2, name: DRIVERS })] })).toEqual(unread)
    // Times that name no failure, though the work failed, are not the times of what failed.
    const passing = read({ runId: 1, name: DRIVERS, tasks: { passed: ["@beep/tika#test"] } })
    expect(stands({ spoken: runs, kept: [passing, later] })).toEqual(unread)
    const stopped = spoken(1)([part({ name: DRIVERS, conclusion: "cancelled", work: "cancelled" })])
    const cut = [spoken(2)([green(DRIVERS)]), stopped]
    expect(stands({ spoken: cut, kept: [] })).toEqual(unread)
    expect(wanted({ spoken: cut, kept: [] })).toEqual([])
  })

  it("name a new night as the way out of a red night whose mend has landed", () => {
    const refusal = mainRedFor({
      main: MainRun.cases.None.make({}),
      night: MainRun.cases.Found.make({ runId: 7, head: MAIN_A, jobs: [red(DRIVERS)], unread: [], older: false }),
      number: 452,
      mends: []
    }).pipe(O.getOrElse(() => ""))
    expect(refusal).toContain("`gh run rerun 7 --failed` clears it")
    expect(refusal).toContain("If its mend has landed, `gh workflow run ci.yml --ref main` asks for a night")
  })

  it("name the ways out in the gate's refusal of an older red run, and which job nobody can tell mended", () => {
    const refusal = (found: { readonly unread: ReadonlyArray<string>; readonly older: boolean }) =>
      mainRedFor({
        main: MainRun.cases.Found.make({ runId: 1, head: MAIN_A, jobs: [red(DRIVERS)], ...found }),
        night: MainRun.cases.None.make({}),
        number: 452,
        mends: []
      }).pipe(O.getOrElse(() => ""))
    const older = refusal({ unread: [], older: true })
    expect(older).toContain("a green night clears it, and `gh workflow run ci.yml --ref main` asks for one now")
    expect(older).toContain("if it was a flake, `gh run rerun 1 --failed` does")
    expect(older).not.toContain("cannot be told")
    expect(refusal({ unread: [DRIVERS], older: true })).toContain(`What "${DRIVERS}" still owes cannot be told`)
    // The newest run speaks for itself, so no night clears it: a merge mends it, or a rerun when it was a flake.
    const newest = refusal({ unread: [], older: false })
    expect(newest).not.toContain("green night")
    expect(newest).toContain("If it was a flake, `gh run rerun 1 --failed` clears it")
    const spokenRed = spoken(1)([redAtWork(DRIVERS)])
    const olderOf = (given: Given["spoken"]) =>
      MainRun.match(mainRunOf({ spoken: given, kept: HashMap.empty() }), {
        None: () => false,
        Found: (run) => run.older
      })
    expect([olderOf([spokenRed]), olderOf([spoken(2)([green(SCREENS)]), spokenRed])]).toEqual([false, true])
  })

  it("ask for the red job's times first, then the later green ones of its checks, and for none twice", () => {
    const runs = [
      spoken(4)([endedJob]),
      spoken(3)([green(`${DRIVERS} + ${SCREENS}`)]),
      spoken(2)([green(DRIVERS), green(SCREENS)]),
      spoken(1)([redAtWork(DRIVERS), redAtWork(GRID)])
    ]
    expect(wanted({ spoken: runs, kept: [] })).toEqual([`1 Fleet / ${DRIVERS}`])
    const first = [read(redDrivers)]
    const second = [`3 Fleet / ${DRIVERS} + ${SCREENS}`, `2 Fleet / ${DRIVERS}`]
    expect(wanted({ spoken: runs, kept: first })).toEqual(second)
    const both = [
      ...first,
      read({ runId: 3, name: `${DRIVERS} + ${SCREENS}` }),
      read({ runId: 2, name: DRIVERS, tasks: {} })
    ]
    expect(wanted({ spoken: runs, kept: both })).toEqual([])
    expect(wanted({ spoken: runs, kept: [read({ runId: 1, name: DRIVERS })] })).toEqual([])
    // A newest run that is red speaks for itself.
    expect(wanted({ spoken: [spoken(5)([redAtWork(SCREENS)]), ...runs], kept: [] })).toEqual([])
  })

  it.effect(
    "read turbo's summaries: a task with an end of 0 passed, one with another or none failed, in any run of the job",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const runs = yield* Effect.forEach(
        [turboRun({ "a#test": 0, "b#test": 1, "c#test": null, "d#build": 0 }), turboRun({ "a#test": 0, "d#build": 2 })],
        (run) => TurboRun.FromJson.decodeEffect(json(run)),
        { concurrency: 1 }
      )
      expect(keptTasksOf(runs)).toEqual({ failed: ["b#test", "c#test", "d#build"], passed: ["a#test"] })
      expect(keptTasksOf([])).toEqual({ failed: [], passed: [] })
    })
  )
})

describe("the attempt that speaks for main, of its runs newest first and their attempts latest first", () => {
  it("keeps a red night red while it runs again: the red attempt before the rerun speaks", () => {
    const rerun = night({ runId: 10, attempt: 2, state: "running" })
    expect(earlierAttempts(rerun)).toEqual([1])
    const red = night({ runId: 10, attempt: 1, state: "failure" })
    expect(speakingAttempt([rerun, red, night({ runId: 9, attempt: 1, state: "success" })])).toEqual(O.some(red))
  })

  it("keeps a red night red after its rerun was cancelled, through every cancelled attempt", () => {
    const third = night({ runId: 10, attempt: 3, state: "cancelled" })
    expect(earlierAttempts(third)).toEqual([2, 1])
    const red = night({ runId: 10, attempt: 1, state: "failure" })
    const attempts = [third, night({ runId: 10, attempt: 2, state: "cancelled" }), red]
    expect(speakingAttempt([...attempts, night({ runId: 9, attempt: 1, state: "success" })])).toEqual(O.some(red))
  })

  it("clears a red night with a green night that settled after it", () => {
    const green = night({ runId: 11, attempt: 1, state: "success" })
    expect(speakingAttempt([green, night({ runId: 10, attempt: 1, state: "failure" })])).toEqual(O.some(green))
  })

  it("lets the green night before a first night still running speak, so the gate does not refuse on it", () => {
    const first = night({ runId: 11, attempt: 1, state: "running" })
    expect(earlierAttempts(first)).toEqual([])
    const green = night({ runId: 10, attempt: 1, state: "success" })
    expect(speakingAttempt([first, green])).toEqual(O.some(green))
  })

  it("lets a run cancelled with a job at its work speak: a job that ran out of its time is no silence", () => {
    const cut = night({ runId: 11, attempt: 1, state: "cutOff" })
    expect(speakingAttempt([cut, night({ runId: 10, attempt: 1, state: "success" })])).toEqual(O.some(cut))
    const waiting = { ...endedJob, conclusion: "cancelled" }
    expect(stoppedAtWork([endedJob, waiting])).toBe(false)
    expect(stoppedAtWork([endedJob, { ...waiting, steps: [{ name: "Set up job", conclusion: "success" }] }])).toBe(true)
    // A job that failed before the rest was cancelled is as red, but not the name that only adds the others up.
    expect(stoppedAtWork([waiting, { ...endedJob, conclusion: "failure" }])).toBe(true)
    const summary = { ...endedJob, name: "Fleet / Check, test and build", conclusion: "failure" }
    expect(stoppedAtWork([waiting, summary])).toBe(false)
    // Nor a job of the night that only reports, wherever it was stopped.
    const steps = [{ name: "Set up job", conclusion: "success" }]
    const reporting = A.map(
      [
        "Reading for the weekly CI relevance report, step 3",
        "Weekly CI relevance",
        "Weekly CI relevance is UNFINISHED",
        "Report the night on main",
        "Fallow similar code, part 3 of 8"
      ],
      (name) => ({ ...waiting, name: `Fleet / ${name}`, steps })
    )
    expect(stoppedAtWork([endedJob, ...reporting])).toBe(false)
  })

  it("speaks for nothing when no attempt settled", () => {
    expect(speakingAttempt([night({ runId: 11, attempt: 1, state: "cancelled" })])).toEqual(O.none())
  })
})

describe("what the service reads of main, one call at a time", () => {
  /** A push run, or a night: how it ended, how its laws did where that differs, its check of the domains, and if a runner held it. */
  type FakeRun = {
    readonly id: number
    readonly event?: "push" | "schedule"
    readonly conclusion: string
    readonly laws?: string
    readonly domains: string
    readonly held?: boolean
  }

  /** GitHub holding these runs, two of an event a page, and how each `gh` call was asked. */
  const mainWith = (runs: ReadonlyArray<FakeRun>) => {
    const asked = MutableRef.make(A.empty<string>())
    const steps = [{ name: "Set up job", conclusion: "success" }]
    const viewed = (id: string) => {
      const {
        conclusion,
        laws = conclusion,
        domains,
        held
      } = O.getOrThrow(A.findFirst(runs, (run) => `${run.id}` === id))
      return {
        jobs: [
          { name: "Fleet / The root laws", status: "completed", conclusion: laws, steps: held === false ? [] : steps },
          { name: "Fleet / Domain verification", status: "completed", conclusion: domains, steps: [] }
        ]
      }
    }
    const listed = (path: string) => {
      const ofEvent = A.filter(runs, ({ event = "push" }) => Str.includes(`event=${event}&`)(path))
      return {
        workflow_runs: A.map(
          A.take(A.drop(ofEvent, (Number(Str.slice(-1)(path)) - 1) * 2), 2),
          ({ id, conclusion }) => ({ id, head_sha: MAIN_A, run_attempt: 1, status: "completed", conclusion })
        )
      }
    }
    const said = (path: string) => (Str.includes("event=push&")(path) ? `page ${Str.slice(-1)(path)}` : "nights")
    const answer = (args: ReadonlyArray<string>) => {
      const [first = "", path = "", id = ""] = args
      return first === "api" ? listed(path) : viewed(id)
    }
    const github = MergeGitHubLive.pipe(
      Layer.provide(
        repoRunLayer((_, args) => {
          MutableRef.update(asked, A.append(args[0] === "api" ? said(args[1] ?? "") : `jobs ${args[2]}`))
          const stdout = json(answer(args))
          return Effect.succeed(toolAnswer({ code: 0, stdout, stderr: "", bytes: new TextEncoder().encode(stdout) }))
        })
      )
    )
    const asking = Effect.gen(function* () {
      const built = yield* Layer.build(github)
      const main = yield* Context.get(built, MergeGitHub).mainRun
      return MainRun.match(main, {
        None: () => ({ runId: 0, red: A.empty<string>() }),
        Found: ({ runId, jobs }) => ({
          runId,
          red: A.map(
            A.filter(jobs, (job) => job.state === "Red"),
            (job) => job.name
          )
        })
      })
    })
    return { read: inTree({}, asking), asked }
  }

  it.effect(
    "reads the jobs of the newest run alone while no run in reach is red",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { read, asked } = mainWith([
        { id: 5, conclusion: "success", domains: "skipped" },
        { id: 4, conclusion: "success", domains: "success" }
      ])
      const main = yield* read
      expect(main).toEqual({ runId: 5, red: [] })
      expect(MutableRef.get(asked)).toEqual(["page 1", "page 2", "jobs 5"])
    })
  )

  it.effect(
    "reads back past pushes of documents alone, over the page's end, to a red run, and no further",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { read, asked } = mainWith([
        { id: 5, conclusion: "success", domains: "skipped" },
        { id: 4, conclusion: "success", domains: "skipped" },
        { id: 3, conclusion: "failure", laws: "success", domains: "failure" },
        { id: 2, conclusion: "success", domains: "success" }
      ])
      const main = yield* read
      expect(main).toEqual({ runId: 3, red: ["Fleet / Domain verification"] })
      expect(MutableRef.get(asked)).toEqual([
        "page 1",
        "page 2",
        "page 3",
        "nights",
        "nights",
        "jobs 5",
        "jobs 4",
        "jobs 3"
      ])
    })
  )

  it.effect(
    "reads no jobs of a red push that a green night came after",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { read, asked } = mainWith([
        { id: 5, conclusion: "success", domains: "success" },
        { id: 4, event: "schedule", conclusion: "success", domains: "success" },
        { id: 3, conclusion: "failure", domains: "success" }
      ])
      const main = yield* read
      expect(main).toEqual({ runId: 5, red: [] })
      expect(A.filter(MutableRef.get(asked), Str.startsWith("jobs"))).toEqual(["jobs 4", "jobs 5"])
    })
  )

  it.effect(
    "keeps a red push cleared by a green night when the next night is red for another reason, and reads no night before that green one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { read, asked } = mainWith([
        { id: 7, conclusion: "success", domains: "success" },
        { id: 6, event: "schedule", conclusion: "failure", domains: "success" },
        { id: 5, event: "schedule", conclusion: "success", domains: "success" },
        { id: 4, event: "schedule", conclusion: "success", domains: "success" },
        { id: 3, conclusion: "failure", laws: "success", domains: "failure" },
        { id: 2, event: "schedule", conclusion: "success", domains: "success" }
      ])
      const main = yield* read
      expect(main).toEqual({ runId: 7, red: [] })
      expect(A.filter(MutableRef.get(asked), Str.startsWith("jobs"))).toEqual(["jobs 6", "jobs 5", "jobs 7"])
    })
  )

  it.effect(
    "takes a run cancelled with a job at its work as red, and passes over one cancelled while its jobs waited",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const older = { id: 4, conclusion: "success", domains: "success" }
      const cut = yield* mainWith([{ id: 5, conclusion: "cancelled", domains: "success" }, older]).read
      expect(cut).toEqual({ runId: 5, red: ["Fleet / The root laws"] })
      const waited = yield* mainWith([{ id: 5, conclusion: "cancelled", domains: "success", held: false }, older]).read
      expect(waited).toEqual({ runId: 4, red: [] })
    })
  )
})

describe("the kept turbo times the service reads for main", () => {
  const DRIVERS = "Check, test and build (drivers but github-actions)"
  const ARTIFACT = "turbo-runs-rest-drivers"
  const FAILED = "@beep/tika#test"
  /** GitHub holding push runs, newest first, each with one job, and what turbo kept of it; none for times expired. */
  const pushes = (
    runs: ReadonlyArray<{
      readonly id: number
      readonly conclusion: string
      readonly kept: O.Option<string>
      /** Whether a check of the job failed and left no record of turbo's. */
      readonly partial?: boolean
      /** The check its one job holds; the drivers' where none is named. */
      readonly check?: string
      /** The attempt that speaks, with the artifacts the run holds by the minute each was uploaded. */
      readonly rerun?: { readonly attempt: number; readonly held: ReadonlyArray<readonly [string, number]> }
    }>
  ) => {
    const downloads = MutableRef.make(A.empty<string>())
    const page = {
      workflow_runs: A.map(runs, ({ id, conclusion, rerun }) => ({
        id,
        head_sha: MAIN_A,
        run_attempt: rerun?.attempt ?? 1,
        status: "completed",
        conclusion
      }))
    }
    const nameOf = (run: { readonly check?: string }) => `Fleet / ${run.check ?? DRIVERS}`
    const viewed = (run: { readonly conclusion: string; readonly check?: string }) => ({
      jobs: [
        {
          name: nameOf(run),
          status: "completed",
          conclusion: run.conclusion,
          steps: [{ name: WORK_STEP, conclusion: run.conclusion }]
        }
      ]
    })
    const answered = (fields: { readonly code: number; readonly stdout: string; readonly stderr: string }) =>
      toolAnswer({ ...fields, bytes: new TextEncoder().encode(fields.stdout) })
    const said = (value: unknown) => answered({ code: 0, stdout: json(value), stderr: "" })
    const runOf = (id: string) => O.getOrThrow(A.findFirst(runs, (run) => `${run.id}` === id))
    const minute = (at: number) => `2026-12-29T10:${Str.padStart(2, "0")(`${at}`)}:00Z`
    /** What a rerun's job and artifact listings say: the job of the attempt that speaks ran from 10:20 to 10:30. */
    const listed = (asking: string) => {
      const [, after = ""] = Str.split("/actions/runs/")(asking)
      const run = runOf(A.headNonEmpty(Str.split("/")(after)))
      const lines = Str.includes("/jobs?")(asking)
        ? [json({ name: nameOf(run), started_at: minute(20), completed_at: minute(30) })]
        : A.map(run.rerun?.held ?? [], ([name, at]) => json({ name, created_at: minute(at) }))
      return answered({ code: 0, stdout: A.join(lines, "\n"), stderr: "" })
    }
    const github = MergeGitHubLive.pipe(
      Layer.provide(
        Layer.unwrap(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem
            const path = yield* Path.Path
            const downloaded = Effect.fnUntraced(function* (
              args: ReadonlyArray<string>
            ): Effect.fn.Return<ReturnType<typeof answered>, PlatformError.PlatformError> {
              MutableRef.update(downloads, A.append(A.join(A.appendAll(A.take(args, 3), A.drop(args, 5)), " ")))
              const { kept, partial = false } = runOf(args[2] ?? "")
              if (O.isNone(kept)) return answered({ code: 1, stdout: "", stderr: "no valid artifacts found" })
              if (partial) yield* fs.writeFileString(path.join(args[4] ?? "", `rest-short${NO_RECORD_ENDING}`), "{}")
              yield* fs.writeFileString(path.join(args[4] ?? "", "run.json"), kept.value)
              return answered({ code: 0, stdout: "", stderr: "" })
            }, Effect.orDie)
            return repoRunLayer((_, args) => {
              const [first = "", second = "", id = ""] = args
              if (second === "download") return downloaded(args)
              if (first !== "api") return Effect.succeed(said(viewed(runOf(id))))
              if (Str.includes("/actions/runs/")(second)) return Effect.succeed(listed(second))
              return Effect.succeed(
                said(
                  Str.includes("event=push&")(second) && Str.endsWith("page=1")(second) ? page : { workflow_runs: [] }
                )
              )
            })
          })
        )
      )
    )
    /** Asks how main stands twice, as the gate does around a check here. */
    const asking = Effect.gen(function* () {
      const built = yield* Layer.build(github)
      const { mainRun } = Context.get(built, MergeGitHub)
      yield* mainRun
      const main = yield* mainRun
      return MainRun.match(main, {
        None: () => ({ runId: 0, unread: A.empty<string>() }),
        Found: ({ runId, unread }) => ({ runId, unread })
      })
    })
    return { read: inTree({}, asking), downloads }
  }
  const asked = (runId: number) => `run download ${runId} --name ${ARTIFACT}`
  const redRun = { id: 1, conclusion: "failure", kept: O.some(json(turboRun({ [FAILED]: 1, "@beep/csv#test": 0 }))) }
  const passedRun = (id: number) => (task: string) => ({
    id,
    conclusion: "success",
    kept: O.some(json(turboRun({ [task]: 0 })))
  })

  it.effect(
    "are the red job's and then each later green one's, once however often the gate asks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const other = pushes([passedRun(2)("@beep/csv#test"), redRun])
      const narrowed = yield* other.read
      expect(narrowed).toEqual({ runId: 1, unread: [] })
      expect(MutableRef.get(other.downloads)).toEqual([asked(1), asked(2)])
      const mending = pushes([passedRun(2)(FAILED), redRun])
      const mended = yield* mending.read
      expect(mended).toEqual({ runId: 2, unread: [] })
      expect(MutableRef.get(mending.downloads)).toEqual([asked(1), asked(2)])
    })
  )

  it.effect(
    "are those of the attempt that speaks, and nobody's where the run holds two of one name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const rerunWith = (held: ReadonlyArray<readonly [string, number]>) =>
        pushes([passedRun(2)(FAILED), { ...redRun, rerun: { attempt: 2, held } }])
      const again = rerunWith([
        [ARTIFACT, 5],
        [`${ARTIFACT}-attempt-2`, 29]
      ])
      const mended = yield* again.read
      expect(mended).toEqual({ runId: 2, unread: [] })
      expect(MutableRef.get(again.downloads)).toEqual([`${asked(1)}-attempt-2`, asked(2)])
      // A job the attempt did not run again keeps the times of the attempt it ran in.
      const once = rerunWith([[ARTIFACT, 29]])
      yield* once.read
      expect(MutableRef.get(once.downloads)).toEqual([asked(1), asked(2)])
      // Runs made before the names told attempts apart.
      const twice = rerunWith([
        [ARTIFACT, 5],
        [ARTIFACT, 29]
      ])
      const untold = yield* twice.read
      expect(untold).toEqual({ runId: 1, unread: [`Fleet / ${DRIVERS}`] })
      expect(MutableRef.get(twice.downloads)).toEqual([])
    })
  )

  it.effect(
    "are not missed of a later job that keeps none, one of browser journeys alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const journeys = "Browser accounts and handoff"
      const third = "The CLI's tests, the third of three sets"
      const packed = { ...redRun, check: `${journeys} + ${third}` }
      const later = { ...passedRun(2)("none"), check: journeys }
      const left = yield* pushes([later, packed]).read
      expect(left).toEqual({ runId: 1, unread: [] })
    })
  )

  it.effect(
    "are not asked for while no run is red, nor of a red run no later one shares a check with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const green = pushes([passedRun(2)(FAILED), passedRun(1)(FAILED)])
      const nothingRed = yield* green.read
      expect(nothingRed).toEqual({ runId: 2, unread: [] })
      expect(MutableRef.get(green.downloads)).toEqual([])
      const alone = pushes([redRun])
      const nothingLater = yield* alone.read
      expect(nothingLater).toEqual({ runId: 1, unread: [] })
      expect(MutableRef.get(alone.downloads)).toEqual([])
    })
  )

  it.effect(
    "are mended by the next job that kept its own, past one that passed and lost them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lost = { ...passedRun(2)(FAILED), kept: O.none() }
      const waiting = yield* pushes([lost, redRun]).read
      expect(waiting).toEqual({ runId: 1, unread: [`Fleet / ${DRIVERS}`] })
      const mended = yield* pushes([passedRun(3)(FAILED), lost, redRun]).read
      expect(mended).toEqual({ runId: 3, unread: [] })
    })
  )

  it.effect(
    "leave main red, and fail nothing, when GitHub holds none, a summary does not read or a check left none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const passedLater = passedRun(2)(FAILED)
      const reads = yield* Effect.forEach(
        [
          [passedLater, { ...redRun, kept: O.none() }],
          [{ ...passedLater, kept: O.none() }, redRun],
          [passedLater, { ...redRun, kept: O.some("{") }],
          [passedLater, { ...redRun, partial: true }]
        ],
        (runs) => pushes(runs).read,
        { concurrency: 1 }
      )
      expect(reads).toEqual(A.replicate({ runId: 1, unread: [`Fleet / ${DRIVERS}`] }, 4))
    })
  )
})
