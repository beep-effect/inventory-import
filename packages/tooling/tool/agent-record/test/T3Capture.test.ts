/**
 * Exercise read-only T3 Code capture and rebuild with an invented SQLite store.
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
import { Cursor, ErasedSession, Manifest, Receipt } from "@beep/agent-record-model/Evidence"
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
import { UnknownValue } from "@beep/schema/Wire"

import { sessionErasePlan } from "../src/Erase.rules.ts"
import { rebuild } from "../src/Rebuild.task.ts"
import { repositorySessions } from "../src/RepositorySessions.task.ts"
import { unpackSegment } from "../src/SegmentBytes.rules.ts"
import { T3Page } from "../src/T3Capture.schema.ts"
import { makeT3CodeReader } from "../src/T3CodeReader.service.ts"
import { databaseFixture } from "./support/Database.fixture.ts"

const repository = RepositoryName.make("example/widgets")
const enrollment = LocalEnrollment.make({
  person: GitHubLogin.make("invented"),
  machine: MachineName.make("fixture"),
  repositories: [EnrolledRepository.make({ repository, clones: ["/fixture/widgets"] })]
})
const canary = 'invented"machine\\secret'

const runCapture = (input: { readonly database: string; readonly data: string }) =>
  capture({
    enrollment,
    data: input.data
  }).pipe(
    Effect.provideService(SourceReader, makeT3CodeReader({ database: input.database, enrollment })),
    Effect.provideService(Redactor, makeRedactor({ machineSecrets: [canary] }))
  )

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
layer(services)("T3 Code capture", (it) => {
  it.effect(
    "scopes native rows, reads multiple pages, resumes the sequence and rebuilds one session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const database = path.join(root, "statev2.sqlite")
      const data = path.join(root, "record")
      const db = yield* databaseFixture(database)
      db.exec(`
        CREATE TABLE projection_projects(project_id TEXT PRIMARY KEY, workspace_root TEXT);
        CREATE TABLE projection_threads(thread_id TEXT PRIMARY KEY, project_id TEXT, branch TEXT, worktree_path TEXT, created_at TEXT);
        CREATE TABLE orchestration_v2_projection_threads(thread_id TEXT PRIMARY KEY, project_id TEXT, created_at TEXT, payload_json TEXT);
        CREATE TABLE projection_thread_sessions(thread_id TEXT PRIMARY KEY, provider_thread_id TEXT);
        CREATE TABLE orchestration_events(sequence INTEGER PRIMARY KEY, aggregate_kind TEXT, stream_id TEXT, payload_json TEXT);
        CREATE TABLE orchestration_v2_events(sequence INTEGER PRIMARY KEY, thread_id TEXT, payload_json TEXT);
        CREATE TABLE orchestration_v2_projection_provider_threads(provider_thread_id TEXT PRIMARY KEY, thread_id TEXT, provider TEXT, payload_json TEXT);
        INSERT INTO projection_projects VALUES ('in', '/fixture/widgets/package'), ('out', '/fixture/widgets-other');
        INSERT INTO projection_threads VALUES
          ('thread-in', 'in', 'paper', '/fixture/worktrees/paper', '2031-04-05T00:00:00Z'),
          ('legacy-in', 'in', NULL, NULL, '2031-04-05T00:00:00Z');
        INSERT INTO projection_thread_sessions VALUES ('legacy-in', 'legacy-native');
        INSERT INTO orchestration_events VALUES (8, 'thread', 'legacy-in', '{}');
        INSERT INTO orchestration_v2_projection_threads VALUES
          ('thread-in', 'in', '2031-04-05T00:00:00Z', '{}'), ('thread-out', 'out', '2031-04-05T00:00:00Z', '{}');
        INSERT INTO orchestration_v2_projection_provider_threads VALUES
          ('native-in', 'thread-in', 'codex', '{}'), ('native-out', 'thread-out', 'codex', '{}');
        INSERT INTO orchestration_v2_events VALUES (1, 'thread-out', '{"private":"outside"}');
      `)
      const payload = yield* UnknownValue.FromJson.encodeEffect({ content: canary })
      db.prepare("INSERT INTO orchestration_v2_events VALUES(2, 'thread-in', ?)").run(payload)
      db.exec(`
        WITH RECURSIVE numbers(n) AS (SELECT 3 UNION ALL SELECT n + 1 FROM numbers WHERE n < 130)
        INSERT INTO orchestration_v2_events SELECT n, 'thread-in', '{}' FROM numbers;
      `)

      const first = yield* runCapture({ database, data })
      expect(first).toMatchObject({ covered: 3, segments: 5, unparsed: 0, unjudged: 0 })
      const manifest = yield* fs
        .readFileString(path.join(first.run, "manifest.json"))
        .pipe(Effect.flatMap(Manifest.FromJson.decodeEffect))
      const pages = yield* Effect.forEach(
        manifest.segments,
        (segment) =>
          fs
            .readFile(path.join(first.run, "segments", `${segment.sha256}.seg`))
            .pipe(
              Effect.map((stored) =>
                new TextDecoder().decode(O.getOrThrow(unpackSegment({ stored, size: segment.size })))
              )
            ),
        { concurrency: 1 }
      )
      const decoded = yield* Effect.forEach(pages, (page) => T3Page.decodeEffect(page), { concurrency: 1 })
      expect(A.flatMap(decoded, (page) => page.events)).toHaveLength(130)
      const crosswalk = A.findFirst(
        decoded,
        (page) => page.thread.thread_id === "thread-in" && A.isReadonlyArrayNonEmpty(page.providerThreads)
      )
      expect(crosswalk).toMatchObject({
        value: {
          providerThreads: [
            { provider_thread_id: "native-in", thread_id: "thread-in", provider: "codex", payload_json: {} }
          ]
        }
      })
      expect(manifest.redactions).toEqual([{ kind: "MachineSecret", count: 1 }])
      expect(A.join(pages, "")).not.toContain("outside")
      expect(A.join(pages, "")).not.toContain("invented")
      const selected = sessionErasePlan({
        target: ErasedSession.make({ harness: "T3Code", sessionId: "thread-in" }),
        segments: manifest.segments
      })
      expect(selected.removed).toHaveLength(3)

      const idle = yield* runCapture({ database, data })
      const receipts = yield* fs
        .readFileString(path.join(idle.run, "receipts.json"))
        .pipe(Effect.flatMap(Receipt.Collection.FromJson.decodeEffect))
      expect(receipts).toHaveLength(3)
      expect(A.map(receipts, (receipt) => receipt.coverage.kind)).toEqual(["Idle", "Idle", "Idle"])
      expect(idle.segments).toBe(0)

      db.exec("INSERT INTO orchestration_v2_events VALUES (132, 'thread-in', '{}')")
      const next = yield* runCapture({ database, data })
      const resumed = yield* fs
        .readFileString(path.join(next.run, "manifest.json"))
        .pipe(Effect.flatMap(Manifest.FromJson.decodeEffect))
      expect(resumed.segments[0].cursor).toMatchObject({ kind: "Changes", after: 130, through: 132 })
      expect(next.segments).toBe(1)

      const summary = yield* rebuild({ data })
      expect(summary).toContain("Unread by harness: t3-code 0.")
      const rows = yield* repositorySessions({ repository, tables: path.join(data, "tables") })
      expect(rows).toMatchObject([
        { session: { harness: "T3Code", sessionId: "legacy-in" }, parsedBy: "t3-code@1" },
        { session: { harness: "T3Code", sessionId: "thread-in" }, parsedBy: "t3-code@1" }
      ])
      expect(rows[1]?.evidence).toHaveLength(4)
      const last = resumed.segments[0]
      expect(Cursor.guards.Changes(last.cursor)).toBe(true)
      yield* fs.remove(path.join(next.run, "segments", `${last.sha256}.seg`))
      const damaged = yield* rebuild({ data })
      expect(damaged).toContain("Unread by harness: t3-code 1.")
    })
  )
  it.effect(
    "receipts distinguish an absent database from an unsupported store",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const database = path.join(root, "statev2.sqlite")
      const data = path.join(root, "record")
      const absent = yield* runCapture({ database, data })
      expect(absent).toMatchObject({ absent: 3, unparsed: 0, segments: 0 })
      yield* databaseFixture(database)
      const unparsed = yield* runCapture({ database, data })
      expect(unparsed).toMatchObject({ absent: 0, unparsed: 3, segments: 0 })
      const summary = yield* rebuild({ data })
      expect(summary).toContain("Unread by harness: t3-code 3.")
    })
  )
})
