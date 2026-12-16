/**
 * `check baseline` (`CheckBaseline.schema.ts`, `CheckBaseline.command.ts`) with a launch of the test's own, so no
 * check runs: it refuses, in one sentence, a push case without a commit, a worktree with changes, the one-file case
 * off origin/main and more copies than worktrees; it plans a warm-up before a warm case; its dry mode prints each run
 * and how long they would take and starts nothing; and the one-file case puts the file's bytes back after a run and
 * after an interrupted one.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"

import { Repo } from "../src/Repo.service.ts"
import type { BaselineLaunch } from "../src/commands/Check/CheckBaseline.command.ts"
import { checkBaseline } from "../src/commands/Check/CheckBaseline.command.ts"
import type { BaselineChild } from "../src/commands/Check/CheckBaseline.schema.ts"
import {
  BaselineRequest,
  baselineFile,
  baselineRefusal,
  baselineRounds
} from "../src/commands/Check/CheckBaseline.schema.ts"
import {
  CheckRecordLine,
  CheckRecordText,
  CpuUsage,
  MemoryUsage,
  RecordId,
  RunLabel,
  RunOutcome,
  RunSubject
} from "../src/commands/Check/CheckRecord.schema.ts"
import { CheckRecorder } from "../src/commands/Check/CheckRecorder.service.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { inGitTree } from "./support/tree.ts"

/** A request of the test's: one run of a case, one copy, today's label, no ref, this worktree. */
const request = (fields: Partial<BaselineRequest.Encoded> & Pick<BaselineRequest.Encoded, "case">) =>
  BaselineRequest.make({
    case: fields.case,
    runs: fields.runs ?? 1,
    atOnce: fields.atOnce ?? 1,
    label: RunLabel.make(fields.label ?? "baseline-2026-12-05"),
    ref: O.fromUndefinedOr(fields.ref),
    worktrees: fields.worktrees ?? []
  })

/** What a clean worktree on origin/main reads as. */
const clean = { dirty: [], offMain: [] }

describe("check baseline's refusals", () => {
  it("refuses a push case without a commit, and a commit on a check case", () => {
    expect(baselineRefusal({ request: request({ case: "push-code" }), ...clean })).toEqual(
      O.some("push-code needs --ref <commit>: the commit ci preflight checks, which is never pushed.")
    )
    expect(baselineRefusal({ request: request({ case: "warm", ref: "abc" }), ...clean })).toEqual(
      O.some("--ref is for push-code and push-document; warm takes none.")
    )
    assertNone(baselineRefusal({ request: request({ case: "push-document", ref: "abc", atOnce: 2 }), ...clean }))
  })

  it("refuses more copies at once than worktrees, a worktree with changes, and the one-file case off origin/main", () => {
    expect(
      baselineRefusal({ request: request({ case: "warm", atOnce: 4, worktrees: ["/a", "/b"] }), ...clean })
    ).toEqual(O.some("--at-once 4 for warm needs as many worktrees, one a copy; --worktrees gave 2."))
    expect(baselineRefusal({ request: request({ case: "warm" }), dirty: ["this worktree"], offMain: [] })).toEqual(
      O.some("this worktree has changes (git status --porcelain); a baseline runs on a clean worktree.")
    )
    expect(
      baselineRefusal({ request: request({ case: "changed-one-file" }), dirty: [], offMain: ["this worktree"] })
    ).toEqual(
      O.some(
        "changed-one-file counts a one-file change from origin/main, and the HEAD of this worktree is not origin/main."
      )
    )
    assertNone(baselineRefusal({ request: request({ case: "warm" }), dirty: [], offMain: ["this worktree"] }))
  })

  it("refuses a warm label too long to take -warmup, and takes one that just fits", () => {
    const fits = `baseline-${Str.repeat(48)("a")}`
    const long = `${fits}a`
    expect(baselineRefusal({ request: request({ case: "warm", label: long }), ...clean })).toEqual(
      O.some(`--label ${long} is too long for warm, whose warm-up adds -warmup; give at most 57 characters.`)
    )
    assertNone(baselineRefusal({ request: request({ case: "warm", label: fits }), ...clean }))
    expect(baselineRounds({ request: request({ case: "warm", label: fits }), here: "/w" })[0]?.[0]?.label).toBe(
      `${fits}-warmup`
    )
  })
})

