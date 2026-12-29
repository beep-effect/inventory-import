/**
 * Which files one run takes where a session stands in several places, or changes while it is read. Every session here is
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
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { MineOwner, OwnerList } from "@beep/agent-record-model/Owner"
import { readLedger } from "@beep/agent-record/Capture"
import { CaptureLedger } from "@beep/agent-record/CaptureLedger"

import { planCapture } from "../src/CapturePlan.task.ts"
import { CapturedSessions } from "../src/CapturedSessions.schema.ts"
import { leftLines } from "../src/OwnCapture.task.ts"
import type { PlannedFails, PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import {
  enrollment,
  machine,
  plannedAt,
  plant,
  plantBeside,
  runAt,
  taken,
  taking,
  transcriptOf
} from "./support/PlannedRun.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

/** Lines that the harness writes after an answer, which name no model. */
const afterwards = '{"type":"system","subtype":"turn_duration","durationMs":12}\n'

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("the files that one run takes", (it) => {
  it.effect(
    "are those that stood there before the session was read, and one written meanwhile comes at the next run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* machine()
      const transcript = yield* plant({ ...where, session: "s1" })
      // A sub-agent begins as soon as the session's transcript is opened.
      const begins = plantBeside({
        transcript,
        name: "subagents/agent-a.jsonl",
        text: transcriptOf({ session: "a" })
      }).pipe(Effect.provideService(FileSystem.FileSystem, fs), Effect.provideService(Path.Path, path), Effect.orDie)
      const watched = FileSystem.FileSystem.of(
        Struct.assign(fs, {
          open: (file: string, options?: Parameters<typeof fs.open>[1]) =>
            file === transcript ? Effect.andThen(begins, fs.open(file, options)) : fs.open(file, options)
        })
      )
      const own = yield* plannedAt(where).pipe(Effect.provideService(FileSystem.FileSystem, watched))
      const isWritten = yield* fs.exists(Str.replace(".jsonl", "/subagents/agent-a.jsonl")(transcript))
      const files = yield* taking({ own, data: where.data })
      deepStrictEqual([isWritten, A.map(files, ([file]) => file)], [true, ["s1.jsonl"]])
      const next = yield* runAt({ ...where, wait: "1 hour" })
      deepStrictEqual(
        A.map(next.files, ([file]) => file),
        ["s1/subagents/agent-a.jsonl"]
      )
    }, Effect.scoped)
  )

  it.effect(
    "are none of a session whose name another project's folder holds without a transcript",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      yield* plant({ ...where, session: "s2" })
      yield* plantBeside({
        transcript: `${where.projects}/-elsewhere-site/s1.jsonl`,
        name: "tool-results/a.txt",
        text: "Whose this is nobody knows."
      })
      const { own, files } = yield* runAt(where)
      deepStrictEqual([taken(own), A.map(files, ([file]) => file)], [["s2"], ["s2.jsonl"]])
    }, Effect.scoped)
  )

  it.effect(
    "are none while the index of this machine's files gives no answer, which the run says",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      const own = yield* plannedAt(where)
      const planWith = (isIndexRead: boolean) => {
        const read = Struct.assign(own.read, {
          others: O.some({ isIndexRead, places: [], sessions: HashSet.empty<string>() })
        })
        return Effect.map(
          planCapture({
            read,
            enrollment,
            list: OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders: ["/work"] }] }),
            captured: CapturedSessions.nothing,
            ledger: CaptureLedger.make({ entries: [] }),
            refused: { entries: [] },
            under: HashMap.empty()
          }),
          (plan) => Struct.assign(own, { read, plan })
        )
      }
      const answered = yield* planWith(true)
      deepStrictEqual([taken(answered), answered.plan.isLookedAt, leftLines(answered)], [["s1"], true, []])
      const silent = yield* planWith(false)
      deepStrictEqual([taken(silent), silent.plan.sources, silent.plan.isLookedAt], [[], [], false])
      deepStrictEqual(leftLines(silent), [
        "The index of this machine's files gave no answer, so nobody knows where else your sessions stand and none is taken."
      ])
    }, Effect.scoped)
  )

  it.effect(
    "are none of an erased session, also not a sub-agent's file of the old kind beside it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* machine()
      const transcript = yield* plant({ ...where, session: "s1" })
      const line = Str.replaceAll(
        '{"type"',
        '{"isSidechain":true,"sessionId":"s1","type"'
      )(transcriptOf({ session: "a" }))
      yield* fs.writeFileString(path.join(path.dirname(transcript), "agent-a.jsonl"), line)
      yield* fs.utimes(path.join(path.dirname(transcript), "agent-a.jsonl"), 0, 0)
      const refused = yield* refusedList({ entries: [refusedSession({ sessionId: "s1" })] })
      const own = yield* plannedAt({ ...where, refused })
      deepStrictEqual([taken(own), own.plan.refused], [[], 2])
      const allowed = yield* plannedAt(where)
      deepStrictEqual(taken(allowed), ["agent-a", "s1"])
    }, Effect.scoped)
  )

  it.effect(
    "hold another copy's version of a whole file once that is newer than what was captured",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const where = yield* machine()
      const [older] = where.copies
      const beside = { name: "workflows/wf.json" }
      const first = yield* plant({ ...where, session: "s1" })
      yield* plantBeside({ ...beside, transcript: first, text: '{"state":"running"}' })
      const second = yield* plant({ projects: older, session: "s1" })
      const begun = yield* runAt(where)
      deepStrictEqual(
        A.map(begun.files, ([file]) => file),
        ["s1.jsonl", "s1/workflows/wf.json"]
      )
      yield* plantBeside({ ...beside, transcript: second, text: '{"state":"finished"}', hour: 25 })
      const changed = yield* runAt(where)
      deepStrictEqual(changed.files, [["s1/workflows/wf.json", 0]])
      yield* plantBeside({ ...beside, transcript: first, text: '{"state":"finished twice"}', hour: 50 })
      const again = yield* runAt(where)
      deepStrictEqual(again.files, [["s1/workflows/wf.json", 0]])
    }, Effect.scoped)
  )

  it.effect(
    "hold a later version of a whole file from another copy, also one that changed before the transcript did",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const where = yield* machine()
      const [older] = where.copies
      const beside = { name: "workflows/wf.json" }
      const first = yield* plant({ ...where, session: "s1", hour: 10 })
      yield* plantBeside({ ...beside, transcript: first, text: '{"state":"running"}', hour: 1 })
      const second = yield* plant({ projects: older, session: "s1", hour: 10 })
      yield* runAt(where)
      yield* plantBeside({ ...beside, transcript: second, text: '{"state":"finished"}', hour: 5 })
      const later = yield* runAt(where)
      deepStrictEqual(later.files, [["s1/workflows/wf.json", 0]])
      const again = yield* runAt(where)
      deepStrictEqual(again.files, [])
    }, Effect.scoped)
  )

  it.effect(
    "hold a whole file that was written anew at the same size, though another file of its session is newer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const where = yield* machine()
      const transcript = yield* plant({ ...where, session: "s1", hour: 5 })
      const state = { transcript, name: "workflows/wf.json" }
      yield* plantBeside({ ...state, text: '{"done":1}', hour: 1 })
      const first = yield* runAt(where)
      const same = yield* runAt({ ...where, wait: "1 hour" })
      yield* plantBeside({ ...state, text: '{"done":2}', hour: 3 })
      const next = yield* runAt({ ...where, wait: "2 hours" })
      deepStrictEqual(
        A.map([first, same, next], ({ files }) => A.map(files, ([file]) => file)),
        [["s1.jsonl", "s1/workflows/wf.json"], [], ["s1/workflows/wf.json"]]
      )
    }, Effect.scoped)
  )

  it.effect(
    "hold nothing twice when a transcript that went on after its last answer is cleared away and its copy stays",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      const [older] = where.copies
      const session = { session: "s1", turns: 2, ends: afterwards }
      const cleared = yield* plant({ ...where, ...session })
      yield* plant({ projects: older, ...session })
      yield* runAt(where)
      yield* fs.remove(cleared)
      const next = yield* runAt(where)
      deepStrictEqual(next.files, [])
    }, Effect.scoped)
  )

  it.effect(
    "are none of a transcript whose captured lines were written anew, which each run that tries it names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      yield* runAt(where)
      const file = yield* plant({ ...where, session: "s1", turns: 3 })
      const text = yield* fs.readFileString(file)
      yield* fs.writeFileString(file, Str.replaceAll("Go on", "Go up")(text))
      const { own, files, unread } = yield* runAt(where)
      deepStrictEqual([taken(own), files], [["s1"], []])
      const named = [
        `Could not read ${file}: lines captured before were changed, so nothing more of this session is kept`
      ]
      deepStrictEqual(unread, named)
      const hourly = yield* runAt({ ...where, wait: "1 hour" })
      deepStrictEqual([taken(hourly.own), hourly.own.plan.held, hourly.unread], [[], 1, []])
      const daily = yield* runAt({ ...where, wait: "24 hours" })
      deepStrictEqual([taken(daily.own), daily.files, daily.unread], [["s1"], [], named])
    }, Effect.scoped)
  )

  it.effect(
    "go on where the capture of another copy ended, under the folder of that one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* machine()
      const [older] = where.copies
      const first = yield* plant({ ...where, session: "s1" })
      yield* runAt(where)
      yield* fs.remove(path.dirname(first), { recursive: true })
      yield* plant({ projects: older, session: "s1", turns: 3, hour: 20 })
      const longer = yield* runAt(where)
      deepStrictEqual(longer.files, [["s1.jsonl", transcriptOf({ session: "s1", turns: 3 }).length]])
      deepStrictEqual(
        A.map(longer.own.plan.sources, ({ root }) => root),
        [path.dirname(first)]
      )
      const { entries } = yield* readLedger(where.data)
      deepStrictEqual(
        A.map(entries, ({ root, file }) => [root, file]),
        [[path.dirname(first), "s1.jsonl"]]
      )
    }, Effect.scoped)
  )

  it.effect(
    "go on from a capture that was noted under a link to their folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* machine()
      const link = path.join(path.dirname(where.projects), "linked")
      yield* fs.symlink(where.projects, link)
      yield* plant({ ...where, session: "s1" })
      yield* runAt(where)
      const ledger = path.join(where.data, "ledger.json")
      const noted = yield* fs.readFileString(ledger)
      yield* fs.writeFileString(ledger, Str.replaceAll(where.projects, link)(noted))
      const same = yield* runAt(where)
      deepStrictEqual(same.files, [])
      yield* plant({ ...where, session: "s1", turns: 2, hour: 50 })
      const grown = yield* runAt(where)
      deepStrictEqual(grown.files, [["s1.jsonl", transcriptOf({ session: "s1", turns: 2 }).length]])
      const { entries } = yield* readLedger(where.data)
      deepStrictEqual(entries.length, 1)
    }, Effect.scoped)
  )
})
