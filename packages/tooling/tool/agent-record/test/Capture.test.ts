/**
 * Capture over a made-up Claude Code projects folder: only the person's own sessions are kept, sub-agent and
 * workflow files among them; a second run with nothing new writes no segment and idle receipts; a half-written line
 * waits for its end; a run that stopped before its ledger was written leaves a range that the next one reads again,
 * from the same place, even when the file grew under it; a file rewritten whole is kept again only when it changed; and a ledger that cannot be read
 * stops the run. Every session here is invented for the test.
 *
 * @packageDocumentation
 */

import * as NodeZlib from "node:zlib"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertEquals, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { GitHubLogin, MachineName, RepositoryName } from "@beep/agent-record-model/Common"
import type { Segment } from "@beep/agent-record-model/Evidence"
import { AppendOnly, Coverage, Cursor, Manifest, Receipt, Rewritten, Source } from "@beep/agent-record-model/Evidence"
import { Redactor } from "@beep/agent-record-model/Redactor"
import { Chunk, ReadRequest, SourceReader } from "@beep/agent-record-model/SourceReader"
import { CaptureInvariant, LedgerUnreadable, OutboxUnwritable } from "@beep/agent-record/AgentRecordTool"
import { CaptureSummary, capture } from "@beep/agent-record/Capture"
import { EnrolledRepository, LocalEnrollment } from "@beep/agent-record/LocalEnrollment"
import { makeRedactor } from "@beep/agent-record/Redaction"

import type { OwnCapture } from "../src/OwnCapture.task.ts"
import { countingAll, leftLines } from "../src/OwnCapture.task.ts"
import type { RefusedSessions } from "../src/RefusedSessions.schema.ts"
import { unpackSegment } from "../src/SegmentBytes.rules.ts"
import { modelLine } from "./support/ModelLines.fixture.ts"
import type { RunFails } from "./support/OwnRun.fixture.ts"
import { nextRun, projectFolder } from "./support/OwnRun.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

/** What a test may fail with, and what it runs with. */
type Fails = PlatformError.PlatformError | S.SchemaError | RunFails
type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner

const enrollment = LocalEnrollment.make({
  person: GitHubLogin.make("octocat"),
  machine: MachineName.make("test-machine"),
  repositories: [
    EnrolledRepository.make({ repository: RepositoryName.make("example/widgets"), clones: ["/work/widgets"] }),
    EnrolledRepository.make({ repository: RepositoryName.make("example/gone"), clones: ["/work/gone"] })
  ]
})

/** One transcript line, written out as the harness would: a type, a message, and the working directory if it has one. */
const line = (fields: { readonly type: string; readonly cwd?: string }) => {
  const message = fields.type === "summary" ? "" : ',"message":{"content":"Go on."}'
  const cwd = fields.cwd === undefined ? "" : `,"cwd":"${fields.cwd}"`
  return `{"type":"${fields.type}"${message}${cwd}}\n`
}

/** A made-up projects folder: two sessions of the person's own, one in a worktree, and three that are not known to be. */
const plant = Effect.fnUntraced(function* (projects: string): Effect.fn.Return<void, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const write = ({ file, text }: { readonly file: string; readonly text: string }) =>
    Effect.andThen(fs.makeDirectory(path.dirname(path.join(projects, file)), { recursive: true }), () =>
      fs.writeFileString(path.join(projects, file), text)
    )
  const widgets = projectFolder("/work/widgets")
  const worktree = projectFolder("/work/widgets/.claude/worktrees/lane")
  yield* write({
    file: `${widgets}/s1.jsonl`,
    text: line({ type: "user", cwd: "/work/widgets" }) + line({ type: "assistant" }) + modelLine()
  })
  yield* write({
    file: `${widgets}/s1/subagents/agent-a.jsonl`,
    text: line({ type: "user", cwd: "/work/widgets" }) + modelLine()
  })
  yield* write({ file: `${widgets}/s1/subagents/agent-a.meta.json`, text: '{"agentType":"general"}' })
  yield* write({
    file: `${widgets}/s1/subagents/workflows/wf_x/agent-b.jsonl`,
    text: line({ type: "user" }) + modelLine()
  })
  yield* write({ file: `${widgets}/s1/workflows/wf_x.json`, text: '{"state":"running"}' })
  yield* write({ file: `${widgets}/s4.jsonl`, text: line({ type: "summary" }) + modelLine() })
  yield* write({
    file: `${worktree}/s2.jsonl`,
    text: line({ type: "user", cwd: "/work/widgets/.claude/worktrees/lane" }) + modelLine()
  })
  yield* write({
    file: `${projectFolder("/work/widgets-old")}/s3.jsonl`,
    text: line({ type: "user", cwd: "/work/widgets-old" }) + modelLine()
  })
  yield* write({
    file: `${projectFolder("/work/other")}/s5.jsonl`,
    text: line({ type: "user", cwd: "/work/other" }) + modelLine()
  })
})

/** What a run says of the two sessions that ran in folders of no owner, which are not on this disk. */
const elsewhereGone =
  "Threads to sort because a folder they used is gone and nobody is listed for it: 2. " +
  '"agents owners" says where those folders stood.'

/** A temporary folder holding the projects folder and the data folder. */
const setUp = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly projects: string; readonly data: string },
  Fails,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped()
  const projects = path.join(root, "projects")
  yield* plant(projects)
  return { projects, data: path.join(root, "data") }
})

/** The next run over the planted sessions, of which those in the enrolled clones are the person's own. */
const planned = (where: Pick<Parameters<typeof nextRun>[0], "projects" | "data" | "refused">) =>
  nextRun({ ...where, enrollment, mine: ["/work/widgets", "/work/gone"] })