describe("check baseline's rounds", () => {
  it("runs one warm-up round first for a warm case, under its own label, and a copy in each worktree", () => {
    const rounds = baselineRounds({
      request: request({ case: "warm", runs: 2, atOnce: 2, worktrees: ["/a", "/b"] }),
      here: "/here"
    })
    expect(
      A.map(rounds, (round) => A.map(round, (child) => [child.round, child.cwd, child.warmup, child.label]))
    ).toEqual([
      [
        [1, "/a", true, "baseline-2026-12-05-warmup"],
        [1, "/b", true, "baseline-2026-12-05-warmup"]
      ],
      [
        [2, "/a", false, "baseline-2026-12-05"],
        [2, "/b", false, "baseline-2026-12-05"]
      ],
      [
        [3, "/a", false, "baseline-2026-12-05"],
        [3, "/b", false, "baseline-2026-12-05"]
      ]
    ])
  })

  it("gives each round of the one-file case its own line, and a push case its preflight of the commit", () => {
    const changed = A.flatten(
      baselineRounds({ request: request({ case: "changed-one-file", runs: 2 }), here: "/here" })
    )
    expect(A.map(changed, (child) => [child.words, child.edit])).toEqual([
      [["run", "check:changed"], O.some("// baseline 1")],
      [["run", "check:changed"], O.some("// baseline 2")]
    ])
    const push = A.flatten(baselineRounds({ request: request({ case: "push-code", ref: "abc" }), here: "/here" }))
    expect(A.map(push, (child) => child.words)).toEqual([["run", "beep", "ci", "preflight", "--stage", "first", "abc"]])
  })
})

/** The file the one-file case edits, as the test's tree holds it. */
const original = "export const bucket = 1\n"

/** A tree with the one-file case's file, committed on main, with origin/main where HEAD is. */
const baselineTree = R.singleton(baselineFile, original)

/** Points origin/main at HEAD, so the tree stands where the one-file case counts from. */
const atOriginMain = Effect.gen(function* () {
  const repo = yield* Repo
  yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "HEAD"])
})

/** A launch that keeps each child it is given and what the edited file held while it ran, and passes. */
const keepingLaunch = Effect.gen(function* () {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const seen = yield* Ref.make<ReadonlyArray<{ readonly child: BaselineChild; readonly file: string }>>([])
  const launch: BaselineLaunch = (child) =>
    fs.readFileString(repo.join(child.cwd, baselineFile)).pipe(
      Effect.orDie,
      Effect.flatMap((file) => Ref.update(seen, A.append({ child, file }))),
      Effect.as(0)
    )
  return { seen, launch }
})

