/**
 * That a thread stays with its client, or to sort, once what showed it is gone. Every session and repository here is
 * invented.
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
import * as Path from "effect/Path"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { ClientName, ClientOwner, MineOwner, OwnerList } from "@beep/agent-record-model/Owner"

import { Learnt } from "../src/Learnt.schema.ts"
import { leftLines } from "../src/OwnCapture.task.ts"
import { modelLine } from "./support/ModelLines.fixture.ts"
import type { PlannedNeeds, Planted } from "./support/PlannedRun.fixture.ts"
import { plant, plantBeside, runAt, taken, transcriptOf } from "./support/PlannedRun.fixture.ts"
import type { WorkshopFails as Fails, Workshop } from "./support/Workshop.fixture.ts"
import { opened, workshop } from "./support/Workshop.fixture.ts"

type At = Workshop["where"] & Planted

/** The sessions taken before something is gone, and those taken after it is gone and the first session went on. */
const around = Effect.fnUntraced(function* (at: {
  readonly session: At
  readonly goes: Effect.Effect<unknown, Fails, PlannedNeeds>
}): Effect.fn.Return<readonly [before: ReadonlyArray<string>, after: ReadonlyArray<string>], Fails, PlannedNeeds> {
  yield* plant(at.session)
  const first = yield* runAt(at.session)
  yield* at.goes
  yield* plant({ ...at.session, turns: 3, hour: 25 })
  const second = yield* runAt(at.session)
  return [taken(first.own), taken(second.own)]
})