const run = Effect.fnUntraced(function* (where: {
  readonly projects: string
  readonly data: string
  readonly machineSecrets?: ReadonlyArray<string>
  readonly refused?: Pick<RefusedSessions, "entries">
  readonly mayKeep?: Effect.Effect<void, OutboxUnwritable>
}): Effect.fn.Return<CaptureSummary, Fails, Needs> {
  const { machineSecrets = [], mayKeep = Effect.void, ...at } = where
  const own = yield* planned(at)
  const summary = yield* capture({
    enrollment,
    data: where.data,
    refused: where.refused ?? { entries: [] },
    mayKeep
  }).pipe(
    Effect.provideService(SourceReader, own.reader),
    Effect.provideService(Redactor, makeRedactor({ machineSecrets }))
  )
  yield* own.note
  return countingAll(own)(summary)
})

/** A run in which `s1.jsonl` gives its first piece and then cannot be read any more. */
const runThatLosesOne = Effect.fnUntraced(function* (where: {
  readonly projects: string
  readonly data: string
}): Effect.fn.Return<CaptureSummary, Fails, Needs> {
  const { reader } = yield* planned(where)
  const isLost = yield* Ref.make(false)
  const losing = SourceReader.of({
    sources: reader.sources,
    files: reader.files,
    read: Effect.fnUntraced(function* (request): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
      if (request.file !== "s1.jsonl") return yield* reader.read(request)
      if (yield* Ref.getAndSet(isLost, true))
        return yield* SourceUnreadable.make({ file: request.file, reason: "it went away" })
      const chunk = yield* reader.read(request)
      return O.map(chunk, (piece) => Chunk.make(Struct.assign(piece, { isLast: false })))
    })
  })
  return yield* capture({ enrollment, data: where.data }).pipe(
    Effect.provideService(SourceReader, losing),
    Effect.provideService(Redactor, makeRedactor({ machineSecrets: [] }))
  )
})

/** The names of the segment files in a run's folder. */
const storedBy = Effect.fnUntraced(function* (
  summary: CaptureSummary
): Effect.fn.Return<ReadonlyArray<string>, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const names = yield* fs.readDirectory(path.join(summary.run, "segments"))
  return A.sort(names, Str.Order)
})

/** The names of the segment files that a run's manifest lists, each once. */
const namedBy = (summary: CaptureSummary) =>
  Effect.map(manifestOf(summary), ({ segments }) =>
    A.sort(A.dedupe(A.map(segments, ({ sha256 }) => `${sha256}.seg`)), Str.Order)
  )

const receiptsOf = Effect.fnUntraced(function* (
  summary: CaptureSummary
): Effect.fn.Return<ReadonlyArray<Receipt>, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const text = yield* fs.readFileString(path.join(summary.run, "receipts.json"))
  return yield* Receipt.Collection.FromJson.decodeEffect(text)
})

const manifestOf = Effect.fnUntraced(function* (summary: CaptureSummary): Effect.fn.Return<Manifest, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const text = yield* fs.readFileString(path.join(summary.run, "manifest.json"))
  return yield* Manifest.FromJson.decodeEffect(text)
})

/** The files that a run kept something of, in order. */
const filesOf = (summary: CaptureSummary) =>
  Effect.map(manifestOf(summary), ({ segments }) =>
    A.sort(
      A.map(segments, ({ file }) => file),
      Str.Order
    )
  )

/** Why a run could not read something, a reason for each receipt that says so. */
const unparsedIn = (summary: CaptureSummary) =>
  Effect.map(
    receiptsOf(summary),
    A.filterMap(
      Filter.fromPredicateOption(({ coverage }: Receipt) =>
        Coverage.guards.Unparsed(coverage) ? O.some(coverage.reason) : O.none()
      )
    )
  )

// The services every test runs with: the platform's file system and paths, and SHA-256.
const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)

