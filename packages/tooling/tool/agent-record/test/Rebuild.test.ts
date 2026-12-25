/**
 * Use invented evidence for every row kind, including a result captured after its question.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertEquals, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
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

import { KnownText, MachineName, Sha256, Writer } from "@beep/agent-record-model/Common"
import { Manifest, Segment } from "@beep/agent-record-model/Evidence"
import { WitnessRow, WitnessTable } from "@beep/agent-record-model/Witness"
import type { RebuildStopped } from "@beep/agent-record/AgentRecordTool"
import { parseTranscript } from "@beep/agent-record/ClaudeWitness"
import { UnknownValue } from "@beep/schema/Wire"

import { openParquet } from "../src/Parquet.task.ts"
import { rebuild } from "../src/Rebuild.task.ts"
import { packSegment } from "../src/SegmentBytes.rules.ts"
import { queueRun, runNamed } from "./support/Queue.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

type Needs = Digest.Digest
type Fails = S.SchemaError
const writer = { person: "invented", machine: "sample", account: { kind: "Unknown" } } as const
const lines = [
  '{"type":"user","sessionId":"sample","timestamp":"2031-01-01T23:59:00Z","cwd":"/made/up","message":{"content":"invented"}}',
  '{"type":"assistant","requestedModel":"sample-request","gitBranch":"","timestamp":"2031-01-01T23:59:55Z","message":{"id":"m","model":"sample-model","usage":{"input_tokens":13,"output_tokens":7,"cache_read_input_tokens":3,"cache_creation_input_tokens":5},"content":[{"type":"tool_use","name":"Skill","id":"s","input":{"skill":"made-up"}},{"type":"tool_use","name":"AskUserQuestion","id":"q"},{"type":"tool_use","name":"Agent","id":"a","input":{"subagent_type":"tester"}},{"type":"tool_use","name":"Workflow","id":"w"}]}}',
  '{"type":"user","timestamp":"2031-01-02T00:00:05Z","message":{"content":[{"type":"tool_result","tool_use_id":"q","is_error":false}]}}',
  '{"type":"user","timestamp":"2031-01-02T00:00:06Z","message":{"content":[{"type":"tool_result","tool_use_id":"a"}]},"toolUseResult":{"agentId":"child-a"}}',
  '{"type":"progress","parentToolUseID":"w","timestamp":"2031-01-02T00:00:07Z","data":{"type":"workflow_agent","agentId":"child-w","agentType":"tester","state":"start"}}',
  '{"type":"progress","parentToolUseID":"w","timestamp":"2031-01-02T00:00:08Z","data":{"type":"workflow_agent","agentId":"child-w","state":"done"}}',
  '{"type":"progress","parentToolUseID":"w","timestamp":"2031-01-02T00:00:08Z","data":{"type":"workflow_agent","agentId":"child-x","state":"start"}}',
  '{"type":"system","subtype":"compact_boundary","timestamp":"2031-01-02T00:00:08Z"}',
  "{broken"
]
const part = Effect.fnUntraced(function* (input: {
  readonly file: string
  readonly text: string
  readonly from: number
  readonly to?: number
  readonly capturedAt?: string
}): Effect.fn.Return<{ readonly segment: Segment; readonly bytes: Uint8Array }, S.SchemaError, Digest.Digest> {
  const digest = yield* Digest.Digest
  const bytes = new TextEncoder().encode(input.text)
  const sha256 = yield* digest.digestHex(Digest.sha256, bytes)
  const segment = yield* Segment.decodeEffect({
    source: {
      harness: "ClaudeCode",
      repository: "invented/widgets",
      root: "/sample",
      capture: { kind: "AppendOnly" }
    },
    writer,
    file: input.file,
    cursor: { kind: "Bytes", from: input.from, to: input.to ?? input.from + bytes.length },
    sha256,
    size: bytes.length,
    capturedAt: input.capturedAt ?? "2031-01-03T00:00:00Z"
  })
  return { segment, bytes }
})
/** Leave one range in the outbox as a run of this machine would. */
const store = Effect.fnUntraced(function* (input: {
  readonly data: string
  readonly run: string
  readonly machine: string
  readonly segment: Segment
  readonly stored: Uint8Array
}): Effect.fn.Return<void, Fails | PlatformError.PlatformError, Digest.Digest | FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const digest = yield* Digest.Digest
  const { segment, stored } = input
  const folder = path.join(input.data, "outbox", input.run)
  const hex = yield* digest.digestHex(Digest.sha256, stored)
  const owner = Writer.make(Struct.assign(segment.writer, { machine: MachineName.make(input.machine) }))
  const manifest = yield* Manifest.FromJson.encodeEffect(
    Manifest.make({
      writer: owner,
      createdAt: segment.capturedAt,
      segments: [Segment.make(Struct.assign(segment, { writer: owner, sha256: Sha256.make(hex) }))],
      redactions: []
    })
  )
  yield* fs.makeDirectory(path.join(folder, "segments"), { recursive: true })
  yield* fs.writeFile(path.join(folder, "segments", `${hex}.seg`), stored)
  yield* fs.writeFileString(path.join(folder, "manifest.json"), manifest)
})
const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)
layer(services)("Witness rebuild", (it) => {
  it.effect(
    "reads a range once when it was stored plain and again compressed, and still knows the session on another machine",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Fails | PlatformError.PlatformError | RebuildStopped,
      Needs | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const { segment, bytes } = yield* part({ file: "sample.jsonl", text: `${lines[0]}\n`, from: 0 })
      yield* store({ data, segment, run: "2031-01-01T00-00-00-000Z-000001", machine: "sample", stored: bytes })
      yield* store({
        data,
        segment,
        run: "2031-01-01T00-00-00-000Z-000002",
        machine: "sample",
        stored: packSegment(bytes)
      })
      yield* store({
        data,
        segment,
        run: "2031-01-01T00-00-00-000Z-000003",
        machine: "other",
        stored: packSegment(bytes)
      })
      const said = yield* rebuild({ data })
      assertTrue(Str.includes("Read 2 sessions (session 2, turn 2,")(said))
      assertTrue(Str.includes("with 0 unread rows. Wrote 1 claims;")(said))
    })
  )

  it.effect(
    "counts a turn once when a retry read its range again with a line added since",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Fails | PlatformError.PlatformError | RebuildStopped,
      Needs | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const first = lines[0] ?? ""
      const added = Str.replace("23:59:00", "23:59:30")(first)
      const texts = [`${first}\n`, `${first}\n${added}\n`]
      for (const [index, text] of texts.entries()) {
        const { segment, bytes } = yield* part({ file: "sample.jsonl", text, from: 0 })
        const run = `2031-01-01T00-00-00-000Z-00000${index + 1}`
        yield* store({ data, segment, run, machine: "sample", stored: packSegment(bytes) })
      }
      const said = yield* rebuild({ data })
      assertTrue(Str.includes("Read 1 session (session 1, turn 2,")(said))
      assertTrue(Str.includes("with 0 unread rows.")(said))
    })
  )

  it.effect(
    "counts a turn once when the redactor changed between two readings of its range, grown since or not",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Fails | PlatformError.PlatformError | RebuildStopped,
      Needs | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const first = lines[0] ?? ""
      const added = Str.replace("23:59:00", "23:59:30")(first)
      // Shorter than the first reading of the same line, as a redaction would leave it. The offsets are the file's.
      const redacted = Str.replace('"content":"invented"', '"content":"[]"')(first)
      assertTrue(redacted.length < first.length)
      for (const { again, to, turns } of [
        { again: `${redacted}\n`, to: 1000, turns: 1 },
        { again: `${redacted}\n${added}\n`, to: 2000, turns: 2 }
      ]) {
        const data = yield* fs.makeTempDirectoryScoped()
        const readings = [
          { text: `${first}\n`, to: 1000 },
          { text: again, to }
        ]
        for (const [index, reading] of readings.entries()) {
          const { segment, bytes } = yield* part({ file: "sample.jsonl", from: 0, ...reading })
          const run = `2031-01-01T00-00-00-000Z-00000${index + 1}`
          yield* store({ data, segment, run, machine: "sample", stored: packSegment(bytes) })
        }
        const said = yield* rebuild({ data })
        assertTrue(Str.includes(`Read 1 session (session 1, turn ${turns},`)(said))
        assertTrue(Str.includes("with 0 unread rows.")(said))
      }
    })
  )

  it.effect(
    "keeps both readings of a place when the newer one ends sooner, since the file was replaced and not read again",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Fails | PlatformError.PlatformError | RebuildStopped,
      Needs | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const line = lines[0] ?? ""
      const readings = [
        { text: `${line}\n`, to: 1000, capturedAt: "2031-01-03T00:00:00Z" },
        { text: `${Str.replace("23:59:00", "23:59:30")(line)}\n`, to: 600, capturedAt: "2031-01-04T00:00:00Z" }
      ]
      for (const [index, reading] of readings.entries()) {
        const { segment, bytes } = yield* part({ file: "sample.jsonl", from: 0, ...reading })
        const run = `2031-01-01T00-00-00-000Z-00000${index + 1}`
        yield* store({ data, segment, run, machine: "sample", stored: packSegment(bytes) })
      }
      const said = yield* rebuild({ data })
      assertTrue(Str.includes("Read 1 session (session 1, turn 2,")(said))
    })
  )

  it.effect(
    "leaves out what is still stored of an erased session, and says how much, with its sub-agents' files",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Fails | PlatformError.PlatformError | RebuildStopped,
      Needs | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      const opened = yield* Ref.make(A.empty<string>())
      for (const [index, { file, machine }] of [
        { file: "erased.jsonl", machine: "one" },
        { file: "erased/subagents/agent-a.jsonl", machine: "one" },
        { file: "erased.jsonl", machine: "two" },
        { file: "sample.jsonl", machine: "one" }
      ].entries()) {
        const { segment, bytes } = yield* part({ file, text: `${lines[0]}\n`, from: 0 })
        const run = `2031-01-01T00-00-00-000Z-00000${index + 1}`
        yield* store({ data, segment, run, machine, stored: packSegment(bytes) })
      }
      const { entries } = yield* refusedList({
        entries: [{ ...refusedSession({ sessionId: "erased" }), sender: { person: "invented", machine: "one" } }]
      })
      const said = yield* rebuild({
        data,
        refused: { entries },
        keepSegment: ({ segment }) => Ref.update(opened, A.append(`${segment.writer.machine}/${segment.file}`))
      })
      assertTrue(Str.includes("Read 2 sessions (session 2, turn 2,")(said))
      assertTrue(Str.includes("with 0 unread rows.")(said))
      assertTrue(Str.includes(" Segments of erased sessions still stored and left out here: 2.")(said))
      const read = yield* Ref.get(opened)
      deepStrictEqual(A.sort(read, Str.Order), ["one/sample.jsonl", "two/erased.jsonl"])
      const everything = yield* rebuild({ data })
      assertTrue(!Str.includes("erased sessions")(everything))
    })
  )

  it.effect(
    "takes an erased session's name out of the reason why a source could not be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Fails | PlatformError.PlatformError | RebuildStopped,
      Needs | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const data = yield* fs.makeTempDirectoryScoped()
      yield* queueRun({
        data,
        run: runNamed(1),
        found: [
          { root: "/a", harness: "Codex", reason: "Could not read /a/erased.jsonl" },
          { root: "/b", harness: "Codex", reason: "Could not read /b/stays.jsonl" }
        ]
      })
      const refused = yield* refusedList({ entries: [refusedSession({ sessionId: "erased", harness: "Codex" })] })
      yield* rebuild({ data, refused })
      const connection = yield* openParquet()
      const unread = yield* Effect.promise(() =>
        connection.runAndReadAll("SELECT reason FROM read_parquet(?) ORDER BY 1", [`${data}/tables/unread/*/*.parquet`])
      )
      deepStrictEqual(unread.getRows(), [["A file could not be read."], ["Could not read /b/stays.jsonl"]])
    })
  )

  it.effect(
    "counts completed briefing reads and marks partial call evidence unread",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const timestamp = "2031-01-02T00:00:05Z"
      const makeRead = (input: { readonly id: string; readonly name: string }) => ({
        type: "tool_use",
        id: input.id,
        name: "mcp__agent-briefings__get_briefing",
        input: { kind: "Package", name: input.name }
      })
      const requests = {
        type: "assistant",
        timestamp,
        message: {
          content: [
            makeRead({ id: "confirmed", name: "@example/confirmed" }),
            makeRead({ id: "failed", name: "@example/failed" }),
            makeRead({ id: "missing", name: "@example/unknown" })
          ]
        }
      }
      const results = {
        type: "user",
        timestamp,
        message: {
          content: [
            { type: "tool_result", tool_use_id: "confirmed" },
            { type: "tool_result", tool_use_id: "failed", is_error: true }
          ]
        }
      }
      const encoded = yield* Effect.forEach(
        [requests, results],
        (record) => UnknownValue.FromJson.encodeEffect(record),
        {
          concurrency: 1
        }
      )
      const { segment, bytes } = yield* part({ file: "reads.jsonl", text: A.join(encoded, "\n"), from: 0 })
      const parsed = parseTranscript([{ segment, bytes: O.some(bytes) }])
      const sessions = A.filter(parsed.rows, WitnessRow.guards.session)
      assertEquals(
        A.map(sessions, (row) => O.getOrUndefined(row.briefingReads)),
        [{ subjects: [{ kind: "Package", name: "@example/confirmed" }], complete: false }]
      )
    })
  )

  it.effect(
    "keeps unread evidence and ignores cached child progress on a transcript with no turns",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const cached =
        '{"type":"progress","parentToolUseID":"w","timestamp":"2031-01-02T00:00:07Z","data":{"type":"workflow_agent","agentId":"child","cached":true}}'
      const { segment, bytes } = yield* part({ file: "empty.jsonl", text: cached, from: 0 })
      const batch = parseTranscript([
        { segment, bytes: O.none() },
        { segment, bytes: O.some(Uint8Array.of(255, 10, ...bytes)) }
      ])
      assertEquals(batch.day, "2031-01-03")
      assertEquals(
        A.map(A.filter(batch.rows, WitnessRow.guards.unread), (row) => row.reason),
        ["segment missing, unreadable or inconsistent with its digest", "line 1: invalid UTF-8"]
      )
      assertEquals(batch.rows.length, 2)
    })
  )
  it.effect(
    "parses every Witness kind and reports the broken line without its contents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { segment, bytes } = yield* part({ file: "sample.jsonl", text: A.join(lines, "\n"), from: 0 })
      const { day, rows } = parseTranscript([{ segment, bytes: O.some(bytes) }])
      assertEquals(day, "2031-01-01")
      assertTrue(A.every(rows, (row) => row.parsedBy === "claude-code@2"))
      for (const kind of WitnessTable.literals)
        assertTrue(
          A.some(rows, (row) => row.kind === kind),
          kind
        )
      const sessions = A.filter(rows, WitnessRow.guards.session)
      assertEquals(
        A.map(sessions, (row) => row.settings.modelAsked),
        [KnownText.make({ value: "sample-request" })]
      )
      const calls = A.filter(rows, WitnessRow.guards.modelCall)
      assertEquals(
        A.map(calls, (c) => c.usage.output),
        [7]
      )
      assertEquals(
        A.map(A.filter(rows, WitnessRow.guards.wait), (w) => Duration.toMillis(w.waited)),
        [10000]
      )
      assertEquals(
        A.map(A.filter(rows, WitnessRow.guards.spawn), (s) => s.child),
        ["child-a", "child-w", "child-x"]
      )
      assertEquals(
        A.map(A.filter(rows, WitnessRow.guards.unread), (u) => [u.file, u.reason]),
        [["sample.jsonl", "line 9: invalid or unsupported Claude Code record"]]
      )
    })
  )
})
