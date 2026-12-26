/**
 * Capture over a made-up Claude Code projects folder: only the enrolled repository's sessions are kept, sub-agent and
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
import { assertEquals, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { GitHubLogin, MachineName, RepositoryName } from "@beep/agent-record-model/Common"
import type { Segment } from "@beep/agent-record-model/Evidence"
import { Coverage, Cursor, Manifest, Receipt } from "@beep/agent-record-model/Evidence"
import { Redactor } from "@beep/agent-record-model/Redactor"
import type { Chunk } from "@beep/agent-record-model/SourceReader"
import { SourceReader } from "@beep/agent-record-model/SourceReader"
import type { OutboxUnwritable } from "@beep/agent-record/AgentRecordTool"
import { CaptureInvariant, LedgerUnreadable } from "@beep/agent-record/AgentRecordTool"
import { CaptureSummary, capture } from "@beep/agent-record/Capture"
import { makeClaudeCodeReader, projectFolder } from "@beep/agent-record/ClaudeCodeReader"
import { EnrolledRepository, LocalEnrollment } from "@beep/agent-record/LocalEnrollment"
import { makeRedactor } from "@beep/agent-record/Redaction"

import type { RefusedSessions } from "../src/RefusedSessions.schema.ts"
import { unpackSegment } from "../src/SegmentBytes.rules.ts"
import { modelLine } from "./support/ModelLines.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

/** What a test may fail with, and what it runs with. */
type Fails = PlatformError.PlatformError | S.SchemaError | LedgerUnreadable | OutboxUnwritable | SourceUnreadable
type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest

const enrollment = LocalEnrollment.make({
  person: GitHubLogin.make("octocat"),
  machine: MachineName.make("test-machine"),
  repositories: [
    EnrolledRepository.make({ repository: RepositoryName.make("example/widgets"), clones: ["/work/widgets"] }),
    EnrolledRepository.make({ repository: RepositoryName.make("example/gone"), clones: ["/work/gone"] })
  ]
})

/** One transcript line, written out as the harness would: a type, and the working directory when it records one. */
const line = (fields: { readonly type: string; readonly cwd?: string }) =>
  fields.cwd === undefined ? `{"type":"${fields.type}"}\n` : `{"type":"${fields.type}","cwd":"${fields.cwd}"}\n`

/** A made-up projects folder: two sessions of the enrolled clone, one in a worktree, and three that are not ours. */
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
  yield* write({ file: `${widgets}/s4.jsonl`, text: line({ type: "summary" }) })
  yield* write({
    file: `${worktree}/s2.jsonl`,
    text: line({ type: "user", cwd: "/work/widgets/.claude/worktrees/lane" }) + modelLine()
  })
  yield* write({
    file: `${projectFolder("/work/widgets-old")}/s3.jsonl`,
    text: line({ type: "user", cwd: "/work/widgets-old" })
  })
  yield* write({ file: `${projectFolder("/work/other")}/s5.jsonl`, text: line({ type: "user", cwd: "/work/other" }) })
})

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

const run = (where: {
  readonly projects: string
  readonly data: string
  readonly machineSecrets?: ReadonlyArray<string>
  readonly refused?: Pick<RefusedSessions, "entries">
}) =>
  Effect.flatMap(makeClaudeCodeReader({ projects: where.projects, enrollment }), (reader) =>
    capture({ enrollment, data: where.data, refused: where.refused ?? { entries: [] } }).pipe(
      Effect.provideService(SourceReader, reader),
      Effect.provideService(Redactor, makeRedactor({ machineSecrets: where.machineSecrets ?? [] }))
    )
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

// The services every test runs with: the platform's file system and paths, and SHA-256.
const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)

layer(services)("agents capture", (it) => {
  it.effect(
    "keeps the enrolled repository's sessions, sub-agent and workflow files included, and nothing else",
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
        3, 3, 0, 2, 1
      ])
      const receipts = yield* receiptsOf(summary)
      expect(receipts.length).toBe(8)
    }, Effect.scoped)
  )

  it.effect(
    "a second run with nothing new writes no segment and an idle receipt for each source that is there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const where = yield* setUp()
      yield* run(where)
      const again = yield* run(where)
      expect([again.segments, again.covered, again.idle, again.absent]).toStrictEqual([0, 0, 6, 2])
      assertTrue(!(yield* fs.exists(path.join(again.run, "manifest.json"))))
      const receipts = yield* receiptsOf(again)
      assertTrue(A.every(receipts, (receipt) => !Coverage.guards.Covered(receipt.coverage)))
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
      const reader = yield* makeClaudeCodeReader({ projects: where.projects, enrollment })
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
      const summary = yield* run({ ...where, refused })
      const manifest = yield* manifestOf(summary)
      expect(A.map(manifest.segments, (segment) => segment.file)).toStrictEqual(["s2.jsonl"])
      expect([summary.covered, summary.idle, summary.refused]).toStrictEqual([1, 5, 5])
      assertTrue(Str.includes("Files of erased sessions left out: 5.")(CaptureSummary.sentence(summary)))
      // The receipt is sent, so a source that held only the erased session reads like one with nothing new.
      const receipts = yield* receiptsOf(summary)
      assertTrue(!A.some(receipts, (receipt) => Coverage.guards.Unparsed(receipt.coverage)))
      const transcript = path.join(where.projects, projectFolder("/work/widgets"), "s1.jsonl")
      const text = yield* fs.readFileString(transcript)
      yield* fs.writeFileString(transcript, text + line({ type: "assistant" }) + modelLine())
      const next = yield* run({ ...where, refused })
      expect([next.segments, next.covered]).toStrictEqual([0, 0])
      const others = yield* run(where)
      assertTrue(!Str.includes("erased sessions")(CaptureSummary.sentence(others)))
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
      expect([summary.withheld, summary.waiting, summary.unjudged]).toStrictEqual([1, 0, 1])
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
