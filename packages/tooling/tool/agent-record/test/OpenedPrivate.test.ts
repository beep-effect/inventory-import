/**
 * Where a session goes that ran in the person's own folders and opened a file in a folder that is listed private. Every
 * session and repository here is invented.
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
import * as Digest from "effect/crypto/Digest"

import type { ListedOwner, OwnerList } from "@beep/agent-record-model/Owner"

import { openedLines } from "../src/Owners.command.ts"
import { modelLine } from "./support/ModelLines.fixture.ts"
import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plannedAt, plant, plantBeside, transcriptOf } from "./support/PlannedRun.fixture.ts"
import type { Stage } from "./support/Stories.fixture.ts"
import { listing, stage, told } from "./support/Stories.fixture.ts"
import type { WorkshopFails as Fails } from "./support/Workshop.fixture.ts"
import { opened } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)
const mine = { remotes: ["git.example/x/own"] }
const acme = { remotes: ["git.example/x/acme-site"] }
const from = (session: string): string => `{"type":"derived-from","sessions":[{"id":"${session}","via":"fork"}]}\n`

/** What a story starts with: the person's own repository, and one folder that the list can call private. */
interface Desk extends Stage {
  readonly own: string
  readonly diary: string
}
const desk = Effect.fnUntraced(function* (): Effect.fn.Return<Desk, Fails, PlannedNeeds> {
  const made = yield* stage()
  const own = yield* made.clone({ folder: "own", remote: "own" })
  const diary = yield* made.clone({ folder: "diary", remote: "diary" })
  return { ...made, own, diary }
})

type Way = (at: Desk) => Effect.Effect<unknown, Fails, PlannedNeeds>
const many = 5
/** The ways in which a thread of the person's can come to a file in that folder. */
const ways: ReadonlyArray<{ readonly says: string; readonly name: string; readonly plants: Way }> = [
  {
    says: "opened a file there",
    name: "s1",
    plants: ({ where, own, diary }) =>
      plant({
        ...where,
        session: "s1",
        folder: own,
        turns: many,
        ends: opened({ file: `${diary}/a.md`, session: "s1" })
      })
  },
  {
    says: "opened a file there through a link",
    name: "s1",
    plants: Effect.fnUntraced(function* ({ where, own, diary }): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      yield* fs.symlink(diary, `${own}/lnk`)
      const ends = opened({ file: `${own}/lnk/a.md`, session: "s1" })
      yield* plant({ ...where, session: "s1", folder: own, turns: many, ends })
    })
  },
  {
    says: "has an older copy that opened a file there",
    name: "s1",
    plants: Effect.fnUntraced(function* ({ where, own, diary }): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const [projects] = where.copies
      const ends = opened({ file: `${diary}/a.md`, session: "s1" })
      yield* plant({ ...where, session: "s1", folder: own, turns: many })
      yield* plant({ projects, session: "s1", folder: own, turns: many, ends })
    })
  },
  {
    says: "has a fork that opened a file there",
    name: "d+s1",
    plants: Effect.fnUntraced(function* ({ where, own, diary }): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const ends = from("s1") + opened({ file: `${diary}/a.md`, session: "d" })
      yield* plant({ ...where, session: "s1", folder: own, turns: many })
      yield* plant({ ...where, session: "d", folder: own, turns: many, ends })
    })
  },
  {
    says: "was forked from one that opened a file there",
    name: "d+s1",
    plants: Effect.fnUntraced(function* ({ where, own, diary }): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const ends = opened({ file: `${diary}/a.md`, session: "s1" })
      yield* plant({ ...where, session: "s1", folder: own, turns: many, ends })
      yield* plant({ ...where, session: "d", folder: own, turns: many, ends: from("s1") })
    })
  },
  {
    says: "has a sub-agent that opened a file there",
    name: "s1",
    plants: Effect.fnUntraced(function* ({ where, own, diary }): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const transcript = yield* plant({ ...where, session: "s1", folder: own, turns: many })
      const text = transcriptOf({ session: "s1", folder: own, ends: opened({ file: `${diary}/a.md`, session: "s1" }) })
      yield* plantBeside({ transcript, name: "subagents/agent-x.jsonl", text })
    })
  }
]

