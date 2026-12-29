/**
 * That what a run remembers adds a client's sign or a doubt, and never makes a place the person's own or lifts a doubt from
 * something no run judged while it stood. Every session and repository here is invented.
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
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { MineOwner, OwnerList } from "@beep/agent-record-model/Owner"

import { modelLine } from "./support/ModelLines.fixture.ts"
import type { PlannedNeeds, Planted } from "./support/PlannedRun.fixture.ts"
import { plant, runAt, taken } from "./support/PlannedRun.fixture.ts"
import type { WorkshopFails as Fails, Workshop } from "./support/Workshop.fixture.ts"
import { opened, workshop } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)

/** The sessions that the next run takes. */
const takes = (where: Workshop["where"]) => Effect.map(runAt(where), ({ own }) => taken(own))

/** By which rule each thread was placed in the next run. */
const rulesOf = (where: Workshop["where"]) =>
  Effect.map(runAt(where), ({ own }) => A.map(own.read.threads, ({ placement }) => placement.rule))

/** A list that gives the person every thread below the folders. */
const listing = (...folders: readonly [string, ...ReadonlyArray<string>]): OwnerList =>
  OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders }] })

layer(services)("a plain folder that a run saw standing", (it) => {
  /** A machine where a run read a thread that used the plain folder, and the thread that uses it later. */
  const seen = Effect.fnUntraced(function* (): Effect.fn.Return<
    { readonly later: Workshop["where"] & Planted; readonly plain: string; readonly shop: Workshop },
    Fails,
    PlannedNeeds
  > {
    const fs = yield* FileSystem.FileSystem
    const shop = yield* workshop()
    const own = yield* shop.clone({ folder: "own", remote: "own" })
    const plain = `${shop.code}/scratch/notes`
    yield* fs.makeDirectory(plain, { recursive: true })
    yield* fs.writeFileString(`${plain}/a.md`, "Invented.")
    const one = { ...shop.where, folder: own }
    yield* plant({ ...one, session: "s1", ends: opened({ file: `${plain}/a.md`, session: "s1" }) })
    const first = yield* takes(one)
    deepStrictEqual(first, ["s1"])
    yield* fs.remove(`${shop.code}/scratch`, { recursive: true })
    const ends = opened({ file: `${plain}/a.md`, session: "s2" })
    return { plain, shop, later: { ...one, session: "s2", hour: 25, ends } }
  })

  it.effect(
    "says nothing of a thread that came later, when a client's repository stood at the same path between two runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { later, plain, shop } = yield* seen()
      yield* shop.clone({ folder: "scratch/notes", remote: "acme-site" })
      yield* plant(later)
      yield* fs.remove(plain, { recursive: true })
      const found = yield* takes(later)
      deepStrictEqual(found, [])
    }, Effect.scoped)
  )

  it.effect(
    "says nothing of a thread that came later, when a client's repository stood around it between two runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { later, plain, shop } = yield* seen()
      const around = yield* shop.clone({ folder: "scratch", remote: "acme-site" })
      yield* fs.makeDirectory(plain)
      yield* plant(later)
      yield* fs.remove(around, { recursive: true })
      const found = yield* takes(later)
      deepStrictEqual(found, [])
    }, Effect.scoped)
  )

  it.effect(
    "says nothing of another file that the same thread opened there after the folder was gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { later, plain } = yield* seen()
      const first = opened({ file: `${plain}/a.md`, session: "s1" })
      yield* plant({ ...later, session: "s1", ends: first })
      const again = yield* takes(later)
      deepStrictEqual(again, ["s1"])
      const second = opened({ file: `${plain}/b.md`, session: "s1-more" })
      yield* plant({ ...later, session: "s1", hour: 50, ends: first + second })
      const more = yield* takes(later)
      deepStrictEqual(more, [])
    }, Effect.scoped)
  )
})

