/**
 * What a run still knows of folders and sessions that are gone. Every session and repository here is invented.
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

import { ClientName, ClientOwner, MineOwner, OwnerList } from "@beep/agent-record-model/Owner"

import { Learnt } from "../src/Learnt.schema.ts"
import { leftLines } from "../src/OwnCapture.task.ts"
import { goneLines } from "../src/Owners.command.ts"
import { modelLine } from "./support/ModelLines.fixture.ts"
import type { PlannedNeeds, Planted, Where } from "./support/PlannedRun.fixture.ts"
import { machine, plannedAt, plant, plantBeside, runAt, taken, transcriptOf } from "./support/PlannedRun.fixture.ts"
import type { WorkshopFails as Fails } from "./support/Workshop.fixture.ts"
import { opened, workshop } from "./support/Workshop.fixture.ts"

/** A list that knows the person's folders and a client's by name, whether they stand on the machine or not. */
const byFolder = OwnerList.make({
  listed: [
    { owner: MineOwner.make({}), folders: ["/work"] },
    { owner: ClientOwner.make({ name: ClientName.make("acme") }), folders: ["/clients/acme"] }
  ]
})

/** A machine with that list. */
const listed = Effect.fnUntraced(function* (): Effect.fn.Return<
  Where & { readonly copies: readonly [string] },
  Fails,
  PlannedNeeds
> {
  const where = yield* machine()
  return { ...where, list: byFolder }
})

const task = "Read every page of the handbook and list what is out of date."
/** A line in which a session starts another with those words, and the first line of the one it started. */
const gives = `{"type":"assistant","uuid":"gives","timestamp":"1969-12-31T00:00:00Z","message":{"model":"example-model","content":[{"type":"tool_use","id":"t1","name":"mcp__t3-code__delegate_task","input":{"task":"${task}"}}]}}\n`
const begins = `{"type":"user","uuid":"begins","cwd":"/work/widgets","timestamp":"1969-12-31T00:00:04Z","message":{"content":"[T3 Code: an agent sent this message, not the user.]\\n\\n${task}"}}\n`

/** The mark that a thread leaves where it was made shorter. Its later half begins with it. */
const cut = (mark: string): string =>
  `{"type":"system","subtype":"compact_boundary","cwd":"/work/widgets","uuid":"${mark}"}\n`

/** Write a session whose lines stand after others. */
const plantAfter = Effect.fnUntraced(function* (
  at: Planted & { readonly projects: string; readonly begins: string }
): Effect.fn.Return<string, Fails, PlannedNeeds> {
  const fs = yield* FileSystem.FileSystem
  const file = yield* plant(at)
  const text = yield* fs.readFileString(file)
  yield* fs.writeFileString(file, at.begins + text)
  return file
})

/** What the memory's file says of the sessions, each with its repository. */
const keptIn = Effect.fnUntraced(function* (
  data: string
): Effect.fn.Return<ReadonlyArray<string>, Fails, PlannedNeeds> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(`${data}/learnt.json`)
  const { sessions } = yield* Learnt.FromJson.decodeEffect(text)
  return A.map(sessions, ({ session }) => session)
})

