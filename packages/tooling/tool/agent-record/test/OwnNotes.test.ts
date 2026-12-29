/**
 * What a run of the capture notes for the next one, and what the command says of a run. Every session here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Clock from "effect/Clock"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as TestClock from "effect/testing/TestClock"

import { CapturedSessions } from "../src/CapturedSessions.schema.ts"
import { holdRun, learntFiles } from "../src/Learnt.task.ts"
import { leftLines } from "../src/OwnCapture.task.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { listPrivateModels, modelLine } from "./support/ModelLines.fixture.ts"
import { captureAt, captureCommand, listOwners } from "./support/OwnRun.fixture.ts"
import type { PlannedFails, PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import {
  machine,
  plannedAt,
  plant,
  plantBeside,
  runAt,
  taken,
  taking,
  transcriptOf
} from "./support/PlannedRun.fixture.ts"

/** An invented home folder with one repository enrolled, and a second folder of projects in it. */
const enrolledHome = Effect.gen(function* (): Effect.fn.Return<
  { readonly home: string; readonly projects: string; readonly older: string; readonly data: string },
  PlatformError.PlatformError,
  FileSystem.FileSystem | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const home = yield* fs.makeTempDirectoryScoped()
  const settings = `${home}/.config/agent-record`
  const projects = `${home}/.claude/projects`
  const older = `${home}/older`
  yield* fs.makeDirectory(older)
  yield* fs.makeDirectory(settings, { recursive: true })
  yield* fs.makeDirectory(projects, { recursive: true })
  yield* listPrivateModels(settings)
  yield* fs.writeFileString(
    `${settings}/enrollment.json`,
    '{"person":"octocat","machine":"invented","repositories":[{"repository":"invented/widgets","clones":["/work/widgets"]}]}'
  )
  return { home, projects, older, data: `${home}/.local/share/agent-record` }
})

/** Let a command find its settings in the invented home folder alone. */
const atHome = (home: string) =>
  Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: home }))

/** The sessions that the notes in a data folder say were taken, and those they say were held back. */
const notesIn = Effect.fnUntraced(function* (data: string): Effect.fn.Return<
  {
    readonly sessions: ReadonlyArray<string>
    readonly heldBack: ReadonlyArray<string>
    /** How many bytes the files of the sessions taken held together. */
    readonly size: number
  },
  PlannedFails,
  PlannedNeeds
> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(`${data}/captured.json`)
  const { sessions, heldBack } = yield* CapturedSessions.FromJson.decodeEffect(text)
  return {
    sessions: A.map(sessions, ({ session }) => session),
    heldBack: A.map(heldBack, ({ session }) => session),
    size: Num.sumAll(A.map(sessions, ({ stamp }) => Number(ByteSize.toBigInt(stamp.size))))
  }
})

