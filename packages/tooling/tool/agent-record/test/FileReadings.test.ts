/**
 * What a run keeps of each transcript it read: the next run opens only the files that changed. Every session is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertNone, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as TestClock from "effect/testing/TestClock"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { ClientName, ClientOwner, MineOwner, OwnerList } from "@beep/agent-record-model/Owner"
import { Placement } from "@beep/agent-record-model/Placement"

import type { ReadParts } from "../src/ClaudeThreads.task.ts"
import { readClaudeParts } from "../src/ClaudeThreads.task.ts"
import { FileRead } from "../src/FileReadings.schema.ts"
import type { FileReadings } from "../src/FileReadings.task.ts"
import { keepReadings, readAnew, readBy } from "../src/FileReadings.task.ts"
import { runOutcomeReader } from "../src/Outcomes.task.ts"
import { Shown } from "../src/ThreadSigns.rules.ts"
import { modelLine, privateModels } from "./support/ModelLines.fixture.ts"
import { opened } from "./support/Workshop.fixture.ts"

type Fails = PlatformError.PlatformError | S.SchemaError | SourceUnreadable
type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope

/** Readings that note each file that had to be opened. */
const noted = Effect.fnUntraced(function* (
  readings: FileReadings
): Effect.fn.Return<{ readonly readings: FileReadings; readonly opened: Ref.Ref<ReadonlyArray<string>> }> {
  const opened = yield* Ref.make<ReadonlyArray<string>>([])
  const note = (at: string) => Ref.update(opened, A.append(at))
  return {
    opened,
    readings: {
      madeBy: readings.madeBy,
      model: (at) => readings.model({ ...at, read: Effect.andThen(note(`model ${at.file}`), at.read) }),
      looked: (at) => readings.looked({ ...at, read: Effect.andThen(note(`looked ${at.file}`), at.read) }),
      read: (at) => readings.read({ ...at, read: Effect.andThen(note(`read ${at.file}`), at.read) })
    }
  }
})

/** Whether the first model of a file was asked for, or taken from an earlier run. */
const asks = Effect.fnUntraced(function* (at: {
  readonly folder: string
  readonly file: string
  readonly madeBy?: string
}): Effect.fn.Return<boolean, Fails, Needs> {
  const { readings, save } = yield* keepReadings({ folder: at.folder, madeBy: at.madeBy ?? "these rules" })
  const { opened, readings: watched } = yield* noted(readings)
  yield* watched.model({ file: at.file, read: Effect.succeedSome(false) })
  // Asked twice in one run, it is read once.
  yield* watched.model({ file: at.file, read: Effect.succeedSome(false) })
  yield* save
  const files = yield* Ref.get(opened)
  return A.isReadonlyArrayNonEmpty(files)
})