layer(services)("a session that ran in the person's folders only", (it) => {
  it.effect(
    "is counted where it is private only because one of its thread opened a file there, and in no other case",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, own, diary } = yield* desk()
      const ends = opened({ file: `${diary}/a.md`, session: "s1" })
      yield* plant({ ...where, session: "s1", folder: own, ends })
      yield* plant({ ...where, session: "d", folder: own, ends: from("s1") })
      yield* plant({ ...where, session: "s2", folder: diary, ends })
      yield* plant({ ...where, session: "s3", folder: own })
      const linesFor = (list: OwnerList) =>
        Effect.map(plannedAt({ ...where, list }), ({ read }) => openedLines(read.threads))
      const listed = yield* linesFor(listing({ mine, acme, hidden: { folders: [diary] } }))
      const settled = yield* linesFor(listing({ mine: { ...mine, folders: [diary] }, acme }))
      deepStrictEqual(
        [listed, settled],
        [
          [
            "Sessions that are private only because one of their thread opened a file in a place listed private: 2. They would be yours otherwise."
          ],
          []
        ]
      )
    }, Effect.scoped)
  )

  for (const { says, name, plants } of ways)
    it.effect(
      `is private when it ${says}, listed by folder or by remote, and stays so without the line or the folder`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const at = yield* desk()
        const { where, diary, remove } = at
        yield* plants(at)
        const without = listing({ mine, acme })
        const byFolder = yield* told({
          where: { ...where, data: `${where.data}-folder` },
          runs: [{ list: listing({ mine, acme, hidden: { folders: [diary] } }) }, { list: without }]
        })
        const byRemote = yield* told({
          where: { ...where, data: `${where.data}-remote` },
          runs: [
            { list: listing({ mine, acme, hidden: { remotes: ["git.example/x/diary"] } }) },
            { goes: remove(diary) },
            { list: without }
          ]
        })
        deepStrictEqual(
          { byFolder, byRemote },
          {
            byFolder: [[`${name} OpenedPrivate`], [`${name} OpenedPrivate`]],
            byRemote: [[`${name} OpenedPrivate`], [`${name} OpenedPrivate`], [`${name} OpenedPrivate`]]
          }
        )
      }, Effect.scoped)
    )

  for (const { says, plants, name } of ways)
    it.effect(
      `stays the person's when it ${says}, and nobody lists that folder`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const at = yield* desk()
        yield* plants(at)
        const found = yield* told({ where: at.where, runs: [{ list: listing({ mine, acme }) }] })
        deepStrictEqual(found, [[`${name} OwnFolder captured`]])
      }, Effect.scoped)
    )

  it.effect(
    "is the client's when it opened a file of a client's too, and the person's once their line names the private folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, own, diary, clone } = yield* desk()
      const site = yield* clone({ folder: "site", remote: "acme-site" })
      const reads = (session: string) => opened({ file: `${diary}/a.md`, session })
      const ends = reads("s2") + opened({ file: `${site}/a.md`, session: "s2" })
      yield* plant({ ...where, session: "s1", folder: own, ends: reads("s1") })
      yield* plant({ ...where, session: "s2", folder: own, ends })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine, acme, hidden: { folders: [diary] } }) },
          { list: listing({ mine: { ...mine, folders: [diary] }, acme }) }
        ]
      })
      deepStrictEqual(found, [
        ["s1 OpenedPrivate", "s2 ClientFiles"],
        ["s1 OwnFolder captured", "s2 ClientFiles"]
      ])
    }, Effect.scoped)
  )
})

/** What shows whose the private folder is beside the line that calls it private, and the list with that line. */
type Sign = (
  at: Desk & { readonly remote: string; readonly around: string }
) => Effect.Effect<
  { readonly box: string; readonly acme: Partial<Pick<ListedOwner, "folders" | "remotes">> },
  Fails,
  PlannedNeeds