const asked = '{"type":"user","cwd":"/work/widgets","message":{"content":"Go on."}}\n'

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("the notes of a run", (it) => {
  it.effect(
    "keep a session that was held back apart from what was taken, for the next daily run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      const held = yield* plant({ ...where, session: "s1" })
      // Only its sub-agent names a model, so nobody knows yet which one its own lines were written under.
      yield* fs.writeFileString(held, asked)
      yield* fs.utimes(held, 0, 0)
      yield* plantBeside({ transcript: held, name: "subagents/agent-a.jsonl", text: asked + modelLine() })
      yield* plant({ ...where, session: "s2" })
      const first = yield* runAt(where)
      deepStrictEqual(taken(first.own), ["s1", "s2"])
      const { sessions, heldBack } = yield* notesIn(where.data)
      deepStrictEqual([sessions, heldBack], [["s2"], ["s1"]])

      const hourly = yield* plannedAt({ ...where, wait: "1 hour" })
      deepStrictEqual([taken(hourly), hourly.plan.held], [[], 1])
      deepStrictEqual(leftLines(hourly), ["Sessions of yours that were held back before and did not change since: 1."])
      const daily = yield* plannedAt({ ...where, wait: "23 hours" })
      deepStrictEqual([taken(daily), daily.plan.held], [["s1"], 0])
    }, Effect.scoped)
  )

  it.effect(
    "hold back a session with a transcript that was replaced, removed or made unreadable after it was judged, and nothing of it is kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      const removed = yield* plant({ ...where, session: "s2" })
      yield* plant({ ...where, session: "s3" })
      const shut = yield* plant({ ...where, session: "s4" })
      const own = yield* plannedAt(where)
      // Another text of the same length and more: it was not judged.
      const replaced = yield* plant({ ...where, session: "s1", folder: "/work/widgets", turns: 1 })
      const text = yield* fs.readFileString(replaced)
      yield* fs.writeFileString(replaced, `${asked}${text}`)
      yield* fs.remove(removed)
      const loop = yield* plantBeside({ transcript: shut, name: "subagents/agent-a.jsonl", text: "" })
      yield* fs.remove(loop)
      yield* fs.symlink(loop, loop)
      const files = yield* taking({ own, data: where.data })
      deepStrictEqual(
        A.map(files, ([file]) => file),
        ["s3.jsonl"]
      )
      const { sessions, heldBack } = yield* notesIn(where.data)
      deepStrictEqual([sessions, heldBack], [["s3"], ["s1", "s2", "s4"]])
    }, Effect.scoped)
  )

  it.effect(
    "hold back a session with a line that was written anew after it was judged, though its length and its end are the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      const file = yield* plant({ ...where, session: "s1", turns: 40 })
      yield* plant({ ...where, session: "s2", turns: 40 })
      const own = yield* plannedAt(where)
      const text = yield* fs.readFileString(file)
      const other = Str.replace("Go on 0.", "Go up 0.")(text)
      yield* fs.writeFileString(file, other)
      deepStrictEqual([other === text, other.length === text.length, text.length > 4096], [false, true, true])
      const files = yield* taking({ own, data: where.data })
      deepStrictEqual(
        A.map(files, ([name]) => name),
        ["s2.jsonl"]
      )
      const { sessions, heldBack } = yield* notesIn(where.data)
      deepStrictEqual([sessions, heldBack], [["s2"], ["s1"]])
    }, Effect.scoped)
  )

  it.effect(
    "count the day as done only when no thread waits for the next run and every place could be looked at",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* machine()
      yield* plant({ ...where, session: "s0" })
      yield* runAt(where)
      const large = yield* plant({ ...where, session: "s1", hour: 25 })
      // An empty file of three GiB, more than one run takes.
      const beside = yield* plantBeside({ transcript: large, name: "large.bin", text: "" })
      yield* fs.truncate(beside, 3 * 1024 ** 3)
      yield* plant({ ...where, session: "s2", hour: 26 })
      const daily = yield* plannedAt(where)
      deepStrictEqual([taken(daily), daily.plan.later, daily.plan.isDaily], [["s1"], 1, true])
      yield* daily.note
      const next = yield* plannedAt({ ...where, wait: "1 hour" })
      deepStrictEqual([taken(next), next.plan.later, next.plan.isDaily], [["s2"], 0, true])

      const loop = path.join(where.projects, "-loop")
      yield* fs.symlink(loop, loop)
      const shut = yield* plannedAt({ ...where, wait: "1 hour" })
      yield* shut.note
      yield* fs.remove(loop)
      const looked = yield* plannedAt({ ...where, wait: "1 hour" })
      deepStrictEqual(looked.plan.isDaily, true)
      yield* looked.note
      const done = yield* plannedAt({ ...where, wait: "1 hour" })
      deepStrictEqual(done.plan.isDaily, false)
    }, Effect.scoped)
  )

  it.effect(
    "count as none when they are damaged, which the run says",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      yield* runAt(where)
      yield* fs.writeFileString(`${where.data}/captured.json`, "{")
      const { own, files } = yield* runAt({ ...where, wait: "1 hour" })
      deepStrictEqual([taken(own), files], [["s1"], []])
      deepStrictEqual(leftLines(own), [
        "The notes of earlier runs in captured.json were damaged, so every thread was looked at again."
      ])
      const noted = yield* notesIn(where.data)
      deepStrictEqual(noted.sessions, ["s1"])
    }, Effect.scoped)
  )

  it.effect(
    "leave out a session with a file that could not be described, which the run counts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      const transcript = yield* plant({ ...where, session: "s1" })
      yield* plant({ ...where, session: "s2" })
      const loop = yield* plantBeside({ transcript, name: "tool-results/loop.json", text: "" })
      yield* fs.remove(loop)
      yield* fs.symlink(loop, loop)
      const own = yield* plannedAt(where)
      deepStrictEqual(taken(own), ["s2"])
      deepStrictEqual(leftLines(own), ["Sessions of yours that wait because their files could not be listed: 1."])
    }, Effect.scoped)
  )
})

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("agents capture on a day and the hour after", (it) => {
  it.effect(
    "notes what it took, also when nothing was due, and still counts what it holds back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlannedFails | Effect.Error<ReturnType<typeof captureAt>>,
      PlannedNeeds | Exclude<Effect.Services<ReturnType<typeof captureAt>>, never>
    > {
      const fs = yield* FileSystem.FileSystem
      const { home, projects, older, data } = yield* enrolledHome
      const run = (wait: "1 day" | "1 hour") =>
        captureAt({ home, mine: ["/work/widgets"], copies: [older], wait }).pipe(
          atHome(home),
          withLines,
          Effect.map(({ lines }) => lines)
        )
      const long = yield* plant({ projects, session: "s1", turns: 2 })
      const short = yield* plant({ projects: older, session: "s1" })
      yield* run("1 day")
      const first = yield* notesIn(data)
      const sizes = yield* Effect.forEach([long, short], (file) => fs.stat(file), { concurrency: 1 })
      deepStrictEqual([first.sessions, first.size], [["s1"], Num.sumAll(A.map(sizes, ({ size }) => Number(size)))])
      // What stands in the older copy was captured already, so the session is due and gives nothing.
      yield* fs.remove(long)

      const waits = yield* plant({ projects, session: "s2" })
      yield* fs.writeFileString(waits, asked)
      const idle = yield* run("1 hour")
      deepStrictEqual(idle, [
        "No thread of yours is due, so nothing was captured. Sessions of the private launcher left out: 0. Sessions held back until a line names their model: 1."
      ])
      const second = yield* notesIn(data)
      deepStrictEqual([second.sessions, second.size], [["s1"], transcriptOf({ session: "s1" }).length])
    }, Effect.scoped)
  )
})

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("two agents capture at the same moment", (it) => {
  it.effect(
    "do not take one thread twice, though neither has anything new to learn",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlannedFails | Effect.Error<ReturnType<typeof captureAt>>,
      PlannedNeeds | Exclude<Effect.Services<ReturnType<typeof captureAt>>, never>
    > {
      const fs = yield* FileSystem.FileSystem
      const { home, projects, data } = yield* enrolledHome
      const owners = yield* listOwners({ folder: home, mine: ["/work/widgets"] })
      // The mark of a run is compared with the time the file system gives it, so the clock says the real one.
      const real = yield* TestClock.withLive(Clock.currentTimeMillis)
      yield* TestClock.setTime(real)
      const run = captureCommand(["--owners", owners, "--projects", projects]).pipe(atHome(home), Effect.result)
      yield* plant({ projects, session: "s1" })
      yield* run
      yield* plant({ projects, session: "s1", turns: 3, hour: 25 })
      const before = yield* fs.readDirectory(`${data}/outbox`)
      const both = yield* Effect.all([run, run], { concurrency: "unbounded" })
      const after = yield* fs.readDirectory(`${data}/outbox`)
      deepStrictEqual([before.length, after.length, A.filter(both, Result.isSuccess).length], [1, 2, 1])
      deepStrictEqual(
        A.map(A.getFailures(both), ({ message }) => Str.includes("Another run captures threads")(message)),
        [true]
      )
    }, Effect.scoped)
  )

  it.effect(
    "leave what was learnt to the later one, where it began while the first one slept over its readings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { projects, data } = yield* enrolledHome
      const { file, running } = yield* learntFiles(data)
      const real = yield* TestClock.withLive(Clock.currentTimeMillis)
      yield* TestClock.setTime(real)
      yield* plant({ projects, session: "s1" })
      const needs = yield* Effect.context<PlannedNeeds>()
      const { stillHeld } = yield* holdRun(data)
      // Right after its first check, which lets it save its readings, its mark is eleven minutes old.
      const asleep = Effect.gen(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
        const old = real / 1000 - 11 * 60
        const marks = yield* fs.readDirectory(running)
        yield* Effect.forEach(marks, (mark) => fs.utimes(`${running}/${mark}`, old, old), {
          concurrency: 1,
          discard: true
        })
        yield* holdRun(data)
      }).pipe(Effect.orDie, Effect.provideContext(needs))
      const checks = yield* Ref.make(0)
      const sleeping = stillHeld.pipe(
        Effect.tap(() =>
          Ref.updateAndGet(checks, Num.increment).pipe(Effect.flatMap((at) => (at === 1 ? asleep : Effect.void)))
        )
      )
      const late = yield* plannedAt({ projects, data, wait: 0, stillHeld: sleeping }).pipe(
        Effect.match({ onSuccess: () => "", onFailure: ({ message }) => message })
      )
      deepStrictEqual(
        [Str.includes("another one began")(late), yield* fs.exists(file), yield* Ref.get(checks)],
        [true, false, 1]
      )
    }, Effect.scoped)
  )
})