/** A session's line that says it is a copy of another. */
const copyOf = (session: string): string => `{"type":"derived-from","sessions":[{"id":"${session}","via":"fork"}]}\n`

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))(
  "a thread that was not known to be the person's",
  (it) => {
    it.effect(
      "stays to sort when a repository that could not be read is deleted",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, clone } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const site = yield* clone({ folder: "site", remote: "acme-site" })
        yield* fs.writeFileString(`${site}/.git/config`, "[remote \n")
        const ends = opened({ file: `${site}/a.md`, session: "s1" })
        const found = yield* around({
          session: { ...where, session: "s1", folder: own, ends },
          goes: fs.remove(site, { recursive: true })
        })
        deepStrictEqual(found, [[], []])
      }, Effect.scoped)
    )

    it.effect(
      "leaves neither the password nor the token of its repository's address in what is remembered",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, clone, git } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const addresses = [
          "ssh://robot:first-word@git.example/x/own.git",
          "https://robot:second-word@git.example/x/own.git?token=third-word"
        ]
        const texts = yield* Effect.forEach(
          addresses,
          Effect.fnUntraced(function* (address): Effect.fn.Return<string, Fails, PlannedNeeds> {
            yield* git("-C", own, "remote", "set-url", "origin", address)
            yield* plant({ ...where, session: "s1", folder: own })
            yield* runAt(where)
            return yield* fs.readFileString(`${where.data}/learnt.json`)
          }),
          { concurrency: 1 }
        )
        const last = A.join(texts, "\n")
        deepStrictEqual(
          A.map(["ssh://git.example/x/own.git", "https://git.example/x/own.git", "robot", "-word"], (part) =>
            Str.includes(part)(last)
          ),
          [true, true, false, false]
        )
      }, Effect.scoped)
    )

    it.effect(
      "stays to sort when a worktree is deleted whose repository was gone before",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone, git } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const site = yield* clone({ folder: "site", remote: "acme-site" })
        const lane = `${code}/lane`
        yield* git("-C", site, "worktree", "add", lane, "-b", "lane")
        yield* fs.remove(site, { recursive: true })
        const ends = opened({ file: `${lane}/a.md`, session: "s1" })
        const found = yield* around({
          session: { ...where, session: "s1", folder: own, ends },
          goes: fs.remove(lane, { recursive: true })
        })
        deepStrictEqual(found, [[], []])
      }, Effect.scoped)
    )

    it.effect(
      "keeps of a private copy only the SHA-256 of its name and of the place that it left in doubt",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const digest = yield* Digest.Digest
        const { where, clone, code } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const file = `${code}/gone-notes/plans.md`
        const ends = copyOf("s1") + opened({ file, session: "copy-one" }) + modelLine("private/one")
        yield* plant({ ...where, session: "s1", folder: own })
        yield* plant({ ...where, session: "copy-one", folder: own, ends })
        yield* runAt(where)
        const kept = yield* fs.readFileString(`${where.data}/learnt.json`)
        const marks = yield* Effect.forEach(
          ["copy-one", file],
          (words) => digest.digestHex(Digest.sha256, new TextEncoder().encode(words)),
          { concurrency: 1 }
        )
        deepStrictEqual(
          A.map([...marks, "copy-one", "gone-notes", "plans.md"], (part) => Str.includes(part)(kept)),
          [true, true, false, false, false]
        )
      }, Effect.scoped)
    )

    it.effect(
      "stays with its client when a private model runs in the copy that showed the client, and no more than that is kept",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, clone } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const site = yield* clone({ folder: "site", remote: "acme-site" })
        const ends = copyOf("s1") + opened({ file: `${site}/plans.md`, session: "copy-one" })
        const copy = { ...where, session: "copy-one", folder: own }
        yield* plant({ ...copy, ends })
        const session = { ...where, session: "s1", folder: own }
        const found = yield* around({
          session,
          goes: plant({ ...copy, hour: 25, ends: ends + modelLine("private/one") })
        })
        const text = yield* fs.readFileString(`${where.data}/learnt.json`)
        deepStrictEqual(found, [[], []])
        deepStrictEqual(
          A.map(["copy-one", "plans.md"], (part) => Str.includes(part)(text)),
          [false, false]
        )
        // The sign outlives the copy itself.
        const gone = yield* around({ session, goes: fs.remove(where.projects, { recursive: true }) })
        deepStrictEqual(gone, [[], []])
      }, Effect.scoped)
    )

    it.effect(
      "stays with its client when the smaller of two copies showed it and is deleted",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, clone } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const site = yield* clone({ folder: "site", remote: "acme-site" })
        const session = { ...where, session: "s1", folder: own, turns: 9 }
        const ends = opened({ file: `${site}/a.md`, session: "s1" })
        const smaller = yield* plant({ ...session, projects: where.copies[0], turns: 1, ends })
        yield* plant(session)
        const first = yield* runAt(where)
        yield* fs.remove(smaller)
        const second = yield* runAt(where)
        yield* plant({ ...session, turns: 30, hour: 50 })
        const third = yield* runAt(where)
        deepStrictEqual(
          A.map([first, second, third], (one) => taken(one.own)),
          [[], [], []]
        )
      }, Effect.scoped)
    )

    /** Have the next run find that another version of the code learnt what is known, so that it judges everything anew. */
    const judgedByAnother = Effect.fnUntraced(function* ({
      data
    }: Workshop["where"]): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const file = `${data}/learnt.json`
      const learnt = yield* Effect.flatMap(fs.readFileString(file), Learnt.FromJson.decodeEffect)
      const text = yield* Learnt.FromJson.encodeEffect(
        Learnt.make(Struct.assign(learnt, { judgedBy: O.some("an earlier version") }))
      )
      yield* fs.writeFileString(file, text)
    })

    /** A line that no reader understands, so a session that holds it waits. */
    const unreadable = "{not a line}\n"

    it.effect(
      "stays to sort when the smaller of two copies had a line nobody could read, though the code changed since",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, clone } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const session = { ...where, session: "s1", folder: own, turns: 9 }
        const smaller = yield* plant({ ...session, projects: where.copies[0], turns: 1, ends: unreadable })
        yield* plant(session)
        const first = yield* runAt(where)
        yield* fs.remove(smaller)
        yield* judgedByAnother(where)
        const second = yield* runAt(where)
        deepStrictEqual([taken(first.own), taken(second.own)], [[], []])
      }, Effect.scoped)
    )

    it.effect(
      "stays to sort when the only transcript with such a line was replaced by a larger one, though the code changed since",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const { where, clone } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const session = { ...where, session: "s1", folder: own }
        yield* plant({ ...session, ends: unreadable })
        const first = yield* runAt(where)
        yield* plant({ ...session, turns: 20, hour: 25 })
        const second = yield* runAt(where)
        yield* judgedByAnother(where)
        yield* plant({ ...session, turns: 30, hour: 50 })
        const third = yield* runAt(where)
        deepStrictEqual(
          A.map([first, second, third], (one) => taken(one.own)),
          [[], [], []]
        )
      }, Effect.scoped)
    )

    it.effect(
      "stays with its client when a larger transcript without that line takes the place of the only one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const { where, clone } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const site = yield* clone({ folder: "site", remote: "acme-site" })
        const session = { ...where, session: "s1", folder: own }
        yield* plant({ ...session, ends: opened({ file: `${site}/a.md`, session: "s1" }) })
        const first = yield* runAt(where)
        yield* plant({ ...session, turns: 20, hour: 25 })
        const second = yield* runAt(where)
        // The larger one is now what was read last, so that alone no longer tells that something was replaced.
        yield* plant({ ...session, turns: 30, hour: 50 })
        const third = yield* runAt(where)
        deepStrictEqual(
          A.map([first, second, third], (one) => taken(one.own)),
          [[], [], []]
        )
      }, Effect.scoped)
    )

    it.effect(
      "counts the lines of a replaced transcript beside those of the larger one that took its place",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const { where, clone } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const strange = yield* clone({ folder: "strange", remote: "strange" })
        const away = (by: string) => transcriptOf({ session: by, folder: strange, turns: 5 })
        const session = { ...where, session: "s1", folder: own }
        // Only the mark that the second one lacks tells that it is another file.
        const mark = '{"type":"system","subtype":"compact_boundary","uuid":"mark"}\n'
        yield* plant({ ...session, turns: 1, ends: away("a") + mark })
        const first = yield* runAt(where)
        yield* plant({ ...session, turns: 8, hour: 25, ends: away("b") })
        const second = yield* runAt(where)
        yield* plant({ ...session, turns: 9, hour: 50, ends: away("b") })
        const third = yield* runAt(where)
        deepStrictEqual(
          A.map([first, second, third], (one) => taken(one.own)),
          [[], [], []]
        )
      }, Effect.scoped)
    )

    it.effect(
      "stays with the client whose listed folder a link led to when the link is removed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const client = `${code}/acme`
        yield* fs.makeDirectory(client)
        yield* fs.writeFileString(`${client}/a.md`, "a")
        yield* fs.symlink(client, `${own}/linked`)
        const list = OwnerList.make({
          listed: [
            { owner: MineOwner.make({}), folders: [own] },
            { owner: ClientOwner.make({ name: ClientName.make("acme") }), folders: [client] }
          ]
        })
        const ends = opened({ file: `${own}/linked/a.md`, session: "s1" })
        const found = yield* around({
          session: { ...where, list, session: "s1", folder: own, ends },
          goes: fs.remove(`${own}/linked`)
        })
        deepStrictEqual(found, [[], []])
      }, Effect.scoped)
    )

    it.effect(
      "goes to a client listed later by a repository that only a deleted file opened",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone } = yield* workshop()
        const own = yield* clone({ folder: "own", remote: "own" })
        const site = yield* clone({ folder: "site", remote: "later" })
        const mine = { owner: MineOwner.make({}), folders: [code] }
        const session = { ...where, session: "s1", folder: own, list: OwnerList.make({ listed: [mine] }) }
        const transcript = yield* plant(session)
        const beside = yield* plantBeside({
          transcript,
          name: "subagents/agent-a.jsonl",
          text: transcriptOf({ session: "a", folder: own, ends: opened({ file: `${site}/a.md`, session: "a" }) })
        })
        const first = yield* runAt(session)
        yield* fs.remove(beside)
        yield* plant({ ...session, turns: 2, hour: 25 })
        const second = yield* runAt(session)
        yield* plant({ ...session, turns: 3, hour: 50 })
        const third = yield* runAt({
          ...session,
          list: OwnerList.make({
            listed: [
              mine,
              { owner: ClientOwner.make({ name: ClientName.make("later") }), remotes: ["git.example/x/later"] }
            ]
          })
        })
        deepStrictEqual(
          A.map([first, second, third], (one) => taken(one.own)),
          [["s1"], ["s1"], []]
        )
      }, Effect.scoped)
    )
  }
)

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("a folder of nobody's outside any repository", (it) => {
  /** A machine, a repository of the person's, and a folder that a session opened a file in. */
  const beside = Effect.fnUntraced(function* (): Effect.fn.Return<
    { readonly session: At; readonly plain: string; readonly shop: Workshop },
    Fails,
    PlannedNeeds
  > {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const shop = yield* workshop()
    const own = yield* shop.clone({ folder: "own", remote: "own" })
    const plain = path.join(shop.code, "scratch/notes")
    yield* fs.makeDirectory(plain, { recursive: true })
    yield* fs.writeFileString(`${plain}/out.txt`, "out")
    const ends = opened({ file: `${plain}/out.txt`, session: "s1" })
    return { plain, shop, session: { ...shop.where, session: "s1", folder: own, ends } }
  })

  it.effect(
    "lets a thread go on once it is deleted, if an earlier run saw it standing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { session, plain } = yield* beside()
      const seen = yield* around({ session, goes: fs.remove(plain, { recursive: true }) })
      deepStrictEqual(seen, [["s1"], ["s1"]])
      // Another folder that no run saw is still a question, though it stood beside the one that was seen.
      const unseen = opened({ file: `${plain}-of-another/a.md`, session: "s2" })
      yield* plant({ ...session, session: "s2", hour: 50, ends: unseen })
      const later = yield* runAt(session)
      deepStrictEqual(taken(later.own), ["s1"])
      deepStrictEqual(leftLines(later.own), [
        'Threads to sort because a folder they used is gone and nobody is listed for it: 1. "agents owners" says where those folders stood.',
        'Sessions of yours that are older than the repository that stands now where they worked: 1, in 1 repositories. Nobody knows what stood there before. "agents owners" names the repositories.'
      ])
    }, Effect.scoped)
  )

  it.effect(
    "is not remembered as that while it cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { session, plain } = yield* beside()
      yield* fs.chmod(plain, 0o000)
      const found = yield* around({
        session,
        goes: Effect.andThen(fs.chmod(plain, 0o700), fs.remove(plain, { recursive: true }))
      })
      deepStrictEqual(found, [["s1"], []])
    }, Effect.scoped)
  )

  it.effect(
    "is not that any more once a client's repository stood in its place",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { session, plain, shop } = yield* beside()
      const first = yield* around({ session, goes: shop.clone({ folder: "scratch/notes", remote: "acme-site" }) })
      yield* fs.remove(plain, { recursive: true })
      yield* plant({ ...session, turns: 4, hour: 50 })
      const second = yield* runAt(session)
      // Nor when a plain folder stands there again.
      yield* fs.makeDirectory(plain)
      yield* plant({ ...session, turns: 5, hour: 75 })
      const third = yield* runAt(session)
      deepStrictEqual([...first, taken(second.own), taken(third.own)], [["s1"], [], [], []])
    }, Effect.scoped)
  )

  it.effect(
    "stays with the client whose list named it once, also after the folder was taken off that list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { session, plain } = yield* beside()
      const listed = OwnerList.make({
        listed: [
          ...session.list.listed,
          { owner: ClientOwner.make({ name: ClientName.make("acme") }), folders: [plain] }
        ]
      })
      yield* plant(session)
      const first = yield* runAt(session)
      const second = yield* runAt({ ...session, list: listed })
      yield* plant({ ...session, turns: 3, hour: 25 })
      const third = yield* runAt(session)
      yield* fs.remove(plain, { recursive: true })
      yield* plant({ ...session, turns: 4, hour: 50 })
      const fourth = yield* runAt(session)
      deepStrictEqual(
        A.map([first, second, third, fourth], (one) => taken(one.own)),
        [["s1"], [], [], []]
      )
    }, Effect.scoped)
  )

  it.effect(
    "is not that any more once it was listed for a client while it was gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { session, plain } = yield* beside()
      const listed = OwnerList.make({
        listed: [
          ...session.list.listed,
          { owner: ClientOwner.make({ name: ClientName.make("acme") }), folders: [plain] }
        ]
      })
      yield* plant(session)
      const first = yield* runAt(session)
      yield* fs.remove(plain, { recursive: true })
      const second = yield* runAt({ ...session, list: listed })
      yield* plant({ ...session, turns: 3, hour: 25 })
      const third = yield* runAt(session)
      deepStrictEqual(
        A.map([first, second, third], (one) => taken(one.own)),
        [["s1"], [], []]
      )
    }, Effect.scoped)
  )

  it.effect(
    "stays that when a client's file is deleted beside it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { session, plain } = yield* beside()
      const listed = OwnerList.make({
        listed: [
          ...session.list.listed,
          { owner: ClientOwner.make({ name: ClientName.make("acme") }), folders: [`${plain}/theirs`] }
        ]
      })
      yield* plant(session)
      const other = opened({ file: `${plain}/theirs`, session: "s2" })
      yield* plant({ ...session, session: "s2", ends: other })
      const first = yield* runAt({ ...session, list: listed })
      yield* fs.remove(plain, { recursive: true })
      yield* plant({ ...session, turns: 3, hour: 25 })
      const second = yield* runAt({ ...session, list: listed })
      deepStrictEqual(
        A.map([first, second], (one) => taken(one.own)),
        [["s1"], ["s1"]]
      )
    }, Effect.scoped)
  )
})