layer(services)("agents capture", (it) => {
  it.effect(
    "keeps the person's own sessions, sub-agent and workflow files included, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const where = yield* setUp()
      const summary = yield* run(where)
      const files = yield* filesOf(summary)
      expect(files).toStrictEqual([
        "s1.jsonl",
        "s1/subagents/agent-a.jsonl",
        "s1/subagents/agent-a.meta.json",
        "s1/subagents/workflows/wf_x/agent-b.jsonl",
        "s1/workflows/wf_x.json",
        "s2.jsonl"
      ])
      expect([summary.covered, summary.idle, summary.unparsed, summary.absent, summary.unjudged]).toStrictEqual([
        3, 1, 0, 0, 0
      ])
      const receipts = yield* receiptsOf(summary)
      expect(receipts.length).toBe(4)
    }, Effect.scoped)
  )

  it.effect(
    "the next day's run with nothing new writes no segment, and idle receipts that say it looked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      yield* run(where)
      const again = yield* run(where)
      expect([again.segments, again.covered, again.idle, again.absent]).toStrictEqual([0, 0, 2, 0])
      assertTrue(!(yield* fs.exists(path.join(again.run, "manifest.json"))))
      const receipts = yield* receiptsOf(again)
      assertTrue(A.every(receipts, (receipt) => !Coverage.guards.Covered(receipt.coverage)))
    }, Effect.scoped)
  )

  it.effect(
    "leaves the outbox and the ledger as they were when it may not keep what it read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      yield* run(where)
      const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
      yield* fs.writeFileString(transcript, line({ type: "assistant" }) + modelLine(), { flag: "a" })
      const kept = Effect.all(
        [fs.readDirectory(path.join(where.data, "outbox")), fs.readFileString(path.join(where.data, "ledger.json"))],
        { concurrency: 1 }
      )
      const before = yield* kept
      const mayKeep = Effect.fail(OutboxUnwritable.make({ file: where.data, reason: "Another run began." }))
      const error = yield* run({ ...where, mayKeep }).pipe(
        Effect.as(O.none<Fails>()),
        Effect.catch((failed) => Effect.succeedSome(failed))
      )
      const after = yield* kept
      expect([error, after]).toStrictEqual([
        O.some(OutboxUnwritable.make({ file: where.data, reason: "Another run began." })),
        before
      ])
      const next = yield* run(where)
      expect(next.segments).toBe(1)
    }, Effect.scoped)
  )

  it.effect(
    "waits for a half-written line, then keeps it from where the last capture ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
      const first = yield* fs.readFileString(transcript)
      const answered = line({ type: "assistant" }) + modelLine()
      yield* run(where)
      yield* fs.writeFileString(transcript, `${first}{"type":"assist`)
      const half = yield* run(where)
      expect(half.segments).toBe(0)
      yield* fs.writeFileString(transcript, first + answered)
      const whole = yield* run(where)
      const manifest = yield* manifestOf(whole)
      expect(A.map(manifest.segments, (segment) => segment.cursor)).toStrictEqual([
        expect.objectContaining({ kind: "Bytes", from: first.length, to: first.length + answered.length })
      ])
    }, Effect.scoped)
  )

  it.effect(
    "leaves what is written during its look at a file for the next run, so that a retry starts at the same place",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
      const text = yield* fs.readFileString(transcript)
      const added = line({ type: "assistant" }) + modelLine()
      const { reader } = yield* planned(where)
      // The session writes one more line just after the first look at its file.
      const growing = SourceReader.of({
        sources: reader.sources,
        files: reader.files,
        read: Effect.fnUntraced(function* (request): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
          const chunk = yield* reader.read(request)
          if (request.file === "s1.jsonl" && O.isNone(request.after))
            yield* Effect.orDie(fs.writeFileString(transcript, `${text}${added}`))
          return chunk
        })
      })
      const stopped = yield* capture({ enrollment, data: where.data }).pipe(
        Effect.provideService(SourceReader, growing),
        Effect.provideService(Redactor, makeRedactor({ machineSecrets: [] }))
      )
      yield* fs.remove(path.join(where.data, "ledger.json"))
      const retried = yield* run(where)
      const kept = yield* Effect.forEach([stopped, retried], manifestOf, { concurrency: 1 })
      expect(
        A.map(kept, ({ segments }) =>
          A.map(
            A.filter(segments, ({ file }) => file === "s1.jsonl"),
            ({ cursor }) => cursor
          )
        )
      ).toStrictEqual([
        [expect.objectContaining({ kind: "Bytes", from: 0, to: text.length })],
        [expect.objectContaining({ kind: "Bytes", from: 0, to: text.length + added.length })]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "reads a range again from the same place, with the lines added since, when the run before left no ledger",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
      const text = yield* fs.readFileString(transcript)
      const added = line({ type: "assistant" }) + modelLine()
      const stopped = yield* run(where)
      yield* fs.remove(path.join(where.data, "ledger.json"))
      yield* fs.writeFileString(transcript, `${text}${added}`)
      const retried = yield* run(where)
      const kept = yield* Effect.forEach([stopped, retried], manifestOf, { concurrency: 1 })
      expect(
        A.map(kept, ({ segments }) =>
          A.map(
            A.filter(segments, ({ file }) => file === "s1.jsonl"),
            ({ cursor }) => cursor
          )
        )
      ).toStrictEqual([
        [expect.objectContaining({ kind: "Bytes", from: 0, to: text.length })],
        [expect.objectContaining({ kind: "Bytes", from: 0, to: text.length + added.length })]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "leaves no piece of a file that could not be read to its end, and captures its lines again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
      const text = yield* fs.readFileString(transcript)
      const added = line({ type: "assistant" }) + modelLine()
      yield* run(where)
      yield* fs.writeFileString(transcript, `${text}${added}`)
      const lost = yield* runThatLosesOne(where)
      const left = yield* storedBy(lost)
      expect(left).toStrictEqual([])
      const hasManifest = yield* fs.exists(path.join(lost.run, "manifest.json"))
      assertTrue(!hasManifest)
      const reasons = yield* unparsedIn(lost)
      expect(reasons).toStrictEqual(["1 file could not be read; 0 segments were still kept"])
      // The path and the reason are for the person at this machine alone.
      expect(lost.unread).toStrictEqual(["Could not read s1.jsonl: it went away"])
      const again = yield* run(where)
      const next = yield* manifestOf(again)
      expect(A.map(next.segments, ({ file, cursor }) => [file, cursor])).toStrictEqual([
        ["s1.jsonl", expect.objectContaining({ kind: "Bytes", from: text.length, to: text.length + added.length })]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "queues the other files of a run beside the one that failed, and no segment that its manifest does not name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const where = yield* setUp()
      const lost = yield* runThatLosesOne(where)
      const files = yield* filesOf(lost)
      expect(files).toStrictEqual([
        "s1/subagents/agent-a.jsonl",
        "s1/subagents/agent-a.meta.json",
        "s1/subagents/workflows/wf_x/agent-b.jsonl",
        "s1/workflows/wf_x.json",
        "s2.jsonl"
      ])
      const [stored, named] = yield* Effect.all([storedBy(lost), namedBy(lost)], { concurrency: 1 })
      expect(stored).toStrictEqual(named)
    }, Effect.scoped)
  )

  it.effect(
    "removes the folder a failed run left a day ago or longer, and no younger one, nor one that is not a run's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const capturing = path.join(where.data, "capturing")
      // The next run comes a day after now.
      const now = yield* DateTime.now
      const leave = Effect.fnUntraced(function* (at: {
        readonly name: string
        /** How many hours from now it was begun, and how many from now it wrote its last segment. */
        readonly begun: number
        readonly wrote: number
      }): Effect.fn.Return<void, Fails> {
        const segments = path.join(capturing, at.name, "segments")
        yield* fs.makeDirectory(segments, { recursive: true })
        yield* fs.writeFileString(path.join(segments, "a.seg"), "left")
        const inHours = (hours: number) => DateTime.toEpochMillis(now) / 1000 + hours * 3600
        yield* fs.utimes(segments, inHours(at.wrote), inHours(at.wrote))
        yield* fs.utimes(path.join(capturing, at.name), inHours(at.begun), inHours(at.begun))
      })
      yield* leave({ name: "2031-01-01T00-00-00-000Z-00000a", begun: -2, wrote: -1 })
      yield* leave({ name: "2031-01-01T00-00-00-000Z-00000b", begun: 1, wrote: 2 })
      yield* leave({ name: "2031-01-01T00-00-00-000Z-00000c", begun: -2, wrote: 23 })
      yield* leave({ name: "notes", begun: -2, wrote: -1 })
      yield* run(where)
      const names = yield* fs.readDirectory(capturing)
      expect(A.sort(names, Str.Order)).toStrictEqual([
        "2031-01-01T00-00-00-000Z-00000b",
        "2031-01-01T00-00-00-000Z-00000c",
        "notes"
      ])
    }, Effect.scoped)
  )

  it.effect(
    "keeps a segment whose bytes a file that failed held too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const folder = path.join(where.projects, projectFolder("/work/widgets"))
      yield* fs.copyFile(path.join(folder, "s1/subagents/agent-a.jsonl"), path.join(folder, "s1.jsonl"))
      const lost = yield* runThatLosesOne(where)
      const [stored, named] = yield* Effect.all([storedBy(lost), namedBy(lost)], { concurrency: 1 })
      expect(stored).toStrictEqual(named)
      expect(stored.length).toBe(5)
    }, Effect.scoped)
  )

  it.effect(
    "keeps a file rewritten whole again only when it changed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      yield* run(where)
      yield* fs.writeFileString(
        path.join(where.projects, projectFolder("/work/widgets"), "s1/workflows/wf_x.json"),
        '{"state":"done"}'
      )
      const changed = yield* run(where)
      const manifest = yield* manifestOf(changed)
      expect(A.map(manifest.segments, (segment) => segment.file)).toStrictEqual(["s1/workflows/wf_x.json"])
    }, Effect.scoped)
  )

  it.effect(
    "reads nothing of an erased session, its sub-agents and its next lines, and says so on this machine alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const refused = yield* refusedList({ entries: [refusedSession({ sessionId: "s1" })] })
      const own = yield* planned({ ...where, refused })
      expect(leftLines(own)).toStrictEqual([
        "Sessions of yours that were erased from the store, so left out: 1.",
        elsewhereGone
      ])
      const summary = yield* run({ ...where, refused })
      const manifest = yield* manifestOf(summary)
      expect(A.map(manifest.segments, (segment) => segment.file)).toStrictEqual(["s2.jsonl"])
      expect([summary.covered, summary.idle]).toStrictEqual([1, 1])
      // The receipt is sent, so a source that held only the erased session reads like one with nothing new.
      const receipts = yield* receiptsOf(summary)
      assertTrue(!A.some(receipts, (receipt) => Coverage.guards.Unparsed(receipt.coverage)))
      const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
      const text = yield* fs.readFileString(transcript)
      yield* fs.writeFileString(transcript, text + line({ type: "assistant" }) + modelLine())
      const next = yield* run({ ...where, refused })
      expect([next.segments, next.covered]).toStrictEqual([0, 0])
      const others = yield* run(where)
      expect(others.segments).toBeGreaterThan(0)
      // A list that fits no name would otherwise say nothing.
      assertTrue(Str.includes("Sessions of the private launcher left out: 0.")(CaptureSummary.sentence(others)))
    }, Effect.scoped)
  )

  it.effect(
    "keeps nothing of a session that a private model runs, its folder included, and says how many on this machine alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
      const typed = line({ type: "user", cwd: "/work/widgets" })
      yield* fs.writeFileString(transcript, typed + modelLine("private/one") + modelLine())
      const summary = yield* run(where)
      const files = yield* filesOf(summary)
      expect(files).toStrictEqual(["s2.jsonl"])
      expect([summary.withheld, summary.waiting, summary.unjudged]).toStrictEqual([1, 0, 0])
      assertTrue(Str.includes("Sessions of the private launcher left out: 1.")(CaptureSummary.sentence(summary)))
      // The receipt is sent, so a source that held only such a session reads like one with nothing new.
      const receipts = yield* receiptsOf(summary)
      assertTrue(!A.some(receipts, (receipt) => Coverage.guards.Unparsed(receipt.coverage)))
    }, Effect.scoped)
  )

  it.effect(
    "holds a session back until a line names its model, however far in, and then keeps it whole or not at all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const folder = path.join(where.projects, projectFolder("/work/widgets"))
      // Longer than the first look at a file.
      const typed =
        line({ type: "user", cwd: "/work/widgets" }) + `{"type":"user","text":"${Str.repeat(1_200_000)("x")}"}\n`
      yield* fs.remove(path.join(folder, "s1"), { recursive: true })
      yield* fs.writeFileString(path.join(folder, "s1.jsonl"), typed)
      yield* fs.writeFileString(path.join(folder, "s6.jsonl"), typed)
      const early = yield* run(where)
      const files = yield* filesOf(early)
      expect(files).toStrictEqual(["s2.jsonl"])
      expect([early.withheld, early.waiting]).toStrictEqual([0, 2])
      assertTrue(Str.includes("held back until a line names their model: 2.")(CaptureSummary.sentence(early)))
      yield* fs.writeFileString(path.join(folder, "s1.jsonl"), typed + modelLine())
      yield* fs.writeFileString(path.join(folder, "s6.jsonl"), typed + modelLine("private/one"))
      const later = yield* run(where)
      const { segments } = yield* manifestOf(later)
      expect(A.map(segments, ({ file, cursor }) => ({ file, cursor }))).toStrictEqual([
        {
          file: "s1.jsonl",
          cursor: expect.objectContaining({ kind: "Bytes", from: 0, to: typed.length + modelLine().length })
        }
      ])
      expect([later.withheld, later.waiting]).toStrictEqual([1, 0])
    }, Effect.scoped)
  )

  it.effect(
    "keeps nothing more of a session, its folder included, once it or its sub-agent goes on under a private model",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const typed = line({ type: "user" })
      yield* Effect.forEach(
        ["s1.jsonl", "s1/subagents/agent-c.jsonl"],
        Effect.fnUntraced(function* (goesOn): Effect.fn.Return<void, Fails, Needs> {
          const where = yield* setUp()
          const folder = path.join(where.projects, projectFolder("/work/widgets"))
          const add = ({ file, text }: { readonly file: string; readonly text: string }) =>
            fs.writeFileString(path.join(folder, file), text, { flag: "a" })
          yield* run(where)
          yield* fs.makeDirectory(path.join(folder, "s1/tool-results"))
          yield* add({ file: goesOn, text: typed + modelLine("private/one") })
          yield* add({ file: "s1/tool-results/one.txt", text: "what a tool found" })
          yield* add({ file: "s1/subagents/agent-a.meta.json", text: " " })
          yield* add({ file: "s1/subagents/workflows/wf_x/journal.jsonl", text: line({ type: "result" }) })
          const next = yield* run(where)
          expect([next.segments, next.withheld]).toStrictEqual([0, 1])
          yield* add({ file: "s1.jsonl", text: typed + modelLine() })
          const last = yield* run(where)
          expect([last.segments, last.withheld]).toStrictEqual([0, 1])
        }),
        { concurrency: 1, discard: true }
      )
    }, Effect.scoped)
  )

  it.effect(
    "holds back what was typed since the last answer, for a private model may give the next one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const typed = line({ type: "user" })
      const goOn = Effect.fnUntraced(function* (
        answer: string
      ): Effect.fn.Return<readonly [early: number, later: number], Fails, Needs> {
        const where = yield* setUp()
        const folder = path.join(where.projects, projectFolder("/work/widgets"))
        const add = (text: string) =>
          Effect.forEach(
            ["s1.jsonl", "s1/subagents/agent-d.jsonl"],
            (file) => fs.writeFileString(path.join(folder, file), text, { flag: "a" }),
            { concurrency: 1, discard: true }
          )
        yield* run(where)
        yield* add(typed)
        const early = yield* run(where)
        yield* add(answer)
        const later = yield* run(where)
        return [early.segments, later.segments]
      })
      const underPrivate = yield* goOn(modelLine("private/one"))
      const underOrdinary = yield* goOn(modelLine())
      expect(underPrivate).toStrictEqual([0, 0])
      expect(underOrdinary).toStrictEqual([0, 2])
    }, Effect.scoped)
  )

  it.effect(
    "holds back unanswered words also where more follows than one read takes, and keeps them with the answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const long = `{"type":"user","text":"${Str.repeat(9 * 1024 * 1024)("x")}"}\n`
      const answered = line({ type: "user", cwd: "/work/widgets" }) + modelLine()
      const keptOf = Effect.fnUntraced(function* (
        answer: string
      ): Effect.fn.Return<ReadonlyArray<readonly [from: number, to: number]>, Fails, Needs> {
        const where = yield* setUp()
        const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
        yield* fs.writeFileString(transcript, answered + long + long)
        const early = yield* run(where)
        yield* fs.writeFileString(transcript, answer, { flag: "a" })
        const later = yield* run(where)
        const manifests = yield* Effect.forEach([early, ...(later.segments > 0 ? [later] : [])], manifestOf, {
          concurrency: 1
        })
        return A.filterMap(
          A.flatMap(manifests, ({ segments }) => segments),
          Filter.fromPredicateOption(({ file, cursor }) =>
            file === "s1.jsonl" && Cursor.guards.Bytes(cursor) ? O.some([cursor.from, cursor.to] as const) : O.none()
          )
        )
      })
      const underPrivate = yield* keptOf(modelLine("private/one"))
      expect(underPrivate).toStrictEqual([[0, answered.length]])
      const underOrdinary = yield* keptOf(modelLine())
      const first = answered.length + long.length
      expect(underOrdinary).toStrictEqual([
        [0, answered.length],
        [answered.length, first],
        [first, first + long.length + modelLine().length]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "keeps nothing of a session that went on under a private model in another project's folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      yield* Effect.forEach(
        ["s1.jsonl", "s1/subagents/agent-z.jsonl"],
        Effect.fnUntraced(function* (elsewhere): Effect.fn.Return<void, Fails, Needs> {
          const where = yield* setUp()
          const other = path.join(where.projects, projectFolder("/work/other"), elsewhere)
          yield* fs.makeDirectory(path.dirname(other), { recursive: true })
          yield* fs.writeFileString(other, line({ type: "user", cwd: "/work/other" }) + modelLine("private/one"))
          const summary = yield* run(where)
          const files = yield* filesOf(summary)
          expect(files).toStrictEqual(["s2.jsonl"])
          expect(summary.withheld).toBe(1)
        }),
        { concurrency: 1, discard: true }
      )
    }, Effect.scoped)
  )

  it.effect(
    "leaves out a session with a transcript that cannot be read, says so, and keeps the others of its folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const folder = path.join(where.projects, projectFolder("/work/widgets"))
      yield* fs.writeFileString(
        path.join(folder, "s6.jsonl"),
        line({ type: "user", cwd: "/work/widgets" }) + modelLine()
      )
      yield* fs.symlink(path.join(folder, "nowhere"), path.join(folder, "s1/subagents/agent-y.jsonl"))
      const summary = yield* run(where)
      const files = yield* filesOf(summary)
      expect(files).toStrictEqual(["s2.jsonl", "s6.jsonl"])
      const own = yield* planned(where)
      expect(leftLines(own)).toStrictEqual([elsewhereGone, "Transcripts that could not be read: 1."])
    }, Effect.scoped)
  )

  it.effect(
    "keeps nothing of a session that holds what was said under a private model, however far back that was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const folder = path.join(where.projects, projectFolder("/work/widgets"))
      const typed = line({ type: "user", cwd: "/work/widgets" })
      const mark = (uuid: string) =>
        `{"type":"system","subtype":"compact_boundary","uuid":"${uuid}","cwd":"/work/widgets"}\n`
      const copied = (session: string) =>
        `{"type":"user","cwd":"/work/widgets","forkedFrom":{"sessionId":"${session}","messageUuid":"u"}}\n`
      yield* Effect.forEach(
        [
          // The mark stands after the line that names the model.
          { file: "p1.jsonl", text: typed + modelLine("private/one") + mark("b1") + typed },
          { file: "p2.jsonl", text: copied("p1") + modelLine() },
          { file: "p3.jsonl", text: copied("p2") + modelLine() },
          { file: "p4.jsonl", text: mark("b1") + typed + modelLine() },
          // The same two ways to go on from an ordinary session.
          { file: "q1.jsonl", text: typed + modelLine() + mark("b2") + typed + modelLine() },
          { file: "q2.jsonl", text: copied("q1") + modelLine() },
          { file: "q3.jsonl", text: mark("b2") + typed + modelLine() }
        ],
        ({ file, text }) => fs.writeFileString(path.join(folder, file), text),
        { concurrency: 1, discard: true }
      )
      yield* fs.remove(path.join(folder, "s1"), { recursive: true })
      const summary = yield* run(where)
      const files = yield* filesOf(summary)
      expect(files).toStrictEqual(["q1.jsonl", "q2.jsonl", "q3.jsonl", "s1.jsonl", "s2.jsonl"])
      expect([summary.withheld, summary.waiting]).toStrictEqual([4, 0])
    }, Effect.scoped)
  )

  it.effect(
    "holds back and counts apart each session whose source is not here, however far back, and keeps the others",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const folder = path.join(where.projects, projectFolder("/work/widgets"))
      const typed = line({ type: "user", cwd: "/work/widgets" })
      const linked = (one: string) => `{"type":"derived-from","sessions":[${one}]}\n`
      const from = (session: string) => linked(`{"id":"${session}","via":"fork"}`)
      yield* Effect.forEach(
        [
          { file: "g1.jsonl", text: from("gone") + typed + modelLine() },
          { file: "g2.jsonl", text: linked('{"id":null,"via":"compact"}') + typed + modelLine() },
          { file: "g3.jsonl", text: from("g1") + typed + modelLine() },
          { file: "p1.jsonl", text: typed + modelLine("private/one") },
          // What is private is private, whatever else is gone.
          { file: "p2.jsonl", text: from("gone") + from("p1") + typed + modelLine() },
          { file: "p3.jsonl", text: from("p2") + typed + modelLine() },
          // Neither of these holds what was said in the other one, but nobody knows whose the thread is that started q2.
          { file: "q1.jsonl", text: linked('{"id":"gone","via":"clear"}') + typed + modelLine() },
          { file: "q2.jsonl", text: linked('{"id":null,"via":"launch"}') + typed + modelLine() }
        ],
        ({ file, text }) => fs.writeFileString(path.join(folder, file), text),
        { concurrency: 1, discard: true }
      )
      yield* fs.remove(path.join(folder, "s1"), { recursive: true })
      const summary = yield* run(where)
      const files = yield* filesOf(summary)
      expect(files).toStrictEqual(["q1.jsonl", "s1.jsonl", "s2.jsonl"])
      expect([summary.withheld, summary.sourceGone, summary.waiting]).toStrictEqual([3, 3, 0])
      assertTrue(
        Str.includes("Sessions held back because one whose words they hold is not here: 3. ")(
          CaptureSummary.sentence(summary)
        )
      )
    }, Effect.scoped)
  )

  it.effect(
    "decides again when a source that was gone is back: it keeps the session, or finds it private",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const typed = line({ type: "user", cwd: "/work/widgets" })
      const countsWith = Effect.fnUntraced(function* (
        model: string
      ): Effect.fn.Return<ReadonlyArray<ReadonlyArray<number>>, Fails, Needs> {
        const where = yield* setUp()
        const folder = path.join(where.projects, projectFolder("/work/widgets"))
        const copied = '{"type":"user","cwd":"/work/widgets","forkedFrom":{"sessionId":"back"}}\n'
        yield* fs.writeFileString(path.join(folder, "later.jsonl"), copied + modelLine())
        const early = yield* run(where)
        yield* fs.writeFileString(path.join(folder, "back.jsonl"), typed + modelLine(model))
        const next = yield* run(where)
        return A.map([early, next], ({ segments, withheld, sourceGone }) => [segments, withheld, sourceGone])
      })
      const ordinary = yield* countsWith("example-model")
      expect(ordinary).toStrictEqual([
        [expect.any(Number), 0, 1],
        [2, 0, 0]
      ])
      const hidden = yield* countsWith("private/one")
      expect(hidden).toStrictEqual([
        [expect.any(Number), 0, 1],
        [0, 2, 0]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "keeps nothing of a session that a private transcript says it goes on in, nor of one after that",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const folder = path.join(where.projects, projectFolder("/work/widgets"))
      const typed = line({ type: "user", cwd: "/work/widgets" })
      const goesOnIn = (session: string) => `{"type":"continued-in","continuedInSessionId":"${session}"}\n`
      // It names nothing of what came before.
      const summary =
        '{"type":"user","cwd":"/work/widgets","isCompactSummary":true,"message":{"content":"what came before"}}\n'
      yield* Effect.forEach(
        [
          { file: "p1.jsonl", text: typed + modelLine("private/one") + goesOnIn("p2") },
          { file: "p2.jsonl", text: summary + modelLine() + goesOnIn("p3") },
          { file: "p3.jsonl", text: summary + modelLine() },
          { file: "q1.jsonl", text: typed + modelLine() + goesOnIn("q2") },
          { file: "q2.jsonl", text: typed + modelLine() }
        ],
        ({ file, text }) => fs.writeFileString(path.join(folder, file), text),
        { concurrency: 1, discard: true }
      )
      yield* fs.remove(path.join(folder, "s1"), { recursive: true })
      const captured = yield* run(where)
      const files = yield* filesOf(captured)
      expect(files).toStrictEqual(["q1.jsonl", "q2.jsonl", "s1.jsonl", "s2.jsonl"])
      expect([captured.withheld, captured.waiting]).toStrictEqual([3, 0])
    }, Effect.scoped)
  )

  it.effect(
    "holds a session's other files back while its last message has no answer, and not for its closing lines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const asked = '{"type":"user","message":{"content":"go on"}}\n'
      const closing =
        '{"type":"system","subtype":"turn_duration"}\n' +
        '{"type":"user","message":{"content":"<command-name>/exit</command-name>"}}\n'
      const keptOf = Effect.fnUntraced(function* (added: {
        readonly said: string
        readonly answer: string
      }): Effect.fn.Return<readonly [early: number, later: number], Fails, Needs> {
        const where = yield* setUp()
        const folder = path.join(where.projects, projectFolder("/work/widgets"))
        const add = (text: string) => fs.writeFileString(path.join(folder, "s1.jsonl"), text, { flag: "a" })
        yield* run(where)
        yield* add(added.said)
        yield* fs.makeDirectory(path.join(folder, "s1/tool-results"))
        yield* fs.writeFileString(path.join(folder, "s1/tool-results/one.txt"), "what a tool found")
        const early = yield* run(where)
        yield* add(added.answer)
        const later = yield* run(where)
        return [early.segments, later.segments]
      })
      const underPrivate = yield* keptOf({ said: asked, answer: modelLine("private/one") })
      expect(underPrivate).toStrictEqual([0, 0])
      const underOrdinary = yield* keptOf({ said: asked, answer: modelLine() })
      expect(underOrdinary).toStrictEqual([0, 2])
      const closed = yield* keptOf({ said: closing, answer: "" })
      expect(closed).toStrictEqual([1, 0])
    }, Effect.scoped)
  )

  it.effect(
    "takes an older version's sub-agent transcript, which stands beside its session's, for a part of that session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const asked = `{"type":"user","isSidechain":true,"sessionId":"s1","cwd":"/work/widgets"}\n`
      const keptWith = Effect.fnUntraced(function* (models: {
        readonly own: string
        readonly child: string
      }): Effect.fn.Return<ReadonlyArray<string>, Fails, Needs> {
        const where = yield* setUp()
        const folder = path.join(where.projects, projectFolder("/work/widgets"))
        yield* fs.remove(path.join(folder, "s1"), { recursive: true })
        yield* fs.writeFileString(
          path.join(folder, "s1.jsonl"),
          line({ type: "user", cwd: "/work/widgets" }) + modelLine(models.own)
        )
        yield* fs.writeFileString(path.join(folder, "agent-x.jsonl"), asked + modelLine(models.child))
        const summary = yield* run(where)
        return yield* filesOf(summary)
      })
      const underPrivateChild = yield* keptWith({ own: "example-model", child: "private/one" })
      expect(underPrivateChild).toStrictEqual(["s2.jsonl"])
      const besidePrivate = yield* keptWith({ own: "private/one", child: "example-model" })
      expect(besidePrivate).toStrictEqual(["s2.jsonl"])
      const ordinary = yield* keptWith({ own: "example-model", child: "example-model" })
      expect(ordinary).toStrictEqual(["agent-x.jsonl", "s1.jsonl", "s2.jsonl"])
    }, Effect.scoped)
  )

  it.effect(
    "keeps the other sessions of a folder when one of its transcripts cannot be opened",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const folder = path.join(where.projects, projectFolder("/work/widgets"))
      yield* fs.symlink(path.join(folder, "nowhere"), path.join(folder, "s0.jsonl"))
      const summary = yield* run(where)
      const files = yield* filesOf(summary)
      assertTrue(A.contains(files, "s1.jsonl"))
      const own = yield* planned(where)
      expect(leftLines(own)).toStrictEqual([elsewhereGone, "Transcripts that could not be read: 1."])
    }, Effect.scoped)
  )

  it.effect(
    "holds a session back while what may show a private model elsewhere cannot be read, and sends nothing of that",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      // A link to itself is there and cannot be read.
      const besideLoop = Effect.fnUntraced(function* (loop: string): Effect.fn.Return<OwnCapture, Fails, Needs> {
        const where = yield* setUp()
        const at = path.join(where.projects, loop)
        yield* fs.symlink(at, at)
        return yield* planned(where)
      })
      const taken = ({ plan }: Pick<OwnCapture, "plan">) => A.map(plan.sessions, ({ session }) => session)
      const transcript = yield* besideLoop(`${projectFolder("/work/other")}/s1.jsonl`)
      expect(taken(transcript)).toStrictEqual(["s2"])
      expect(leftLines(transcript)).toStrictEqual([elsewhereGone, "Transcripts that could not be read: 1."])
      // Any session may have gone on in a project's folder that cannot be listed.
      const project = yield* besideLoop("-loop")
      expect(project.plan.sources).toStrictEqual([])
      expect(leftLines(project)).toStrictEqual([
        expect.stringMatching(/^Could not be listed, so none of your sessions is taken: .*-loop$/)
      ])
    }, Effect.scoped)
  )

  it.effect(
    "gives out no other file of a session that went on under a private model since its files were listed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const root = path.join(where.projects, projectFolder("/work/widgets"))
      const { reader } = yield* planned(where)
      const source = Source.make({
        harness: "ClaudeCode",
        repository: RepositoryName.make("example/widgets"),
        root,
        capture: Rewritten.make({})
      })
      const { files } = yield* reader.files(source)
      const file = "s1/subagents/agent-a.meta.json"
      assertTrue(A.contains(files, file))
      const request = ReadRequest.make({ source, file, after: O.none() })
      const before = yield* reader.read(request)
      const isWhole = O.map(before, ({ isLast }) => isLast)
      assertSome(isWhole, true)
      yield* fs.writeFileString(path.join(root, "s1.jsonl"), modelLine("private/one"), { flag: "a" })
      const after = yield* reader.read(request)
      assertNone(after)
    }, Effect.scoped)
  )

  it.effect(
    "gives out no line of a session in which a private sub-agent began since its files were listed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      const root = path.join(where.projects, projectFolder("/work/widgets"))
      const { reader } = yield* planned(where)
      const source = Source.make({
        harness: "ClaudeCode",
        repository: RepositoryName.make("example/widgets"),
        root,
        capture: AppendOnly.make({})
      })
      const { files } = yield* reader.files(source)
      assertTrue(A.contains(files, "s1.jsonl"))
      const request = ReadRequest.make({ source, file: "s1.jsonl", after: O.none() })
      const before = yield* reader.read(request)
      assertSome(O.as(before, "read"), "read")
      yield* fs.writeFileString(path.join(root, "s1/subagents/agent-p.jsonl"), modelLine("private/one"))
      const found = '{"type":"user","message":{"content":[{"type":"tool_result","content":"what it found"}]}}\n'
      yield* fs.writeFileString(path.join(root, "s1.jsonl"), found, { flag: "a" })
      const after = yield* reader.read(request)
      assertNone(after)
    }, Effect.scoped)
  )

  it.effect(
    "stops, and writes no outbox, when the ledger cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      yield* fs.makeDirectory(where.data, { recursive: true })
      yield* fs.writeFileString(path.join(where.data, "ledger.json"), "not a ledger")
      const error = yield* Effect.flip(run(where)).pipe(
        Effect.catch(() => Effect.die(CaptureInvariant.make({ message: "the run did not stop" })))
      )
      assertTrue(LedgerUnreadable.is(error))
      assertTrue(!(yield* fs.exists(path.join(where.data, "outbox"))))
    }, Effect.scoped)
  )

  it.effect(
    "keeps a session with a planted secret replaced and counted, compressed, named by its hash, with the size it kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      // Made up at run time: neither is a real secret.
      const key = A.join(["sk-", "ant-", "api03-", "CanaryCanaryCanary0123456789abcd"], "")
      const machine = A.join(["canary", "-machine-", "value"], "")
      const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
      const first = yield* fs.readFileString(transcript)
      yield* fs.writeFileString(
        transcript,
        `${first}{"type":"tool_result","content":"${key} ${machine}"}\n${modelLine()}`
      )
      const summary = yield* run({ ...where, machineSecrets: [machine] })
      const manifest = yield* manifestOf(summary)
      const digest = yield* Digest.Digest
      const kept = yield* Effect.forEach(
        manifest.segments,
        Effect.fnUntraced(function* (segment): Effect.fn.Return<
          { readonly segment: Segment; readonly text: string },
          Fails
        > {
          const stored = yield* fs.readFile(path.join(summary.run, "segments", `${segment.sha256}.seg`))
          const hash = yield* digest.digestHex(Digest.sha256, stored)
          assertEquals(hash, segment.sha256)
          // Opened by zstd itself: bytes stored plain would not open.
          const opened = new Uint8Array(NodeZlib.zstdDecompressSync(stored))
          assertSome(unpackSegment({ stored, size: segment.size }).pipe(O.map(Eq.equals(opened))), true)
          return { segment, text: new TextDecoder().decode(opened) }
        }),
        { concurrency: 1 }
      )
      assertTrue(A.every(kept, ({ text }) => !Str.includes(key)(text) && !Str.includes(machine)(text)))
      // The planted secrets left placeholders of another length, so the range read is not the size kept.
      const shortened = A.filter(
        kept,
        ({ segment }) =>
          Cursor.guards.Bytes(segment.cursor) &&
          !Eq.equals(segment.size, ByteSize.bytes(segment.cursor.to - segment.cursor.from))
      )
      expect(A.map(shortened, ({ segment }) => segment.file)).toStrictEqual(["s1.jsonl"])
      expect(
        A.sort(
          A.map(manifest.redactions, (one) => `${one.kind}:${one.count}`),
          (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
        )
      ).toStrictEqual(["AnthropicKey:1", "MachineSecret:1"])
    }, Effect.scoped)
  )
})
