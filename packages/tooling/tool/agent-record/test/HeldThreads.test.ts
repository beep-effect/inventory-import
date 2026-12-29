/**
 * That a doubt or an owner that a run found stays with every session that holds the lines it was found in, and with
 * every place it was found of. Every session and repository here is invented.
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
const compacted = '{"type":"system","subtype":"compact_boundary","uuid":"mark"}\n'

layer(services)("a session that ran in nobody's clone", (it) => {
  it.effect(
    "is held when the clone is deleted and a line around it is added, and goes free by one that names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, remove } = yield* stage()
      const folder = yield* clone({ folder: "x", remote: "not-listed" })
      yield* plant({ ...where, session: "s1", folder })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { goes: remove(folder), list: listing({ mine: { remotes, folders: [code] } }) },
          { list: listing({ mine: { remotes, folders: [code, folder] } }) },
          { list: listing({ mine: { remotes, folders: [code] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 NoOwner"], ["s1 NoOwner"], ["s1 OwnFolder captured"], ["s1 NoOwner"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays held by a new line for its remote, and goes free by one for its folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, git } = yield* stage()
      const folder = yield* clone({ folder: "x", remote: "one" })
      yield* git("-C", folder, "remote", "add", "second", "git@git.example:x/two.git")
      yield* plant({ ...where, session: "s1", folder })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { list: listing({ mine: { remotes: [...remotes, "git.example/x/one"] } }) },
          { list: listing({ mine: { remotes: [...remotes, "git.example/x/one", "git.example/x/two"] } }) },
          { list: listing({ mine: { remotes, folders: [folder] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 NoOwner"], ["s1 NoOwner"], ["s1 NoOwner"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "is held as a client's once the remote that the clone had then is the client's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, remove } = yield* stage()
      const folder = yield* clone({ folder: "x", remote: "not-listed" })
      yield* plant({ ...where, session: "s1", folder })
      const mine = { remotes }
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine }) },
          { goes: Effect.andThen(remove(folder), clone({ folder: "x", remote: "own" })) },
          { list: listing({ mine, acme: { remotes: ["git.example/x/not-listed"] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 NoOwner"], ["s1 NoOwner"], ["s1 ClientFiles"]])
    }, Effect.scoped)
  )

  it.effect(
    "is held when it goes on in a folder inside, and not for a clone of the person's inside",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone, address } = yield* stage()
      const folder = yield* clone({ folder: "x", remote: "not-listed" })
      const inside = yield* clone({ folder: "x/tools", remote: "own" })
      const docs = `${folder}/docs`
      yield* fs.makeDirectory(docs)
      const goesOn = Effect.fnUntraced(function* (at: {
        readonly session: string
        readonly folder: string
      }): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const first = transcriptOf({ session: at.session, folder })
        const file = yield* plant({ ...where, session: at.session, folder, hour: 30 })
        yield* fs.writeFileString(
          file,
          first + transcriptOf({ session: `${at.session}-on`, turns: 5, folder: at.folder })
        )
        yield* fs.utimes(file, 30 * 3600, 30 * 3600)
      })
      yield* plant({ ...where, session: "s1", folder })
      yield* plant({ ...where, session: "s2", folder })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          {
            goes: Effect.all(
              [
                address({ folder, remote: "own" }),
                goesOn({ session: "s1", folder: docs }),
                goesOn({ session: "s2", folder: inside })
              ],
              { concurrency: 1 }
            )
          }
        ]
      })
      deepStrictEqual(found, [
        ["s1 NoOwner", "s2 NoOwner"],
        ["s1 NoOwner", "s2 OwnFolder captured"]
      ])
    }, Effect.scoped)
  )

  for (const { says, first, ends } of [
    { says: "names it", first: "p", ends: `{"type":"derived-from","sessions":[{"id":"p","via":"fork"}]}\n` },
    { says: "holds its lines and names only itself", first: "p", ends: "" }
  ])
    it.effect(
      `is held with the copy that goes on from it and ${says}, once the clone is the person's`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, clone, address } = yield* stage()
        const folder = yield* clone({ folder: "x", remote: "not-listed" })
        yield* plant({ ...where, session: "p", folder })
        const copied = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
          const file = yield* plant({ ...where, session: "c", folder, hour: 30 })
          yield* fs.writeFileString(
            file,
            transcriptOf({ session: first, folder }) + transcriptOf({ session: "c", folder, ends })
          )
          yield* fs.utimes(file, 30 * 3600, 30 * 3600)
        })
        const found = yield* told({
          where,
          runs: [
            { list: listing({ mine: { remotes } }) },
            { goes: Effect.andThen(address({ folder, remote: "own" }), copied) },
            { list: listing({ mine: { remotes, folders: [folder] } }) }
          ]
        })
        deepStrictEqual(found, [["p NoOwner"], ["c+p NoOwner"], ["c+p OwnFolder captured"]])
      }, Effect.scoped)
    )

  it.effect(
    "is held with a copy of its copy, though the copy between them was gone before a run read the session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone, address } = yield* stage()
      const own = yield* clone({ folder: "own", remote: "own" })
      const folder = yield* clone({ folder: "x", remote: "not-listed" })
      const ends = `{"type":"derived-from","sessions":[{"id":"p","via":"fork"}]}\n`
      const inNobodys = plant({ ...where, session: "p", folder })
      const middle = yield* plant({ ...where, session: "c", folder: own, ends })
      const last = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const file = yield* plant({ ...where, session: "d", folder: own, hour: 30 })
        yield* fs.writeFileString(
          file,
          transcriptOf({ session: "c", folder: own }) + transcriptOf({ session: "d", folder })
        )
        yield* fs.utimes(file, 30 * 3600, 30 * 3600)
      })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { goes: Effect.andThen(fs.remove(middle), inNobodys) },
          {
            goes: Effect.all(
              [Effect.flatMap(inNobodys, (file) => fs.remove(file)), address({ folder, remote: "own" }), last],
              { concurrency: 1 }
            )
          }
        ]
      })
      deepStrictEqual(found, [["c HalfMissing"], ["p NoOwner"], ["d NoOwner"]])
    }, Effect.scoped)
  )
})

layer(services)("a session whose folder is gone", (it) => {
  it.effect(
    "is not the person's because a clone of the person's stood there before it ran",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, remove } = yield* stage()
      const mine = yield* clone({ folder: "own", remote: "own" })
      const folder = yield* clone({ folder: "x", remote: "own" })
      yield* plant({ ...where, session: "s1", folder })
      const ends = opened({ file: `${folder}/a.md`, session: "s3" })
      const others = Effect.all(
        [
          remove(folder),
          plant({ ...where, session: "s2", folder, hour: 30 }),
          plant({ ...where, session: "s3", folder: mine, hour: 30, ends })
        ],
        { concurrency: 1 }
      )
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { goes: others },
          { goes: clone({ folder: "x", remote: "own" }) }
        ]
      })
      const held = ["s1 OwnFolder", "s2 FolderGone", "s3 FolderGone"]
      deepStrictEqual(found, [["s1 OwnFolder captured"], held, held])
    }, Effect.scoped)
  )

  it.effect(
    "is in doubt for a session that opened a file there, though an earlier run knew the folder as private or nobody's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, remove } = yield* stage()
      const mine = yield* clone({ folder: "own", remote: "own" })
      const folder = yield* clone({ folder: "kept", remote: "kept" })
      yield* plant({ ...where, session: "s1", folder })
      const strange = yield* clone({ folder: "strange", remote: "not-listed" })
      const opening = (at: string) => (session: string) => opened({ file: `${at}/a.md`, session })
      yield* plant({ ...where, session: "s2", folder: mine, ends: opening(strange)("s2") })
      const later = Effect.all(
        [
          remove(folder),
          remove(strange),
          plant({ ...where, session: "s3", folder: mine, hour: 30, ends: opening(folder)("s3") }),
          plant({ ...where, session: "s4", folder: mine, hour: 30, ends: opening(strange)("s4") })
        ],
        { concurrency: 1 }
      )
      const list = listing({ mine: { remotes }, hidden: { remotes: ["git.example/x/kept"] } })
      const found = yield* told({ where, runs: [{ list }, { goes: later }] })
      deepStrictEqual(found, [
        ["s1 ListedPrivate", "s2 OwnFolder captured"],
        ["s1 ListedPrivate", "s2 OwnFolder", "s3 FolderGone", "s4 FolderGone"]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "is not the person's by a remote that only an earlier run knew, also when a folder stands there again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone, remove } = yield* stage()
      const mine = yield* clone({ folder: "own", remote: "own" })
      const site = yield* clone({ folder: "site", remote: "not-listed" })
      const opening = (session: string) => opened({ file: `${site}/a.md`, session })
      yield* plant({ ...where, session: "s1", folder: mine, ends: opening("s1") })
      yield* plant({ ...where, session: "s2", folder: site })
      const later = Effect.andThen(
        remove(site),
        plant({ ...where, session: "s3", folder: mine, hour: 30, ends: opening("s3") })
      )
      const both = [...remotes, "git.example/x/not-listed"]
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { goes: later },
          { goes: fs.makeDirectory(site), list: listing({ mine: { remotes: both } }) },
          { list: listing({ mine: { remotes: both, folders: [site] } }) }
        ]
      })
      deepStrictEqual(found, [
        ["s1 OwnFolder captured", "s2 NoOwner"],
        ["s1 OwnFolder", "s2 NoOwner", "s3 FolderGone"],
        ["s1 OwnFolder", "s2 NoOwner", "s3 FolderGone"],
        ["s1 OwnFolder", "s2 OwnFolder captured", "s3 OwnFolder captured"]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "is the person's by a new line around it only where the remote that an earlier run knew is the person's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, remove } = yield* stage()
      const mine = yield* clone({ folder: "own", remote: "own" })
      const site = yield* clone({ folder: "site", remote: "not-listed" })
      const second = yield* clone({ folder: "second", remote: "own" })
      yield* plant({ ...where, session: "s1", folder: site })
      yield* plant({ ...where, session: "s2", folder: second })
      const openedIn = ({ at, session }: { readonly at: string; readonly session: string }) =>
        plant({ ...where, session, folder: mine, hour: 30, ends: opened({ file: `${at}/a.md`, session }) })
      const later = Effect.all(
        [remove(site), remove(second), openedIn({ at: site, session: "s3" }), openedIn({ at: second, session: "s4" })],
        { concurrency: 1 }
      )
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { goes: later },
          { list: listing({ mine: { remotes, folders: [code] } }) },
          { list: listing({ mine: { remotes, folders: [code, site] } }) }
        ]
      })
      deepStrictEqual(found, [
        ["s1 NoOwner", "s2 OwnFolder captured"],
        ["s1 NoOwner", "s2 OwnFolder", "s3 FolderGone", "s4 FolderGone"],
        ["s1 NoOwner", "s2 OwnFolder", "s3 FolderGone", "s4 OwnFolder captured"],
        ["s1 OwnFolder captured", "s2 OwnFolder", "s3 OwnFolder captured", "s4 OwnFolder"]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "is a client's once a line of the client's names it, and stays so when that line is taken out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone } = yield* stage()
      const mine = yield* clone({ folder: "own", remote: "own" })
      const gone = `${code}/gone`
      yield* plant({ ...where, session: "s1", folder: mine, ends: opened({ file: `${gone}/a.md`, session: "s1" }) })
      const list = listing({ mine: { remotes } })
      const found = yield* told({
        where,
        runs: [
          { list },
          { list: listing({ mine: { remotes }, acme: { folders: [gone] } }) },
          { list },
          { list: listing({ mine: { remotes, folders: [code] } }) },
          { list: listing({ mine: { remotes, folders: [code, gone] } }) }
        ]
      })
      deepStrictEqual(found, [
        ["s1 FolderGone"],
        ["s1 ClientFiles"],
        ["s1 ClientFiles"],
        ["s1 ClientFiles"],
        ["s1 OwnFolder captured"]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "stays in doubt when a private line names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code } = yield* stage()
      const folder = `${code}/gone`
      yield* plant({ ...where, session: "s1", folder })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { list: listing({ mine: { remotes }, hidden: { folders: [folder] } }) },
          { list: listing({ mine: { remotes } }) }
        ]
      })
      deepStrictEqual(found, [["s1 FolderGone"], ["s1 FolderGone"], ["s1 FolderGone"]])
    }, Effect.scoped)
  )
})

layer(services)("a session that opened a file in a repository that git could not read", (it) => {
  it.effect(
    "stays in doubt through every change of the list but a line that names the repository",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, remove } = yield* stage()
      const mine = yield* clone({ folder: "own", remote: "own" })
      const site = yield* clone({ folder: "box/site", remote: "not-listed" })
      yield* fs.writeFileString(`${site}/.git/config`, "[remote \n")
      yield* plant({ ...where, session: "s1", folder: mine, ends: opened({ file: `${site}/a.md`, session: "s1" }) })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { goes: remove(site), list: listing({ mine: { remotes, folders: [code] } }) },
          { list: listing({ mine: { remotes, folders: [`${code}/box`] } }) },
          { list: listing({ mine: { remotes: [...remotes, "git.example/x/not-listed"] } }) },
          { list: listing({ mine: { remotes, folders: [site] } }) }
        ]
      })
      deepStrictEqual(found, [
        ["s1 PartUnread"],
        ["s1 PartUnread"],
        ["s1 PartUnread"],
        ["s1 PartUnread"],
        ["s1 OwnFolder captured"]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "stays in doubt when a clone of the person's stands there next, until a new line names the repository",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, remove } = yield* stage()
      const mine = yield* clone({ folder: "own", remote: "own" })
      const site = yield* clone({ folder: "box/site", remote: "not-listed" })
      yield* fs.writeFileString(`${site}/.git/config`, "[remote \n")
      yield* plant({ ...where, session: "s1", folder: mine, ends: opened({ file: `${site}/a.md`, session: "s1" }) })
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { goes: Effect.andThen(remove(site), clone({ folder: "box/site", remote: "own" })) },
          { list: listing({ mine: { remotes: [...remotes, "git.example/x/unrelated"] } }) },
          { list: listing({ mine: { remotes, folders: [`${code}/box`] } }) },
          { list: listing({ mine: { remotes, folders: [site] } }) }
        ]
      })
      const held = ["s1 PartUnread"]
      deepStrictEqual(found, [held, held, held, held, ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )

  it.effect(
    "stays in doubt when its shut folder opens on a clone of the person's, though an old line had named the clone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, remove } = yield* stage()
      const mine = yield* clone({ folder: "own", remote: "own" })
      const site = yield* clone({ folder: "box/site", remote: "not-listed" })
      const copy = `{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n${modelLine("private/one")}`
      yield* plant({ ...where, session: "s1", folder: mine })
      const ends = copy + opened({ file: `${site}/deep/a.md`, session: "x" })
      yield* plant({ ...where, session: "x", folder: mine, ends })
      yield* fs.chmod(`${code}/box`, 0o000)
      yield* Effect.addFinalizer(() => Effect.ignore(fs.chmod(`${code}/box`, 0o700)))
      const opens = Effect.andThen(
        fs.chmod(`${code}/box`, 0o700),
        Effect.andThen(remove(site), clone({ folder: "box/site", remote: "own" }))
      )
      const list = listing({ mine: { remotes, folders: [site] } })
      const found = yield* told({ where: { ...where, home: code }, runs: [{ list }, { goes: opens }, {}] })
      deepStrictEqual(found, [["s1 PartUnread"], ["s1 PartUnread"], ["s1 PartUnread"]])
    }, Effect.scoped)
  )
})

layer(services)("a session that ran in a clone with a client's remote and another", (it) => {
  it.effect(
    "stays held when all its remotes are the person's, and goes free by a line for its folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, git } = yield* stage()
      const folder = yield* clone({ folder: "x", remote: "acme-site" })
      yield* git("-C", folder, "remote", "add", "second", "git@git.example:x/two.git")
      yield* plant({ ...where, session: "s1", folder })
      const [site, two] = ["git.example/x/acme-site", "git.example/x/two"]
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes }, acme: { remotes: [site] } }) },
          { list: listing({ mine: { remotes: [...remotes, two] } }) },
          { list: listing({ mine: { remotes: [...remotes, two, site] } }) },
          { list: listing({ mine: { remotes, folders: [folder] } }) }
        ]
      })
      deepStrictEqual(found, [["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 ClientFiles"], ["s1 OwnFolder captured"]])
    }, Effect.scoped)
  )
})

layer(services)("a session whose file begins in the middle of a thread", (it) => {
  it.effect(
    "is in doubt where its first line follows one that is not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const following = Effect.fnUntraced(function* (at: {
        readonly session: string
        readonly before: string
      }): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const file = yield* plant({ ...where, session: at.session, folder })
        const text = transcriptOf({ session: at.session, folder })
        yield* fs.writeFileString(file, Str.replace(/^\{/, `{"parentUuid":${at.before},`)(text))
      })
      yield* following({ session: "s1", before: "null" })
      yield* following({ session: "s2", before: '"s1-0"' })
      const found = yield* told({ where, runs: [{}] })
      deepStrictEqual(found, [["s1 OwnFolder captured", "s2 HalfMissing"]])
    }, Effect.scoped)
  )
})

layer(services)("a session that opened a file on a disk that gives no answer", (it) => {
  it.effect(
    "is in doubt, and stays so once nothing is there any more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const disk = `${code}/disk`
      yield* plant({ ...where, session: "s1", folder, ends: opened({ file: `${disk}/site/a.md`, session: "s1" }) })
      // To read a folder as a link fails with an error that has no name of its own, as one of a disk does.
      const silent = (at: string) =>
        Str.startsWith(disk)(at) ? Effect.flatMap(fs.readLink(code), () => fs.stat(at)) : fs.stat(at)
      const broken = FileSystem.FileSystem.of(Struct.assign(fs, { stat: silent }))
      const first = yield* told({ where, runs: [{}] }).pipe(Effect.provideService(FileSystem.FileSystem, broken))
      const second = yield* told({ where, runs: [{}] })
      deepStrictEqual([first, second], [[["s1 PartUnread"]], [["s1 PartUnread"]]])
    }, Effect.scoped)
  )
})

layer(services)("a session whose transcript was replaced by one without its link to a client's session", (it) => {
  it.effect.each([
    { says: "a copy", link: '{"type":"derived-from","sessions":[{"id":"p","via":"fork"}]}\n' },
    { says: "what goes on in it", link: '{"type":"continued-in","continuedInSessionId":"p"}\n' },
    { says: "what it started", link: '{"type":"derived-from","sessions":[{"id":"p","via":"subprocess"}]}\n' },
    { says: "one with the same compaction", link: compacted, inBoth: compacted },
    { says: "one with the same first line", link: "", first: "p-0" }
  ])(
    "stays the client's as $says",
    Effect.fnUntraced(function* ({ link, inBoth = "", first = "s1-0" }): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone } = yield* stage()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const theirs = yield* clone({ folder: "theirs", remote: "acme" })
      yield* plant({ ...where, session: "p", folder: theirs, ends: inBoth })
      const file = yield* plant({ ...where, session: "s1", folder })
      const linked = Str.replace("s1-0", first)(transcriptOf({ session: "s1", folder, ends: link }))
      yield* Effect.flatMap(FileSystem.FileSystem, (fs) => fs.writeFileString(file, linked))
      const list = listing({ mine: { remotes }, acme: { remotes: ["git.example/x/acme"] } })
      const replaced = plant({ ...where, session: "s1", folder, turns: 4 })
      const found = yield* told({ where, runs: [{ list }, { goes: replaced }, {}] })
      const held = A.map(A.flatten(found), Str.includes("OwnFolder"))
      deepStrictEqual([A.length(found), A.contains(held, true)], [3, false])
    }, Effect.scoped)
  )
})

layer(services)("a session whose transcript is gone, while a later half of it is left elsewhere", (it) => {
  for (const { says, ends, end } of [
    { says: "is in doubt where no run saw the compaction it begins at", ends: "", end: "s1 HalfMissing" },
    { says: "is the person's where a run read what came before", ends: compacted, end: "s1 OwnFolder captured" }
  ])
    it.effect(
      says,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, clone } = yield* stage()
        const folder = yield* clone({ folder: "own", remote: "own" })
        const whole = yield* plant({ ...where, session: "s1", folder, ends })
        const [projects] = where.copies
        const goes = Effect.gen(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
          yield* fs.remove(whole)
          const half = yield* plant({ ...where, projects, session: "s1", folder, hour: 30 })
          yield* fs.writeFileString(half, compacted + transcriptOf({ session: "s1", folder }))
        })
        const list = listing({ mine: { remotes } })
        const found = yield* told({ where, runs: [{ list }, { goes }] })
        deepStrictEqual(found, [["s1 OwnFolder captured"], [end]])
      }, Effect.scoped)
    )
})
