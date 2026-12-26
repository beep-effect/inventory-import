/**
 * What one run of the capture takes, and what it leaves with the reason. Every session here is invented for the test.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it, layer } from "@effect/vitest"
import { assertNone, assertSome, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { RepositoryName, Sha256 } from "@beep/agent-record-model/Common"
import { ByteRange, WholeFile } from "@beep/agent-record-model/Evidence"
import { LedgerEntry } from "@beep/agent-record/CaptureLedger"

import type { StandingFile } from "../src/CapturePlan.rules.ts"
import { lastOfAnyCopy, oneCopyOfEach, repositoryAmong } from "../src/CapturePlan.rules.ts"
import { leftLines } from "../src/OwnCapture.task.ts"
import type { PlannedFails, PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { machine, named, plannedAt, plant, runAt, taken, taking, transcriptOf } from "./support/PlannedRun.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

describe("the repository of a session", () => {
  const nameOf = repositoryAmong({
    enrolled: [named({ repository: "example/widgets", folder: "/work/widgets" })],
    listed: [
      named({ repository: "example/renamed", folder: "/work/widgets" }),
      named({ repository: "example/notes", folder: "/work/notes" })
    ]
  })
  const ran = ({ folder, remotes = [] }: { readonly folder: string; readonly remotes?: ReadonlyArray<string> }) => ({
    folder,
    remotes
  })

  it("is what the enrollment says, then the list, then a remote on a host", () => {
    const remote = "https://github.com/example/remote.git"
    assertSome(
      nameOf([ran({ folder: "/work/widgets/src", remotes: [remote] })]),
      RepositoryName.make("example/widgets")
    )
    assertSome(nameOf([ran({ folder: "/work/notes", remotes: [remote] })]), RepositoryName.make("example/notes"))
    assertSome(nameOf([ran({ folder: "/work/other", remotes: [remote] })]), RepositoryName.make("example/remote"))
  })

  it("is that of the first folder that has one, and none where only a folder of this machine is the remote", () => {
    assertSome(
      nameOf([ran({ folder: "/tmp/scratch" }), ran({ folder: "/work/notes" }), ran({ folder: "/work/widgets" })]),
      RepositoryName.make("example/notes")
    )
    assertNone(
      nameOf([ran({ folder: "/work/copy", remotes: ["/srv/git/example/copy.git"] }), ran({ folder: "/work/bare" })])
    )
  })
})

describe("one copy of each file", () => {
  const file = (fields: {
    readonly place: string
    readonly file?: string
    readonly size?: number
    readonly changedAt?: number
  }): StandingFile => ({
    root: `${fields.place}/-work-widgets`,
    file: fields.file ?? "s1.jsonl",
    size: fields.size ?? 10,
    changedAt: fields.changedAt ?? 0
  })
  const read = Sha256.make(Str.repeat(64)("a"))
  const chosen = ({
    files,
    entries = [],
    changedBefore = O.none()
  }: {
    readonly files: ReadonlyArray<StandingFile>
    readonly entries?: ReadonlyArray<LedgerEntry>
    readonly changedBefore?: O.Option<number>
  }) =>
    pipe(
      oneCopyOfEach({ files, captured: lastOfAnyCopy({ entries }), changedBefore }),
      A.map(({ root, under }) => [root, under])
    )

  const now = "/now/-work-widgets"
  const older = "/older/-work-widgets"

  it("is the largest transcript, the latest of any other file, and the first of equal ones", () => {
    const beside = "s1/workflows/wf_x.json"
    deepStrictEqual(chosen({ files: [file({ place: "/now", size: 10 }), file({ place: "/older", size: 30 })] }), [
      [older, older]
    ])
    const versions = (changedAt: number) => [
      file({ place: "/now", file: beside, size: 10, changedAt: 2 }),
      file({ place: "/older", file: beside, size: 30, changedAt })
    ]
    deepStrictEqual(chosen({ files: versions(1) }), [[now, now]])
    deepStrictEqual(chosen({ files: versions(2) }), [[now, now]])
    deepStrictEqual(chosen({ files: versions(3) }), [[older, older]])
  })

  it("goes on in another copy under the folder it was captured from, unless that copy ends earlier", () => {
    const entries = A.map([20, 15], (to) =>
      LedgerEntry.make({
        root: to === 20 ? now : "/link/-work-widgets",
        file: "s1.jsonl",
        cursor: ByteRange.make({ from: 0, to }),
        read
      })
    )
    const copy = (size: number) => chosen({ files: [file({ place: "/older", size })], entries })
    deepStrictEqual([copy(19), copy(20), copy(30)], [[], [[older, now]], [[older, now]]])
    // One that became shorter where it stands is read, so that the run says it.
    deepStrictEqual(chosen({ files: [file({ place: "/now", size: 5 })], entries }), [[now, now]])
  })

  it("is no copy of another file that is as old as what was captured", () => {
    const at = { file: "s1/a.json", changedAt: 5 }
    const noted = (changedAt: O.Option<number>) => [
      LedgerEntry.make({ root: now, file: at.file, cursor: WholeFile.make({}), read, changedAt })
    ]
    const entries = noted(O.none())
    const copyOf = (changedBefore: O.Option<number>) =>
      chosen({ files: [file({ place: "/older", ...at })], entries, changedBefore })
    deepStrictEqual([copyOf(O.some(5)), copyOf(O.some(4)), copyOf(O.none())], [[], [[older, now]], [[older, now]]])
    deepStrictEqual(chosen({ files: [file({ place: "/now", ...at })], entries, changedBefore: O.some(5) }), [
      [now, now]
    ])
    // The file's own time decides where it is noted, however late the rest of the session changed.
    const beside = (own: number) =>
      chosen({ files: [file({ place: "/older", ...at })], entries: noted(O.some(own)), changedBefore: O.some(9) })
    deepStrictEqual([beside(4), beside(5)], [[[older, now]], []])
  })
})

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("the plan of one run", (it) => {
  it.effect(
    "takes a session again only once it changed and was quiet for twelve hours, or a day after the last such run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      yield* plant({ ...where, session: "s2" })
      const first = yield* runAt(where)
      deepStrictEqual(taken(first.own), ["s1", "s2"])

      const hour = { ...where, wait: "1 hour" } as const
      const second = yield* runAt(hour)
      deepStrictEqual([taken(second.own), second.own.plan.sources, second.files], [[], [], []])

      // It is the 26th hour now, and the last daily run was in the 24th.
      yield* plant({ ...where, session: "s1", turns: 2, hour: 25 })
      const active = yield* plannedAt(hour)
      deepStrictEqual(taken(active), [])
      deepStrictEqual(leftLines(active), [
        "Threads of yours that are still active, taken once quiet or a day has passed: 1."
      ])
      const quiet = yield* plannedAt({ ...where, wait: "12 hours" })
      deepStrictEqual(taken(quiet), ["s1"])

      yield* plant({ ...where, session: "s1", turns: 3, hour: 48 })
      const daily = yield* plannedAt({ ...where, wait: "11 hours" })
      deepStrictEqual([taken(daily), daily.plan.isDaily], [["s1"], true])
    }, Effect.scoped)
  )

  it.effect(
    "takes a transcript as far as it was when its session was judged, and the rest at a later run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      const session = { ...where, session: "s1" }
      const file = yield* plant(session)
      const beside = `${Str.replace(/\.jsonl$/, "")(file)}/workflows`
      yield* fs.makeDirectory(beside, { recursive: true })
      yield* fs.writeFileString(`${beside}/wf_x.json`, '{"state":"running"}')
      const own = yield* plannedAt(where)
      const before = transcriptOf(session).length
      yield* plant({ ...session, turns: 2 })
      yield* fs.writeFileString(`${beside}/wf_x.json`, '{"state":"finished"}')
      const files = yield* taking({ own, data: where.data })
      deepStrictEqual(files, [["s1.jsonl", before]])
      const next = yield* runAt(where)
      deepStrictEqual(next.files, [
        ["s1.jsonl", transcriptOf({ ...session, turns: 2 }).length],
        ["s1/workflows/wf_x.json", 0]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "takes a session that only another place holds, and nothing again from the copy of one that was cleared away",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const where = yield* machine()
      const [older] = where.copies
      const cleared = yield* plant({ ...where, session: "s1", turns: 2 })
      yield* plant({ projects: older, session: "s1" })
      yield* plant({ projects: older, session: "s2" })
      const first = yield* runAt(where)
      deepStrictEqual(first.files, [
        ["s1.jsonl", transcriptOf({ session: "s1", turns: 2 }).length],
        ["s2.jsonl", transcriptOf({ session: "s2" }).length]
      ])
      yield* fs.remove(cleared)
      const second = yield* runAt(where)
      deepStrictEqual(second.files, [])
    }, Effect.scoped)
  )

  it.effect(
    "takes everything again where the notes stayed and the ledger is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      const first = yield* runAt(where)
      yield* fs.remove(path.join(where.data, "ledger.json"))
      const again = yield* runAt({ ...where, wait: "1 hour" })
      deepStrictEqual(again.files, first.files)
    }, Effect.scoped)
  )

  it.effect(
    "names the folder of a session whose repository has no name, and takes it once the list gives one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const where = yield* machine()
      yield* plant({ ...where, session: "s1", folder: "/work/notes" })
      const unnamed = yield* plannedAt(where)
      deepStrictEqual(taken(unnamed), [])
      deepStrictEqual(leftLines(unnamed), ["No name for the repository of: /work/notes"])
      const given = yield* plannedAt({
        ...where,
        repositories: [named({ repository: "example/notes", folder: "/work/notes" })]
      })
      deepStrictEqual(
        A.map(given.plan.sources, ({ repository }) => repository),
        [RepositoryName.make("example/notes")]
      )
    }, Effect.scoped)
  )

  it.effect(
    "leaves out an erased session, and counts one that was captured before and is not the person's any more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
      const where = yield* machine()
      yield* plant({ ...where, session: "s1" })
      yield* plant({ ...where, session: "s2" })
      const refused = yield* refusedList({ entries: [refusedSession({ sessionId: "s2" })] })
      const own = yield* plannedAt({ ...where, refused })
      deepStrictEqual(taken(own), ["s1"])
      deepStrictEqual(leftLines(own), ["Sessions of yours that were erased from the store, so left out: 1."])
      yield* taking({ own, data: where.data })
      const moved = yield* plannedAt({ ...where, mine: ["/elsewhere"] })
      deepStrictEqual([taken(moved), moved.plan.elsewhere], [[], 1])
    }, Effect.scoped)
  )
})
