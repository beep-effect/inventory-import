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
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { GitHubLogin, MachineName, RepositoryName, Sha256 } from "@beep/agent-record-model/Common"
import { ByteRange, Cursor, Manifest, WholeFile } from "@beep/agent-record-model/Evidence"
import { Redactor } from "@beep/agent-record-model/Redactor"
import { SourceReader } from "@beep/agent-record-model/SourceReader"
import { capture } from "@beep/agent-record/Capture"
import { LedgerEntry } from "@beep/agent-record/CaptureLedger"
import { EnrolledRepository, LocalEnrollment } from "@beep/agent-record/LocalEnrollment"
import { makeRedactor } from "@beep/agent-record/Redaction"

import type { StandingFile } from "../src/CapturePlan.rules.ts"
import { oneCopyOfEach, repositoryAmong } from "../src/CapturePlan.rules.ts"
import type { OwnCapture } from "../src/OwnCapture.task.ts"
import { leftLines } from "../src/OwnCapture.task.ts"
import { modelLine } from "./support/ModelLines.fixture.ts"
import type { RunFails } from "./support/OwnRun.fixture.ts"
import { nextRun, projectFolder } from "./support/OwnRun.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

/** What a test may fail with, and what it runs with. */
type Fails = PlatformError.PlatformError | S.SchemaError | RunFails
type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner

const named = ({ repository, folder }: { readonly repository: string; readonly folder: string }) =>
  EnrolledRepository.make({ repository: RepositoryName.make(repository), clones: [folder] })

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
  const file = (fields: { readonly place: string; readonly file?: string; readonly size: number }): StandingFile => ({
    root: `${fields.place}/-work-widgets`,
    file: fields.file ?? "s1.jsonl",
    size: fields.size,
    changedAt: 0
  })
  const read = Sha256.make(Str.repeat(64)("a"))
  const chosen = ({
    files,
    entries = []
  }: {
    readonly files: ReadonlyArray<StandingFile>
    readonly entries?: ReadonlyArray<LedgerEntry>
  }) =>
    pipe(
      oneCopyOfEach({
        files,
        places: ["/now", "/older"],
        captured: (at) => A.findFirst(entries, (entry) => entry.root === at.root && entry.file === at.file)
      }),
      A.map(({ root, size }) => [root, size])
    )

  it("is the largest transcript, and the first of any other file", () => {
    deepStrictEqual(chosen({ files: [file({ place: "/now", size: 10 }), file({ place: "/older", size: 30 })] }), [
      ["/older/-work-widgets", 30]
    ])
    const beside = "s1/workflows/wf_x.json"
    deepStrictEqual(
      chosen({
        files: [file({ place: "/now", file: beside, size: 10 }), file({ place: "/older", file: beside, size: 30 })]
      }),
      [["/now/-work-widgets", 10]]
    )
  })

  it("is none where as much of another copy was captured, and the longer one where less was", () => {
    const captured = (to: number) => [
      LedgerEntry.make({
        root: "/now/-work-widgets",
        file: "s1.jsonl",
        cursor: ByteRange.make({ from: 0, to }),
        read
      })
    ]
    const older = file({ place: "/older", size: 30 })
    deepStrictEqual(chosen({ files: [older], entries: captured(30) }), [])
    deepStrictEqual(chosen({ files: [older], entries: captured(20) }), [["/older/-work-widgets", 30]])
    const whole = { root: "/now/-work-widgets", file: "s1/a.json", cursor: WholeFile.make({}), read }
    deepStrictEqual(
      chosen({ files: [file({ place: "/older", file: "s1/a.json", size: 30 })], entries: [LedgerEntry.make(whole)] }),
      []
    )
  })
})

/** One session of a day in 1970, since the clock of a test begins there. */
interface Planted {
  readonly session: string
  /** The folder it ran in. */
  readonly folder?: string
  /** How many times it was asked to go on. */
  readonly turns?: number
  /** The hour it last changed at, from the clock's beginning. */
  readonly hour?: number
}

const transcriptOf = ({ session, folder = "/work/widgets", turns = 1 }: Planted): string =>
  pipe(
    A.makeBy(turns, (turn) => {
      const user = `{"type":"user","uuid":"${session}-${turn}","cwd":"${folder}","message":{"content":"Go on ${turn}."}}\n`
      return user + modelLine()
    }),
    A.join("")
  )

/** Write a session into a folder of projects. Gives its transcript. */
const plant = Effect.fnUntraced(function* (
  at: Planted & { readonly projects: string }
): Effect.fn.Return<string, Fails, Needs> {
  const { projects, session, folder = "/work/widgets", hour = 0 } = at
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.join(projects, projectFolder(folder))
  const file = path.join(root, `${session}.jsonl`)
  yield* fs.makeDirectory(root, { recursive: true })
  yield* fs.writeFileString(file, transcriptOf(at))
  yield* fs.utimes(file, hour * 3600, hour * 3600)
  return file
})

const enrollment = LocalEnrollment.make({
  person: GitHubLogin.make("octocat"),
  machine: MachineName.make("test-machine"),
  repositories: [named({ repository: "example/widgets", folder: "/work/widgets" })]
})

/** A machine with one folder of projects, an older copy of it and a folder for what is captured. */
const machine = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly projects: string; readonly copies: readonly [string]; readonly data: string },
  Fails,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped()
  const projects = path.join(root, "now")
  const older = path.join(root, "older")
  yield* fs.makeDirectory(projects)
  yield* fs.makeDirectory(older)
  return { projects, copies: [older], data: path.join(root, "data") }
})

type Where = Omit<Parameters<typeof nextRun>[0], "enrollment" | "mine"> & { readonly mine?: ReadonlyArray<string> }

const plannedAt = ({ mine = ["/work"], ...where }: Where) => nextRun({ ...where, enrollment, mine })

/** Capture what a run planned and note it. Gives each file kept something of, with how far it was read. */
const taking = Effect.fnUntraced(function* (at: {
  readonly own: OwnCapture
  readonly data: string
}): Effect.fn.Return<ReadonlyArray<readonly [file: string, to: number]>, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { run } = yield* capture({ enrollment, data: at.data }).pipe(
    Effect.provideService(SourceReader, at.own.reader),
    Effect.provideService(Redactor, makeRedactor({ machineSecrets: [] }))
  )
  yield* at.own.note
  const file = path.join(run, "manifest.json")
  const isThere = yield* fs.exists(file)
  if (!isThere) return []
  const manifest = yield* Effect.flatMap(fs.readFileString(file), Manifest.FromJson.decodeEffect)
  return A.map(manifest.segments, ({ file: from, cursor }) => [from, Cursor.guards.Bytes(cursor) ? cursor.to : 0])
})

const runAt = (where: Where) =>
  Effect.flatMap(plannedAt(where), (own) => Effect.map(taking({ own, data: where.data }), (files) => ({ own, files })))

const taken = ({ plan }: OwnCapture): ReadonlyArray<string> => A.map(plan.sessions, ({ session }) => session)

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("the plan of one run", (it) => {
  it.effect(
    "takes a session again only once it changed and was quiet for twelve hours, or a day after the last such run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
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