>

const signs: ReadonlyArray<{
  readonly says: string
  readonly isGone: boolean
  readonly inPlace: string
  readonly makes: Sign
}> = [
  {
    says: "a remote of the clone there",
    isGone: false,
    inPlace: " captured",
    makes: ({ clone, remote }) => Effect.map(clone({ folder: "box", remote }), (box) => ({ box, acme }))
  },
  {
    says: "a remote of the folder it was cloned from",
    isGone: false,
    inPlace: "",
    makes: Effect.fnUntraced(function* ({
      clone,
      git,
      remote
    }): Effect.fn.Return<{ readonly box: string; readonly acme: typeof acme }, Fails, PlannedNeeds> {
      const source = yield* clone({ folder: "source", remote })
      const box = yield* clone({ folder: "box", remote: "box" })
      yield* git("-C", box, "remote", "set-url", "origin", source)
      return { box, acme }
    })
  },
  {
    says: "a remote that an earlier run saw there",
    isGone: true,
    inPlace: " captured",
    makes: ({ clone, remote }) => Effect.map(clone({ folder: "box", remote }), (box) => ({ box, acme }))
  },
  {
    says: "a client's line around it",
    isGone: false,
    inPlace: " captured",
    makes: ({ clone, code, around }) =>
      Effect.map(clone({ folder: "job/box", remote: "box" }), (box) => ({
        box,
        acme: { folders: [`${code}/${around}`] }
      }))
  }
]
/** All five sessions of the story below with one placement. */
const everyone = (rule: string): ReadonlyArray<string> =>
  A.map(["a", "c1", "p1+p2", "r1", "s1"], (thread) => `${thread} ${rule}`)

const shown = { isClient: true, remote: "acme-site", around: "job" }
const other = { isClient: false, remote: "not-listed", around: "elsewhere" }