describe("the baseline command", () => {
  it.effect("prints each run and how long they would take with --dry, and starts nothing", () =>
    inGitTree(
      baselineTree,
      Effect.gen(function* () {
        yield* atOriginMain
        const { seen, launch } = yield* keepingLaunch
        const mark = yield* consoleMark
        yield* checkBaseline({ request: request({ case: "warm", runs: 2 }), dry: true, launch })
        const [printed] = yield* linesSince(mark)
        const text = A.map(printed, String)
        expect(text[0]).toBe(
          "check baseline warm, labelled baseline-2026-12-05: 3 rounds one after another, 1 run in each. Nothing is started (--dry)."
        )
        expect(text[1]).toMatch(/^ {2}round 1 \(warm-up\): bun run check in .*, label baseline-2026-12-05-warmup$/)
        expect(A.last(text)).toEqual(
          O.some(
            "Each round takes about 5m (the plan's estimate: this host has recorded no run of the case that passed), so about 15m in all, longer when its copies share the host."
          )
        )
        const started = yield* Ref.get(seen)
        expect(started).toEqual([])
      })
    )
  )

  it.effect("estimates a round from the recorded runs of the case that passed, never one that ended early", () =>
    inGitTree(
      baselineTree,
      Effect.gen(function* () {
        yield* atOriginMain
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const start = DateTime.makeUnsafe(Date.UTC(2026, 11, 5, 2, 0))
        // A warm run that passed in 4 minutes, and one interrupted after 10 seconds.
        const run = (ran: { readonly id: string; readonly seconds: number; readonly outcome: RunOutcome }) => [
          CheckRecordLine.cases.Started.make({
            v: 1,
            id: RecordId.make(ran.id),
            pid: 100,
            startTicks: O.none(),
            host: "test",
            ci: false,
            label: O.none(),
            subject: RunSubject.cases.Tier.make({ tier: "loop" }),
            worktree: repo.root,
            commit: O.none(),
            args: [],
            at: start,
            beside: 0,
            load: O.none()
          }),
          CheckRecordLine.cases.Ended.make({
            v: 1,
            id: RecordId.make(ran.id),
            at: DateTime.addDuration(start, Duration.seconds(ran.seconds)),
            outcome: ran.outcome,
            cpu: CpuUsage.cases.NotMeasured.make({ reason: "a test" }),
            memory: MemoryUsage.cases.NotMeasured.make({ reason: "a test" }),
            host: O.none(),
            besideMost: 0,
            turbo: []
          })
        ]
        const lines = [
          ...run({ id: "p-1", seconds: 240, outcome: RunOutcome.cases.Passed.make({}) }),
          ...run({ id: "i-1", seconds: 10, outcome: RunOutcome.cases.Interrupted.make({}) })
        ]
        // Under .git, so the worktree stays clean for the baseline's refusal of one with changes.
        const folder = repo.join(repo.root, ".git", "records")
        yield* fs.makeDirectory(folder, { recursive: true })
        const written = yield* Effect.forEach(lines, (line) => CheckRecordText.encodeEffect(line), {
          concurrency: 1
        })
        yield* fs.writeFileString(repo.join(folder, "test.ndjson"), `${A.join(written, "\n")}\n`)
        const built = yield* Layer.build(CheckRecorder.layerAt({ folder, host: "test" }))
        const { launch } = yield* keepingLaunch
        const mark = yield* consoleMark
        yield* checkBaseline({ request: request({ case: "warm", runs: 1 }), dry: true, launch }).pipe(
          Effect.provideService(CheckRecorder, Context.get(built, CheckRecorder))
        )
        const [printed] = yield* linesSince(mark)
        expect(A.last(A.map(printed, String))).toEqual(
          O.some(
            "Each round takes about 4m (the median of 1 recorded run of the case on this host that passed), so about 8m in all, longer when its copies share the host."
          )
        )
      }).pipe(Effect.scoped)
    )
  )

  it.effect("refuses a worktree with changes before it starts anything", () =>
    inGitTree(
      baselineTree,
      Effect.gen(function* () {
        yield* atOriginMain
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        yield* fs.writeFileString(repo.join(repo.root, "notes.md"), "a change\n")
        const { seen, launch } = yield* keepingLaunch
        const refused = yield* Effect.flip(checkBaseline({ request: request({ case: "warm" }), dry: false, launch }))
        expect(refused.message).toBe(
          "this worktree has changes (git status --porcelain); a baseline runs on a clean worktree."
        )
        const started = yield* Ref.get(seen)
        expect(started).toEqual([])
      })
    )
  )

  it.effect("appends a line to the one file while each run goes, and puts the file's bytes back after", () =>
    inGitTree(
      baselineTree,
      Effect.gen(function* () {
        yield* atOriginMain
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const { seen, launch } = yield* keepingLaunch
        const mark = yield* consoleMark
        yield* checkBaseline({ request: request({ case: "changed-one-file", runs: 2 }), dry: false, launch })
        const runs = yield* Ref.get(seen)
        expect(A.map(runs, (run) => run.file)).toEqual([`${original}\n// baseline 1\n`, `${original}\n// baseline 2\n`])
        const after = yield* fs.readFileString(repo.join(repo.root, baselineFile))
        expect(after).toBe(original)
        const [printed] = yield* linesSince(mark)
        expect(A.take(A.map(printed, String), 4)).toEqual([
          "host: its load could not be read",
          "round 1: passed",
          "host: its load could not be read",
          "round 2: passed"
        ])
      })
    )
  )

  it.effect("puts the file's bytes back when the run is interrupted", () =>
    inGitTree(
      baselineTree,
      Effect.gen(function* () {
        yield* atOriginMain
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const file = repo.join(repo.root, baselineFile)
        const editing = yield* Deferred.make<string>()
        const launch: BaselineLaunch = () =>
          fs.readFileString(file).pipe(
            Effect.orDie,
            Effect.flatMap((text) => Deferred.succeed(editing, text)),
            Effect.andThen(Effect.never)
          )
        const fiber = yield* Effect.forkChild(
          checkBaseline({ request: request({ case: "changed-one-file" }), dry: false, launch })
        )
        const during = yield* Deferred.await(editing)
        expect(during).toBe(`${original}\n// baseline 1\n`)
        yield* Fiber.interrupt(fiber)
        const after = yield* fs.readFileString(file)
        expect(after).toBe(original)
      })
    )
  )
})
