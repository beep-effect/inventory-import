/**
 * What a copy that a private model ran in says of its thread while lines of the list come and go. Every session and
 * folder here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import type { OwnerList } from "@beep/agent-record-model/Owner"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { modelLine } from "./support/ModelLines.fixture.ts"
import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plant, plantBeside, transcriptOf } from "./support/PlannedRun.fixture.ts"
import type { Chapter } from "./support/Stories.fixture.ts"
import { listing, stage, told } from "./support/Stories.fixture.ts"
import type { WorkshopFails as Fails } from "./support/Workshop.fixture.ts"
import { opened } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)

/** An ordinary session of the person's, whose private copy opened a file in a folder that is shut at the first run. */
const copied = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly runs: (chapters: ReadonlyArray<Chapter>) => ReturnType<typeof told>
    readonly opens: Effect.Effect<void, Fails>
    readonly forgets: Effect.Effect<void, Fails>
    /** The copy is written anew, without the line that showed the file. */
    readonly shortens: Effect.Effect<void, Fails, PlannedNeeds | Scope.Scope>
    /** The list as it was, and with a line for the folder of that file. */
    readonly around: OwnerList
    readonly exact: OwnerList
  },
  Fails,
  PlannedNeeds | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const { where, code, clone } = yield* stage()
  const folder = yield* clone({ folder: "own", remote: "own" })
  const [box, deep] = [`${code}/box`, `${code}/box/deep`]
  yield* fs.makeDirectory(deep, { recursive: true })
  const copy = `{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n${modelLine("private/one")}`
  yield* plant({ ...where, session: "s1", folder })
  const ends = copy + opened({ file: `${deep}/a.md`, session: "x" })
  const transcript = yield* plant({ ...where, session: "x", folder, ends })
  yield* fs.chmod(box, 0o000)
  yield* Effect.addFinalizer(() => Effect.ignore(fs.chmod(box, 0o700)))
  const mine = { remotes: ["git.example/x/own"] }
  return {
    runs: (chapters) => told({ where: { ...where, home: code }, runs: chapters }),
    opens: fs.chmod(box, 0o700),
    forgets: fs.remove(transcript),
    shortens: Effect.asVoid(plant({ ...where, session: "x", folder, ends: copy })),
    around: listing({ mine: { ...mine, folders: [code] } }),
    exact: listing({ mine: { ...mine, folders: [code, deep] } })
  }
})

const held = ["s1 PartUnread"]
const free = ["s1 OwnFolder captured"]
/** The same once an earlier run has captured it, since nothing of it is new. */
const stays = ["s1 OwnFolder"]

layer(services)("a session whose private copy used a folder that could not be read", (it) => {
  it.effect(
    "is held again when the line that named the folder is taken out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { runs, opens, around, exact } = yield* copied()
      const found = yield* runs([{ list: around }, { goes: opens, list: exact }, { list: around }, { list: exact }])
      deepStrictEqual(found, [held, free, held, stays])
    }, Effect.scoped)
  )

  it.effect(
    "stays the person's after the copy is deleted, for as long as the line stands",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { runs, opens, forgets, around, exact } = yield* copied()
      const found = yield* runs([
        { list: around },
        { goes: opens, list: exact },
        { goes: forgets },
        { list: around },
        { list: exact }
      ])
      deepStrictEqual(found, [held, free, stays, held, stays])
    }, Effect.scoped)
  )

  it.effect(
    "stays the person's after the copy lost the line that showed the folder, for as long as the line stands",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { runs, opens, shortens, around, exact } = yield* copied()
      const found = yield* runs([{ list: around }, { goes: opens, list: exact }, { goes: shortens }, { list: around }])
      deepStrictEqual(found, [held, free, stays, held])
    }, Effect.scoped)
  )
})

/** What stands of the transcript of the copy's helper: a last line that was half written, all of it, or nothing. */
const Beside = LiteralKit(["Half", "Whole", "Nothing"])
type Beside = typeof Beside.Type

