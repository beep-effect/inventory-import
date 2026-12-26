/**
 * Real conditional writes, sender stamps and enrollment files are exercised with invented evidence.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import {
  assertFailure,
  assertNone,
  assertSome,
  assertSuccess,
  assertTrue,
  deepStrictEqual,
  strictEqual
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as McpClient from "effect/ai/McpClient"
import type { McpClientError } from "effect/ai/McpClientError"
import * as McpProtocol from "effect/ai/McpProtocol"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Hex from "effect/encoding/Hex"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { DuckDBInstance } from "@duckdb/node-api"
import * as Toml from "@iarna/toml"
import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import { Briefing, BriefingCandidate, buildBriefing } from "@beep/agent-record-model/Briefing"
import { Sha256 } from "@beep/agent-record-model/Common"
import { WitnessSqlResult } from "@beep/agent-record-model/WitnessSql"
import type { RefusalsStopped } from "@beep/agent-record/AgentRecordTool"
import { RebuildStopped, TransferStopped } from "@beep/agent-record/AgentRecordTool"
import { LocalEnrollment } from "@beep/agent-record/LocalEnrollment"
import { UnknownValue } from "@beep/schema/Wire"

import { forgetMessages, messagesTable } from "../src/Messages.task.ts"
import { localSegments } from "../src/ReplayCut.task.ts"
import { publishSharedRebuild } from "../src/SharedRebuild.task.ts"
import { enrollCommand, sendCommand, urlOf } from "../src/Transfer.command.ts"
import { send } from "../src/Transfer.task.ts"
import { $I } from "../src/internal/identity.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { workerScript } from "./support/Worker.fixture.ts"

const run = "2026-12-03T01-00-00-000Z-000001"
const fake = () => Hex.encode(crypto.getRandomValues(new Uint8Array(32)))
class BriefingRegistration extends S.Opaque<BriefingRegistration, { readonly brand: unique symbol }>()(
  S.Struct({
    command: S.NonEmptyString,
    args: S.Array(S.String)
  }).pipe(
    $I.annotate("BriefingRegistration", { description: "The executable and arguments in the harness registration" })
  )
) {}
class ClaudeServers extends S.Opaque<ClaudeServers, { readonly brand: unique symbol }>()(
  S.Struct({ mcpServers: S.Struct({ "agent-briefings": BriefingRegistration }) }).pipe(
    $I.annotate("ClaudeServers", { description: "Claude Code's briefing registration" })
  )
) {}
class CodexServers extends S.Opaque<CodexServers, { readonly brand: unique symbol }>()(
  S.Struct({
    mcp_servers: S.Struct({
      "agent-briefings": S.Struct({ ...BriefingRegistration.fields, env_vars: S.Array(S.String) })
    })
  }).pipe($I.annotate("CodexServers", { description: "Codex's briefing registration and forwarded environment" }))
) {}

layer(Layer.merge(NodeServices.layer, FetchHttpClient.layer))("local ingest", (it) => {
  it.effect(
    "accepts exact HTTPS and loopback origins and refuses other Worker settings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TransferStopped> {
      for (const origin of ["https://example.test", "http://localhost:8080", "http://127.0.0.1", "http://[::1]"]) {
        const resolved = yield* urlOf(origin)
        strictEqual(resolved, origin)
      }
      for (const value of [
        undefined,
        "invalid",
        "http://example.test",
        "https://example.test/extra",
        "https://example.test?x=1"
      ]) {
        const rejected = yield* Effect.result(urlOf(value))
        assertFailure(
          rejected,
          TransferStopped.make({
            reason: "Give the Worker HTTPS origin with --worker or in the enrollment."
          })
        )
      }
    })
  )
  it.effect(
    "binds identity, refuses replacement and deletion, resumes delivery, then enforces revocation",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Config.ConfigError
      | CliError.CliError
      | S.SchemaError
      | PlatformError.PlatformError
      | TransferStopped
      | RebuildStopped
      | RefusalsStopped
      | McpClientError,
      | Scope.Scope
      | Path.Path
      | FileSystem.FileSystem
      | HttpClient.HttpClient
      | Command.Environment
      | ChildProcessSpawner.ChildProcessSpawner
    > {
      const path = yield* Path.Path
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      const script = yield* workerScript
      const admin = fake()
      const rebuildSecret = fake()
      const options = (credential: string) =>
        convertV4MiniflareOptions({
          modules: true,
          script,
          compatibilityDate: "2026-11-01",
          compatibilityFlags: ["nodejs_compat"],
          r2Buckets: ["EVIDENCE"],
          bindings: { AGENT_RECORD_ADMIN: admin, AGENT_RECORD_REBUILD: credential }
        })
      const worker = yield* Effect.acquireRelease(
        Effect.sync(() => new Miniflare(options(rebuildSecret))),
        (mf) => Effect.promise(() => mf.dispose())
      )
      const url = (yield* Effect.promise(() => worker.ready)).origin
      const tokenFile = path.join(root, ".config", "agent-record", "token")
      const enrollmentFile = path.join(root, ".config", "agent-record", "enrollment.json")
      const config = ConfigProvider.fromUnknown({ HOME: root, AGENT_RECORD_ADMIN: admin })
      yield* Command.runWith(enrollCommand, { version: "0.0.0" })([
        "--worker",
        url,
        "--person",
        "octocat",
        "--machine",
        "studio",
        "--repository",
        "example/project=/tmp/invented"
      ]).pipe(Effect.provideService(ConfigProvider.ConfigProvider, config))
      strictEqual((yield* fs.stat(tokenFile)).mode & 0o777, 0o600)
      const saved = yield* fs.readFileString(enrollmentFile)
      const enrolled = yield* LocalEnrollment.FromJson.decodeEffect(saved)
      strictEqual(enrolled.worker, url)
      strictEqual(enrolled.repositories[0].repository, "example/project")
      const token = yield* fs.readFileString(tokenFile)
      const evidence = `${url}/runs/${run}?file=receipts.json&person=impostor`
      const call = (input: {
        readonly method: string
        readonly credential: string
        readonly target: string
        readonly body?: string
        readonly mediaType?: string
      }) =>
        Effect.promise(() =>
          worker.dispatchFetch(input.target, {
            method: input.method,
            headers: {
              Authorization: `Bearer ${input.credential}`,
              "content-type": input.mediaType ?? "application/octet-stream",
              "x-machine": "impostor"
            },
            ...(input.body === undefined ? {} : { body: input.body })
          })
        )
      const put = (body: string) => call({ method: "PUT", target: evidence, credential: token, body })
      strictEqual((yield* put("first")).status, 204)
      strictEqual((yield* put("replacement")).status, 409)
      strictEqual((yield* call({ method: "DELETE", target: evidence, credential: token })).status, 403)
      const bucket = yield* Effect.promise(() => worker.getR2Bucket("EVIDENCE"))
      /** The first receipt is kept under the enrolled person and machine, stamped, with its first body. */
      const assertFirstReceiptKept = Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const kept = yield* Effect.promise(() => bucket.get(`evidence/octocat/studio/${run}/receipts.json`))
        assertTrue(kept !== null)
        if (kept === null) return
        strictEqual(kept.customMetadata?.person, "octocat")
        strictEqual(kept.customMetadata?.machine, "studio")
        assertTrue(Boolean(kept.customMetadata?.receivedAt))
        const original = yield* Effect.promise(() => kept.text())
        strictEqual(original, "first")
      })
      yield* assertFirstReceiptKept()
      const folder = path.join(root, "outbox", run)
      const segmentHash = yield* Effect.promise(() =>
        crypto.subtle.digest("SHA-256", new TextEncoder().encode("bytes"))
      )
      const segment = `${Hex.encode(new Uint8Array(segmentHash))}.seg`
      yield* fs.makeDirectory(path.join(folder, "segments"), { recursive: true })
      yield* fs.writeFileString(path.join(folder, "segments", segment), "bytes")
      yield* fs.writeFileString(path.join(folder, "receipts.json"), "first")
      yield* fs.writeFileString(path.join(folder, "manifest.json"), "{}")
      const deliver = send({ data: root, url, tokenFile, refusals: Effect.succeedNone })
      const sendCli = Command.runWith(sendCommand, { version: "0.0.0" })(["--data", root]).pipe(
        Effect.provideService(ConfigProvider.ConfigProvider, config)
      )
      const { lines } = yield* withLines(sendCli)
      assertTrue(A.contains(lines, "Sent 1 run, 3 objects, 12 bytes."))
      const remaining = yield* fs.readDirectory(path.join(root, "outbox"))
      deepStrictEqual(remaining, [])
      const archived = yield* fs.exists(path.join(root, "sent", run, "manifest.json"))
      assertTrue(archived)
      yield* sendCli
      const second = yield* deliver
      deepStrictEqual(second, { runs: 0, objects: 0, bytes: 0, cleared: 0, heldUntil: O.none() })
      const list = `${url}/rebuild/evidence`
      for (const credential of [token, admin]) {
        strictEqual((yield* call({ method: "GET", target: list, credential })).status, 401)
      }
      strictEqual(
        (yield* call({ method: "PUT", target: evidence, credential: rebuildSecret, body: "unauthorized" })).status,
        401
      )
      const marker = fake()
      const sample = `{"type":"user","sessionId":"invented","timestamp":"2031-01-01T02:00:00Z","message":{"role":"user","content":"${marker}"}}`
      const bytes = new TextEncoder().encode(sample)
      const hash = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", bytes))
      const sha256 = Hex.encode(new Uint8Array(hash))
      const writer = { person: "impostor", machine: "impostor", account: { kind: "Unknown" } }
      const capturedAt = "2031-01-02T00:00:00Z"
      const manifest = {
        writer,
        createdAt: capturedAt,
        redactions: [],
        segments: [
          {
            writer,
            capturedAt,
            sha256,
            file: "invented.jsonl",
            size: bytes.length,
            cursor: { kind: "Bytes", from: 0, to: bytes.length },
            source: {
              harness: "ClaudeCode",
              repository: "example/project",
              root: "/invented",
              capture: { kind: "AppendOnly" }
            }
          }
        ]
      }
      const sharedRun = `${url}/runs/2031-01-02T00-00-00-000Z-000002?file=`
      strictEqual(
        (yield* call({ method: "PUT", target: `${sharedRun}segments/${sha256}.seg`, credential: token, body: sample }))
          .status,
        204
      )
      const manifestText = yield* UnknownValue.FromJson.encodeEffect(manifest)
      strictEqual(
        (yield* call({ method: "PUT", target: `${sharedRun}manifest.json`, credential: token, body: manifestText }))
          .status,
        204
      )
      // Earlier runs reference the same segment. One lost its bytes, the other retained a corrupt copy.
      const replica = "evidence/octocat/studio/2031-01-01T00-00-00-000Z-"
      yield* Effect.promise(() => bucket.put(`${replica}000001/manifest.json`, manifestText))
      yield* Effect.promise(() => bucket.put(`${replica}000002/manifest.json`, manifestText))
      yield* Effect.promise(() => bucket.put(`${replica}000002/segments/${sha256}.seg`, "damaged"))
      const unreadReceipt = yield* UnknownValue.FromJson.encodeEffect([
        {
          writer,
          ranAt: capturedAt,
          source: { ...manifest.segments[0]?.source, harness: "Codex", root: "/unread" },
          coverage: { kind: "Unparsed", reason: "Synthetic unread source" }
        }
      ])
      yield* Effect.promise(() => bucket.put(`${replica}000003/receipts.json`, unreadReceipt))
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const shared = spawner.string(
        ChildProcess.make("bun", ["run", "beep", "agents", "rebuild"], {
          cwd: path.resolve(import.meta.dirname, "../../../../.."),
          extendEnv: true,
          env: { HOME: root, AGENT_RECORD_WORKER: url, AGENT_RECORD_REBUILD: rebuildSecret }
        })
      )
      const firstSummary = yield* shared
      assertTrue(Str.includes("Read 1 session")(firstSummary))
      const subject = { kind: "Package", name: "@example/widgets" } as const
      const stamp = yield* Briefing.decodeEffect({
        repository: "example/project",
        through: "c6e126596ab38cc5545ce99b0dad57cc33101517",
        builtAt: capturedAt,
        subject,
        events: [],
        eventCount: 0,
        coverage: { unreadSessions: 0, unlinkedMerges: 2 }
      })
      const candidate = ({ link, reference }: { readonly link: "Stated" | "Inferred"; readonly reference: string }) =>
        BriefingCandidate.decodeEffect({
          repository: "example/project",
          subject,
          link,
          event: { kind: "Revert", at: capturedAt, reference }
        })
      const candidates = [
        yield* candidate({ link: "Stated", reference: "commit-1" }),
        yield* candidate({ link: "Inferred", reference: "commit-2" })
      ]
      const rebuildConfig = ConfigProvider.fromUnknown({ AGENT_RECORD_REBUILD: rebuildSecret })
      const directory = path.join(root, "weekly")
      const local = { directory, repositories: [stamp.repository] }
      const shelf = path.join(root, "evidence")
      const said = path.join(root, "messages")
      const table = yield* messagesTable(said)
      const tables = path.join(directory, "tables")
      const publication = yield* publishSharedRebuild({
        url,
        kept: shelf,
        messages: said,
        refused: O.none(),
        local,
        build: ({ publish, unread }) =>
          publish(
            buildBriefing(
              Struct.assign(stamp, {
                candidates,
                coverage: { ...stamp.coverage, unreadSessions: unread(stamp.repository) }
              })
            )
          )
      }).pipe(
        Effect.provide([Digest.layerWebCrypto, SecureRandom.layerWebCrypto]),
        Effect.provideService(ConfigProvider.ConfigProvider, rebuildConfig)
      )
      strictEqual(publication.summary, Str.trim(firstSummary))
      const pinned = yield* fs.realPath(tables)
      strictEqual(path.basename(pinned), `.loop-${publication.generation}`)
      const segments = yield* fs.readDirectory(path.join(pinned, "segments"))
      deepStrictEqual(segments, [`${sha256}.seg`])
      const gathered = yield* fs.stat(table)
      strictEqual(gathered.mode & 0o777, 0o600)
      const uploaded = yield* Effect.promise(() => bucket.list({ prefix: "witness/" }))
      deepStrictEqual(
        A.filter(uploaded.objects, ({ key }) => Str.includes("message")(key)),
        []
      )
      const read = yield* localSegments({ data: directory, tables: pinned })
      const digestOfSample = yield* Sha256.decodeEffect(sha256)
      const kept = yield* read(digestOfSample)
      assertSome(
        O.map(kept, (value) => new TextDecoder().decode(value)),
        sample
      )
      const failedBuild = TransferStopped.make({ reason: "Synthetic briefing failure" })
      const aborted = yield* Effect.scoped(
        publishSharedRebuild({
          url,
          kept: shelf,
          messages: said,
          refused: O.none(),
          local,
          build: () => Effect.fail(failedBuild)
        })
      ).pipe(
        Effect.provide([Digest.layerWebCrypto, SecureRandom.layerWebCrypto]),
        Effect.provideService(ConfigProvider.ConfigProvider, rebuildConfig),
        Effect.result
      )
      assertFailure(aborted, failedBuild)
      const afterFailure = yield* fs.realPath(tables)
      strictEqual(afterFailure, pinned)
      const unchanged = yield* read(digestOfSample)
      deepStrictEqual(unchanged, kept)
      const pointer = yield* Effect.promise(() => bucket.get("witness/current"))
      assertTrue(pointer !== null)
      const generation = pointer === null ? "" : yield* Effect.promise(() => pointer.text())
      /** The body of the one briefing the generation stored, when it stored one. */
      const storedBriefingBody = Effect.fnUntraced(function* (): Effect.fn.Return<O.Option<string>> {
        const stored = yield* Effect.promise(() => bucket.list({ prefix: `witness/${generation}/briefings/` }))
        strictEqual(stored.objects.length, 1)
        const objectKey = A.head(stored.objects)
        if (O.isNone(objectKey)) return O.none()
        const storedBriefing = yield* Effect.promise(() => bucket.get(objectKey.value.key))
        assertTrue(storedBriefing !== null)
        if (storedBriefing === null) return O.none()
        const text = yield* Effect.promise(() => storedBriefing.text())
        return O.some(text)
      })
      const storedBody = yield* storedBriefingBody()
      if (O.isNone(storedBody)) return
      const briefingBody = storedBody.value
      assertTrue(!Str.includes(marker)(briefingBody))
      const git = yield* spawner.spawn(
        ChildProcess.make("git", ["grep", "-F", "-q", "-e", marker, "HEAD"], {
          cwd: path.resolve(import.meta.dirname, "../../../../..")
        })
      )
      const grepExit = yield* git.exitCode
      strictEqual(grepExit, 1)
      /** The generation's one session partition names the enrolled writer and the parser that read it. */
      const assertSessionPartition = Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError,
        Scope.Scope
      > {
        const partitions = yield* Effect.promise(() =>
          bucket.list({ prefix: `witness/${generation}/session/date=2031-01-01/` })
        )
        strictEqual(partitions.objects.length, 1)
        const partition = partitions.objects[0]
        assertTrue(partition !== undefined)
        const parquet = partition === undefined ? null : yield* Effect.promise(() => bucket.get(partition.key))
        assertTrue(parquet !== null)
        if (parquet !== null) {
          const physical = path.join(root, "witness.parquet")
          const contents = yield* Effect.promise(() => parquet.arrayBuffer())
          yield* fs.writeFile(physical, new Uint8Array(contents))
          const copy = path.join(pinned, "session", "date=2031-01-01", path.basename(partition.key))
          const copied = yield* fs.readFile(copy)
          deepStrictEqual(new Uint8Array(copied), new Uint8Array(contents))
          const db = yield* Effect.acquireRelease(
            Effect.promise(() => DuckDBInstance.create(":memory:")),
            (db) => Effect.sync(() => db.closeSync())
          )
          const connection = yield* Effect.acquireRelease(
            Effect.promise(() => db.connect()),
            (connection) => Effect.sync(() => connection.closeSync())
          )
          const identities = yield* Effect.promise(() =>
            connection.runAndReadAll("SELECT writer.person, writer.machine, parsedBy FROM read_parquet(?)", [physical])
          )
          deepStrictEqual(identities.getRows(), [["octocat", "studio", "claude-code@3"]])
        }
      })
      yield* assertSessionPartition()
      const stale = `${url}/rebuild/current?generation=${generation}`
      strictEqual((yield* call({ method: "PUT", target: stale, credential: rebuildSecret })).status, 409)
      const hashed = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))
      const digest = Hex.encode(new Uint8Array(hashed))
      const createdReader = yield* Effect.promise(() =>
        worker.dispatchFetch(`${url}/witness/readers`, {
          method: "POST",
          headers: { Authorization: `Bearer ${admin}`, "content-type": "application/json" },
          body: `{"writer":"${digest}"}`
        })
      )
      strictEqual(createdReader.status, 200)
      const readToken = yield* Effect.promise(() => createdReader.text())
      const witness = `${url}/witness/current?repository=example/project`
      const briefingPath = `${url}/witness/briefing?generation=${generation}&kind=Package&name=%40example%2Fwidgets&repository=`
      strictEqual(
        (yield* call({ method: "GET", target: briefingPath + "example/project", credential: token })).status,
        401
      )
      strictEqual(
        (yield* call({ method: "GET", target: briefingPath + "example/other", credential: readToken })).status,
        403
      )
      strictEqual(
        (yield* call({
          method: "PUT",
          target: `${url}/rebuild/briefing?generation=${generation}`,
          credential: readToken,
          mediaType: "application/json",
          body: briefingBody
        })).status,
        401
      )
      strictEqual((yield* call({ method: "GET", target: witness, credential: readToken })).status, 200)
      strictEqual((yield* call({ method: "GET", target: witness, credential: token })).status, 401)
      strictEqual((yield* call({ method: "GET", target: list, credential: readToken })).status, 401)
      strictEqual(
        (yield* call({ method: "PUT", target: evidence, credential: readToken, body: "refused" })).status,
        401
      )
      strictEqual(
        (yield* call({
          method: "GET",
          target: `${url}/witness/current?repository=example/other`,
          credential: readToken
        })).status,
        403
      )
      const checkout = path.resolve(import.meta.dirname, "../../../../..")
      const claudeJson = yield* fs.readFileString(path.join(checkout, ".mcp.json"))
      const codexToml = yield* fs.readFileString(path.join(checkout, ".codex", "config.toml"))
      const claudeConfig = yield* S.decodeEffect(S.fromJsonString(ClaudeServers))(claudeJson)
      const codexConfig = yield* S.decodeUnknownEffect(CodexServers)(Toml.parse(codexToml))
      const claudeServer = claudeConfig.mcpServers["agent-briefings"]
      const codexServer = codexConfig.mcp_servers["agent-briefings"]
      deepStrictEqual(codexServer.env_vars, ["AGENT_RECORD_READ"])
      const connect = Effect.fnUntraced(function* (
        registration: Pick<BriefingRegistration, "command" | "args">
      ): Effect.fn.Return<McpClient.McpClient, McpClientError, Scope.Scope | ChildProcessSpawner.ChildProcessSpawner> {
        assertTrue(A.contains(registration.args, "beep-effect/inventory-import"))
        const args = A.map(registration.args, (word) =>
          word === "beep-effect/inventory-import" ? "example/project" : word
        )
        const transport = yield* McpClient.stdio({
          command: ChildProcess.make(registration.command, args, {
            cwd: checkout,
            extendEnv: true,
            stderr: "inherit",
            env: { HOME: root, AGENT_RECORD_READ: readToken }
          }),
          protocol: McpProtocol.v2025_11_25
        })
        return yield* McpClient.make({ name: "synthetic-witness-client", version: "1.0.0" }).pipe(
          Effect.provideService(McpClient.Transport, transport)
        )
      })
      yield* Effect.scoped(
        connect(codexServer).pipe(
          Effect.flatMap((client) => client.listTools()),
          Effect.map((tools) =>
            deepStrictEqual(
              A.sort(
                A.map(tools, (tool) => tool.name),
                Str.Order
              ),
              ["get_briefing", "witness_sql"]
            )
          )
        )
      )
      yield* Effect.scoped(
        Effect.gen(function* () {
          const client = yield* connect(claudeServer)
          const tools = yield* client.listTools()
          deepStrictEqual(
            A.sort(
              A.map(tools, (tool) => tool.name),
              Str.Order
            ),
            ["get_briefing", "witness_sql"]
          )
          const tool = A.findFirst(tools, (item) => item.name === "witness_sql")
          const brief = A.findFirst(tools, (item) => item.name === "get_briefing")
          if (O.isSome(brief)) {
            const result = yield* client.callTool({ tool: brief.value, schema: Briefing, arguments: subject })
            strictEqual(result.eventCount, 1)
            deepStrictEqual(
              A.map(result.events, (event) => event.reference),
              ["commit-1"]
            )
            deepStrictEqual(result.coverage, { unreadSessions: 1, unlinkedMerges: 2 })
          }
          if (O.isNone(tool)) return
          const selected = tool.value
          const rows = yield* client.callTool({
            tool: selected,
            schema: WitnessSqlResult,
            arguments: { sql: "SELECT repository, session.sessionId FROM session" }
          })
          deepStrictEqual(rows.rows, [["example/project", "invented"]])
          const output = path.join(root, "disallowed.csv")
          for (const sql of [
            "INSERT INTO session SELECT * FROM session",
            "DELETE FROM session",
            `COPY session TO '${output}'`,
            `ATTACH '${path.join(root, "disallowed.duckdb")}'`
          ]) {
            const rejected = yield* client.callTool({ tool: selected, arguments: { sql } })
            assertTrue(rejected.isError === true)
            assertTrue(
              A.some(rejected.content, (part) => part.type === "text" && Str.includes("SELECT")(part.text)),
              `${sql}: ${A.map(rejected.content, (part) => (part.type === "text" ? part.text : part.type))}`
            )
          }
          const exported = yield* fs.exists(output)
          assertTrue(!exported)
          const refreshed = yield* publishSharedRebuild({
            url,
            kept: shelf,
            messages: said,
            refused: O.none(),
            local: { directory, repositories: [] }
          }).pipe(
            Effect.provide([Digest.layerWebCrypto, SecureRandom.layerWebCrypto]),
            Effect.provideService(ConfigProvider.ConfigProvider, rebuildConfig)
          )
          const replacement = yield* fs.realPath(tables)
          strictEqual(path.basename(replacement), `.loop-${refreshed.generation}`)
          const entries = yield* fs.readDirectory(replacement)
          deepStrictEqual(entries, ["segments"])
          const excluded = yield* fs.readDirectory(path.join(replacement, "segments"))
          deepStrictEqual(excluded, [])
          assertTrue(!(yield* fs.exists(pinned)))
          const fallback = path.join(directory, "sent", "legacy", "segments")
          yield* fs.makeDirectory(fallback, { recursive: true })
          yield* fs.writeFile(path.join(fallback, `${sha256}.seg`), bytes)
          const restricted = yield* localSegments({ data: directory, tables: replacement })
          const missing = yield* restricted(digestOfSample)
          assertNone(missing)
          const retained = yield* call({
            method: "GET",
            target: Str.replace(generation, refreshed.generation)(briefingPath) + "example/project",
            credential: readToken
          })
          strictEqual(retained.status, 200)
          const retainedBody = yield* Effect.promise(() => retained.text())
          strictEqual(retainedBody, briefingBody)
          if (O.isSome(brief)) {
            const staleBriefing = yield* client.callTool({ tool: brief.value, arguments: subject })
            assertTrue(staleBriefing.isError === true)
            assertTrue(
              A.some(
                staleBriefing.content,
                (part) => part.type === "text" && Str.includes("Restart the MCP server")(part.text)
              )
            )
          }
        })
      )
      const generations = Effect.promise(() => bucket.list({ prefix: "witness/" })).pipe(
        Effect.map((page) => A.dedupe(A.map(page.objects, ({ key }) => A.join(A.take(Str.split("/")(key), 2), "/"))))
      )
      const plain = { url, kept: shelf, messages: said, refused: O.none() }
      /** Rebuild, with something that happens once the evidence was read and before anything is uploaded. */
      const rebuildWhile = Effect.fnUntraced(function* (
        meanwhile: NonNullable<Parameters<typeof publishSharedRebuild>[0]["unheld"]>
      ): Effect.fn.Return<
        Result.Result<void, Effect.Error<typeof meanwhile>>,
        never,
        FileSystem.FileSystem | HttpClient.HttpClient | Path.Path | Scope.Scope
      > {
        const checks = yield* Ref.make(0)
        const unheld = Ref.getAndUpdate(checks, Num.increment).pipe(
          Effect.flatMap((count) => (count === 1 ? meanwhile : Effect.void))
        )
        return yield* publishSharedRebuild({ ...plain, unheld }).pipe(
          Effect.provide([Digest.layerWebCrypto, SecureRandom.layerWebCrypto]),
          Effect.provideService(ConfigProvider.ConfigProvider, rebuildConfig),
          Effect.asVoid,
          Effect.result
        )
      })
      const beforehand = yield* generations
      const beforeHeld = yield* fs.stat(table)
      const running = RebuildStopped.make({ reason: "Synthetic erase at work" })
      const held = yield* running.pipe(Effect.fail, rebuildWhile)
      assertFailure(held, running)
      const whileHeld = yield* generations
      deepStrictEqual(whileHeld, beforehand)
      const afterHeld = yield* fs.stat(table)
      deepStrictEqual(afterHeld.ino, beforeHeld.ino)
      const overtaken = yield* rebuildWhile(publishSharedRebuild(plain).pipe(Effect.asVoid))
      assertFailure(
        overtaken,
        RebuildStopped.make({ reason: "Another build was published meanwhile. Nothing was uploaded. Run this again." })
      )
      const afterOther = yield* generations
      strictEqual(afterOther.length, beforehand.length + 1)
      const forgotten = yield* rebuildWhile(forgetMessages(said))
      assertSuccess(forgotten, undefined)
      const isBack = yield* fs.exists(said)
      assertTrue(!isBack)
      const erased = yield* publishSharedRebuild({
        url,
        kept: shelf,
        messages: said,
        refused: O.none(),
        erase: true
      }).pipe(
        Effect.provide([Digest.layerWebCrypto, SecureRandom.layerWebCrypto]),
        Effect.provideService(ConfigProvider.ConfigProvider, rebuildConfig)
      )
      const cleared = yield* call({
        method: "GET",
        target: Str.replace(generation, erased.generation)(briefingPath) + "example/project",
        credential: readToken
      })
      strictEqual(cleared.status, 404)
      const rotated = fake()
      yield* Effect.promise(() => worker.setOptions(options(rotated)))
      strictEqual((yield* call({ method: "GET", target: list, credential: rebuildSecret })).status, 401)
      strictEqual((yield* call({ method: "GET", target: list, credential: rotated })).status, 200)
      strictEqual((yield* put("still enrolled")).status, 409)
      const revoke = `${url}/writers/${digest}`
      strictEqual((yield* call({ method: "DELETE", target: revoke, credential: token })).status, 401)
      strictEqual((yield* call({ method: "DELETE", target: revoke, credential: admin })).status, 204)
      strictEqual((yield* put("revoked")).status, 401)
      strictEqual((yield* call({ method: "GET", target: witness, credential: readToken })).status, 401)
      yield* fs.rename(path.join(root, "sent", run), folder)
      const rejected = yield* Effect.result(deliver)
      assertFailure(
        rejected,
        TransferStopped.make({
          reason: `The Worker did not acknowledge ${run}/segments/${segment}, or an erase is running; the run stays in the outbox.`
        })
      )
      const pending = yield* fs.readDirectory(path.join(root, "outbox"))
      deepStrictEqual(pending, [run])
      strictEqual((yield* call({ method: "PUT", target: evidence, credential: fake(), body: "unknown" })).status, 401)
    }),
    60_000
  )
})
