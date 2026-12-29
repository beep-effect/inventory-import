/**
 * That no session gets out as the person's own by a link, a copy, a deleted folder or a line of the list that speaks of
 * something else. Every session and repository here is invented.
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
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { modelLine } from "./support/ModelLines.fixture.ts"
import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plant, transcriptOf } from "./support/PlannedRun.fixture.ts"
import { listing, stage, told } from "./support/Stories.fixture.ts"
import type { WorkshopFails as Fails } from "./support/Workshop.fixture.ts"
import { opened } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)
const remotes = ["git.example/x/own"]
const acme = { remotes: ["git.example/x/acme-site"] }

layer(services)("a session that used a link in the person's repository to a client's clone", (it) => {
  for (const { says, by, isDeleted, rule } of [
    { says: "is in doubt once the clone is gone", by: "own/lnk", isDeleted: true, rule: "FolderGone" },
    { says: "is in doubt the same without the link", by: "job", isDeleted: true, rule: "FolderGone" },
    { says: "is the client's while the clone stands", by: "own/lnk", isDeleted: false, rule: "ClientFiles" }
  ])
    it.effect(
      says,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone, remove } = yield* stage()
        const folder = yield* clone({ folder: "own", remote: "own" })
        const job = yield* clone({ folder: "job", remote: "acme-site" })
        yield* fs.symlink(job, `${folder}/lnk`)
        const ends = opened({ file: `${code}/${by}/a.md`, session: "s1" })
        yield* plant({ ...where, session: "s1", folder, ends })
        const goes = isDeleted ? remove(job) : Effect.void
        const found = yield* told({ where, runs: [{ goes, list: listing({ mine: { remotes }, acme }) }] })
        deepStrictEqual(found, [[`s1 ${rule}`]])
      }, Effect.scoped)
    )

  it.effect(
    "is in doubt once the clone is gone, whatever an earlier run saw the link lead to",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, remove } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const before = yield* clone({ folder: "before", remote: "not-listed" })
      const link = `${code}/lnk`
      yield* fs.symlink(before, link)
      const opening = (session: string) => opened({ file: `${link}/a.md`, session })
      yield* plant({ ...where, session: "s0", folder, ends: opening("s0") })
      const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const job = yield* clone({ folder: "job", remote: "acme-site" })
        yield* fs.remove(link)
        yield* fs.symlink(job, link)
        yield* plant({ ...where, session: "s1", folder, hour: 30, ends: opening("s1") })
        yield* remove(job)
      })
      const found = yield* told({ where, runs: [{ list: listing({ mine: { remotes }, acme }) }, { goes }] })
      deepStrictEqual(found, [["s0 OwnFolder captured"], ["s0 OwnFolder", "s1 FolderGone"]])
    }, Effect.scoped)
  )
})

layer(services)("a session made from one that was held and is deleted since", (it) => {
  // One that names a source which is not there is never captured, whoever's it is.
  for (const { says, first, ends, last } of [
    {
      says: "names it",
      first: "d",
      ends: `{"type":"derived-from","sessions":[{"id":"p","via":"fork"}]}\n`,
      last: "OwnFolder"
    },
    { says: "only holds its lines", first: "p", ends: "", last: "OwnFolder captured" }
  ])
    it.effect(
      `is held from its first run on where it ${says}, also where the clone is the person's by then`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, clone, address } = yield* stage()
        const folder = yield* clone({ folder: "x", remote: "not-listed" })
        const source = yield* plant({ ...where, session: "p", folder })
        const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
          yield* address({ folder, remote: "own" })
          yield* fs.remove(source)
          const file = yield* plant({ ...where, session: "d", folder, hour: 30 })
          const text = transcriptOf({ session: first, folder }) + transcriptOf({ session: "d", folder, turns: 2, ends })
          yield* fs.writeFileString(file, text)
          yield* fs.utimes(file, 30 * 3600, 30 * 3600)
          yield* plant({ ...where, session: "e", folder, hour: 30 })
        })
        const found = yield* told({
          where,
          runs: [
            { list: listing({ mine: { remotes } }) },
            { goes },
            { list: listing({ mine: { remotes, folders: [folder] } }) }
          ]
        })
        deepStrictEqual(found, [["p NoOwner"], ["d NoOwner", "e OwnFolder captured"], [`d ${last}`, "e OwnFolder"]])
      }, Effect.scoped)
    )
})

layer(services)("a session in doubt for a file that it opened", (it) => {
  it.effect(
    "stays in doubt when a private line names the folder that was shut, open again or deleted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, remove } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const box = `${code}/box`
      yield* fs.makeDirectory(`${box}/deep`, { recursive: true })
      const file = `${box}/deep/a.md`
      yield* plant({ ...where, session: "s1", folder, ends: opened({ file, session: "s1" }) })
      yield* fs.chmod(box, 0o000)
      yield* Effect.addFinalizer(() => Effect.ignore(fs.chmod(box, 0o700)))
      const mine = { remotes }
      const found = yield* told({
        where: { ...where, home: code },
        runs: [
          { list: listing({ mine }) },
          { goes: fs.chmod(box, 0o700), list: listing({ mine, hidden: { folders: [box] } }) },
          { goes: remove(box) },
          { list: listing({ mine: { remotes, folders: [box] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 PartUnread"], ["s1 PartUnread"], ["s1 PartUnread"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays in doubt when a private line names the folder that is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const gone = `${code}/gone`
      yield* plant({ ...where, session: "s1", folder, ends: opened({ file: `${gone}/a.md`, session: "s1" }) })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { list: listing({ mine: { remotes }, hidden: { folders: [gone] } }) },
          { list: listing({ mine: { remotes, folders: [gone] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 FolderGone"], ["s1 FolderGone"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  for (const { says, breaks } of [
    { says: "could not be read", breaks: true },
    { says: "is a client's", breaks: false }
  ])
    it.effect(
      `is held by a clone whose source ${says}, until a line names the clone and not its source`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone, git } = yield* stage()
        const folder = yield* clone({ folder: "own", remote: "own" })
        const source = yield* clone({ folder: "source", remote: "acme-site" })
        const copy = `${code}/copy`
        yield* git("clone", source, copy)
        const config = `${source}/.git/config`
        const kept = yield* fs.readFileString(config)
        if (breaks) yield* fs.writeFileString(config, "[remote \n")
        yield* plant({ ...where, session: "s1", folder, ends: opened({ file: `${copy}/a.md`, session: "s1" }) })
        const first = listing({ mine: { remotes }, acme })
        const found = yield* told({
          where,
          runs: [
            { list: first },
            { goes: fs.writeFileString(config, kept), list: listing({ mine: { remotes, folders: [source] } }) },
            { list: listing({ mine: { remotes, folders: [copy] } }) }
          ]
        })
        const rule = breaks ? "s1 PartUnread" : "s1 ClientFiles"
        deepStrictEqual(found, [[rule], [rule], ["s1 OwnFolder captured"]])
      }, Effect.scoped)
    )
})

layer(services)("a session in the person's own repository inside a client's", (it) => {
  it.effect(
    "stays the client's when the client's line is taken out and the inner remote gets a line of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, git } = yield* stage()
      yield* clone({ folder: "job", remote: "acme-site" })
      const inner = yield* clone({ folder: "job/lib", remote: "own" })
      yield* git("-C", inner, "remote", "set-url", "origin", "git@git.example:me/widgets.git")
      yield* plant({ ...where, session: "s1", folder: inner })
      const all = ["git.example/me/*"]
      const written = [...all, "git.example/me/widgets"]
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes: all }, acme }) },
          { list: listing({ mine: { remotes: all } }) },
          { list: listing({ mine: { remotes: written } }) },
          { list: listing({ mine: { remotes: written, folders: [inner] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )
})

layer(services)("a session that ran in the second of three clones at one place", (it) => {
  it.effect(
    "stays held when the remote of the first gets a line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, remove } = yield* stage()
      const folder = yield* clone({ folder: "x", remote: "one" })
      yield* plant({ ...where, session: "s0", folder })
      const again = (remote: string) => Effect.andThen(remove(folder), clone({ folder: "x", remote }))
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { goes: Effect.andThen(again("two"), plant({ ...where, session: "s1", folder, hour: 30 })) },
          { goes: again("own"), list: listing({ mine: { remotes: [...remotes, "git.example/x/one"] } }) }
        ]
      })
      deepStrictEqual(found, [["s0 NoOwner"], ["s0 NoOwner", "s1 NoOwner"], ["s0 NoOwner", "s1 NoOwner"]])
    }, Effect.scoped)
  )
})

layer(services)("a session whose private copy opened a file in a clone that is gone", (it) => {
  for (const { says, runsBefore, last } of [
    { says: "stays in doubt by a line around a clone that an earlier run knew", runsBefore: true, last: "FolderGone" },
    {
      says: "is the person's by a line around a place nothing is known of",
      runsBefore: false,
      last: "OwnFolder captured"
    }
  ])
    it.effect(
      `${says}, like one that opened it itself`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const { where, code, clone, remove } = yield* stage()
        const folder = yield* clone({ folder: "own", remote: "own" })
        const site = yield* clone({ folder: "x", remote: "not-listed" })
        const file = `${site}/a.md`
        if (runsBefore) yield* plant({ ...where, session: "s0", folder: site })
        const copy = `{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n${modelLine("private/one")}`
        const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
          yield* remove(site)
          yield* plant({ ...where, session: "s1", folder, hour: 30 })
          yield* plant({ ...where, session: "x", folder, hour: 30, ends: copy + opened({ file, session: "x" }) })
          yield* plant({ ...where, session: "s3", folder, hour: 30, ends: opened({ file, session: "s3" }) })
        })
        const found = yield* told({
          where,
          runs: [
            { list: listing({ mine: { remotes } }) },
            { goes },
            { list: listing({ mine: { remotes, folders: [code] } }) },
            { list: listing({ mine: { remotes, folders: [code, site] } }) }
          ]
        })
        const before = (rule: string) => (runsBefore ? [`s0 ${rule}`] : [])
        const both = (rule: string) => [`s1 ${rule}`, `s3 ${rule}`]
        const lasts = runsBefore ? "OwnFolder captured" : "OwnFolder"
        deepStrictEqual(found, [
          before("NoOwner"),
          [...before("NoOwner"), ...both("FolderGone")],
          [...before("NoOwner"), ...both(last)],
          [...before("OwnFolder captured"), ...both(lasts)]
        ])
      }, Effect.scoped)
    )
})

layer(services)("a session in a folder that a client's line names", (it) => {
  for (const { says, isLink } of [
    { says: "by a link to it", isLink: true },
    { says: "itself", isLink: false }
  ])
    it.effect(
      `stays the client's by a wider line of the person's, where the client's named it ${says}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone } = yield* stage()
        const own = yield* clone({ folder: "own", remote: "own" })
        const folder = `${own}/job`
        yield* fs.makeDirectory(folder)
        const link = `${code}/lnk`
        yield* fs.symlink(folder, link)
        yield* plant({ ...where, session: "s1", folder })
        const found = yield* told({
          where,
          runs: [
            { list: listing({ mine: { remotes }, acme: { folders: [isLink ? link : folder] } }) },
            { list: listing({ mine: { remotes } }) },
            { list: listing({ mine: { remotes, folders: [own] } }) },
            { list: listing({ mine: { remotes, folders: [own, folder] } }) }
          ]
        })
        deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder captured"]])
      }, Effect.scoped)
    )
})

layer(services)("a session that ran in a private folder and more often at home", (it) => {
  it.effect(
    "is private, and stays the person's where the other folder was nobody's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const [hidden, plain] = [`${code}/hidden`, yield* clone({ folder: "plain", remote: "not-listed" })]
      yield* fs.makeDirectory(hidden)
      const both = Effect.fnUntraced(function* (at: {
        readonly session: string
        readonly first: string
      }): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const file = yield* plant({ ...where, session: at.session, folder })
        const text = transcriptOf({ session: at.session, folder: at.first })
        yield* fs.writeFileString(file, text + transcriptOf({ session: at.session, folder, turns: 3 }))
      })
      yield* both({ session: "s1", first: hidden })
      yield* both({ session: "s2", first: plain })
      const list = listing({ mine: { remotes }, hidden: { folders: [hidden] } })
      const found = yield* told({ where, runs: [{ list }] })
      deepStrictEqual(found, [["s1 ListedPrivate", "s2 OwnFolder captured"]])
    }, Effect.scoped)
  )
})

layer(services)("a session that no earlier run saw", (it) => {
  it.effect(
    "is not the person's where it ran in a stranger's clone by a link in their repository",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* stage()
      const own = yield* clone({ folder: "own", remote: "own" })
      const other = yield* clone({ folder: "other", remote: "not-listed" })
      yield* fs.symlink(other, `${own}/lnk`)
      yield* fs.symlink(`${own}/docs`, `${own}/inside`)
      yield* fs.makeDirectory(`${own}/docs`)
      yield* plant({ ...where, session: "s1", folder: `${own}/lnk` })
      yield* plant({ ...where, session: "s2", folder: `${own}/inside` })
      const found = yield* told({ where, runs: [{ list: listing({ mine: { remotes, folders: [own] } }) }] })
      deepStrictEqual(found, [["s1 NoOwner", "s2 OwnFolder captured"]])
    }, Effect.scoped)
  )

  for (const { says, file, isShut, rule } of [
    {
      says: "a file it opened in a folder listed private that is shut",
      file: "/a.md",
      isShut: true,
      rule: "PartUnread"
    },
    { says: "a folder it opened that is listed private and shut", file: "", isShut: true, rule: "PartUnread" },
    {
      says: "a file it opened in a folder listed private that is gone",
      file: "/a.md",
      isShut: false,
      rule: "FolderGone"
    }
  ])
    it.effect(
      `is in doubt for ${says}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone } = yield* stage()
        const folder = yield* clone({ folder: "own", remote: "own" })
        const box = `${code}/box`
        if (isShut) yield* fs.makeDirectory(`${box}/deep`, { recursive: true })
        yield* plant({ ...where, session: "s1", folder, ends: opened({ file: `${box}/deep${file}`, session: "s1" }) })
        if (isShut) yield* fs.chmod(box, 0o000)
        yield* Effect.addFinalizer(() => Effect.ignore(fs.chmod(box, 0o700)))
        const hidden = { folders: [box, `${box}/deep`] }
        const found = yield* told({
          where: { ...where, home: code },
          runs: [{ list: listing({ mine: { remotes }, hidden }) }]
        })
        deepStrictEqual(found, [[`s1 ${rule}`]])
      }, Effect.scoped)
    )

  it.effect(
    "is in doubt for a file it opened in a repository listed private whose settings cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const box = yield* clone({ folder: "box", remote: "acme-site" })
      yield* fs.writeFileString(`${box}/.git/config`, "[remote")
      yield* plant({ ...where, session: "s1", folder, ends: opened({ file: `${box}/a.md`, session: "s1" }) })
      const list = listing({ mine: { remotes }, acme, hidden: { folders: [box] } })
      const found = yield* told({ where, runs: [{ list }] })
      deepStrictEqual(found, [["s1 PartUnread"]])
    }, Effect.scoped)
  )

  it.effect(
    "is the person's where a link that it used leads into a shared tool that is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      yield* Effect.forEach(["tool", "other"], (one) => fs.symlink(`${code}/${one}/deep`, `${folder}/${one}`), {
        concurrency: 1,
        discard: true
      })
      yield* Effect.forEach(
        ["tool", "other"],
        (one) =>
          plant({ ...where, session: one, folder, ends: opened({ file: `${folder}/${one}/in/a.md`, session: one }) }),
        { concurrency: 1, discard: true }
      )
      const list = Struct.assign(listing({ mine: { remotes } }), { sharedTools: [`${code}/tool`] })
      const found = yield* told({ where, runs: [{ list }] })
      deepStrictEqual(found, [["other FolderGone", "tool OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "is not the person's in a stranger's clone that a link leads to, where a clone of theirs stood",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone, remove } = yield* stage()
      const folder = yield* clone({ folder: "box", remote: "own" })
      const other = yield* clone({ folder: "other", remote: "not-listed" })
      yield* plant({ ...where, session: "s1", folder })
      const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        yield* remove(folder)
        yield* fs.symlink(other, folder)
        yield* plant({ ...where, session: "s2", folder, hour: 30 })
      })
      const found = yield* told({ where, runs: [{ list: listing({ mine: { remotes } }) }, { goes }] })
      deepStrictEqual(found, [["s1 OwnFolder captured"], ["s1 NoOwner", "s2 NoOwner"]])
    }, Effect.scoped)
  )

  it.effect(
    "is in doubt for a clone whose source is listed private and shut, though the person's own stands beside it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, git } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const source = yield* clone({ folder: "source", remote: "acme-site" })
      const copy = `${code}/copy`
      yield* git("clone", source, copy)
      // Git takes a source without its `.git` too, so this one can be meant as well.
      yield* clone({ folder: "source.git", remote: "own" })
      yield* plant({ ...where, session: "s1", folder, ends: opened({ file: `${copy}/a.md`, session: "s1" }) })
      yield* fs.chmod(source, 0o000)
      yield* Effect.addFinalizer(() => Effect.ignore(fs.chmod(source, 0o700)))
      const list = listing({ mine: { remotes }, acme, hidden: { folders: [source] } })
      const found = yield* told({ where: { ...where, home: code }, runs: [{ list }] })
      deepStrictEqual(found, [["s1 PartUnread"]])
    }, Effect.scoped)
  )

  for (const { says, isShut } of [
    { says: "shut", isShut: true },
    { says: "gone", isShut: false }
  ])
    it.effect(
      `is in doubt for a clone whose source is listed private and ${says}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone, git, remove } = yield* stage()
        const folder = yield* clone({ folder: "own", remote: "own" })
        const source = yield* clone({ folder: "source", remote: "acme-site" })
        const copy = `${code}/copy`
        yield* git("clone", source, copy)
        yield* plant({ ...where, session: "s1", folder, ends: opened({ file: `${copy}/a.md`, session: "s1" }) })
        yield* isShut ? fs.chmod(source, 0o000) : remove(source)
        yield* Effect.addFinalizer(() => Effect.ignore(fs.chmod(source, 0o700)))
        const found = yield* told({
          where: { ...where, home: code },
          runs: [{ list: listing({ mine: { remotes }, acme, hidden: { folders: [source] } }) }]
        })
        deepStrictEqual(found, [["s1 PartUnread"]])
      }, Effect.scoped)
    )
})

layer(services)("a session made from one that was made from one that was held", (it) => {
  it.effect(
    "is held too, where both of those are deleted before a run sees it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone, address } = yield* stage()
      const own = yield* clone({ folder: "own", remote: "own" })
      const folder = yield* clone({ folder: "x", remote: "not-listed" })
      const from = (id: string) => `{"type":"derived-from","sessions":[{"id":"${id}","via":"fork"}]}\n`
      const first = yield* plant({ ...where, session: "p", folder })
      const second = yield* plant({ ...where, session: "d", folder: own, ends: from("p") })
      const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        yield* address({ folder, remote: "own" })
        yield* Effect.forEach([first, second], (one) => fs.remove(one), { concurrency: 1, discard: true })
        yield* plant({ ...where, session: "e", folder, hour: 30, ends: from("d") })
        yield* plant({ ...where, session: "f", folder, hour: 30 })
      })
      const found = yield* told({ where, runs: [{ list: listing({ mine: { remotes } }) }, { goes }] })
      deepStrictEqual(found, [["d+p NoOwner"], ["e NoOwner", "f OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "is held for a place that only the first of three used, where the first two are deleted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone, address } = yield* stage()
      const own = yield* clone({ folder: "own", remote: "own" })
      const folder = yield* clone({ folder: "x", remote: "not-listed" })
      const from = (id: string) => `{"type":"derived-from","sessions":[{"id":"${id}","via":"fork"}]}\n`
      const first = yield* plant({ ...where, session: "p", folder })
      const second = yield* plant({ ...where, session: "d", folder: own, ends: from("p") })
      const list = listing({ mine: { remotes } })
      const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        yield* address({ folder, remote: "own" })
        yield* Effect.forEach([first, second], (one) => fs.remove(one), { concurrency: 1, discard: true })
        yield* plant({ ...where, session: "e", folder: own, hour: 30, ends: from("d") })
        yield* plant({ ...where, session: "g", folder, hour: 30, ends: from("e") })
      })
      const found = yield* told({ where, runs: [{ list }, { goes }] })
      deepStrictEqual(found, [["d+p NoOwner"], ["e+g NoOwner"]])
    }, Effect.scoped)
  )
})

layer(services)("a place that was gone, with a new line around it", (it) => {
  const copy = `{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n${modelLine("private/one")}`

  for (const { used, isPrivate } of [
    { used: "the session ran in", isPrivate: false },
    { used: "its private copy opened a file of", isPrivate: true }
  ])
    for (const { says, stood, isHis } of [
      { says: "is settled where nothing is known of it", stood: [], isHis: true },
      { says: "is settled where a run saw the person's clone", stood: ["own"], isHis: true },
      { says: "stays in doubt once a run saw a stranger's clone", stood: ["not-listed"], isHis: false },
      { says: "stays in doubt once a run saw a repository without a remote", stood: [""], isHis: false },
      { says: "stays in doubt once a run saw the person's clone after such a one", stood: ["", "own"], isHis: false },
      { says: "stays in doubt once a run saw such a one after the person's clone", stood: ["own", ""], isHis: false }
    ])
      it.effect(
        `${says}, where ${used} it`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
          const { where, code, clone, git, remove } = yield* stage()
          const folder = `${code}/x/in`
          const home = yield* clone({ folder: "own", remote: "own" })
          yield* plant({ ...where, session: "s1", folder: isPrivate ? home : folder })
          if (isPrivate)
            yield* plant({
              ...where,
              session: "s2",
              folder: home,
              ends: copy + opened({ file: `${folder}/a.md`, session: "s2" })
            })
          const stands = (name: string) =>
            Str.isEmpty(name) ? git("init", `${code}/x`) : Effect.asVoid(clone({ folder: "x", remote: name }))
          const rule = isHis ? "OwnFolder" : "FolderGone"
          const mine = { remotes }
          const found = yield* told({
            where,
            runs: [
              { list: listing({ mine }) },
              { list: listing({ mine: { ...mine, folders: [code] } }) },
              ...A.flatMap(stood, (name) => [{ goes: stands(name) }, { goes: remove(`${code}/x`) }]),
              { list: listing({ mine }) },
              { list: listing({ mine: { ...mine, folders: [code] } }) }
            ]
          })
          const last = A.map(A.takeRight(found, 3), (one) => Str.replaceAll(" captured", "")(A.join(one, "+")))
          deepStrictEqual(
            [A.head(found), last],
            [O.some(["s1 FolderGone"]), [`s1 ${rule}`, "s1 FolderGone", `s1 ${rule}`]]
          )
        }, Effect.scoped)
      )
})

layer(services)("a folder inside a repository, where the person's own clone stood before", (it) => {
  for (const { says, remote, rule, first } of [
    {
      says: "belongs to the private repository around it",
      remote: "hidden",
      rule: "ListedPrivate",
      first: "OwnFolder captured"
    },
    {
      says: "belongs to the client's repository around it",
      remote: "acme-site",
      rule: "ClientFiles",
      first: "ClientFiles"
    },
    {
      says: "is nobody's in a repository that nobody listed",
      remote: "not-listed",
      rule: "NoOwner",
      first: "OwnFolder captured"
    }
  ])
    it.effect(
      says,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, clone, remove } = yield* stage()
        yield* clone({ folder: "a", remote })
        const folder = yield* clone({ folder: "a/in", remote: "own" })
        yield* plant({ ...where, session: "s1", folder })
        const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
          yield* remove(folder)
          yield* fs.makeDirectory(folder)
          yield* plant({ ...where, session: "s2", folder, hour: 30 })
        })
        const list = listing({ mine: { remotes }, acme, hidden: { remotes: ["git.example/x/hidden"] } })
        const found = yield* told({ where, runs: [{ list }, { goes }] })
        deepStrictEqual(
          [A.head(found), O.flatMap(A.last(found), A.last)],
          [O.some([`s1 ${first}`]), O.some(`s2 ${rule}`)]
        )
      }, Effect.scoped)
    )

  for (const { says, isAround, isHis } of [
    { says: "stays in doubt under a line around both, if the outer one has no remote", isAround: true, isHis: false },
    { says: "is settled by a line around it, if there is no outer repository", isAround: false, isHis: true }
  ])
    it.effect(
      `is gone and ${says}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const { where, code, clone, git, remove } = yield* stage()
        const folder = yield* clone({ folder: "a/in", remote: "own" })
        yield* isAround ? git("init", `${code}/a`) : Effect.void
        yield* plant({ ...where, session: "s1", folder })
        const goes = Effect.andThen(remove(folder), plant({ ...where, session: "s2", folder, hour: 30 }))
        const found = yield* told({
          where,
          runs: [
            { list: listing({ mine: { remotes } }) },
            { goes },
            { list: listing({ mine: { remotes, folders: [code] } }) }
          ]
        })
        deepStrictEqual(A.map(A.drop(found, 1), A.last), [
          O.some("s2 FolderGone"),
          O.some(isHis ? "s2 OwnFolder captured" : "s2 FolderGone")
        ])
      }, Effect.scoped)
    )
})

layer(services)("a linked worktree of a client's repository that was removed", (it) => {
  for (const { says, theirs, end } of [
    {
      says: "holds a session that ran there, though the person's own clone stands there now",
      theirs: "K",
      end: ["s0 ClientFiles", "s1 ClientFiles"]
    },
    {
      says: "leaves such a session to that clone where the repository was nobody's",
      theirs: "other",
      end: ["s0 NoOwner", "s1 OwnFolder captured"]
    }
  ])
    it.effect(
      says,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const { where, code, clone, git, remove } = yield* stage()
        const [kept, folder] = [`${code}/K`, `${code}/t1`]
        yield* git("init", kept)
        const person = ["-c", "user.name=I", "-c", "user.email=i@git.example"]
        yield* git("-C", kept, ...person, "commit", "--allow-empty", "-m", "b")
        yield* git("-C", kept, "worktree", "add", folder)
        yield* plant({ ...where, session: "s0", folder })
        const goes = plant({ ...where, session: "s1", folder, hour: 30 }).pipe(
          Effect.andThen(remove(folder)),
          Effect.andThen(clone({ folder: "t1", remote: "own" }))
        )
        const list = listing({ mine: { remotes }, acme: { folders: [`${code}/${theirs}`] } })
        const found = yield* told({ where, runs: [{ list }, { goes }] })
        deepStrictEqual(A.last(found), O.some(end))
      }, Effect.scoped)
    )
})

layer(services)("clones made from a client's clone, by its own path and by a link in the person's folder", (it) => {
  for (const { says, remote, isGone, end } of [
    { says: "are both in doubt once it is gone", remote: "acme-site", isGone: true, end: "PartUnread" },
    { says: "are both the client's while it stands", remote: "acme-site", isGone: false, end: "ClientFiles" },
    { says: "are both the person's where it is theirs", remote: "own", isGone: false, end: "OwnFolder" }
  ])
    it.effect(
      says,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone, git, remove } = yield* stage()
        const source = yield* clone({ folder: "source", remote })
        const link = `${code}/me/lnk`
        yield* fs.makeDirectory(`${code}/me`)
        yield* fs.symlink(source, link)
        yield* git("clone", "-q", link, `${code}/one`)
        // Git writes the place itself down, where a person can have written the link.
        yield* git("-C", `${code}/one`, "remote", "set-url", "origin", link)
        yield* git("clone", "-q", source, `${code}/two`)
        yield* plant({ ...where, session: "one", folder: `${code}/one` })
        yield* plant({ ...where, session: "two", folder: `${code}/two` })
        yield* isGone ? remove(source) : Effect.void
        const list = listing({ mine: { remotes, folders: [`${code}/me`] }, acme })
        const found = yield* told({ where, runs: [{ list }] })
        deepStrictEqual(found, [[`one ${end}`, `two ${end}`]])
      }, Effect.scoped)
    )
})
