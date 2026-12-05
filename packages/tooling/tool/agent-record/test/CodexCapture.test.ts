/**
 * Use synthetic Codex state and history databases to test capture scope, resume and rebuild.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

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
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { GitHubLogin, MachineName, RepositoryName } from "@beep/agent-record-model/Common"
import { CaptureMethod, ErasedSession, Manifest } from "@beep/agent-record-model/Evidence"
import { Redactor } from "@beep/agent-record-model/Redactor"
import { ReadRequest, SourceReader } from "@beep/agent-record-model/SourceReader"
import { SessionKey, WitnessSession } from "@beep/agent-record-model/Witness"
import type {
  LedgerUnreadable,
  OutboxUnwritable,
  RebuildStopped,
  ViewStopped
} from "@beep/agent-record/AgentRecordTool"
import { capture } from "@beep/agent-record/Capture"
import { EnrolledRepository, LocalEnrollment, toEnrollment } from "@beep/agent-record/LocalEnrollment"
import { makeRedactor } from "@beep/agent-record/Redaction"

import { CodexPage } from "../src/CodexCapture.schema.ts"
import { makeCodexReader } from "../src/CodexReader.service.ts"
import { parseCodex } from "../src/CodexWitness.task.ts"
import { sessionErasePlan } from "../src/Erase.rules.ts"
import { openParquet, writePartition } from "../src/Parquet.task.ts"
import { rebuild } from "../src/Rebuild.task.ts"
import { repositorySessions } from "../src/RepositorySessions.task.ts"

const repository = RepositoryName.make("example/widgets")
const enrollment = LocalEnrollment.make({
  person: GitHubLogin.make("invented"),
  machine: MachineName.make("fixture"),
  repositories: [EnrolledRepository.make({ repository, clones: ["/fixture/widgets"] })]
})
const database = (file: string) =>
  Effect.acquireRelease(
    Effect.sync(() => new DatabaseSync(file)),
    (db) => Effect.sync(() => db.close())
  )

type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
type Fails =
  | PlatformError.PlatformError
  | S.SchemaError
  | SourceUnreadable
  | LedgerUnreadable
  | OutboxUnwritable
  | RebuildStopped
  | ViewStopped

const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)
layer(services)("Codex capture", (it) => {
  it.effect(
    "uses the enrolled thread index, resumes an updated item, and keeps only scoped speaker data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const directory = yield* fs.makeTempDirectoryScoped()
      const state = yield* database(path.join(directory, "state_5.sqlite"))
      const history = yield* database(path.join(directory, "thread_history_1.sqlite"))
      state.exec(`
      CREATE TABLE threads (id TEXT PRIMARY KEY, created_at_ms INTEGER, created_at INTEGER, cwd TEXT, rollout_path TEXT,
        git_branch TEXT, model TEXT, reasoning_effort TEXT, cli_version TEXT, model_provider TEXT);
      CREATE TABLE thread_spawn_edges (parent_thread_id TEXT, child_thread_id TEXT, status TEXT);
      INSERT INTO threads VALUES
        ('in', 1935705600000, 1935705600, '/fixture/widgets/package', NULL, 'paper', 'synthetic-model', 'medium', '1.0', 'example'),
        ('out', 1935705600000, 1935705600, '/fixture/widgets-other', NULL, NULL, NULL, NULL, '', 'example');
      INSERT INTO thread_spawn_edges VALUES ('in', 'out', 'finished');
    `)
      history.exec(`
      CREATE TABLE thread_items (thread_id TEXT, rollout_ordinal INTEGER, updated_at_ordinal INTEGER, item_json TEXT);
      CREATE TABLE thread_turns (thread_id TEXT, rollout_ordinal INTEGER, rollout_end_ordinal INTEGER);
      CREATE TABLE thread_realtime_items (thread_id TEXT, rollout_ordinal INTEGER, item_json TEXT);
      INSERT INTO thread_items VALUES ('in', 0, 0, '{"note":"synthetic-canary"}'), ('out', 1, 1, '{"note":"private"}');
      INSERT INTO thread_turns VALUES ('in', 0, 3);
    `)
      const rolloutFolder = path.join(directory, "sessions")
      const rollout = path.join(rolloutFolder, "rollout-2031-05-05-in.jsonl")
      yield* fs.makeDirectory(rolloutFolder)
      const response = yield* S.encodeEffect(S.fromJsonString(S.Unknown))({
        repository,
        subject: { kind: "Package", name: "@example/legacy" },
        through: "c6e126596ab38cc5545ce99b0dad57cc33101517",
        builtAt: "2031-05-05T00:00:00Z",
        events: [],
        eventCount: 0,
        coverage: { unreadSessions: 0, unlinkedMerges: 0 }
      })
      const rolloutEvents = [
        { type: "session_meta", payload: { id: "in" } },
        {
          type: "response_item",
          payload: {
            type: "function_call",
            name: "get_briefing",
            namespace: "mcp__agent-briefings",
            call_id: "legacy",
            arguments: '{"kind":"Package","name":"@example/legacy"}'
          }
        },
        { type: "response_item", payload: { type: "function_call_output", call_id: "legacy", output: response } },
        {
          type: "event_msg",
          payload: {
            type: "item_completed",
            item: {
              type: "McpToolCall",
              server: "agent-briefings",
              tool: "get_briefing",
              status: "completed",
              arguments: { kind: "Skill", name: "sample-skill" },
              result: { isError: false }
            }
          }
        },
        {
          type: "event_msg",
          payload: {
            type: "item_completed",
            item: {
              type: "McpToolCall",
              server: "agent-briefings",
              tool: "get_briefing",
              status: "failed",
              arguments: { kind: "Skill", name: "failed-skill" }
            }
          }
        }
      ]
      const rolloutLines = yield* Effect.forEach(
        rolloutEvents,
        (event) => S.encodeEffect(S.fromJsonString(S.Unknown))(event),
        {
          concurrency: 1
        }
      )
      yield* fs.writeFileString(rollout, A.join([...rolloutLines, ""], "\n"))
      state.prepare("UPDATE threads SET rollout_path = ? WHERE id = 'in'").run(rollout)
      const reader = yield* makeCodexReader({ directory, enrollment })
      const sources = yield* reader.sources(toEnrollment(enrollment))
      const data = path.join(directory, "outbox-data")
      const run = capture({ data, enrollment }).pipe(
        Effect.provideService(SourceReader, reader),
        Effect.provideService(Redactor, makeRedactor({ machineSecrets: ["synthetic-canary"] }))
      )
      const first = yield* run
      expect(first).toMatchObject({ covered: 4, idle: 1, segments: 4, unparsed: 0 })

      const manifest = yield* fs
        .readFileString(path.join(first.run, "manifest.json"))
        .pipe(Effect.flatMap(S.decodeEffect(S.fromJsonString(Manifest))))
      const loaded = yield* Effect.forEach(
        manifest.segments,
        (segment) =>
          fs
            .readFile(path.join(first.run, "segments", `${segment.sha256}.seg`))
            .pipe(Effect.map((bytes) => ({ segment, bytes: O.some(bytes) }))),
        { concurrency: 1 }
      )
      const records = A.map(loaded, (part) => new TextDecoder().decode(O.getOrThrow(part.bytes)))
      expect(A.join(records, "")).not.toContain("synthetic-canary")
      expect(A.join(records, "")).not.toContain("private")
      const parsed = parseCodex(loaded)
      expect(parsed.rows).toMatchObject([
        {
          session: { harness: "Codex", sessionId: "in" },
          settings: { modelAsked: { value: "synthetic-model" }, effort: { value: "medium" } },
          parsedBy: "codex@2"
        }
      ])

      const selected = sessionErasePlan({
        target: ErasedSession.make({ harness: "Codex", sessionId: "in" }),
        segments: manifest.segments
      })
      expect(selected.removed).toHaveLength(4)
      const rebuilt = yield* rebuild({ data })
      expect(rebuilt).toContain("Unread by harness: codex 0.")
      const sessions = yield* repositorySessions({ repository, tables: path.join(data, "tables") })
      expect(sessions).toHaveLength(1)
      expect(sessions[0]?.evidence).toHaveLength(4)
      const old = WitnessSession.make(
        A.head(sessions).pipe(
          O.getOrThrow,
          Struct.assign({
            session: SessionKey.make({ harness: "Codex", sessionId: "old" }),
            briefingReads: O.none()
          })
        )
      )
      const json = yield* S.encodeEffect(WitnessSession.pipe(S.Array, S.fromJsonString))([old])
      const connection = yield* openParquet()
      yield* writePartition({
        connection,
        table: "session",
        json,
        file: path.join(data, "tables", "session", "date=2031-05-05", "fixture-old.parquet")
      })
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const report = (args: ReadonlyArray<string>) =>
        spawner.string(
          ChildProcess.make("bun", ["run", "beep", "agents", "briefing-reads", "--data", data, ...args], {
            cwd: path.resolve(import.meta.dirname, "../../../../..")
          })
        )
      const sessionReport = yield* report(["in"])
      expect(sessionReport).toContain("- Skill sample-skill")
      expect(sessionReport).toContain("- Package @example/legacy")
      expect(sessionReport).not.toContain("failed-skill")
      const dayReport = yield* report(["--day", "2031-05-05"])
      expect(dayReport).toContain("1 sessions with readable tool calls, 1 with unread or unavailable tool calls.")

      const idle = yield* run
      expect(idle).toMatchObject({ covered: 0, idle: 5, segments: 0 })
      history.exec(
        "UPDATE thread_items SET updated_at_ordinal = 7, item_json = '{\"note\":\"revised\"}' WHERE thread_id = 'in'"
      )
      const next = yield* run
      expect(next).toMatchObject({ covered: 1, idle: 4, segments: 1 })
      const itemsSource = A.findFirst(
        sources,
        (source) => CaptureMethod.guards.SqliteChanges(source.capture) && source.capture.table === "thread_items"
      )
      const source = O.getOrThrow(itemsSource)
      const chunk = yield* reader.read(
        ReadRequest.make({ source, file: "in.codex-thread_items.json", after: O.none() })
      )
      const captured = O.getOrThrow(chunk)
      expect(captured.cursor).toMatchObject({ kind: "Changes", after: 0, through: 8 })
      const page = yield* S.decodeEffect(CodexPage)(new TextDecoder().decode(captured.bytes))
      expect(page.rows).toMatchObject([{ thread_id: "in", item_json: { note: "revised" } }])
      history.exec(`
        WITH RECURSIVE values_to_add(n) AS (SELECT 9 UNION ALL SELECT n + 1 FROM values_to_add WHERE n < 150)
        INSERT INTO thread_items SELECT 'in', n, 0, '{}' FROM values_to_add;
        INSERT INTO thread_items VALUES ('in', 135, 135, '{}');
      `)
      const pageOne = yield* reader.read(
        ReadRequest.make({ source, file: "in.codex-thread_items.json", after: O.some(captured.cursor) })
      )
      const firstChunk = O.getOrThrow(pageOne)
      const pageTwo = yield* reader.read(
        ReadRequest.make({ source, file: "in.codex-thread_items.json", after: O.some(firstChunk.cursor) })
      )
      const secondChunk = O.getOrThrow(pageTwo)
      const allNew = yield* Effect.forEach(
        [firstChunk, secondChunk],
        (entry) => S.decodeEffect(CodexPage)(new TextDecoder().decode(entry.bytes)),
        { concurrency: 1 }
      )
      expect(A.flatMap(allNew, (entry) => entry.rows)).toHaveLength(143)
    })
  )
})