layer(services)("a session whose private copy had a line that was only half written", (it) => {
  const cases: ReadonlyArray<{
    readonly says: string
    readonly later: Beside
    readonly isOtherList: boolean
    readonly found: ReadonlyArray<string>
  }> = [
    { says: "is free once that line is whole", later: "Whole", isOtherList: false, found: free },
    { says: "is free once that line is whole and the list is another", later: "Whole", isOtherList: true, found: free },
    { says: "is held while that line stays as it was", later: "Half", isOtherList: true, found: held },
    { says: "is held after its transcript is deleted", later: "Nothing", isOtherList: false, found: held },
    { says: "is held after that and with another list", later: "Nothing", isOtherList: true, found: held }
  ]
  it.effect.each(cases)(
    "$says, however large another transcript of the copy grew",
    Effect.fnUntraced(function* ({ later, isOtherList, found: wanted }): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const copy = `{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n${modelLine("private/one")}`
      yield* plant({ ...where, session: "s1", folder })
      const transcript = yield* plant({ ...where, session: "x", folder, ends: copy })
      const line = opened({ file: `${folder}/a.md`, session: "x" })
      const writes = (text: string) => plantBeside({ transcript, name: "subagents/agent-h.jsonl", text })
      const helper = yield* writes(Str.slice(0, 40)(line))
      const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds | Scope.Scope> {
        if (later === "Whole") yield* writes(line)
        if (later === "Nothing") yield* fs.remove(helper)
        yield* plant({ ...where, session: "x", folder, ends: copy + line + line })
      })
      const mine = { remotes: ["git.example/x/own"] }
      const list = listing({ mine })
      const other = isOtherList ? listing({ mine: { ...mine, folders: ["/w/elsewhere"] } }) : list
      const grows = plant({ ...where, session: "x", folder, ends: copy + line + line + line })
      const found = yield* told({ where, runs: [{ list }, { goes, list: other }, { goes: grows }] })
      deepStrictEqual(found, [held, wanted, wanted === free ? stays : wanted])
    }, Effect.scoped)
  )

  it.effect(
    "is free once a transcript of the copy that was shut is read, though it did not grow",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      yield* plant({ ...where, session: "s1", folder })
      const ends = `{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n${modelLine("private/one")}`
      const transcript = yield* plant({ ...where, session: "x", folder, ends })
      const text = opened({ file: `${folder}/a.md`, session: "x" })
      const helper = yield* plantBeside({ transcript, name: "subagents/agent-h.jsonl", text })
      yield* fs.chmod(helper, 0o000)
      const list = listing({ mine: { remotes: ["git.example/x/own"] } })
      const found = yield* told({ where, runs: [{ list }, { goes: fs.chmod(helper, 0o600) }] })
      deepStrictEqual(found, [held, free])
    }, Effect.scoped)
  )
})

const mine = { remotes: ["git.example/x/own"] }
const acme = { remotes: ["git.example/x/acme-site"] }
const goesOnInD = '{"type":"continued-in","continuedInSessionId":"d"}\n'

/** A disk that, once told to, gives the beginning of one file and fails on what stands after its last newline. */
const failingAfter = Effect.fnUntraced(function* (
  file: string
): Effect.fn.Return<
  { readonly disk: FileSystem.FileSystem; readonly fails: Effect.Effect<void> },
  never,
  FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const isFailing = yield* Ref.make(false)
  const off = PlatformError.badArgument({ module: "FileSystem", method: "readAlloc" })
  const open = Effect.fnUntraced(function* (
    ...at: Parameters<FileSystem.FileSystem["open"]>
  ): Effect.fn.Return<FileSystem.File, PlatformError.PlatformError, Scope.Scope> {
    const handle = yield* fs.open(...at)
    if (at[0] !== file || !(yield* Ref.get(isFailing))) return handle
    const readAlloc: FileSystem.File["readAlloc"] = (size, options) =>
      BigInt(options?.position ?? 0) > 0n ? Effect.fail(off) : handle.readAlloc(size, options)
    return Struct.assign(handle, { readAlloc })
  })
  return { disk: FileSystem.FileSystem.of(Struct.assign(fs, { open })), fails: Ref.set(isFailing, true) }
})

