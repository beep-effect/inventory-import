/**
 * That what a run found of a session stays, whatever stands at its paths later, until the list of owners says something
 * else of them. Every session and repository here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { MineOwner, OwnerList } from "@beep/agent-record-model/Owner"

import { leftLines } from "../src/OwnCapture.task.ts"
import { nobodysLines } from "../src/Owners.command.ts"
import { modelLine } from "./support/ModelLines.fixture.ts"
import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plant, runAt } from "./support/PlannedRun.fixture.ts"
import type { WorkshopFails as Fails, Workshop } from "./support/Workshop.fixture.ts"
import { opened, workshop } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)

/** By which rule the next run places each thread. */
const rulesOf = (where: Workshop["where"]) =>
  Effect.map(runAt(where), ({ own }) =>
    A.map(
      own.read.threads,
      ({ parts, placement }) =>
        `${A.join(
          A.map(parts, ({ session }) => session),
          " "
        )} ${placement.rule}`
    )
  )

/** The same list with one folder more under the person. */
const alsoMine =
  (folder: string) =>
  (list: OwnerList): OwnerList =>
    OwnerList.make({ listed: [...list.listed, { owner: MineOwner.make({}), folders: [folder] }] })

/** A line that says a session went on in another folder. */
const goesOn = ({ folder, session }: { readonly folder: string; readonly session: string }): string =>
  `{"type":"user","uuid":"${session}-on","cwd":"${folder}","message":{"content":"Go on here."}}\n`

layer(services)("a place that nobody could look into, which a private model's copy of a thread opened", (it) => {
  type At = Workshop["where"] & { readonly folder: string }
  /** What the next run reads of the thread, once the place was made unreadable and is gone. */
  const afterwards = Effect.fnUntraced(function* (at: {
    /** Whether its folder is shut, or else the repository in it damaged. */
    readonly isShut: boolean
    /** What changes before the next run, which also gets one more line in the copy where that is so. */
    readonly next: (now: { readonly at: At; readonly site: string }) => At
    readonly grows: boolean
  }): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, Fails, PlannedNeeds> {
    const fs = yield* FileSystem.FileSystem
    const { where, code, clone } = yield* workshop()
    const own = yield* clone({ folder: "own", remote: "own" })
    const site = yield* clone({ folder: "box/site", remote: "acme-site" })
    const here = { ...where, home: code, folder: own }
    const copy = `{"type":"derived-from","sessions":[{"id":"p","via":"fork"}]}\n${modelLine("private/one")}`
    const ends = copy + opened({ file: `${site}/a.md`, session: "x" })
    yield* plant({ ...here, session: "p" })
    yield* plant({ ...here, session: "x", ends })
    if (at.isShut) yield* fs.chmod(`${code}/box`, 0o000)
    else yield* fs.writeFileString(`${site}/.git/config`, "[remote\n")
    const first = yield* rulesOf(here).pipe(Effect.ensuring(Effect.orDie(fs.chmod(`${code}/box`, 0o700))))
    yield* fs.remove(`${code}/box`, { recursive: true })
    if (at.grows) yield* plant({ ...here, session: "x", ends: ends + modelLine("private/one") })
    const second = yield* rulesOf(at.next({ at: here, site }))
    return [first, second]
  })
  const held = ["p PartUnread"]

  it.effect(
    "keeps the thread in doubt once the place is gone and the copy grows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const shut = yield* afterwards({ isShut: true, next: ({ at }) => at, grows: true })
      const broken = yield* afterwards({ isShut: false, next: ({ at }) => at, grows: true })
      deepStrictEqual(
        [shut, broken],
        [
          [held, held],
          [held, held]
        ]
      )
    }, Effect.scoped)
  )

  it.effect(
    "keeps the thread in doubt once the place is gone and the list says something new of another folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const next = ({ at }: { readonly at: At }): At => ({ ...at, list: alsoMine("/work/unrelated")(at.list) })
      const shut = yield* afterwards({ isShut: true, next, grows: false })
      const broken = yield* afterwards({ isShut: false, next, grows: true })
      deepStrictEqual(
        [shut, broken],
        [
          [held, held],
          [held, held]
        ]
      )
    }, Effect.scoped)
  )

  it.effect(
    "lets the thread go once a line of the list names the place, and not for a line around it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const path = yield* Path.Path
      const naming = yield* afterwards({
        isShut: true,
        next: ({ at, site }) => ({ ...at, list: alsoMine(site)(at.list) }),
        grows: false
      })
      const around = yield* afterwards({
        isShut: true,
        next: ({ at }) => ({ ...at, list: alsoMine(path.dirname(at.folder))(at.list) }),
        grows: false
      })
      deepStrictEqual(
        [naming, around],
        [
          [held, ["p OwnFolder"]],
          [held, held]
        ]
      )
    }, Effect.scoped)
  )
})