/** What does not depend on how it was read, without the class of a set. */
const told = (read: ReadParts) => Struct.assign(read, { transcripts: A.fromIterable(read.transcripts) })

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("what was read of a transcript", (it) => {
  it.effect(
    "is taken from an earlier run until the file changes, the rules change or it does not open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const folder = path.join(root, "readings")
      const file = path.join(root, "one.jsonl")
      yield* fs.writeFileString(file, "a\n")
      const first = yield* asks({ folder, file })
      const again = yield* asks({ folder, file })
      yield* fs.writeFileString(file, "b\n", { flag: "a" })
      const grown = yield* asks({ folder, file })
      yield* fs.utimes(file, 1, 1)
      const touched = yield* asks({ folder, file })
      const otherwise = yield* asks({ folder, file, madeBy: "other rules" })
      const kept = yield* fs.readDirectory(folder)
      yield* Effect.forEach(kept, (name) => fs.writeFileString(path.join(folder, name), "{"), { concurrency: 1 })
      const damaged = yield* asks({ folder, file, madeBy: "other rules" })
      const mended = yield* asks({ folder, file, madeBy: "other rules" })
      deepStrictEqual(
        { first, again, grown, touched, otherwise, damaged, mended },
        { first: true, again: false, grown: true, touched: true, otherwise: true, damaged: true, mended: false }
      )
      const { mode } = yield* fs.stat(path.join(folder, A.join(kept, "")))
      strictEqual(mode & 0o777, 0o600)
    })
  )

  it.effect(
    "is not kept where the file cannot be read, and goes with a file that is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const folder = path.join(root, "readings")
      const missing = path.join(root, "gone.jsonl")
      const first = yield* asks({ folder, file: missing })
      const again = yield* asks({ folder, file: missing })
      const file = path.join(root, "one.jsonl")
      yield* fs.writeFileString(file, "a\n")
      yield* asks({ folder, file })
      // A run that does not find the file any more keeps nothing of it.
      const { save } = yield* keepReadings({ folder, madeBy: "these rules" })
      yield* save
      const back = yield* asks({ folder, file })
      deepStrictEqual({ first, again, back }, { first: true, again: true, back: true })
    })
  )

  it.effect(
    "is kept as a long run goes on, also of a run that is cut short",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const folder = path.join(root, "readings")
      const files = A.map(["one", "two", "three"], (name) => path.join(root, `${name}.jsonl`))
      yield* Effect.forEach(files, (file) => fs.writeFileString(file, "a\n"), { concurrency: 1 })
      const { readings } = yield* keepReadings({ folder, madeBy: "these rules" })
      yield* Effect.forEach(
        files,
        (file) => readings.model({ file, read: Effect.as(TestClock.adjust("3 minutes"), O.some(false)) }),
        { concurrency: 1 }
      )
      // The third one was read after the last time that the run kept something.
      const asked = yield* Effect.forEach(files, (file) => asks({ folder, file }), { concurrency: 1 })
      deepStrictEqual(asked, [false, true, true])
    })
  )

  it.effect(
    "gives the same threads as the files do, and opens only what changed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof readClaudeParts>> | Fails,
      Effect.Services<ReturnType<typeof readClaudeParts>> | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const projects = path.join(root, "projects")
      const folder = path.join(root, "readings")
      const said = (words: string) =>
        `{"type":"user","timestamp":"2031-01-01T00:00:00.000Z","cwd":"${root}","message":{"content":"${words}"}}\n`
      const files = {
        "plain.jsonl": `${said("Fix the menu")}${modelLine()}`,
        "waits.jsonl": said("No model yet"),
        "closed.jsonl": `${said("Not to be kept")}${modelLine("private/one")}`,
        "after.jsonl": `{"type":"user","forkedFrom":{"sessionId":"closed"},"message":{"content":"on"}}\n${modelLine()}`
      }
      yield* fs.makeDirectory(path.join(projects, "-work"), { recursive: true })
      yield* Effect.forEach(
        R.toEntries(files),
        ([name, lines]) => fs.writeFileString(path.join(projects, "-work", name), lines),
        { concurrency: 1 }
      )
      const list = OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders: [root] }] })
      const run = Effect.fnUntraced(function* (): Effect.fn.Return<
        { readonly read: ReadParts; readonly opened: ReadonlyArray<string> },
        Effect.Error<ReturnType<typeof readClaudeParts>> | Fails,
        Effect.Services<ReturnType<typeof readClaudeParts>>
      > {
        const { readings, save } = yield* keepReadings({ folder, madeBy: "these rules" })
        const { opened, readings: watched } = yield* noted(readings)
        const read = yield* readClaudeParts({
          projects: [projects],
          list,
          models: privateModels,
          home: root,
          readings: watched
        })
        yield* save
        const files = yield* Ref.get(opened)
        return { read, opened: files }
      })
      const anew = yield* readClaudeParts({
        projects: [projects],
        list,
        models: privateModels,
        home: root,
        readings: Struct.assign(readAnew, { madeBy: O.some("these rules") })
      })
      const first = yield* run()
      const second = yield* run()
      deepStrictEqual(told(first.read), told(anew))
      deepStrictEqual(told(second.read), told(anew))
      deepStrictEqual([anew.withheld, anew.waiting, anew.parts.length], [2, 1, 1])
      strictEqual(A.isReadonlyArrayNonEmpty(first.opened), true)
      deepStrictEqual(second.opened, [])
      const plain = path.join(projects, "-work/plain.jsonl")
      yield* fs.writeFileString(plain, said("And the footer"), { flag: "a" })
      const third = yield* run()
      deepStrictEqual(third.opened, [`model ${plain}`, `read ${plain}`])
    })
  )

  it.effect(
    "holds nothing of a session whose private model comes long after its first lines, and what it opened still counts",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof readClaudeParts>> | Fails,
      Effect.Services<ReturnType<typeof readClaudeParts>> | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const projects = path.join(root, "projects")
      const [own, theirs] = [path.join(root, "own"), path.join(root, "theirs")]
      yield* Effect.forEach(
        [path.join(projects, "-work"), own, theirs],
        (at) => fs.makeDirectory(at, { recursive: true }),
        { concurrency: 1 }
      )
      const said = (words: string) => `{"type":"user","cwd":"${own}","message":{"content":"${words}"}}\n`
      // Longer than what is read of a file at once, so the private model stands in a later piece than all before it.
      const long = `{"type":"progress","text":"${Str.repeat(17 * 1024 * 1024)("x")}"}\n`
      const copy = [
        '{"type":"derived-from","sessions":[{"id":"source","via":"fork"}]}\n',
        said("Not to be kept"),
        modelLine(),
        opened({ file: path.join(theirs, "a.md"), session: "copy" }),
        long,
        modelLine("private/one")
      ]
      yield* fs.writeFileString(path.join(projects, "-work/source.jsonl"), said("Fix the menu") + modelLine())
      yield* fs.writeFileString(path.join(projects, "-work/copy.jsonl"), A.join(copy, ""))
      const kept = yield* Ref.make<ReadonlyArray<readonly [string, FileRead]>>([])
      const readings: FileReadings = Struct.assign(readAnew, {
        read: (at: Parameters<FileReadings["read"]>[0]) =>
          Effect.tap(at.read, (got) => Ref.update(kept, A.append([path.basename(at.file), got] as const)))
      })
      const acme = ClientOwner.make({ name: ClientName.make("acme") })
      const list = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [own] },
          { owner: acme, folders: [theirs] }
        ]
      })
      const { parts, withheld } = yield* readClaudeParts({
        projects: [projects],
        list,
        models: privateModels,
        home: root,
        readings
      })
      const all = yield* Ref.get(kept)
      const ofCopy = A.filter(all, ([name]) => name === "copy.jsonl")
      const nothing = FileRead.make({ shown: Shown.sum([]), beginning: O.none(), isPrivate: true })
      deepStrictEqual(ofCopy, [["copy.jsonl", nothing]])
      const placed = A.map(parts, ({ session, signs }) => [session, Placement.decide([signs]).rule])
      deepStrictEqual([withheld, placed], [1, [["source", "ClientFiles"]]])
    })
  )
})

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("what transcripts are read by", (it) => {
  type GitFails = Effect.Error<ReturnType<typeof runOutcomeReader>> | PlatformError.PlatformError
  type GitNeeds = Effect.Services<ReturnType<typeof runOutcomeReader>>

  it.effect(
    "changes with its package, one that it needs and the list, and is not known while those have changes of their own",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof readBy>> | GitFails,
      Effect.Services<ReturnType<typeof readBy>> | GitNeeds | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const top = yield* fs.makeTempDirectoryScoped()
      const git = (...args: ReadonlyArray<string>) =>
        runOutcomeReader({
          program: "git",
          cwd: top,
          args: ["-c", "user.name=t", "-c", "user.email=t@t.example", "-c", "commit.gpgsign=false", ...args]
        })
      const write = Effect.fnUntraced(function* (at: {
        readonly file: string
        readonly text: string
      }): Effect.fn.Return<void, PlatformError.PlatformError> {
        const file = path.join(top, at.file)
        yield* fs.makeDirectory(path.dirname(file), { recursive: true })
        yield* fs.writeFileString(file, at.text)
      })
      const commit = Effect.fnUntraced(function* (at: {
        readonly file: string
        readonly text: string
      }): Effect.fn.Return<void, GitFails, GitNeeds> {
        yield* write(at)
        yield* git("add", "packages")
        yield* git("commit", "-m", "one")
      })
      yield* git("init")
      // The reader needs one package, which needs another. Nobody needs the last.
      yield* write({
        file: "packages/reads/package.json",
        text: '{"dependencies":{"@x/needed":"workspace:*","y":"1"}}'
      })
      yield* write({ file: "packages/needed/package.json", text: '{"dependencies":{"@x/deep":"workspace:*"}}' })
      yield* write({ file: "packages/deep/package.json", text: "{}" })
      yield* Effect.forEach(
        ["reads", "needed", "deep", "apart"],
        (name) => write({ file: `packages/${name}/src/one.ts`, text: "1" }),
        { concurrency: 1 }
      )
      yield* fs.makeDirectory(path.join(top, "node_modules/@x"), { recursive: true })
      yield* Effect.forEach(
        ["needed", "deep"],
        (name) => fs.symlink(path.join(top, "packages", name), path.join(top, "node_modules/@x", name)),
        { concurrency: 1 }
      )
      yield* commit({ file: "packages/apart/src/one.ts", text: "2" })

      const code = path.join(top, "packages/reads")
      const list = OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders: [top] }] })
      const read = (one: OwnerList) => readBy({ code, home: top, list: one, links: [], models: privateModels })
      const first = yield* read(list)
      yield* commit({ file: "packages/apart/src/one.ts", text: "3" })
      const same = yield* read(list)
      deepStrictEqual(same, first)
      const other = yield* read(OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders: [`${top}/x`] }] }))

      const after = Effect.fnUntraced(function* (
        file: string
      ): Effect.fn.Return<
        Effect.Success<ReturnType<typeof readBy>>,
        GitFails | Effect.Error<ReturnType<typeof readBy>>,
        GitNeeds | Effect.Services<ReturnType<typeof readBy>>
      > {
        yield* write({ file, text: "changed" })
        const changed = yield* read(list)
        assertNone(changed)
        yield* commit({ file, text: "changed" })
        return yield* read(list)
      })
      const own = yield* after("packages/reads/src/one.ts")
      const needed = yield* after("packages/needed/src/one.ts")
      const deep = yield* after("packages/deep/src/one.ts")
      strictEqual(A.dedupe(A.getSomes([first, other, own, needed, deep])).length, 5)
    }, Effect.scoped)
  )
})