layer(services)("a link that led elsewhere before", (it) => {
  /** A machine with a repository of nobody's, a folder of the person's, and a link that leads into that one. */
  const linked = Effect.fnUntraced(function* (): Effect.fn.Return<
    {
      readonly shop: Workshop
      readonly link: string
      readonly theirs: string
      readonly leadsTo: (to: string) => Effect.Effect<void, Fails, PlannedNeeds>
    },
    Fails,
    PlannedNeeds
  > {
    const fs = yield* FileSystem.FileSystem
    const shop = yield* workshop()
    yield* shop.clone({ folder: "one/own", remote: "unlisted" })
    const theirs = yield* shop.clone({ folder: "one/theirs", remote: "stranger" })
    yield* shop.clone({ folder: "two/own", remote: "unlisted" })
    const link = `${shop.code}/link`
    const leadsTo = (to: string) => Effect.andThen(fs.remove(link, { force: true }), fs.symlink(to, link))
    yield* leadsTo(`${shop.code}/one`)
    return { shop, link, theirs, leadsTo }
  })

  it.effect(
    "does not make what it led to the person's, though the link is the listed folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { shop, link, theirs, leadsTo } = yield* linked()
      const where = { ...shop.where, list: listing(link) }
      yield* plant({ ...where, session: "s1", folder: `${link}/own` })
      const first = yield* takes(where)
      deepStrictEqual(first, ["s1"])
      yield* leadsTo(`${shop.code}/two`)
      yield* plant({ ...where, session: "s2", folder: theirs, hour: 25 })
      const second = yield* takes(where)
      deepStrictEqual(second, [])
    }, Effect.scoped)
  )

  it.effect(
    "does not make what it leads to now the person's, because it once led into a listed folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { shop, link, leadsTo } = yield* linked()
      const where = { ...shop.where, list: listing(`${shop.code}/two`) }
      yield* leadsTo(`${shop.code}/two/own`)
      yield* plant({ ...where, session: "s1", folder: link })
      const first = yield* takes(where)
      deepStrictEqual(first, ["s1"])
      yield* leadsTo(`${shop.code}/one/theirs`)
      yield* plant({ ...where, session: "s2", folder: link, hour: 25 })
      const second = yield* takes(where)
      deepStrictEqual(second, [])
    }, Effect.scoped)
  )

  it.effect(
    "does not make a repository the person's that was cloned from it, once it leads elsewhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { shop, link, theirs, leadsTo } = yield* linked()
      const where = { ...shop.where, list: listing(`${shop.code}/two`) }
      yield* Effect.forEach(["one/files", "two/files"], (at) => fs.makeDirectory(`${shop.code}/${at}`), {
        concurrency: 1
      })
      yield* shop.git("-C", theirs, "remote", "set-url", "origin", link)
      yield* leadsTo(`${shop.code}/two/files`)
      yield* plant({ ...where, session: "s1", folder: theirs, ends: opened({ file: `${link}/a.md`, session: "s1" }) })
      const first = yield* rulesOf(where)
      deepStrictEqual(first, ["OwnFolder"])
      yield* leadsTo(`${shop.code}/one/files`)
      const second = yield* rulesOf(where)
      deepStrictEqual(second, ["PartUnread"])
    }, Effect.scoped)
  )

  it.effect(
    "does not make what it led to a tool that everyone shares, though the link is listed as one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { shop, link, leadsTo } = yield* linked()
      const theirs = yield* shop.clone({ folder: "one/site", remote: "acme-site" })
      const list = OwnerList.make({
        listed: [...listing(`${shop.code}/two`).listed, ...shop.where.list.listed],
        sharedTools: [link]
      })
      const where = { ...shop.where, list, folder: `${shop.code}/two/own` }
      const reads = (session: string) => opened({ file: `${theirs}/a.md`, session })
      yield* plant({ ...where, session: "s1", ends: reads("s1") })
      const first = yield* takes(where)
      deepStrictEqual(first, ["s1"])
      yield* leadsTo(`${shop.code}/tools`)
      yield* plant({ ...where, session: "s2", hour: 25, ends: reads("s2") })
      const second = yield* takes(where)
      deepStrictEqual(second, [])
    }, Effect.scoped)
  )
})

layer(services)("a place that could not be looked into", (it) => {
  it.effect(
    "stays in doubt inside the person's own folder once it is deleted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const site = yield* clone({ folder: "shut/site", remote: "acme-site" })
      const at = { ...where, home: code, list: listing(code), session: "s1", folder: own }
      const ends = opened({ file: `${site}/a.md`, session: "s1" })
      yield* plant({ ...at, ends })
      yield* fs.chmod(`${code}/shut`, 0o000)
      const shut = yield* takes(at).pipe(Effect.ensuring(Effect.orDie(fs.chmod(`${code}/shut`, 0o700))))
      yield* fs.remove(`${code}/shut`, { recursive: true })
      yield* plant({ ...at, ends, turns: 2, hour: 25 })
      const gone = yield* takes(at)
      deepStrictEqual([shut, gone], [[], []])
    }, Effect.scoped)
  )

  it.effect(
    "is no plain folder when its .git leads nowhere, while it stands and after",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      yield* fs.makeDirectory(`${code}/site`)
      yield* fs.symlink(`${code}/nowhere`, `${code}/site/.git`)
      const at = { ...where, session: "s1", folder: own }
      const ends = opened({ file: `${code}/site/a.md`, session: "s1" })
      yield* plant({ ...at, ends })
      const stands = yield* takes(at)
      yield* fs.remove(`${code}/site`, { recursive: true })
      yield* plant({ ...at, ends, turns: 2, hour: 25 })
      const gone = yield* takes(at)
      deepStrictEqual([stands, gone], [[], []])
    }, Effect.scoped)
  )
})