layer(services)("a session that a private one says it goes on in", (it) => {
  it.effect(
    "stays left out while only the beginning of the private one can be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      yield* plant({ ...where, session: "d", folder })
      const p = { ...where, session: "p", folder }
      const file = yield* plant({ ...p, ends: modelLine("private/one") + goesOnInD })
      const { disk, fails } = yield* failingAfter(file)
      // The last line has no end yet, so it is read apart from the others.
      const grown = plant({ ...p, turns: 9, hour: 30, ends: `${modelLine("private/one")}${goesOnInD}{"type":"user"` })
      const list = listing({ mine })
      const found = yield* told({ where, runs: [{ list }, { goes: Effect.andThen(grown, fails) }, {}] }).pipe(
        Effect.provideService(FileSystem.FileSystem, disk)
      )
      deepStrictEqual(found, [[], [], []])
    }, Effect.scoped)
  )

  it.effect(
    "stays left out after the private one's transcript is deleted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      yield* plant({ ...where, session: "d", folder })
      const ends = modelLine("private/one") + goesOnInD
      const file = yield* plant({ ...where, session: "p", folder, ends })
      const list = listing({ mine })
      const found = yield* told({ where, runs: [{ list }, { goes: fs.remove(file) }, {}] })
      deepStrictEqual(found, [[], [], []])
    }, Effect.scoped)
  )

  it.effect(
    "is judged again once that transcript is read whole and shows an ordinary session, with a client's sign from before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const theirs = yield* clone({ folder: "job", remote: "acme-site" })
      yield* plant({ ...where, session: "e", folder })
      const transcript = yield* plant({ ...where, session: "d", folder })
      const text = transcriptOf({ session: "d", folder, ends: opened({ file: `${theirs}/a.md`, session: "d" }) })
      const child = yield* plantBeside({ transcript, name: "subagents/agent-x.jsonl", text })
      const p = { ...where, session: "p", folder }
      const goesOnInE = '{"type":"continued-in","continuedInSessionId":"e"}\n'
      const ends = modelLine("private/one") + goesOnInD + goesOnInE
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine, acme }) },
          { goes: Effect.andThen(fs.remove(child), plant({ ...p, hour: 30, ends })) },
          { goes: plant({ ...p, hour: 60, turns: 9 }) }
        ]
      })
      deepStrictEqual(found, [
        ["d ClientFiles", "e OwnFolder captured"],
        [],
        ["d ClientFiles", "e OwnFolder", "p OwnFolder captured"]
      ])
    }, Effect.scoped)
  )
})

layer(services)("a session of which only a sub-agent ran in a private model", (it) => {
  it.effect(
    "stays left out once that sub-agent's transcript is gone, and is judged again when it is back and ordinary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const transcript = yield* plant({ ...where, session: "s1", folder })
      const beside = (text: string) => plantBeside({ transcript, name: "subagents/agent-x.jsonl", text })
      const child = yield* beside(transcriptOf({ session: "s1", folder, ends: modelLine("private/one") }))
      const back = beside(transcriptOf({ session: "s1", folder, turns: 9 }))
      const list = listing({ mine })
      const found = yield* told({ where, runs: [{ list }, { goes: fs.remove(child) }, { goes: back }] })
      deepStrictEqual(found, [[], [], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays left out once the file of that sub-agent, which lay beside its own transcript, is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      yield* plant({ ...where, session: "s1", folder })
      const asked = `{"type":"user","isSidechain":true,"sessionId":"s1","cwd":"${folder}"}\n`
      const child = yield* plant({ ...where, session: "agent-x", folder, ends: asked + modelLine("private/one") })
      const found = yield* told({ where, runs: [{ list: listing({ mine }) }, { goes: fs.remove(child) }] })
      deepStrictEqual(found, [[], []])
    }, Effect.scoped)
  )
})