layer(services)("a path that a session used", (it) => {
  it.effect(
    "is no plain one where nothing stood at it, though the folder around it did",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const at = { ...where, session: "s1", folder: own }
      const ends = opened({ file: `${code}/site`, session: "s1" })
      yield* plant({ ...at, turns: 3, ends })
      const first = yield* rulesOf(at)
      const site = yield* clone({ folder: "site", remote: "acme-site" })
      yield* plant({ ...at, turns: 3, hour: 25, ends: ends + goesOn({ folder: site, session: "s1" }) })
      yield* fs.remove(site, { recursive: true })
      const second = yield* rulesOf(at)
      deepStrictEqual([first, second], [["s1 OwnFolder"], ["s1 FolderGone"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays in doubt where its folder was gone and another folder stands there now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const at = { ...where, session: "s1", folder: own }
      yield* plant({ ...at, ends: opened({ file: `${code}/site/a.md`, session: "s1" }) })
      const gone = yield* rulesOf(at)
      yield* fs.makeDirectory(`${code}/site`)
      const another = yield* rulesOf(at)
      deepStrictEqual([gone, another], [["s1 FolderGone"], ["s1 FolderGone"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays nobody's where a link led to a stranger's and now leads to the person's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const stranger = yield* clone({ folder: "stranger", remote: "stranger" })
      const link = `${code}/link`
      yield* fs.symlink(stranger, link)
      const at = { ...where, session: "s1", folder: link }
      yield* plant(at)
      const first = yield* rulesOf(at)
      yield* fs.remove(link)
      yield* fs.symlink(own, link)
      const second = yield* rulesOf(at)
      yield* plant({ ...at, turns: 2, hour: 25 })
      const grown = yield* rulesOf(at)
      const nobodys = ["s1 NoOwner"]
      deepStrictEqual([first, second, grown], [nobodys, nobodys, nobodys])
    }, Effect.scoped)
  )

  it.effect(
    "is in doubt in a clone whose source could not be read, though the source lies in the person's own folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, git } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const source = yield* clone({ folder: "shut/site", remote: "acme-site" })
      const copy = yield* clone({ folder: "copy", remote: "other" })
      yield* git("-C", copy, "remote", "set-url", "origin", source)
      yield* fs.writeFileString(`${copy}/a.md`, "Invented.")
      const at = { ...where, home: code, list: alsoMine(code)(where.list), session: "s1", folder: own }
      yield* plant({ ...at, ends: opened({ file: `${copy}/a.md`, session: "s1" }) })
      yield* fs.chmod(`${code}/shut`, 0o000)
      const shut = yield* rulesOf(at).pipe(Effect.ensuring(Effect.orDie(fs.chmod(`${code}/shut`, 0o700))))
      const open = yield* rulesOf(at)
      deepStrictEqual([shut, open], [["s1 PartUnread"], ["s1 ClientFiles"]])
    }, Effect.scoped)
  )

  it.effect(
    "is in doubt in a bare repository whose HEAD is a link to nowhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, git } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const bare = `${code}/site.git`
      yield* git("init", "--bare", bare)
      yield* fs.remove(`${bare}/HEAD`)
      yield* fs.symlink(`${code}/nowhere`, `${bare}/HEAD`)
      const at = { ...where, session: "s1", folder: own }
      yield* plant({ ...at, ends: opened({ file: `${bare}/config`, session: "s1" }) })
      const found = yield* rulesOf(at)
      deepStrictEqual(found, ["s1 PartUnread"])
    }, Effect.scoped)
  )
})

layer(services)("a session that ran in nobody's folder", (it) => {
  it.effect(
    "stays held once the folder is the person's, is reported with it, and goes free by one line of the list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, git } = yield* workshop()
      const folder = yield* clone({ folder: "begun", remote: "not-listed" })
      const stranger = yield* clone({ folder: "stranger", remote: "stranger" })
      const at = { ...where, folder }
      yield* plant({ ...at, session: "s1" })
      yield* plant({ ...at, session: "s2" })
      yield* plant({ ...at, session: "s3", folder: stranger })
      const first = yield* runAt(at)
      yield* git("-C", folder, "remote", "set-url", "origin", "git@git.example:x/own.git")
      const { own: held } = yield* runAt(at)
      const { own: free } = yield* runAt({ ...at, list: alsoMine(folder)(at.list) })
      const about = Str.includes("found nobody's folder")
      deepStrictEqual([nobodysLines(first.own.read.heldAsNobodys), nobodysLines(free.read.heldAsNobodys)], [[], []])
      deepStrictEqual(nobodysLines(held.read.heldAsNobodys), [
        "Sessions held only because an earlier run found nobody's folder where they ran, though it would be yours today: 2. For each folder below, add a line to the list of owners that names the folder itself under its owner. A line for a folder around it is not enough, and a session that ran in several needs a line for each.",
        `Held as nobody's: ${code}/begun: 2 sessions`
      ])
      deepStrictEqual(
        A.map([held, free], (one) => A.length(A.filter(leftLines(one), about))),
        [1, 0]
      )
      deepStrictEqual(
        A.map([first.own, held, free], ({ plan }) => A.length(plan.sessions)),
        [0, 0, 2]
      )
    }, Effect.scoped)
  )
})