layer(services)("a session that opened a file in a private folder", (it) => {
  for (const { says, isGone, inPlace, makes } of signs)
    for (const kind of [shown, other])
      it.effect(
        `is ${kind.isClient ? "in doubt" : "private"} where ${says} shows ${kind.isClient ? "a client" : "no client"}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
          const at = yield* desk()
          const { where, own, remove } = at
          const { box, acme: theirs } = yield* makes({ ...at, ...kind })
          const reads = (session: string) => opened({ file: `${box}/a.md`, session })
          const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
            if (isGone) yield* remove(box)
            yield* plant({ ...where, session: "s1", folder: own, turns: many, hour: 30, ends: reads("s1") })
            yield* plant({ ...where, session: "p1", folder: own, turns: many, hour: 30, ends: reads("p1") })
            yield* plant({ ...where, session: "p2", folder: own, turns: many, hour: 30, ends: from("p1") })
            yield* plant({ ...where, session: "c1", folder: own, turns: many, hour: 30 })
            const ends = from("c1") + reads("c2") + modelLine("private/one")
            yield* plant({ ...where, session: "c2", folder: own, hour: 30, ends })
            yield* plant({ ...where, session: "r1", folder: box, turns: many, hour: 30, ends: reads("r1") })
          })
          const hidden = { folders: [box] }
          // Another session makes the first run look at the folder.
          yield* plant({ ...where, session: "a", folder: box })
          const found = yield* told({
            where,
            runs: [
              { list: listing({ mine, hidden: { folders: [box] } }) },
              { goes, list: listing({ mine, acme: theirs, hidden }) },
              { list: listing({ mine, acme: theirs }) },
              { list: listing({ mine, acme: { folders: [box] } }) },
              { list: listing({ mine: { ...mine, folders: [box] } }) }
            ]
          })
          const [ran, late] = isGone ? ["FolderGone", "FolderGone"] : ["ListedPrivate", "OpenedPrivate"]
          const copied = isGone ? "FolderGone" : "OwnFolder"
          const client = everyone("ClientFiles")
          const his = [
            `a OwnFolder${inPlace}`,
            "c1 ClientFiles",
            "p1+p2 OwnFolder captured",
            `r1 OwnFolder${inPlace}`,
            "s1 OwnFolder captured"
          ]
          const isPrivate = ["a ListedPrivate"]
          const alone = (copy: string) => ["a ListedPrivate", `c1 ${copy}`, `p1+p2 ${late}`, `r1 ${ran}`, `s1 ${late}`]
          const hides = ["a ListedPrivate", "c1 ClientHidden", "p1+p2 ClientHidden", `r1 ${ran}`, "s1 ClientHidden"]
          deepStrictEqual(
            found,
            kind.isClient
              ? [isPrivate, hides, client, client, his]
              : [isPrivate, alone(isGone ? copied : `${copied} captured`), alone(copied), client, his]
          )
        }, Effect.scoped)
      )

  it.effect(
    "stays in doubt without either line until his own names the folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, own, clone } = yield* desk()
      const box = yield* clone({ folder: "box", remote: "acme-site" })
      const opens = (session: string) => opened({ file: `${box}/a.md`, session })
      yield* plant({ ...where, session: "s1", folder: own, turns: many, ends: opens("s1") })
      yield* plant({ ...where, session: "p1", folder: own, turns: many, ends: opens("p1") })
      yield* plant({ ...where, session: "p2", folder: own, turns: many, ends: from("p1") })
      yield* plant({ ...where, session: "c1", folder: own, turns: many })
      yield* plant({
        ...where,
        session: "c2",
        folder: own,
        ends: from("c1") + opens("c2") + modelLine("private/one")
      })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine, acme, hidden: { folders: [box] } }) },
          { list: listing({ mine, hidden: { folders: [box] } }) },
          { list: listing({ mine }) },
          { list: listing({ mine: { ...mine, folders: [box] } }) }
        ]
      })
      const held = ["c1 ClientHidden", "p1+p2 ClientHidden", "s1 ClientHidden"]
      deepStrictEqual(found, [
        held,
        held,
        held,
        ["c1 OwnFolder captured", "p1+p2 OwnFolder captured", "s1 OwnFolder captured"]
      ])
    }, Effect.scoped)
  )
})

/** A place a client's sign is hidden at: what was used, the private line on it, the client's line and what happens later. */
interface Hidden {
  readonly place: string
  readonly hidden: string
  readonly acme: Partial<Pick<ListedOwner, "folders" | "remotes">>
  readonly goes?: Effect.Effect<unknown, Fails, PlannedNeeds>
}

/** A client's sign further off than the opened folder itself, with the private line that hides it. */
const further: ReadonlyArray<{
  readonly says: string
  /** What the same place says without that sign, for the session that ran there and for the one that opened a file. */
  readonly without: readonly [string, string]
  readonly makes: (at: Desk & { readonly isShown: boolean }) => Effect.Effect<Hidden, Fails, PlannedNeeds>
}> = [
  {
    says: "a client's line lies around a folder that is in no repository",
    without: ["ListedPrivate", "OpenedPrivate"],
    makes: Effect.fnUntraced(function* ({ code, isShown }): Effect.fn.Return<Hidden, Fails, PlannedNeeds> {
      const box = `${code}/job/box`
      yield* Effect.flatMap(FileSystem.FileSystem, (fs) => fs.makeDirectory(box, { recursive: true }))
      return { place: box, hidden: box, acme: { folders: [`${code}/${isShown ? "job" : "elsewhere"}`] } }
    })
  },
  {
    says: "a client's line lies around the folder it was cloned from, which is gone",
    without: ["PartUnread", "PartUnread"],
    makes: Effect.fnUntraced(function* ({ code, clone, git, isShown }): Effect.fn.Return<Hidden, Fails, PlannedNeeds> {
      const place = yield* clone({ folder: "box", remote: "box" })
      const source = `${code}/job/source`
      yield* git("-C", place, "remote", "set-url", "origin", source)
      return { place, hidden: source, acme: { folders: [`${code}/${isShown ? "job" : "elsewhere"}`] } }
    })
  },
  {
    says: "a client's repository stands around the one that it opened a file in",
    without: ["ListedPrivate", "OpenedPrivate"],
    makes: Effect.fnUntraced(function* ({ clone, isShown }): Effect.fn.Return<Hidden, Fails, PlannedNeeds> {
      const hidden = yield* clone({ folder: "job", remote: isShown ? "acme-site" : "not-listed" })
      const place = yield* clone({ folder: "job/box", remote: "own" })
      return { place, hidden, acme }
    })
  },
  {
    says: "a client's repository stands around one that is gone",
    without: ["ListedPrivate", "FolderGone"],
    makes: Effect.fnUntraced(function* ({ clone, remove, isShown }): Effect.fn.Return<Hidden, Fails, PlannedNeeds> {
      const hidden = yield* clone({ folder: "job", remote: isShown ? "acme-site" : "not-listed" })
      const place = yield* clone({ folder: "job/box", remote: "own" })
      return { place, hidden, acme, goes: remove(place) }
    })
  }
]

layer(services)("a session that opened a file where a private line hides a client's sign further off", (it) => {
  it.effect.each(further)(
    "is in doubt where $says",
    Effect.fnUntraced(function* ({ makes, without: [ran, other] }): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const found = yield* Effect.forEach(
        [true, false],
        Effect.fnUntraced(function* (isShown): Effect.fn.Return<unknown, Fails, PlannedNeeds> {
          const at = yield* desk()
          const { where, own } = at
          const { place, hidden, acme: theirs, goes = Effect.void } = yield* makes({ ...at, isShown })
          // Another session makes the first run look at the folder.
          yield* plant({ ...where, session: "a", folder: place })
          const ends = opened({ file: `${place}/a.md`, session: "s1" })
          const opens = plant({ ...where, session: "s1", folder: own, turns: many, hour: 30, ends })
          const list = listing({ mine, acme: theirs, hidden: { folders: [hidden] } })
          return yield* told({ where, runs: [{ list }, { goes: Effect.andThen(goes, opens) }] })
        }),
        { concurrency: 1 }
      )
      const said = (last: string) => [[`a ${ran}`], [`a ${ran}`, `s1 ${last}`]]
      deepStrictEqual(found, [said("ClientHidden"), said(other)])
    }, Effect.scoped)
  )
})

layer(services)("the person's own clone inside a copy of a client's clone that a private line names", (it) => {
  for (const { says, remote, rules } of [
    {
      says: "is in doubt until the client's sign counts again",
      remote: "acme-site",
      rules: ["ClientHidden", "ClientHidden", "ClientFiles"]
    },
    {
      says: "is the person's where that clone was nobody's",
      remote: "not-listed",
      rules: ["OwnFolder captured", "OwnFolder", "OwnFolder"]
    }
  ])
    it.effect(
      says,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const { where, own, code, clone, git } = yield* desk()
        const hidden = yield* clone({ folder: "hid", remote })
        yield* git("clone", "-q", hidden, `${code}/work`)
        const inside = yield* clone({ folder: "work/in", remote: "own" })
        yield* plant({ ...where, session: "ran", folder: inside })
        const ends = opened({ file: `${inside}/a.md`, session: "opened" })
        yield* plant({ ...where, session: "opened", folder: own, ends })
        const lists = [
          listing({ mine, acme, hidden: { folders: [hidden] } }),
          listing({ mine, hidden: { folders: [hidden] } }),
          listing({ mine, acme })
        ]
        const found = yield* told({ where, runs: A.map(lists, (list) => ({ list })) })
        const all = A.map(rules, (rule) => A.map(["opened", "ran"], (name) => `${name} ${rule}`))
        deepStrictEqual(found, all)
      }, Effect.scoped)
    )
})
