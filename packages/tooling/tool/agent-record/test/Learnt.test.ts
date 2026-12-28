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
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import type { ViewStopped } from "@beep/agent-record/AgentRecordTool"

import { Learnt, LearntFolder } from "../src/Learnt.schema.ts"
import type { KeptLearnt } from "../src/Learnt.task.ts"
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
        keptBy: O.none(),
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
        yield* Effect.forEach(
          A.range(1, 15),
          () => TestClock.adjust("1 minute").pipe(Effect.andThen(fs.stat(running)), Effect.orDie),
          { discard: true, concurrency: 1 }
        )
        return yield* holding
      })
      const during = yield* Effect.scoped(beside)
      const after = yield* holding
      yield* fs.writeFileString(running, "")
      const now = yield* Clock.currentTimeMillis
      yield* fs.utimes(
        running,
        DateTime.toDateUtc(DateTime.makeUnsafe(now)),
        DateTime.toDateUtc(DateTime.makeUnsafe(now))
      )
      yield* TestClock.adjust("9 minutes")
      const early = yield* holding
      yield* TestClock.adjust("2 minutes")
      const late = yield* holding
      const left = yield* fs.exists(running)
      deepStrictEqual(
        [Str.includes("Another run captures")(during), after, Str.includes("Another run captures")(early), late, left],
        [true, "", true, "", false]
      )
    })
  )

  it.effect(
    "passes over a mark whose time is still to come by more than ten minutes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { running } = yield* learntFiles(data)
      const holding = holdRun(data).pipe(Effect.asVoid, Effect.scoped, said)
      const now = yield* Clock.currentTimeMillis
      const ahead = (minutes: number) => now / 1000 + minutes * 60
      yield* fs.writeFileString(running, "")
      yield* fs.utimes(running, ahead(9), ahead(9))
      const near = yield* holding
      yield* fs.utimes(running, ahead(11), ahead(11))
      const far = yield* holding
      deepStrictEqual([Str.includes("Another run captures")(near), far], [true, ""])
    })
  )

  it.effect(
    "stops a run whose mark another run took meanwhile, and leaves that mark as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { running } = yield* learntFiles(data)
      const slept = Effect.gen(function* (): Effect.fn.Return<ReadonlyArray<string>, Fails, Needs> {
        const { stillHeld } = yield* holdRun(data)
        const before = yield* said(stillHeld)
        yield* fs.writeFileString(running, "another run")
        yield* fs.utimes(running, 1000, 1000)
        // Time enough for the first run to renew its mark, if it took this one for its own.
        yield* Effect.forEach(
          A.range(1, 5),
          () => TestClock.adjust("1 minute").pipe(Effect.andThen(fs.stat(running)), Effect.orDie),
          { discard: true, concurrency: 1 }
        )
        return [before, yield* said(stillHeld)]
      })
      const [before, after = ""] = yield* Effect.scoped(slept)
      const { mtime } = yield* fs.stat(running)
      const left = yield* fs.readFileString(running)
      deepStrictEqual(
        [before, Str.includes("another one began")(after), left, O.map(mtime, (at) => at.getTime())],
        ["", true, "another run", O.some(1_000_000)]
      )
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
