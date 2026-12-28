/**
 * That only a line of the list which is new and says a place is the person's lets a held session go. Lines that are
 * moved, renamed or taken out let none go. Every session and repository here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Digest from "effect/crypto/Digest"

import { modelLine } from "./support/ModelLines.fixture.ts"
import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plant } from "./support/PlannedRun.fixture.ts"
import { listing, stage, told } from "./support/Stories.fixture.ts"
import type { WorkshopFails as Fails } from "./support/Workshop.fixture.ts"
import { opened } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)
const own = "git.example/x/own"
const remotes = [own]

layer(services)("a session that ran in a client's folder", (it) => {
  it.effect(
    "stays the client's when the folder is moved and the client's line follows it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, move } = yield* stage()
      const folder = yield* clone({ folder: "acme", remote: "not-listed" })
      const moved = `${where.data}-moved`
      yield* plant({ ...where, session: "s1", folder })
      const before = listing({ mine: { folders: [code] }, acme: { folders: [folder] } })
      const after = listing({ mine: { folders: [code] }, acme: { folders: [moved] } })
      const found = yield* told({
        where,
        runs: [
          { list: before },
          { goes: move({ from: folder, to: moved }), list: after },
          { list: listing({ mine: { folders: [code, folder] }, acme: { folders: [moved] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays the client's when only the client's line is moved, while the folder stands",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone } = yield* stage()
      const folder = yield* clone({ folder: "acme", remote: "not-listed" })
      yield* plant({ ...where, session: "s1", folder })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { folders: [code] }, acme: { folders: [folder] } }) },
          { list: listing({ mine: { folders: [code] }, acme: { folders: [`${where.data}-moved`] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays the client's when the folder is deleted and the client's line is taken out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, remove } = yield* stage()
      const folder = yield* clone({ folder: "acme", remote: "not-listed" })
      yield* plant({ ...where, session: "s1", folder })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { folders: [code] }, acme: { folders: [folder] } }) },
          { goes: remove(folder), list: listing({ mine: { folders: [code] } }) },
          { list: listing({ mine: { folders: [code, `${folder}/docs`] } }) },
          { list: listing({ mine: { folders: [code, folder] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays the client's when the folder is deleted and the client's remote is renamed in the list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, remove } = yield* stage()
      const folder = yield* clone({ folder: "site", remote: "acme-site" })
      yield* plant({ ...where, session: "s1", folder })
      const mine = { folders: [code] }
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine, acme: { remotes: ["git.example/x/acme-site"] } }) },
          { goes: remove(folder), list: listing({ mine, acme: { remotes: ["git.example/x/acme-web"] } }) },
          { list: listing({ mine: { ...mine, remotes: ["git.example/x/acme-site"] } }) },
          { list: listing({ mine: { folders: [code, folder] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays the client's when it only opened a file there, whose folder and line are moved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, move } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const notes = `${code}/acme-notes`
      const moved = `${where.data}-moved`
      yield* fs.makeDirectory(notes)
      yield* plant({ ...where, session: "s1", folder, ends: opened({ file: `${notes}/a.md`, session: "s1" }) })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { folders: [code] }, acme: { folders: [notes] } }) },
          {
            goes: move({ from: notes, to: moved }),
            list: listing({ mine: { folders: [code] }, acme: { folders: [moved] } })
          },
          { list: listing({ mine: { folders: [code, notes] }, acme: { folders: [moved] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays the client's when the link it ran through leads elsewhere, and goes free by the place it led to then",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, move } = yield* stage()
      const folder = yield* clone({ folder: "acme", remote: "not-listed" })
      const mine = yield* clone({ folder: "own", remote: "own" })
      const link = `${code}/now`
      const moved = `${where.data}-moved`
      yield* fs.symlink(folder, link)
      yield* plant({ ...where, session: "s1", folder: link })
      const relinked = Effect.andThen(
        fs.remove(link),
        Effect.andThen(fs.symlink(mine, link), move({ from: folder, to: moved }))
      )
      const acme = { folders: [moved] }
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { folders: [code] }, acme: { folders: [folder] } }) },
          { goes: relinked, list: listing({ mine: { folders: [code] }, acme }) },
          { list: listing({ mine: { folders: [code, link] }, acme }) },
          { list: listing({ mine: { folders: [code, folder] }, acme }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays the client's when a clone of the person's stands where the client's line was, also for a private copy",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, move } = yield* stage()
      const mine = yield* clone({ folder: "own", remote: "own" })
      const folder = yield* clone({ folder: "acme", remote: "not-listed" })
      const typed = `{"type":"user","uuid":"s2-typed","cwd":"${mine}","message":{"content":"Look into ${folder}/a.md please."}}\n`
      const copy = `{"type":"derived-from","sessions":[{"id":"s3","via":"fork"}]}\n${modelLine("private/one")}`
      yield* plant({ ...where, session: "s1", folder })
      yield* plant({ ...where, session: "s2", folder: mine, ends: typed })
      yield* plant({ ...where, session: "s3", folder: mine })
      yield* plant({ ...where, session: "x", folder: mine, ends: copy + typed })
      const moved = `${where.data}-moved`
      const replaced = Effect.andThen(move({ from: folder, to: moved }), clone({ folder: "acme", remote: "own" }))
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes }, acme: { folders: [folder] } }) },
          { goes: replaced, list: listing({ mine: { remotes }, acme: { folders: [moved] } }) },
          { list: listing({ mine: { remotes, folders: [code] } }) }
        ]
      })
      const held = ["s1 ClientFiles", "s2 ClientNamed", "s3 ClientNamed"]
      deepStrictEqual(found, [held, held, held])
    }, Effect.scoped)
  )

  it.effect(
    "stays the client's when the client's line inside a folder of the person's is taken out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const mine = { remotes, folders: [folder] }
      const site = `${folder}/acme`
      yield* plant({ ...where, session: "s1", folder: site })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine, acme: { folders: [site] } }) },
          { list: listing({ mine }) },
          { list: listing({ mine: { remotes, folders: [folder, site] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays the client's when its remote is newly the person's, where a line of the client's had named the folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "acme", remote: "not-listed" })
      yield* plant({ ...where, session: "s1", folder })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes }, acme: { folders: [folder] } }) },
          { list: listing({ mine: { remotes: [...remotes, "git.example/x/not-listed"] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"]])
    }, Effect.scoped)
  )
})

layer(services)("a session that ran in a clone of a folder on this machine", (it) => {
  it.effect(
    "stays the client's when the folder it was cloned from is newly the person's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, git, address } = yield* stage()
      const source = yield* clone({ folder: "source", remote: "acme-site" })
      const folder = `${code}/copy`
      yield* git("clone", "--quiet", source, folder)
      yield* plant({ ...where, session: "s1", folder })
      const acme = { remotes: ["git.example/x/acme-site"] }
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes: [own] }, acme }) },
          {
            goes: address({ folder: source, remote: "own" }),
            list: listing({ mine: { remotes: [own], folders: [source] }, acme })
          },
          { list: listing({ mine: { remotes: [own], folders: [source, folder] }, acme }) }
        ]
      })
      // The copy has no remote but a folder of this machine, so the session still waits for the name of its repository.
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays the client's when a second remote of it is newly the person's, as the folder it was cloned from is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, git, address } = yield* stage()
      const source = yield* clone({ folder: "source", remote: "acme-site" })
      const folder = `${code}/copy`
      yield* git("clone", "--quiet", source, folder)
      yield* git("-C", folder, "remote", "add", "second", "https://git.example/x/second.git")
      yield* plant({ ...where, session: "s1", folder })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes }, acme: { remotes: ["git.example/x/acme-site"] } }) },
          {
            goes: address({ folder: source, remote: "own" }),
            list: listing({ mine: { remotes: [...remotes, "git.example/x/second"], folders: [source] } })
          }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"]])
    }, Effect.scoped)
  )

  it.effect(
    "is the client's again when the line that named the clone is taken out, though clone and source are gone by then",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, git, remove } = yield* stage()
      const source = yield* clone({ folder: "source", remote: "acme-site" })
      const folder = `${code}/copy`
      yield* git("clone", "--quiet", source, folder)
      yield* plant({ ...where, session: "s1", folder })
      const acme = { remotes: ["git.example/x/acme-site"] }
      const replaced = Effect.all([remove(folder), remove(source), clone({ folder: "source", remote: "own" })], {
        concurrency: 1
      })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes, folders: [folder] }, acme }) },
          { goes: replaced, list: listing({ mine: { remotes }, acme }) }
        ]
      })
      deepStrictEqual(found, [["s1 OwnFolder"], ["s1 ClientFiles"]])
    }, Effect.scoped)
  )
})

layer(services)("a session that ran in a private folder", (it) => {
  it.effect(
    "stays private when the folder's remote is the person's now, and when a line around it is added",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, address } = yield* stage()
      const folder = yield* clone({ folder: "kept", remote: "kept" })
      yield* plant({ ...where, session: "s1", folder })
      const hidden = { remotes: ["git.example/x/kept"] }
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes: [own] }, hidden }) },
          { goes: address({ folder, remote: "own" }) },
          { list: listing({ mine: { remotes: [own], folders: [code] }, hidden }) },
          { list: listing({ mine: { remotes: [own], folders: [code] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ListedPrivate"], ["s1 ListedPrivate"], ["s1 ListedPrivate"], ["s1 ListedPrivate"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays private when the folder's line is taken out and a clone of the person's stands there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, remove } = yield* stage()
      const folder = yield* clone({ folder: "kept", remote: "not-listed" })
      yield* plant({ ...where, session: "s1", folder })
      const mine = { remotes: [own] }
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine, hidden: { folders: [folder] } }) },
          {
            goes: Effect.andThen(remove(folder), clone({ folder: "kept", remote: "own" })),
            list: listing({ mine })
          },
          { list: listing({ mine: { ...mine, folders: [folder] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ListedPrivate"], ["s1 ListedPrivate"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )
})

layer(services)("a session whose place a line of the person's named before it was judged", (it) => {
  it.effect(
    "stays the client's when the client's line on the link it ran through is taken out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* stage()
      const folder = yield* clone({ folder: "site", remote: "not-listed" })
      const link = `${code}/work`
      yield* fs.symlink(folder, link)
      yield* plant({ ...where, session: "s1", folder: link })
      const mine = { folders: [folder] }
      const found = yield* told({
        where,
        runs: [{ list: listing({ mine, acme: { folders: [link] } }) }, { list: listing({ mine }) }]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"]])
    }, Effect.scoped)
  )
})
