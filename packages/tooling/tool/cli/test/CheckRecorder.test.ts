/**
 * The recorder (`CheckRecorder.service.ts`) on a records folder and a fixture `/proc` of the test's own: a run leaves a
 * `Started` and an `Ended` line with one id, keeps its value, failure, exit code and interruption, says once when its
 * record cannot be written and changes nothing else, never interleaves two runs' lines, passes over a line it cannot
 * read and counts it, records a step of a push as a run of its own inside the push, records on GitHub's runner as on
 * the workstation, records nothing inside a recording that already measures it or when turned off, and keeps on a
 * run's Ended line the paths its change covered, a check:changed run's among them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import type * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Command from "effect/cli/Command"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import { Repo } from "../src/Repo.service.ts"
import {
  checkBuildCommand,
  checkLintCommand,
  checkTestsCommand,
  checkTypesCommand
} from "../src/commands/Check/Check.command.ts"
import { checkChanged } from "../src/commands/Check/CheckChanged.command.ts"
import {
  CheckRecordLine,
  CheckRecordText,
  CoveredPaths,
  MemoryUsage,
  RunOutcome,
  RunStart,
  RunSubject,
  TurboCounts,
  TurboNote
} from "../src/commands/Check/CheckRecord.schema.ts"
import type { CheckRecorderShape } from "../src/commands/Check/CheckRecorder.service.ts"
import {
  CheckRecorder,
  CurrentRecording,
  coverRecording,
  expectingPeakOf
} from "../src/commands/Check/CheckRecorder.service.ts"
import { checkRun } from "../src/commands/Check/CheckRunner.task.ts"
import { CheckRunFailed } from "../src/commands/Check/CheckSummary.schema.ts"
import { unmeasuredPeakKib } from "../src/commands/Check/HostBudget.schema.ts"
import type { HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import { ExpectedPeak } from "../src/commands/Check/HostBudget.service.ts"
import { ProcessMeter } from "../src/commands/Check/ProcessMeter.service.ts"
import { ProcessTable } from "../src/commands/Check/ProcessTable.service.ts"
import { checkGreenSteps } from "../src/commands/Ci/PrePush.task.ts"
import { runPrePushStep } from "../src/commands/Ci/PrePushPlan.task.ts"
import { endedLine, startedLine } from "./support/checkRecord.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { withEnv } from "./support/pr.ts"
import { procFiles, tableInMemory, writeProc } from "./support/proc.ts"
import { inTree, json, onMain } from "./support/tree.ts"

/** The recording process in the fixture `/proc`, and its start time there. */
const self = 4242
const selfStart = 777

/** A run of `check types`, in a worktree the test names, so no git is asked. */
const typesRun = RunStart.make({
  subject: RunSubject.cases.Types.make({}),
  args: ["--filter=@beep/cli-help"],
  where: O.some({ worktree: "/w", commit: O.some("6648fd24") })
})

/** A turbo run's note, as the runner gives one. */
const note = TurboNote.make({
  words: ["check"],
  turbo: O.none(),
  vitest: O.none(),
  runs: O.some(1),
  counts: O.some(TurboCounts.make({ attempted: 5, cached: 3, failed: 0 }))
})

/** What a test records with: the recorder, the folder it writes, and the file in it. */
interface Recorded {
  readonly recorder: CheckRecorderShape
  readonly folder: string
  readonly file: string
}

/** A recorder writing to `<root>/.records` as host `test`, over a fixture `/proc` holding the recording process. */
const recorderIn = Effect.fnUntraced(function* (input: {
  readonly folder?: string
  readonly limit?: ByteSize.ByteSize
  /** A real meter sampling every 10 ms over a table in memory, each listing of the table counted here. */
  readonly listings?: Ref.Ref<number>
}): Effect.fn.Return<Recorded, PlatformError, FileSystem.FileSystem | Path.Path | Repo | HostBudget | Scope.Scope> {
  const repo = yield* Repo
  const folder = input.folder ?? repo.join(repo.root, ".records")
  const procRoot = repo.join(repo.root, ".proc")
  yield* writeProc({
    root: procRoot,
    files: procFiles({ processes: [{ pid: self, name: "bun", ppid: 1, start: selfStart }] })
  })
  const recorder = CheckRecorder.layerAt({
    folder,
    host: "test",
    ...(input.limit === undefined ? {} : { limit: input.limit })
  })
  const built = yield* Layer.build(
    input.listings === undefined
      ? recorder.pipe(Layer.provide(Layer.mergeAll(ProcessMeter.layerNone, ProcessTable.layerAt({ procRoot, self }))))
      : recorder.pipe(
          Layer.provide(Layer.provideMerge(ProcessMeter.layerEvery(Duration.millis(10)), tableInMemory(input.listings)))
        )
  )
  return { recorder: Context.get(built, CheckRecorder), folder, file: repo.join(folder, "test.ndjson") }
})

