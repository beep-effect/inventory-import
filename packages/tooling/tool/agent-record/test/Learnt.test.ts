/**
 * The file that keeps what was learnt of owners: two runs at once lose nothing of it, and the version before stays.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertNone, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import type { ViewStopped } from "@beep/agent-record/AgentRecordTool"

import { Learnt, LearntFolder } from "../src/Learnt.schema.ts"
import type { KeptLearnt, StillHeld } from "../src/Learnt.task.ts"
import { holdRun, learntFiles, readLearnt, saveLearnt } from "../src/Learnt.task.ts"

type Fails = PlatformError.PlatformError | S.SchemaError | ViewStopped
type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope

/** What a run knows that saw one repository. */
const saw = (folder: string): Learnt =>
  Learnt.make({
    folders: [
      LearntFolder.make({
        folder,
        remotes: ["git.example/x/own"],
        keptBy: [],
        isUnread: false,
        wasNameless: false
      })
    ]
  })

/** The folders in what is kept. */
const foldersIn = (kept: O.Option<KeptLearnt>): ReadonlyArray<string> =>
  O.match(kept, { onNone: () => [], onSome: ({ learnt }) => A.map(learnt.folders, ({ folder }) => folder) })

/** What one step of a run says: nothing, or why it stopped. */
const said = <R>(doing: Effect.Effect<void, Fails, R>): Effect.Effect<string, never, R> =>
  Effect.match(doing, { onSuccess: () => "", onFailure: ({ message }) => message })

const minute = 60_000

/** Leave the mark of a run that showed its last sign at this time, in milliseconds. */
const leaveMark = Effect.fnUntraced(function* ({
  data,
  number,
  at
}: {
  readonly data: string
  readonly number: number
  readonly at: number
}): Effect.fn.Return<void, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const { running } = yield* learntFiles(data)
  yield* fs.makeDirectory(running, { recursive: true })
  yield* fs.writeFileString(`${running}/${number}`, "")
  yield* fs.utimes(`${running}/${number}`, at / 1000, at / 1000)
})

/** Let minutes pass one by one, with time for a run to renew its mark in each. */
const minutesOn = Effect.fnUntraced(function* ({
  running,
  minutes
}: {
  readonly running: string
  readonly minutes: number
}): Effect.fn.Return<void, never, Needs> {
  const fs = yield* FileSystem.FileSystem
  yield* Effect.forEach(
    A.range(1, minutes),
    () => TestClock.adjust("1 minute").pipe(Effect.andThen(fs.stat(running)), Effect.orDie),
    { discard: true, concurrency: 1 }
  )
})

/**
 * Begin a run that looks at an old mark, and let another one take over right after that look.
 *
 * It gives what the late run says, and a check that the other one still holds.
 */
const lateRun = Effect.fnUntraced(function* ({
  data,
  takes
}: {
  readonly data: string
  readonly takes: Effect.Effect<{ readonly stillHeld: StillHeld }, ViewStopped, Needs>
}): Effect.fn.Return<{ readonly late: string; readonly held: Effect.Effect<string> }, never, Needs> {
  const fs = yield* FileSystem.FileSystem
  const needs = yield* Effect.context<Needs>()
  const other = yield* Ref.make<O.Option<StillHeld>>(O.none())
  const isFirstLook = yield* Ref.make(true)
  const taken = takes.pipe(
    Effect.flatMap(({ stillHeld }) => Ref.set(other, O.some(stillHeld))),
    Effect.when(Ref.getAndSet(isFirstLook, false)),
    Effect.orDie,
    Effect.provideContext(needs)
  )
  const meeting = FileSystem.FileSystem.of(
    Struct.assign(fs, { readFileString: (path: string) => fs.readFileString(path).pipe(Effect.tap(() => taken)) })
  )
  const late = yield* holdRun(data).pipe(
    Effect.asVoid,
    Effect.scoped,
    said,
    Effect.provideService(FileSystem.FileSystem, meeting)
  )
  const held = Ref.get(other).pipe(
    Effect.flatMap(O.match({ onNone: () => Effect.succeed("The other run did not begin."), onSome: said }))
  )
  return { late, held }
})