layer(services)("the words that a private model's session gave a tool", (it) => {
  const task = "Read every page of the handbook and list what is out of date."
  const gives = (mark: string) =>
    `{"type":"assistant","uuid":"${mark}","timestamp":"1969-12-31T00:00:00Z","message":{"content":[{"type":"tool_use","id":"t1","name":"mcp__t3-code__delegate_task","input":{"task":"${task}"}}]}}\n`
  /** The first line of a thread that begins with those words, with or without the mark that T3 Code puts before them. */
  const begins = ({ mark, folder }: { readonly mark: string; readonly folder: string }) =>
    `{"type":"user","uuid":"begins","cwd":"${folder}","timestamp":"1969-12-31T00:00:04Z","message":{"content":"${mark}${task}"}}\n`
  const byAgent = "[T3 Code: an agent sent this message, not the user.]\\n\\n"

  /** Write the thread that begins with those words. */
  const plantChild = Effect.fnUntraced(function* (
    at: Workshop["where"] & Planted & { readonly mark: string; readonly folder: string }
  ): Effect.fn.Return<void, Fails, PlannedNeeds> {
    const fs = yield* FileSystem.FileSystem
    const file = yield* plant(at)
    const text = yield* fs.readFileString(file)
    yield* fs.writeFileString(file, begins(at) + text)
  })

  it.effect(
    "send a thread to sort that begins with them, though a thread of the person's gave the same ones",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const at = { ...where, folder: own }
      yield* plant({ ...at, session: "lead", ends: gives("lead") })
      yield* plantChild({ ...at, session: "child", mark: byAgent })
      yield* plant({ ...at, session: "x", ends: modelLine("private/one") + gives("x") })
      const both = yield* takes(at)
      deepStrictEqual(both, ["lead"])
    }, Effect.scoped)
  )

  it.effect(
    "send a thread to sort that begins with them unmarked, also once the private session is deleted, and are not kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const at = { ...where, folder: own }
      yield* plantChild({ ...at, session: "child", mark: "" })
      const hidden = yield* plant({ ...at, session: "x", ends: modelLine("private/one") + gives("x") })
      const before = yield* takes(at)
      deepStrictEqual(before, [])
      const kept = yield* fs.readFileString(`${where.data}/learnt.json`)
      deepStrictEqual(
        A.map(["handbook", "out of date", "private/one"], (part) => Str.includes(part)(kept)),
        [false, false, false]
      )
      yield* fs.remove(hidden)
      yield* plantChild({ ...at, session: "child", mark: "", turns: 2, hour: 25 })
      const after = yield* takes(at)
      deepStrictEqual(after, [])
    }, Effect.scoped)
  )

  it.effect(
    "leave a thread alone that begins with other ones",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const at = { ...where, folder: own }
      yield* plantChild({ ...at, session: "child", mark: "Then this: " })
      yield* plant({ ...at, session: "x", ends: modelLine("private/one") + gives("x") })
      const alone = yield* takes(at)
      deepStrictEqual(alone, ["child"])
    }, Effect.scoped)
  )
})

layer(services)("a private model's copy of a thread", (it) => {
  it.effect(
    "that ended in half a line holds the thread back only until the line is whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const at = { ...where, folder: own }
      const copy = `{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n${modelLine("private/one")}`
      const line = opened({ file: `${own}/a.md`, session: "copy-one" })
      yield* plant({ ...at, session: "s1" })
      yield* plant({ ...at, session: "copy-one", ends: copy + Str.slice(0, 40)(line) })
      const half = yield* takes(at)
      yield* plant({ ...at, session: "copy-one", ends: copy + line })
      yield* plant({ ...at, session: "s1", turns: 2, hour: 25 })
      const whole = yield* takes(at)
      deepStrictEqual([half, whole], [[], ["s1"]])
    }, Effect.scoped)
  )
})