/** The lines of a records file, each decoded; a test fails on one that does not decode. */
const linesOf = Effect.fnUntraced(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<CheckRecordLine>, PlatformError | S.SchemaError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(file)
  return yield* Effect.forEach(
    A.filter(Str.split("\n")(text), Str.isNonEmpty),
    (line) => CheckRecordText.decodeEffect(line),
    { concurrency: 1 }
  )
})

/** The one `Ended` line of a file's lines. */
const endedOf = (lines: ReadonlyArray<CheckRecordLine>) => A.filter(lines, CheckRecordLine.guards.Ended)

describe("the check recorder", () => {
  it.effect(
    "records a passing run as one Started and one Ended line with one id, the note the run gave, and a line",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const { recorder, file } = yield* recorderIn({})
          const mark = yield* consoleMark
          const value = yield* recorder.recorded(
            Effect.gen(function* () {
              const recording = yield* CurrentRecording
              if (O.isSome(recording)) yield* recording.value.note(note)
              return "checked"
            }),
            typesRun
          )
          expect(value).toBe("checked")
          const lines = yield* linesOf(file)
          expect(A.map(lines, CheckRecordLine.guards.Started)).toEqual([true, false])
          const [started, ended] = lines
          assertTrue(started !== undefined && CheckRecordLine.guards.Started(started), "expected a Started line first")
          assertTrue(ended !== undefined && CheckRecordLine.guards.Ended(ended), "expected an Ended line second")
          expect(ended.id).toBe(started.id)
          expect(started).toMatchObject({ v: 1, pid: self, host: "test", worktree: "/w" })
          expect(started.subject).toEqual(RunSubject.cases.Types.make({}))
          expect(started.startTicks).toEqual(O.some(selfStart))
          expect(ended.outcome).toEqual(RunOutcome.cases.Passed.make({}))
          expect(ended.turbo).toEqual([note])
          expect(ended.memory).toEqual(MemoryUsage.cases.NotMeasured.make({ reason: "not measured in a test" }))
          const [printed, errors] = yield* linesSince(mark)
          expect(errors).toEqual([])
          expect(printed).toHaveLength(1)
          expect(String(printed[0])).toMatch(
            new RegExp(`^Recorded ${started.id}: .*bun run beep check history lists it\\.$`)
          )
        }).pipe(withEnv({}))
      )
  )

  it.effect("tells a run what the runs of its kind held, and a fallback when none was measured", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { recorder, folder, file } = yield* recorderIn({})
        const unmeasured = yield* recorder.recorded(ExpectedPeak, typesRun)
        expect(unmeasured).toEqual(O.some(unmeasuredPeakKib))
        const lines = yield* Effect.forEach(
          [
            startedLine({ id: "earlier-1", minute: 0, subject: RunSubject.cases.Types.make({}) }),
            endedLine({
              id: "earlier-1",
              minute: 1,
              memory: MemoryUsage.cases.Measured.make({
                peakAnon: ByteSize.gibibytes(5),
                peakResident: ByteSize.gibibytes(6),
                largestProcess: ByteSize.gibibytes(4),
                processesMost: 3,
                threadsMost: 9,
                samples: 4,
                every: Duration.seconds(2),
                leftRunning: 0,
                heaviest: []
              })
            })
          ],
          (line) => CheckRecordText.encodeEffect(line),
          { concurrency: 1 }
        )
        yield* fs.makeDirectory(folder, { recursive: true })
        yield* fs.writeFileString(file, `${A.join(lines, "\n")}\n`)
        const measured = yield* recorder.recorded(ExpectedPeak, typesRun)
        expect(measured).toEqual(O.some(5 * 1024 * 1024))
        // A run that joins the host before its recording starts is told the same.
        const joining = yield* Effect.service(ExpectedPeak).pipe(
          expectingPeakOf(RunSubject.cases.Types.make({})),
          Effect.provideService(CheckRecorder, recorder)
        )
        expect(joining).toEqual(measured)
      }).pipe(withEnv({}))
    )
  )

  it.effect("records a failing run with its exit code and still fails with that code", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { recorder, file } = yield* recorderIn({})
        const failed = yield* Effect.flip(recorder.recorded(Effect.fail(CheckRunFailed.make({ code: 3 })), typesRun))
        expect(failed).toEqual(CheckRunFailed.make({ code: 3 }))
        const lines = yield* linesOf(file)
        expect(A.map(endedOf(lines), (line) => line.outcome)).toEqual([RunOutcome.cases.Failed.make({ code: 3 })])
      }).pipe(withEnv({}))
    )
  )

  it.effect("records a run stopped by another failure with its message", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { recorder, file } = yield* recorderIn({})
        const stopped = yield* Effect.flip(
          recorder.recorded(Effect.fail({ message: "turbo could not be run" }), typesRun)
        )
        expect(stopped).toEqual({ message: "turbo could not be run" })
        const lines = yield* linesOf(file)
        expect(A.map(endedOf(lines), (line) => line.outcome)).toEqual([
          RunOutcome.cases.Stopped.make({ message: "turbo could not be run" })
        ])
      }).pipe(withEnv({}))
    )
  )

  it.effect("writes Ended for an interrupted run, which stays interrupted", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { recorder, file } = yield* recorderIn({})
        const running = yield* Deferred.make<void>()
        const fiber = yield* Effect.forkChild(
          recorder.recorded(typesRun)(Deferred.succeed(running, undefined).pipe(Effect.andThen(Effect.never)))
        )
        yield* Deferred.await(running)
        yield* Fiber.interrupt(fiber)
        const exit = yield* Fiber.await(fiber)
        assertTrue(Exit.hasInterrupts(exit), "expected the run to stay interrupted")
        const lines = yield* linesOf(file)
        expect(A.map(lines, CheckRecordLine.guards.Started)).toEqual([true, false])
        expect(A.map(endedOf(lines), (line) => line.outcome)).toEqual([RunOutcome.cases.Interrupted.make({})])
      }).pipe(withEnv({}))
    )
  )

  it.effect("says once that a record cannot be written and changes nothing about the run", () =>
    inTree(
      // The records folder is a file: nothing can be written in it.
      { ".records": "not a folder\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const { recorder } = yield* recorderIn({ folder: repo.join(repo.root, ".records") })
        const mark = yield* consoleMark
        const value = yield* recorder.recorded(Effect.succeed(7), typesRun)
        expect(value).toBe(7)
        const failed = yield* Effect.flip(recorder.recorded(Effect.fail(CheckRunFailed.make({ code: 2 })), typesRun))
        expect(failed).toEqual(CheckRunFailed.make({ code: 2 }))
        const [printed, errors] = yield* linesSince(mark)
        expect(printed).toEqual([])
        expect(errors).toHaveLength(2)
        expect(A.every(errors, (line) => Str.startsWith("This run was not recorded: ")(String(line)))).toBe(true)
        const still = yield* repo.text(repo.join(repo.root, ".records"))
        expect(still).toBe("not a folder\n")
      }).pipe(withEnv({}))
    )
  )

  it.effect("leaves every line whole when twenty runs end at once", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { recorder, file } = yield* recorderIn({})
        const many = TurboNote.make(
          Struct.assign(note, { words: A.makeBy(12, (n) => `task-${n}-${Str.repeat(60)("x")}`) })
        )
        yield* Effect.forEach(
          A.makeBy(20, (n) => n),
          (n) =>
            recorder.recorded(
              Effect.gen(function* () {
                const recording = yield* CurrentRecording
                if (O.isSome(recording)) yield* recording.value.note(many)
                return n
              }),
              typesRun
            ),
          { concurrency: "unbounded" }
        )
        const lines = yield* linesOf(file)
        expect(lines).toHaveLength(40)
        const started = A.filter(lines, CheckRecordLine.guards.Started)
        const ended = endedOf(lines)
        expect(A.dedupe(A.map(started, (line) => line.id))).toHaveLength(20)
        expect(A.every(started, (line) => A.some(ended, (end) => end.id === line.id))).toBe(true)
      }).pipe(withEnv({}))
    )
  )

  it.effect("passes over a broken line and one of a later version, and counts both as unread", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { recorder, file } = yield* recorderIn({})
        yield* recorder.recorded(Effect.void, typesRun)
        const written = yield* fs.readFileString(file)
        const later = Str.replaceAll('"v":1', '"v":2')(A.getUnsafe(Str.split("\n")(written), 0))
        yield* fs.writeFileString(file, `${written}${later}\n{"_tag":"Started",\n`)
        const read = yield* recorder.lines
        expect(read.file).toBe(file)
        expect(A.map(read.lines, CheckRecordLine.guards.Started)).toEqual([true, false])
        expect(read.unread).toBe(2)
      }).pipe(withEnv({}))
    )
  )

  it.effect("moves a full file to an archive, keeps the newest three, and reads across them", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { recorder, folder } = yield* recorderIn({ limit: ByteSize.bytes(1) })
        yield* Effect.forEach(
          A.makeBy(6, (n) => n),
          // A second between runs, so each archive's name, which starts with the time it was made, sorts it.
          () => Effect.andThen(recorder.recorded(Effect.void, typesRun), TestClock.adjust(Duration.seconds(1))),
          {
            concurrency: 1,
            discard: true
          }
        )
        const names = yield* fs.readDirectory(folder)
        expect(A.filter(names, (name) => name !== "test.ndjson")).toHaveLength(3)
        const read = yield* recorder.lines
        expect(read.unread).toBe(0)
        // Each run moved the file before its Ended line: the newest three archives and the file hold the last runs.
        expect(A.filter(read.lines, CheckRecordLine.guards.Ended)).toHaveLength(4)
      }).pipe(withEnv({}))
    )
  )

  it.effect("still appends the Ended line when moving the full file aside fails", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { recorder, folder, file } = yield* recorderIn({ limit: ByteSize.bytes(1) })
        // Four old "archives" that cannot be removed (folders that are not empty), so the rotation after the move
        // fails, as it does when another run ending at once moved or removed the same file first. Their names sort
        // below any archive the move writes (its random part starts with 0 only when it is 0), so the rotation keeps
        // the new one and tries to remove two of these: a name that could sort above it made the test fail by chance.
        yield* Effect.forEach(
          ["test.0-0.ndjson", "test.0-00.ndjson", "test.0-000.ndjson", "test.0-0000.ndjson"],
          (name) => fs.makeDirectory(`${folder}/${name}/kept`, { recursive: true }),
          { concurrency: 1, discard: true }
        )
        yield* fs.writeFileString(file, "full\n")
        // A second on the clock, so the new archive's name sorts above the four old ones whatever its random part:
        // at time zero it began "0-" as theirs do, and a low random part had the rotation remove it as the oldest.
        yield* TestClock.adjust(Duration.seconds(1))
        yield* recorder.recorded(Effect.void, typesRun)
        // The move itself went through: the Started line is in the new archive, the Ended line in the file.
        const read = yield* recorder.lines
        expect(A.map(read.lines, CheckRecordLine.guards.Started)).toEqual([true, false])
        expect(read.unread).toBe(1)
      }).pipe(withEnv({}))
    )
  )

  it.effect("records a step of a push as a run of its own inside the push, its note its own", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { recorder, file } = yield* recorderIn({})
        const push = RunStart.make({
          subject: RunSubject.cases.Push.make({ via: "Preflight", destination: "HEAD", head: "abc", base: "def" }),
          args: [],
          where: O.some({ worktree: "/w", commit: O.some("abc") })
        })
        yield* recorder.recorded(
          Effect.gen(function* () {
            const current = yield* CurrentRecording
            const outer = O.getOrThrow(current)
            yield* recorder.recorded(
              Effect.gen(function* () {
                const inner = yield* CurrentRecording
                if (O.isSome(inner)) yield* inner.value.note(note)
              }),
              RunStart.make({
                subject: RunSubject.cases.PushStep.make({
                  push: outer.id,
                  step: "CI root laws",
                  index: 1,
                  of: 2,
                  checkout: "Merge"
                }),
                args: [],
                where: O.some({ worktree: "/w", commit: O.some("abc") })
              })
            )
            const after = yield* CurrentRecording
            expect(O.map(after, (recording) => recording.id)).toEqual(O.some(outer.id))
          }),
          push
        )
        const lines = yield* linesOf(file)
        expect(A.map(lines, CheckRecordLine.guards.Started)).toEqual([true, true, false, false])
        const [pushStarted, stepStarted, stepEnded, pushEnded] = lines
        assertTrue(
          pushStarted !== undefined &&
            CheckRecordLine.guards.Started(pushStarted) &&
            stepStarted !== undefined &&
            CheckRecordLine.guards.Started(stepStarted),
          "expected the push's Started line, then the step's"
        )
        expect(stepStarted.subject).toEqual(
          RunSubject.cases.PushStep.make({
            push: pushStarted.id,
            step: "CI root laws",
            index: 1,
            of: 2,
            checkout: "Merge"
          })
        )
        assertTrue(
          stepEnded !== undefined &&
            CheckRecordLine.guards.Ended(stepEnded) &&
            pushEnded !== undefined &&
            CheckRecordLine.guards.Ended(pushEnded),
          "expected the step's Ended line, then the push's"
        )
        expect([stepEnded.id, stepEnded.turbo]).toEqual([stepStarted.id, [note]])
        expect([pushEnded.id, pushEnded.turbo]).toEqual([pushStarted.id, []])
      }).pipe(withEnv({}))
    )
  )

  it.effect("tells a hook step's child which recording measures it, with the clone's own HOME", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const { recorder } = yield* recorderIn({})
        // The child is bun, found on the test's own PATH; nothing else of the environment is given.
        const path = yield* Config.String("PATH")
        const said = yield* recorder
          .recorded(
            Effect.gen(function* () {
              const recording = yield* CurrentRecording
              const answer = yield* runPrePushStep({
                cwd: repo.root,
                tmp: repo.root,
                step: {
                  name: "Shows its environment",
                  args: ["-e", "console.log(`${process.env.BEEP_CHECK_RECORDED_BY} ${process.env.HOME}`)"]
                },
                capture: true
              })
              return { answer, id: O.map(recording, (each) => each.id) }
            }),
            typesRun
          )
          .pipe(withEnv({ PATH: path }))
        const id = O.getOrThrow(said.id)
        expect(said.answer.code).toBe(0)
        expect(said.answer.stdout).toBe(`${id} ${repo.root}/.scratch/preflight-home`)
      })
    )
  )

  it.effect("turns recording off for a hook step's child when the push itself is not recorded", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const path = yield* Config.String("PATH")
        // No recording is open: the push was turned off, ran without a recorder, or could not write its start.
        const answer = yield* runPrePushStep({
          cwd: repo.root,
          tmp: repo.root,
          step: {
            name: "Shows its environment",
            args: [
              "-e",
              "console.log(`${process.env.BEEP_CHECK_RECORD} ${process.env.BEEP_CHECK_RECORDED_BY ?? 'none'}`)"
            ]
          },
          capture: true
        }).pipe(withEnv({ PATH: path }))
        expect(answer.code).toBe(0)
        expect(answer.stdout).toBe("0 none")
      })
    )
  )

  it.effect("records on GitHub's runner as on the workstation, into a cache folder that does not exist yet", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const listings = yield* Ref.make(0)
        // A runner's fresh home: no .cache under it yet.
        const folder = repo.join(repo.root, "runner-home", ".cache", "beep", "check-records")
        const { recorder, file } = yield* recorderIn({ folder, listings })
        const value = yield* withEnv({ GITHUB_ACTIONS: "true", CI: "true" })(
          recorder.recorded(typesRun)(Duration.millis(100).pipe(TestClock.adjust, Effect.as(8)))
        )
        expect(value).toBe(8)
        const sampled = yield* Ref.get(listings)
        expect(sampled).toBeGreaterThan(0)
        const lines = yield* linesOf(file)
        expect(A.map(lines, CheckRecordLine.guards.Ended)).toEqual([false, true])
        expect(A.map(A.filter(lines, CheckRecordLine.guards.Started), (line) => line.ci)).toEqual([true])
      })
    )
  )

  it.effect("notes a turbo run's counts to the run that records it, and check types records itself as Types", () =>
    inTree(
      { ".turbo/runs/.keep": "" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const { recorder, file } = yield* recorderIn({})
        // A turbo of the test's own, first on PATH: it writes one run summary, as turbo does, and passes.
        const bin = repo.join(repo.root, "bin")
        yield* fs.makeDirectory(bin)
        const turbo = repo.join(bin, "turbo")
        yield* fs.writeFileString(
          turbo,
          `#!/bin/sh\nprintf '%s' '{"execution":{"exitCode":0,"attempted":4,"cached":1,"failed":0,"command":"turbo run check"},"tasks":[]}' > ".turbo/runs/$$.json"\n`
        )
        yield* fs.chmod(turbo, 0o755)
        const path = yield* Config.String("PATH")
        vi.stubEnv("PATH", `${bin}:${path}`)
        const counts = O.some(TurboCounts.make({ attempted: 4, cached: 1, failed: 0 }))
        yield* recorder.recorded(checkRun(["turbo", "run", "check"]), typesRun).pipe(withEnv({}))
        const recorded = yield* linesOf(file)
        const direct = endedOf(recorded)
        expect(A.map(direct, (line) => A.map(line.turbo, (kept) => [kept.words, kept.counts]))).toEqual([
          [[["check"], counts]]
        ])
        // The command itself, as the CLI runs it: it records its run as Types, with the same note.
        yield* Command.runWith(checkTypesCommand, { version: "0.0.0" })(["--", "--filter=@x/a"]).pipe(
          Effect.provideService(CheckRecorder, recorder),
          withEnv({})
        )
        const lines = yield* linesOf(file)
        const started = A.filter(lines, CheckRecordLine.guards.Started)
        expect(A.map(started, (line) => [line.subject._tag, line.args])).toEqual([
          ["Types", ["--filter=@beep/cli-help"]],
          ["Types", ["--filter=@x/a"]]
        ])
        const last = yield* Effect.fromOption(A.last(endedOf(lines)))
        expect([last.outcome, A.map(last.turbo, (kept) => kept.counts)]).toEqual([
          RunOutcome.cases.Passed.make({}),
          [counts]
        ])
      }).pipe(Effect.scoped)
    )
  )

  it.effect(
    "bun run test, lint and build hand turbo the tasks their lines ran, through the runner, each recorded as Root",
    () =>
      inTree(
        { ".turbo/runs/.keep": "" },
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const { recorder, file } = yield* recorderIn({})
          // A turbo of the test's own, first on PATH: it adds the words it was given to a file, a run a line, and passes.
          const bin = repo.join(repo.root, "bin")
          yield* fs.makeDirectory(bin)
          const turbo = repo.join(bin, "turbo")
          yield* fs.writeFileString(turbo, `#!/bin/sh\nprintf '%s\\n' "$*" >> words.txt\n`)
          yield* fs.chmod(turbo, 0o755)
          const path = yield* Config.String("PATH")
          vi.stubEnv("PATH", `${bin}:${path}`)
          // Each command as the CLI runs it, with turbo's flags after `--`, as `bun run test -- --filter=@x/a` gives them.
          const given = ["--", "--filter=@x/a"]
          yield* Command.runWith(checkTestsCommand, { version: "0.0.0" })(given).pipe(
            Effect.provideService(CheckRecorder, recorder),
            withEnv({})
          )
          yield* Command.runWith(checkLintCommand, { version: "0.0.0" })(given).pipe(
            Effect.provideService(CheckRecorder, recorder),
            withEnv({})
          )
          yield* Command.runWith(checkBuildCommand, { version: "0.0.0" })(given).pipe(
            Effect.provideService(CheckRecorder, recorder),
            withEnv({})
          )
          const written = yield* fs.readFileString(repo.join(repo.root, "words.txt"))
          const words = Str.split("\n")(Str.trim(written))
          expect(words).toHaveLength(3)
          expect(words[0]).toMatch(
            /^run test test:second test:third prove verify test:slow test:slow:second test:live --filter=@x\/a --continue --summarize --concurrency=/
          )
          expect(words[1]).toMatch(
            /^run lint @beep\/repo-cli#cycles:check @beep\/repo-cli#scratch-lint:check --filter=@x\/a --continue --summarize --concurrency=/
          )
          expect(words[2]).toMatch(/^run build --filter=@x\/a --continue --summarize --concurrency=/)
          const lines = yield* linesOf(file)
          const started = A.filter(lines, CheckRecordLine.guards.Started)
          expect(A.map(started, (line) => [line.subject, line.args])).toEqual([
            [RunSubject.cases.Root.make({ run: "tests" }), ["--filter=@x/a"]],
            [RunSubject.cases.Root.make({ run: "lint" }), ["--filter=@x/a"]],
            [RunSubject.cases.Root.make({ run: "build" }), ["--filter=@x/a"]]
          ])
        })
      )
  )

  it.effect("records a push's steps with the turbo counts each wrote, and a failing step as failed with its code", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const { recorder, file } = yield* recorderIn({})
        const path = yield* Config.String("PATH")
        // A step's turbo run summary, as turbo writes it under the checkout's .turbo/runs.
        const summary = (written: { readonly name: string; readonly attempted: number; readonly cached: number }) =>
          `require("fs").mkdirSync(".turbo/runs",{recursive:true});require("fs").writeFileSync(".turbo/runs/${written.name}.json",` +
          `JSON.stringify({execution:{attempted:${written.attempted},cached:${written.cached},failed:0}}));`
        const push = RunStart.make({
          subject: RunSubject.cases.Push.make({ via: "Preflight", destination: "feat/x", head: "abc", base: "def" }),
          args: [],
          where: O.some({ worktree: repo.root, commit: O.some("abc") })
        })
        const refused = yield* recorder
          .recorded(
            checkGreenSteps({
              cwd: repo.root,
              root: repo.root,
              head: "abc",
              tmp: repo.root,
              steps: [
                {
                  name: "Writes two summaries",
                  args: [
                    "-e",
                    `${summary({ name: "a", attempted: 3, cached: 1 })}${summary({ name: "b", attempted: 2, cached: 2 })}`
                  ]
                },
                { name: "Fails", args: ["-e", "process.exit(3)"] }
              ]
            }),
            push
          )
          .pipe(
            Effect.flip,
            // Each step finds the recorder as a service, as it does in the CLI's tree.
            Effect.provideService(CheckRecorder, recorder),
            withEnv({ PATH: path })
          )
        expect(refused.message).toBe("Fails exited 3")
        const lines = yield* linesOf(file)
        const ended = A.filter(lines, CheckRecordLine.guards.Ended)
        const subjects = A.map(A.filter(lines, CheckRecordLine.guards.Started), (line) =>
          RunSubject.guards.PushStep(line.subject)
        )
        // The push first, then each of its two steps.
        expect(subjects).toEqual([false, true, true])
        const counts = TurboCounts.make({ attempted: 5, cached: 3, failed: 0 })
        expect(A.map(ended, (line) => [line.outcome, A.map(line.turbo, (kept) => kept.counts)])).toEqual([
          [RunOutcome.cases.Passed.make({}), [O.some(counts)]],
          [RunOutcome.cases.Failed.make({ code: 3 }), [O.none()]],
          [RunOutcome.cases.Stopped.make({ message: "Fails exited 3" }), [O.some(counts), O.none()]]
        ])
      })
    )
  )

  it.effect("notes a step to the push once when the step's own start could not be written", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const { recorder, file } = yield* recorderIn({})
        const path = yield* Config.String("PATH")
        const push = RunStart.make({
          subject: RunSubject.cases.Push.make({ via: "Preflight", destination: "feat/x", head: "abc", base: "def" }),
          args: [],
          where: O.some({ worktree: repo.root, commit: O.some("abc") })
        })
        // The temporary folder's path holds no quote, so it is written into the child's script as it is.
        const records = `"${file}"`
        yield* recorder
          .recorded(
            checkGreenSteps({
              cwd: repo.root,
              root: repo.root,
              head: "abc",
              tmp: repo.root,
              steps: [
                // The records file is read-only after this step, so the next step's Started line cannot be written.
                { name: "Locks the records", args: ["-e", `require("fs").chmodSync(${records},0o444)`] },
                {
                  name: "Writes a summary and unlocks",
                  args: [
                    "-e",
                    `require("fs").mkdirSync(".turbo/runs",{recursive:true});` +
                      `require("fs").writeFileSync(".turbo/runs/a.json",JSON.stringify({execution:{attempted:2,cached:0,failed:0}}));` +
                      `require("fs").chmodSync(${records},0o644)`
                  ]
                }
              ]
            }),
            push
          )
          .pipe(Effect.provideService(CheckRecorder, recorder), withEnv({ PATH: path }))
        const lines = yield* linesOf(file)
        // The push's Started, the first step's Started (its Ended found the file read-only), the push's Ended.
        const [pushStarted, , pushEnded] = lines
        assertTrue(
          lines.length === 3 &&
            pushStarted !== undefined &&
            CheckRecordLine.guards.Started(pushStarted) &&
            pushEnded !== undefined &&
            CheckRecordLine.guards.Ended(pushEnded) &&
            pushEnded.id === pushStarted.id,
          "expected the push's Started line, one step's, and the push's Ended line"
        )
        // One note a step: the first step's, which wrote no summary, and the second's.
        expect(A.map(pushEnded.turbo, (kept) => kept.counts)).toEqual([
          O.none(),
          O.some(TurboCounts.make({ attempted: 2, cached: 0, failed: 0 }))
        ])
      })
    )
  )

  it.effect("records the paths a check:changed run compared, each once and in order, on its Ended line", () =>
    inTree(
      {
        "package.json": json({ name: "root", workspaces: ["packages/*"] }),
        // The fixture /proc and the records the test reads are not the change.
        ".gitignore": ".proc/\n.records/\n",
        "turbo.json": json({ tasks: { check: {} } }),
        "packages/leaf/package.json": json({ name: "@x/leaf", scripts: { test: "true" } }),
        // A turbo of the test's own: `ls` selects the leaf, a run does nothing and passes.
        "bin/turbo": A.join(
          [
            "#!/bin/sh",
            'if [ "$1" = ls ]; then',
            `  printf '%s' '${json({ packages: { items: [{ name: "@x/leaf" }] } })}'`,
            "fi"
          ],
          "\n"
        )
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        expect((yield* repo.run("chmod", ["+x", repo.join(repo.root, "bin", "turbo")])).code).toBe(0)
        yield* onMain()
        expect((yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "main"])).code).toBe(0)
        // A tracked file changed and an untracked one added, as check:changed compares them with main.
        yield* repo.write(repo.join(repo.root, "packages/leaf/package.json"), json({ name: "@x/leaf" }))
        yield* repo.write(repo.join(repo.root, "packages/leaf/src/new.ts"), "export {}\n")
        const { recorder, file } = yield* recorderIn({})
        const path = yield* Config.String("PATH")
        vi.stubEnv("PATH", `${repo.join(repo.root, "bin")}:${path}`)
        yield* recorder
          .recorded(
            checkChanged({ base: O.none(), stage: "reached", args: [] }),
            RunStart.make({
              subject: RunSubject.cases.Changed.make({ base: O.none() }),
              args: [],
              where: O.some({ worktree: repo.root, commit: O.none() })
            })
          )
          .pipe(withEnv({}))
        const lines = yield* linesOf(file)
        expect(A.map(endedOf(lines), (line) => line.covered)).toEqual([
          O.some(CoveredPaths.make({ count: 2, paths: ["packages/leaf/package.json", "packages/leaf/src/new.ts"] }))
        ])
      }).pipe(Effect.scoped)
    )
  )

  it.effect("keeps the branch's paths against main for a run of the whole tree, read at its start", () =>
    inTree(
      {
        ".gitignore": ".proc/\n.records/\n",
        "docs/a.md": "a\n"
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        expect((yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "main"])).code).toBe(0)
        yield* repo.write(repo.join(repo.root, "docs/a.md"), "b\n")
        yield* repo.write(repo.join(repo.root, "docs/new.md"), "c\n")
        const { recorder, file } = yield* recorderIn({})
        yield* recorder.recorded(Effect.void, typesRun)
        const lines = yield* linesOf(file)
        expect(A.map(endedOf(lines), (line) => line.covered)).toEqual([
          O.some(CoveredPaths.make({ count: 2, paths: ["docs/a.md", "docs/new.md"] }))
        ])
      }).pipe(withEnv({}), Effect.scoped)
    )
  )

  it.live("notes the turbo run a run was stopped in, its counts unknown", () =>
    inTree(
      { ".turbo/runs/.keep": "" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const { recorder, file } = yield* recorderIn({})
        // A turbo of the test's own, first on PATH: it says it started, then waits until a signal ends it.
        const bin = repo.join(repo.root, "bin")
        yield* fs.makeDirectory(bin)
        const turbo = repo.join(bin, "turbo")
        const begun = repo.join(repo.root, "begun")
        yield* fs.writeFileString(turbo, `#!/bin/sh\ntrap 'exit 130' INT TERM\n: > "${begun}"\nsleep 30 &\nwait\n`)
        yield* fs.chmod(turbo, 0o755)
        const path = yield* Config.String("PATH")
        vi.stubEnv("PATH", `${bin}:${path}`)
        const fiber = yield* Effect.forkChild(
          recorder.recorded(checkRun(["turbo", "run", "check"]), typesRun).pipe(withEnv({}))
        )
        const started = fs.exists(begun).pipe(
          Effect.flatMap((there) => (there ? Effect.void : Effect.fail("not yet"))),
          Effect.retry({ times: 200, schedule: Schedule.spaced(Duration.millis(50)) })
        )
        yield* started
        yield* Fiber.interrupt(fiber)
        const lines = yield* linesOf(file)
        const ended = yield* Effect.fromOption(A.last(endedOf(lines)))
        expect(ended.outcome).toEqual(RunOutcome.cases.Interrupted.make({}))
        expect(A.map(ended.turbo, (kept) => [kept.words, kept.counts, kept.stopped])).toEqual([
          [["check"], O.none(), true]
        ])
      }).pipe(Effect.scoped)
    )
  )

  it.effect("keeps the last paths a run was told, and none for a run told nothing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { recorder, file } = yield* recorderIn({})
        yield* recorder.recorded(
          coverRecording(["b.ts", "a.md"]).pipe(Effect.andThen(coverRecording(["c.md"]))),
          typesRun
        )
        yield* recorder.recorded(Effect.void, typesRun)
        const lines = yield* linesOf(file)
        expect(A.map(endedOf(lines), (line) => line.covered)).toEqual([
          O.some(CoveredPaths.make({ count: 1, paths: ["c.md"] })),
          O.none()
        ])
        // Outside a recorded run it does nothing.
        yield* coverRecording(["d.ts"])
      }).pipe(withEnv({}), Effect.scoped)
    )
  )

  it.effect("records nothing inside a recording that measures it, or when turned off, on the runner too", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { recorder, folder } = yield* recorderIn({})
        const runs: ReadonlyArray<R.ReadonlyRecord<string, string>> = [
          { BEEP_CHECK_RECORDED_BY: "mi4x-1a2b" },
          { BEEP_CHECK_RECORD: "0" },
          { GITHUB_ACTIONS: "true", BEEP_CHECK_RECORDED_BY: "mi4x-1a2b" },
          { GITHUB_ACTIONS: "true", BEEP_CHECK_RECORD: "0" }
        ]
        const mark = yield* consoleMark
        yield* Effect.forEach(
          runs,
          (env) =>
            recorder
              .recorded(
                Effect.gen(function* () {
                  const recording = yield* CurrentRecording
                  assertNone(recording)
                }),
                typesRun
              )
              .pipe(withEnv(env)),
          { concurrency: 1, discard: true }
        )
        const there = yield* fs.exists(folder)
        expect(there).toBe(false)
        const [printed, errors] = yield* linesSince(mark)
        expect([...printed, ...errors]).toEqual([])
      })
    )
  )

  it.effect("keeps a label from BEEP_CHECK_LABEL and passes over one that is not a label with a sentence", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { recorder, file } = yield* recorderIn({})
        yield* recorder.recorded(Effect.void, typesRun).pipe(withEnv({ BEEP_CHECK_LABEL: "baseline-2026-12-05" }))
        const mark = yield* consoleMark
        yield* recorder.recorded(Effect.void, typesRun).pipe(withEnv({ BEEP_CHECK_LABEL: "Not A Label" }))
        const lines = yield* linesOf(file)
        expect(A.map(A.filter(lines, CheckRecordLine.guards.Started), (line) => line.label)).toEqual([
          O.some("baseline-2026-12-05"),
          O.none()
        ])
        const [, errors] = yield* linesSince(mark)
        expect(errors).toEqual([
          "BEEP_CHECK_LABEL=Not A Label is not a label (lower-case letters, digits and dashes, at most 64), so the run is recorded without one."
        ])
      })
    )
  )
})