layer(NodeServices.layer)("what was learnt of owners", (it) => {
  it.effect(
    "stops the later of two runs that began with the same file, so that what the first one learnt stays",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const none = yield* readLearnt(data)
      assertNone(none)
      const first = yield* said(saveLearnt({ data, learnt: saw("/work/one"), before: none }))
      const second = yield* said(saveLearnt({ data, learnt: saw("/work/two"), before: none }))
      const both = yield* readLearnt(data)
      const third = yield* said(saveLearnt({ data, learnt: saw("/work/three"), before: both }))
      const fourth = yield* said(saveLearnt({ data, learnt: saw("/work/four"), before: both }))
      const last = yield* readLearnt(data)
      deepStrictEqual(A.map([first, second, third, fourth], Str.includes("while this one read the threads")), [
        false,
        true,
        false,
        true
      ])
      deepStrictEqual([foldersIn(both), foldersIn(last)], [["/work/one"], ["/work/three"]])
    })
  )

  it.effect(
    "lets no run start beside one that works, and passes over the mark that one left behind ten minutes ago",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { running } = yield* learntFiles(data)
      const holding = holdRun(data).pipe(Effect.asVoid, Effect.scoped, said)
      const beside = Effect.gen(function* (): Effect.fn.Return<string, ViewStopped, Needs> {
        yield* holdRun(data)
        // It goes on for longer than a silent mark counts.
        yield* minutesOn({ running, minutes: 15 })
        return yield* holding
      })
      const during = yield* Effect.scoped(beside)
      const after = yield* holding
      const now = yield* Clock.currentTimeMillis
      yield* leaveMark({ data, number: 3, at: now })
      yield* TestClock.adjust("9 minutes")
      const early = yield* holding
      yield* TestClock.adjust("2 minutes")
      const late = yield* holding
      const left = yield* fs.readDirectory(running)
      deepStrictEqual(
        [Str.includes("Another run captures")(during), after, Str.includes("Another run captures")(early), late, left],
        [true, "", true, "", ["4"]]
      )
    })
  )

  it.effect(
    "passes over a mark whose time is still to come by more than ten minutes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const holding = holdRun(data).pipe(Effect.asVoid, Effect.scoped, said)
      const now = yield* Clock.currentTimeMillis
      yield* leaveMark({ data, number: 1, at: now + 9 * minute })
      const near = yield* holding
      yield* leaveMark({ data, number: 1, at: now + 11 * minute })
      const far = yield* holding
      deepStrictEqual([Str.includes("Another run captures")(near), far], [true, ""])
    })
  )

  it.effect(
    "lets one of two runs go on that both saw the same old mark, and the other one leaves its mark alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { running } = yield* learntFiles(data)
      const now = yield* Clock.currentTimeMillis
      yield* leaveMark({ data, number: 9, at: now - 11 * minute })
      const between = Effect.gen(function* (): Effect.fn.Return<ReadonlyArray<string>, Fails, Needs> {
        const { late, held } = yield* lateRun({ data, takes: holdRun(data) })
        yield* minutesOn({ running, minutes: 15 })
        const third = yield* holdRun(data).pipe(Effect.asVoid, Effect.scoped, said)
        return [yield* held, late, third]
      })
      const [held, second = "", third = ""] = yield* Effect.scoped(between)
      const left = yield* fs.readDirectory(running)
      deepStrictEqual(
        [held, Str.includes("Another run captures")(second), Str.includes("Another run captures")(third), left],
        ["", true, true, ["10"]]
      )
    })
  )

  it.effect(
    "stops a run that saw an old mark, when a run after it is done and the one after that works",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { running } = yield* learntFiles(data)
      const now = yield* Clock.currentTimeMillis
      yield* leaveMark({ data, number: 1, at: now - 11 * minute })
      // Mark 2 is free again by the time the late run makes its own, since the third run removed it.
      const between = Effect.gen(function* (): Effect.fn.Return<ReadonlyArray<string>, Fails, Needs> {
        const { late, held } = yield* lateRun({
          data,
          takes: Effect.scoped(holdRun(data)).pipe(Effect.andThen(holdRun(data)))
        })
        return [yield* held, late]
      })
      const [held, late = ""] = yield* Effect.scoped(between)
      const isLeft = yield* fs.exists(`${running}/3`)
      deepStrictEqual([held, Str.includes("Another run captures")(late), isLeft], ["", true, true])
    })
  )

  it.effect(
    "leaves a mark that is made while it clears the old ones away",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { running } = yield* learntFiles(data)
      const now = yield* Clock.currentTimeMillis
      yield* leaveMark({ data, number: 1, at: now - 11 * minute })
      const needs = yield* Effect.context<Needs>()
      const looks = yield* Ref.make(0)
      // The run lists the marks to find the last one, to see that its own is the last, and to remove the others.
      const later = leaveMark({ data, number: 3, at: now }).pipe(
        Effect.when(Ref.updateAndGet(looks, Num.increment).pipe(Effect.map((look) => look === 3))),
        Effect.orDie,
        Effect.provideContext(needs)
      )
      const meeting = FileSystem.FileSystem.of(
        Struct.assign(fs, { readDirectory: (path: string) => Effect.andThen(later, fs.readDirectory(path)) })
      )
      const { stillHeld } = yield* holdRun(data).pipe(Effect.provideService(FileSystem.FileSystem, meeting))
      const after = yield* said(stillHeld)
      const left = yield* fs.readDirectory(running)
      deepStrictEqual([Str.includes("another one began")(after), A.sort(left, Order.String)], [true, ["2", "3"]])
    })
  )

  it.effect(
    "stops beside a run that renewed its mark while this one was held up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const now = yield* Clock.currentTimeMillis
      yield* leaveMark({ data, number: 1, at: now })
      const needs = yield* Effect.context<Needs>()
      const heldUp = TestClock.adjust("11 minutes").pipe(
        Effect.andThen(leaveMark({ data, number: 1, at: now + 11 * minute })),
        Effect.orDie,
        Effect.provideContext(needs)
      )
      const slow = FileSystem.FileSystem.of(
        Struct.assign(fs, { readDirectory: (path: string) => Effect.andThen(heldUp, fs.readDirectory(path)) })
      )
      const answer = yield* holdRun(data).pipe(
        Effect.asVoid,
        Effect.scoped,
        Effect.provideService(FileSystem.FileSystem, slow),
        said
      )
      deepStrictEqual(Str.includes("Another run captures")(answer), true)
    })
  )

  it.effect(
    "begins at once after a run that is done",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      // The disk gives a written file the time of day, so the run needs it too.
      const now = yield* TestClock.withLive(Clock.currentTimeMillis)
      yield* TestClock.setTime(now)
      const holding = holdRun(data).pipe(Effect.asVoid, Effect.scoped, said)
      const both = yield* Effect.all([holding, holding], { concurrency: 1 })
      deepStrictEqual(both, ["", ""])
    })
  )

  it.effect(
    "stops a run once a later one began, and leaves the later one's mark as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { running } = yield* learntFiles(data)
      const slept = Effect.gen(function* (): Effect.fn.Return<ReadonlyArray<string>, Fails, Needs> {
        const { stillHeld } = yield* holdRun(data)
        const before = yield* said(stillHeld)
        yield* leaveMark({ data, number: 2, at: 1_000_000 })
        // Time enough for the first run to renew its mark, if it took this one for its own.
        yield* minutesOn({ running, minutes: 5 })
        return [before, yield* said(stillHeld)]
      })
      const [before, after = ""] = yield* Effect.scoped(slept)
      const { mtime } = yield* fs.stat(`${running}/2`)
      const left = yield* fs.readFileString(`${running}/2`)
      deepStrictEqual(
        [before, Str.includes("another one began")(after), left, O.map(mtime, (at) => at.getTime())],
        ["", true, "", O.some(1_000_000)]
      )
    })
  )

  it.effect(
    "counts only marks that a run can have made, whatever else lies beside them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { running } = yield* learntFiles(data)
      yield* fs.makeDirectory(running)
      yield* Effect.forEach(
        ["Infinity", "1e3", "007", "0", "-5", "2.5"],
        (name) => fs.writeFileString(`${running}/${name}`, ""),
        { discard: true, concurrency: 1 }
      )
      const holds = yield* holdRun(data).pipe(Effect.asVoid, said)
      const isFirst = yield* fs.exists(`${running}/1`)
      const beside = yield* Effect.map(fs.readDirectory(running), A.sort(Order.String))
      const second = yield* holdRun(data).pipe(Effect.asVoid, Effect.scoped, said)
      deepStrictEqual([holds, isFirst, Str.includes("Another run")(second)], ["", true, true])
      deepStrictEqual(beside, ["-5", "0", "007", "1", "1e3", "2.5", "Infinity"])
    })
  )

  it.effect(
    "stays in the version before beside it, which only a change replaces",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { file, previous } = yield* learntFiles(data)
      const learns = Effect.fnUntraced(function* (
        folder: string
      ): Effect.fn.Return<void, Fails, FileSystem.FileSystem | Path.Path> {
        const before = yield* readLearnt(data)
        yield* saveLearnt({ data, learnt: saw(folder), before })
      })
      yield* learns("/work/one")
      yield* learns("/work/two")
      yield* learns("/work/two")
      yield* fs.copyFile(previous, file)
      const kept = yield* readLearnt(data)
      const { mode } = yield* fs.stat(previous)
      deepStrictEqual([foldersIn(kept), mode & 0o777], [["/work/one"], 0o600])
    })
  )
})
