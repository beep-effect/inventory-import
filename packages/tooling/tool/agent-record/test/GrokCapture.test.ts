/**
 * Synthetic Grok Build summaries, conversations and rewritten companion state.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { GitHubLogin, MachineName, RepositoryName } from "@beep/agent-record-model/Common"
import { ErasedSession, Manifest } from "@beep/agent-record-model/Evidence"
import { Redactor } from "@beep/agent-record-model/Redactor"
import { SourceReader } from "@beep/agent-record-model/SourceReader"
import type {
  LedgerUnreadable,
  OutboxUnwritable,
  RebuildStopped,
  ViewStopped
} from "@beep/agent-record/AgentRecordTool"
import { capture } from "@beep/agent-record/Capture"
import { EnrolledRepository, LocalEnrollment } from "@beep/agent-record/LocalEnrollment"
import { makeRedactor } from "@beep/agent-record/Redaction"

import { sessionErasePlan } from "../src/Erase.rules.ts"
import { makeGrokReader } from "../src/GrokReader.service.ts"
import { parseGrok } from "../src/GrokWitness.task.ts"
import { rebuild } from "../src/Rebuild.task.ts"
import { repositorySessions } from "../src/RepositorySessions.task.ts"
import { unpackSegment } from "../src/SegmentBytes.rules.ts"

const repository = RepositoryName.make("example/widgets")
const clone = "/synthetic/widgets"
const enrollment = LocalEnrollment.make({
  person: GitHubLogin.make("invented"),
  machine: MachineName.make("fixture"),
  repositories: [EnrolledRepository.make({ repository, clones: [clone] })]
})
type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest
type Fails =
  | PlatformError.PlatformError
  | S.SchemaError
  | SourceUnreadable
  | LedgerUnreadable
  | OutboxUnwritable
  | RebuildStopped
  | ViewStopped

const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)
layer(services)("Grok Build capture", (it) => {
  it.effect(
    "verifies recorded cwd, resumes whole update lines, and keeps rewritten state",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const sessions = path.join(root, "sessions")
      const cwd = `${clone}/package`
      const project = path.join(sessions, encodeURIComponent(cwd))
      const enrolled = path.join(project, "inside")
      const moved = path.join(project, "moved")
      yield* fs.makeDirectory(enrolled, { recursive: true })
      yield* fs.makeDirectory(moved)
      const original = path.join(enrolled, "summary.json")
      const clock = "2031-06-01T00:00:00Z"
      yield* fs.writeFileString(
        original,
        `{"info":{"id":"inside","cwd":"${cwd}"},"created_at":"${clock}","current_model_id":"synthetic"}`
      )
      yield* fs.writeFileString(
        path.join(moved, "summary.json"),
        `{"info":{"id":"moved","cwd":"/outside"},"created_at":"${clock}"}`
      )
      yield* fs.writeFileString(path.join(moved, "updates.jsonl"), '{"content":"outside data"}\n')
      const events = path.join(enrolled, "updates.jsonl")
      const firstLine = '{"content":"synthetic-canary"}\n'
      yield* fs.writeFileString(events, firstLine + '{"content":')
      yield* fs.writeFileString(path.join(enrolled, "usage.json"), '{"input":1}')
      const reader = yield* makeGrokReader({ sessions, enrollment })
      const data = path.join(root, "record")
      const run = capture({ enrollment, data }).pipe(
        Effect.provideService(SourceReader, reader),
        Effect.provideService(Redactor, makeRedactor({ machineSecrets: ["synthetic-canary"] }))
      )

      const first = yield* run
      expect(first).toMatchObject({ covered: 2, segments: 3, unjudged: 1 })
      const manifest = yield* fs
        .readFileString(path.join(first.run, "manifest.json"))
        .pipe(Effect.flatMap(Manifest.FromJson.decodeEffect))
      const loaded = yield* Effect.forEach(
        manifest.segments,
        (segment) =>
          fs
            .readFile(path.join(first.run, "segments", `${segment.sha256}.seg`))
            .pipe(Effect.map((stored) => ({ segment, bytes: unpackSegment({ stored, size: segment.size }) }))),
        { concurrency: 1 }
      )
      const contents = A.map(loaded, (part) => new TextDecoder().decode(O.getOrThrow(part.bytes)))
      expect(A.join(contents, "")).not.toContain("outside data")
      expect(A.join(contents, "")).not.toContain("synthetic-canary")
      expect(parseGrok(loaded).rows).toMatchObject([
        {
          session: { harness: "Grok", sessionId: "inside" },
          parsedBy: "grok@1",
          settings: { modelAsked: { value: "synthetic" } }
        }
      ])
      const selected = sessionErasePlan({
        target: ErasedSession.make({ harness: "Grok", sessionId: "inside" }),
        segments: manifest.segments
      })
      expect(selected.removed).toHaveLength(3)
      const rebuilt = yield* rebuild({ data })
      expect(rebuilt).toContain("Unread by harness: grok 0.")
      const rows = yield* repositorySessions({ repository, tables: path.join(data, "tables") })
      expect(rows).toHaveLength(1)
      expect(rows[0]?.evidence).toHaveLength(3)

      const idle = yield* run
      expect(idle).toMatchObject({ covered: 0, idle: 2, segments: 0 })

      yield* fs.writeFileString(events, firstLine + '{"content":"resumed"}\n{malformed\n')
      yield* fs.writeFileString(path.join(enrolled, "usage.json"), '{"input":2}')
      const next = yield* run
      expect(next).toMatchObject({ covered: 2, segments: 2 })
      const resumed = yield* fs
        .readFileString(path.join(next.run, "manifest.json"))
        .pipe(Effect.flatMap(Manifest.FromJson.decodeEffect))
      expect(resumed.segments).toMatchObject([
        { file: "inside/updates.jsonl", cursor: { kind: "Bytes", from: firstLine.length } },
        { file: "inside/usage.json", cursor: { kind: "Whole" } }
      ])
      const damaged = yield* rebuild({ data })
      expect(damaged).toContain("Unread by harness: grok 1.")
    })
  )
})