/** The files that a run kept something of. */
const filesOf = (files: ReadonlyArray<readonly [file: string, to: number]>) => A.map(files, ([file]) => file)

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("what was learnt of folders and sessions", (it) => {
  it.effect(
    "keeps a thread with its client once the client's repository, known by its remote alone, is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const site = yield* clone({ folder: "site", remote: "acme-site" })
      const session: Planted = { session: "s1", folder: own, ends: opened({ file: `${site}/a.md`, session: "s1" }) }
      yield* plant({ ...where, ...session })
      yield* plant({ ...where, session: "s2", folder: site })
      const first = yield* runAt(where)
      deepStrictEqual(taken(first.own), [])

      yield* fs.remove(site, { recursive: true })
      yield* plant({ ...where, ...session, turns: 2, hour: 25 })
      const second = yield* runAt(where)
      deepStrictEqual([taken(second.own), leftLines(second.own)], [[], []])
    }, Effect.scoped)
  )

  it.effect(
    "keeps a thread with its client once the client's repository has another remote",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, git } = yield* workshop()
      const site = yield* clone({ folder: "site", remote: "acme-site" })
      const session = { ...where, session: "s1", folder: site }
      yield* plant(session)
      const first = yield* runAt(where)
      deepStrictEqual(taken(first.own), [])

      yield* git("-C", site, "remote", "set-url", "origin", "git@git.example:x/own.git")
      yield* plant({ ...session, turns: 2, hour: 25 })
      const second = yield* runAt(where)
      deepStrictEqual([taken(second.own), leftLines(second.own)], [[], []])
    }, Effect.scoped)
  )

  it.effect(
    "keeps the client's sign that a session showed for the rest of its thread when that session is cleared away",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const site = yield* clone({ folder: "site", remote: "acme-site" })
      const begun: Planted = { session: "s1", folder: own }
      yield* plant({ ...where, ...begun })
      const alone = yield* runAt(where)
      deepStrictEqual(taken(alone.own), ["s1"])
      const copied = '{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n'
      const ends = copied + opened({ file: `${site}/a.md`, session: "s2" })
      const later = yield* plant({ ...where, session: "s2", folder: own, hour: 20, ends })
      const joined = yield* runAt(where)
      deepStrictEqual([taken(joined.own), joined.own.plan.elsewhere], [[], 1])

      yield* fs.remove(later)
      const start = yield* plant({ ...where, ...begun, turns: 2, hour: 50 })
      const { own: cleared } = yield* runAt(where)
      deepStrictEqual([taken(cleared), cleared.plan.elsewhere], [[], 1])
      deepStrictEqual(leftLines(cleared), [
        "Sessions captured before that are not taken any more, as they are held back or not known to be yours: 1."
      ])

      // The one that was captured counts still when nothing of the thread is left.
      yield* fs.remove(start)
      const { own: empty } = yield* runAt(where)
      deepStrictEqual([taken(empty), empty.plan.elsewhere], [[], 1])
    }, Effect.scoped)
  )

  it.effect(
    "keeps the client's sign that a sub-agent showed when only the sub-agent's file is cleared away",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* listed()
      const transcript = yield* plant({ ...where, session: "s1" })
      const beside = yield* plantBeside({
        transcript,
        name: "subagents/agent-a.jsonl",
        text: transcriptOf({ session: "a", ends: opened({ file: "/clients/acme/a.md", session: "s1" }) })
      })
      const first = yield* runAt(where)
      yield* fs.remove(beside)
      const second = yield* runAt(where)
      // The run after that one has only the memory's word that a file was there.
      yield* plant({ ...where, session: "s1", turns: 2 })
      const third = yield* runAt(where)
      deepStrictEqual(
        A.map([first, second, third], ({ own }) => taken(own)),
        [[], [], []]
      )
    }, Effect.scoped)
  )

  it.effect(
    "keeps a session in the thread that a file of it named when that file is cleared away",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* listed()
      yield* plant({ ...where, session: "s1", ends: opened({ file: "/clients/acme/a.md", session: "s1" }) })
      const transcript = yield* plant({ ...where, session: "s2" })
      const beside = yield* plantBeside({
        transcript,
        name: "subagents/agent-a.jsonl",
        text: transcriptOf({ session: "a", ends: '{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n' })
      })
      const first = yield* runAt(where)
      yield* fs.remove(beside)
      const second = yield* runAt(where)
      deepStrictEqual([taken(first.own), taken(second.own)], [[], []])
    }, Effect.scoped)
  )

  it.effect(
    "keeps the later half of a thread with its first half when that is cleared away",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* listed()
      const mine = yield* plant({ ...where, session: "s1", ends: cut("one") })
      const clients = yield* plant({
        ...where,
        session: "s3",
        ends: opened({ file: "/clients/acme/a.md", session: "s3" }) + cut("two")
      })
      const halves = (turns: number) =>
        Effect.all(
          [
            plantAfter({ ...where, session: "s2", begins: cut("one"), turns }),
            plantAfter({ ...where, session: "s4", begins: cut("two"), turns })
          ],
          { concurrency: 1 }
        )
      yield* halves(1)
      const first = yield* runAt(where)
      deepStrictEqual(taken(first.own), ["s1", "s2"])

      yield* Effect.forEach([mine, clients], (file) => fs.remove(file), { concurrency: 1 })
      yield* halves(2)
      const second = yield* runAt(where)
      deepStrictEqual(taken(second.own), ["s2"])
    }, Effect.scoped)
  )

  it.effect(
    "keeps a thread with the one that started it when that one is cleared away",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* listed()
      const lead = yield* plant({ ...where, session: "s1", ends: gives })
      yield* plantAfter({ ...where, session: "s2", begins })
      const first = yield* runAt(where)
      deepStrictEqual(taken(first.own), ["s1", "s2"])

      yield* fs.remove(lead)
      yield* plantAfter({ ...where, session: "s2", begins, turns: 2 })
      const second = yield* runAt(where)
      deepStrictEqual(taken(second.own), ["s2"])
    }, Effect.scoped)
  )

  it.effect(
    "is nothing of a session that a private model ran in, also when it was learnt and captured before that",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      yield* plant({ ...where, session: "s2" })
      yield* runAt(where)
      const before = yield* keptIn(where.data)

      yield* plant({ ...where, session: "s1", ends: modelLine("private/one") })
      const { own } = yield* runAt(where)
      const after = yield* keptIn(where.data)
      deepStrictEqual([taken(own), own.plan.elsewhere], [[], 1])
      deepStrictEqual([before, after], [["s1", "s2"], ["s2"]])
    }, Effect.scoped)
  )

  it.effect(
    "keeps a captured session under its repository when that gets another remote, and no session before it is captured",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, git } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const move = (remote: string) => git("-C", own, "remote", "set-url", "origin", `git@git.example:x/${remote}.git`)
      const named = ({ plan }: Effect.Success<ReturnType<typeof plannedAt>>) =>
        A.map(plan.sources, ({ repository }) => repository)
      const session = { ...where, session: "s1", folder: own }
      yield* plant(session)
      const planned = yield* plannedAt(where)
      yield* move("other")
      const captured = yield* runAt(where)
      yield* move("own")
      yield* plant({ ...session, turns: 2 })
      const later = yield* runAt(where)
      deepStrictEqual(A.map([planned, captured.own, later.own], named), [["x/own"], ["x/other"], ["x/other"]])
    }, Effect.scoped)
  )

  it.effect(
    "keeps a session under the repository it was first captured for, also when its worktree is deleted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone, git } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const other = yield* clone({ folder: "other", remote: "other" })
      const lane = `${code}/lane`
      yield* git("-C", own, "worktree", "add", lane, "-b", "lane")
      const session = { ...where, session: "s1", folder: lane }
      const file = yield* plant(session)
      const first = yield* runAt(where)
      const named = ({ own: { plan } }: typeof first) => A.map(plan.sources, ({ repository }) => repository)
      deepStrictEqual([named(first), filesOf(first.files)], [["x/own"], ["s1.jsonl"]])

      yield* git("-C", own, "worktree", "remove", "--force", lane)
      yield* git("-C", own, "branch", "-D", "lane")
      yield* fs.remove(own, { recursive: true })
      // Most of its lines ran in another repository by now.
      const before = yield* fs.readFileString(file)
      const moved = yield* plant({ ...session, turns: 3, hour: 25 })
      const grown = yield* fs.readFileString(moved)
      const after = Str.replaceAll(`"cwd":"${lane}"`, `"cwd":"${other}"`)(grown)
      yield* fs.writeFileString(moved, before + after)
      yield* fs.utimes(moved, 25 * 3600, 25 * 3600)
      const second = yield* runAt(where)
      deepStrictEqual([named(second), filesOf(second.files)], [["x/own"], ["s1.jsonl"]])
    }, Effect.scoped)
  )

  it.effect(
    "keeps a captured session under the repository in the run's manifest when nothing else says it, and waits without one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, clone, git } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      const session = { ...where, session: "s1", folder: own }
      yield* plant(session)
      yield* runAt(where)
      yield* git("-C", own, "remote", "set-url", "origin", "git@git.example:x/other.git")
      yield* plant({ ...session, turns: 2, hour: 25 })
      yield* fs.remove(`${where.data}/learnt.json`)
      const second = yield* runAt({ ...where, mayLearnAnew: true })
      deepStrictEqual(
        A.map(second.own.plan.sources, ({ repository }) => repository),
        ["x/own"]
      )

      yield* Effect.forEach(
        ["learnt.json", "outbox"],
        (name) => fs.remove(`${where.data}/${name}`, { recursive: true }),
        {
          concurrency: 1
        }
      )
      yield* plant({ ...session, turns: 3, hour: 50 })
      const third = yield* runAt({ ...where, mayLearnAnew: true })
      deepStrictEqual([taken(third.own), filesOf(third.files)], [[], []])
      deepStrictEqual(A.drop(leftLines(third.own), 1), [
        "Sessions captured before that wait because nobody knows which repository they went under: 1. An earlier learnt.json or the manifest of the run that took them says it: put the run's folder back under sent/. Where both are lost they stay on this machine, and what was captured of them stays in the store.",
        'Sessions of yours that are older than the repository that stands now where they worked: 1, in 1 repositories. Nobody knows what stood there before. "agents owners" names the repositories.'
      ])
    }, Effect.scoped)
  )

  it.effect(
    "sends a thread to sort whose folder was gone before anyone learnt whose it was, and says where that stood",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone } = yield* workshop()
      const own = yield* clone({ folder: "own", remote: "own" })
      yield* plant({ ...where, session: "s1", folder: own })
      yield* plant({ ...where, session: "s2", folder: `${code}/gone/one` })
      yield* plant({
        ...where,
        session: "s3",
        folder: own,
        ends: opened({ file: `${code}/gone/two/a.md`, session: "s3" })
      })
      const found = yield* plannedAt(where)
      deepStrictEqual(taken(found), ["s1"])
      deepStrictEqual(leftLines(found), [
        'Threads to sort because a folder they used is gone and nobody is listed for it: 2. "agents owners" says where those folders stood.',
        'Sessions of yours that are older than the repository that stands now where they worked: 1, in 1 repositories. Nobody knows what stood there before. "agents owners" names the repositories.'
      ])
      deepStrictEqual(goneLines(found.read), [
        "Threads to sort because a folder they used is gone and nobody is listed for it: 2.",
        `Gone below ${code}: 2 threads, of which 1 ran there.`
      ])
    }, Effect.scoped)
  )

  it.effect(
    "says how many threads are to sort only because the one that started them used such a folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const where = yield* listed()
      yield* plant({ ...where, session: "s1", folder: "/gone/one", ends: gives })
      yield* plantAfter({ ...where, session: "s2", begins })
      const { read } = yield* plannedAt(where)
      deepStrictEqual(goneLines(read), [
        "Threads to sort because a folder they used is gone and nobody is listed for it: 2.",
        "Of those, only because of the thread that started them or of a session that is gone: 1.",
        "Gone below /: 1 threads, of which 1 ran there."
      ])
    }, Effect.scoped)
  )

  it.effect(
    "stops the run when its file is damaged or gone though sessions were captured, until one is told to learn anew",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      const file = `${where.data}/learnt.json`
      yield* plant({ ...where, session: "s1" })
      const first = yield* runAt(where)
      deepStrictEqual(leftLines(first.own), [])
      yield* fs.writeFileString(file, "{")
      const reason = plannedAt({ ...where, wait: "1 minute" }).pipe(
        Effect.match({ onSuccess: () => "planned", onFailure: ({ message }) => message })
      )
      const alone = yield* reason
      yield* fs.writeFileString(`${where.data}/learnt.previous.json`, "{}")
      const besideOlder = yield* reason
      // The version before is named only where there is one, and the other way out always.
      deepStrictEqual(
        A.map([alone, besideOlder], (one) => [
          Str.includes("learnt.previous.json")(one),
          Str.includes('and run "agents capture --learn-anew" once')(one)
        ]),
        [
          [false, true],
          [true, true]
        ]
      )
      const stops = Effect.fnUntraced(function* (
        given: Pick<Where, "mayLearnAnew">
      ): Effect.fn.Return<void, Fails, PlannedNeeds> {
        const said = yield* plannedAt({ ...where, ...given, wait: "1 hour" }).pipe(
          Effect.match({ onSuccess: () => ["planned"], onFailure: ({ _tag, message }) => [_tag, message] })
        )
        deepStrictEqual(A.take(said, 1), ["CaptureStopped"])
        deepStrictEqual(A.map(said, Str.includes(file)), [false, true])
      })
      yield* stops({})
      // To learn anew is for a file that is gone. A damaged one can still be put right.
      yield* stops({ mayLearnAnew: true })
      yield* fs.remove(file)
      // The version before it says that it was kept, so it is lost, also for one who wants to learn anew.
      yield* stops({ mayLearnAnew: true })
      yield* fs.remove(`${where.data}/learnt.previous.json`)
      yield* stops({})
      yield* fs.symlink(`${where.data}/nowhere.json`, file)
      yield* stops({})
      yield* fs.remove(file)
      // A machine that captured before there were notes of it has the ledger alone.
      yield* fs.remove(`${where.data}/captured.json`)
      yield* stops({})
      yield* fs.remove(`${where.data}/ledger.json`)
      // The runs it wrote say it too, whether they wait or were sent.
      yield* stops({})
      yield* fs.rename(`${where.data}/outbox`, `${where.data}/sent`)
      yield* stops({})
      const anew = yield* plannedAt({ ...where, wait: "1 hour", mayLearnAnew: true })
      deepStrictEqual(leftLines(anew), [
        "Threads were captured before and learnt.json was not there, so what is known of their owners was learnt anew, as you asked. What it said of folders and sessions that are gone is lost."
      ])
      const next = yield* plannedAt({ ...where, wait: "1 hour" })
      deepStrictEqual(leftLines(next), [])
    }, Effect.scoped)
  )
})
