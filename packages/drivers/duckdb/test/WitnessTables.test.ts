/**
 * Use invented evidence for every row kind, including a result captured after its question.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertEquals, assertInclude } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { TableUnreadable } from "@beep/agent-record-model/AgentRecord"
import { Manifest, Segment } from "@beep/agent-record-model/Evidence"
import { TableReader, TableRequest } from "@beep/agent-record-model/TableReader"
import { WitnessRow, WitnessTable } from "@beep/agent-record-model/Witness"
import { tableReaderLayer } from "@beep/duckdb/WitnessTables"

type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
type Fails = PlatformError.PlatformError | S.SchemaError | TableUnreadable
const writer = { person: "invented", machine: "sample", account: { kind: "unknown" } } as const
const lines = [
  '{"type":"user","timestamp":"2031-01-01T23:59:00Z"}',
  '{"type":"system","timestamp":"2031-01-02T00:01:00Z","subtype":"compact_boundary"}',
  "{invalid"
]
const part = Effect.fnUntraced(function* (input: {
  readonly file: string
  readonly text: string
  readonly from: number
}): Effect.fn.Return<{ readonly segment: Segment; readonly bytes: Uint8Array }, S.SchemaError, Digest.Digest> {
  const digest = yield* Digest.Digest
  const bytes = new TextEncoder().encode(input.text)
  const sha256 = yield* digest.digestHex(Digest.sha256, bytes)
  const segment = yield* S.decodeEffect(Segment)({
    source: {
      harness: "claude-code",
      repository: "invented/widgets",
      root: "/sample",
      capture: { kind: "appendOnly" }
    },
    writer,
    file: input.file,
    cursor: { kind: "bytes", from: input.from, to: input.from + bytes.length },
    sha256,
    size: bytes.length,
    capturedAt: "2031-01-03T00:00:00Z"
  })
  return { segment, bytes }
})
const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)
layer(services)("Witness rebuild", (it) => {
  it.effect(
    "rebuilds identical rows across capture runs, bounds both ends by the session day and removes stale partitions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const data = yield* fs.makeTempDirectoryScoped()
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const rebuild = (folder: string) =>
        spawner.string(
          ChildProcess.make("bun", ["run", "beep", "agents", "rebuild", "--data", folder], {
            cwd: path.resolve(import.meta.dirname, "../../../..")
          })
        )
      const plant = Effect.fnUntraced(function* (input: {
        readonly run: string
        readonly file: string
        readonly text: string
        readonly from: number
      }): Effect.fn.Return<number, Fails, Needs> {
        const { segment, bytes } = yield* part(input)
        const folder = path.join(data, input.run)
        yield* fs.makeDirectory(path.join(folder, "segments"), { recursive: true })
        yield* fs.writeFile(path.join(folder, "segments", `${segment.sha256}.seg`), bytes)
        const manifest = Manifest.make({
          writer: segment.writer,
          createdAt: segment.capturedAt,
          segments: [segment],
          redactions: []
        })
        const json = yield* S.encodeEffect(S.fromJsonString(Manifest))(manifest)
        yield* fs.writeFileString(path.join(folder, "manifest.json"), json)
        return bytes.length
      })
      const from = yield* plant({
        run: "sent/first",
        file: "sample.jsonl",
        text: A.join(A.take(lines, 1), "\n") + "\n",
        from: 0
      })
      yield* plant({ run: "outbox/next", file: "sample.jsonl", text: A.join(A.drop(lines, 1), "\n"), from })
      yield* plant({
        run: "sent/later",
        file: "later.jsonl",
        text: '{"type":"user","timestamp":"2031-01-03T10:00:00Z"}',
        from: 0
      })
      yield* plant({ run: "outbox/sidecar", file: "sample/workflows/state.json", text: "{}", from: 0 })
      const layer = tableReaderLayer(path.join(data, "tables"))
      const context = yield* Layer.build(layer)
      const reader = Context.get(context, TableReader)
      const request = (input: TableRequest.Encoded) =>
        S.decodeEffect(TableRequest)(input).pipe(Effect.flatMap(reader.rows))
      const all = Effect.forEach(WitnessTable.literals, (table) => request({ table }), { concurrency: 1 })
      const summary = yield* rebuild(data)
      assertInclude(summary, "Read 2 sessions")
      assertInclude(summary, "2 unread rows.")
      const first = yield* all
      const again = yield* rebuild(data)
      assertEquals(again, summary)
      const second = yield* all
      assertEquals(second, first)
      const selected = yield* request({ table: "turn", from: "2031-01-01T18:00:00Z", through: "2031-01-01T18:00:00Z" })
      assertEquals(selected.length, 2)
      const sameDay = yield* request({ table: "unread", through: "2031-01-01T00:00:00Z" })
      assertEquals(sameDay.length, 2)
      assertEquals((yield* request({ table: "session", from: "2031-01-02T00:00:00Z" })).length, 1)
      yield* fs.remove(path.join(data, "sent", "later"), { recursive: true })
      const damaged = path.join(data, "sent", "damaged")
      yield* fs.makeDirectory(damaged)
      yield* fs.writeFileString(path.join(damaged, "manifest.json"), "{")
      yield* fs.writeFileString(path.join(damaged, "receipts.json"), "{")
      yield* rebuild(data)
      const removed = yield* request({ table: "session", from: "2031-01-02T00:00:00Z" })
      assertEquals(removed, [])
      const unread = yield* request({ table: "unread" })
      assertEquals(unread.length, 4)
      const files = A.map(A.filter(unread, WitnessRow.guards.unread), (row) => row.file)
      assertEquals(A.sort(files, Str.Order), [
        "damaged/manifest.json",
        "damaged/receipts.json",
        "sample.jsonl",
        "sample/workflows/state.json"
      ])
    })
  )
})
