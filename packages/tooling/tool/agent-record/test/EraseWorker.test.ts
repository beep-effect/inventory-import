/**
 * Exercise the public CLI, an emulated ingest Worker and real Parquet using only invented records. The loop's replay
 * candidates are invented too: an erase deletes the ones cut from what it removed, and the loop's door keeps none of
 * them again.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { DuckDBInstance } from "@duckdb/node-api"
import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import { Tombstone } from "@beep/agent-record-model/Evidence"
import { ReplayCandidate, candidateKey } from "@beep/agent-record-model/ReplayCandidate"
import { UnknownValue } from "@beep/schema/Wire"

import { checksumOf } from "../src/RollingChecksum.rules.ts"
import { packSegment } from "../src/SegmentBytes.rules.ts"
import { listReference, refusedText } from "./support/Refused.fixture.ts"
import { workerScript } from "./support/Worker.fixture.ts"

const bytesOf = (text: string) => new TextEncoder().encode(text)
const digest = (bytes: Uint8Array<ArrayBuffer>) =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", bytes)).pipe(
    Effect.map((value) => Hex.encode(new Uint8Array(value)))
  )
/** The checksum of a text as the command line takes it. */
const checksumFlag = (text: string) => pipe(checksumOf(bytesOf(text)).toString(16), Str.padStart(4, "0"))
const fake = () => Hex.encode(crypto.getRandomValues(new Uint8Array(32)))
/** A stand-in for the `op` command, which keeps one item with one field in a file of the home folder. */
const opProgram = `#!/usr/bin/env bun
const item = Bun.file(Bun.env.HOME + "/item.json")
const asked = Bun.argv.slice(2, 4).join(" ")
if (asked === "item edit") await Bun.write(item, await Bun.stdin.text())
else if (asked === "item get") await Bun.write(Bun.stdout, await item.text())
else if (asked === "read --no-newline") await Bun.write(Bun.stdout, (await item.json()).fields[0].value)
else process.exit(1)
`

layer(NodeServices.layer)("erase on private local R2", (it) => {
  it.effect(
    "erases a chosen sender and a split UTF-8 secret through the CLI and rebuilds the surviving session",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError | S.SchemaError | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const script = yield* workerScript
      const admin = fake()
      const erase = fake()
      const rebuild = fake()
      const loop = fake()
      const worker = yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new Miniflare(
              convertV4MiniflareOptions({
                modules: [
                  {
                    type: "ESModule",
                    path: "fixture.mjs",
                    contents: `
                    import ingest from "./ingest.mjs"
                    export default {
                      async fetch(request, env) {
                        if (request.method === "PUT" && new URL(request.url).pathname === "/rebuild/current" && await env.EVIDENCE.head("fixture/fail-publish")) {
                          await env.EVIDENCE.delete("fixture/fail-publish")
                          return new Response(null, {status: 503})
                        }
                        return ingest.fetch(request, env)
                      }
                    }`
                  },
                  { type: "ESModule", path: "ingest.mjs", contents: script }
                ],
                compatibilityDate: "2026-11-01",
                compatibilityFlags: ["nodejs_compat"],
                r2Buckets: ["EVIDENCE"],
                bindings: {
                  AGENT_RECORD_ADMIN: admin,
                  AGENT_RECORD_ERASE: erase,
                  AGENT_RECORD_REBUILD: rebuild,
                  AGENT_LOOP: loop,
                  ERASE_PERSON: "operator",
                  ERASE_MACHINE: "control"
                }
              })
            )
        ),
        (mf) => Effect.promise(() => mf.dispose())
      )
      const url = (yield* Effect.promise(() => worker.ready)).origin
      const bucket = yield* Effect.promise(() => worker.getR2Bucket("EVIDENCE"))
      const keys = (prefix: string) =>
        Effect.promise(() => bucket.list({ prefix })).pipe(
          Effect.map((page) => A.map(page.objects, (entry) => entry.key))
        )
      for (const token of [admin, rebuild, fake()]) {
        const reply = yield* Effect.promise(() =>
          worker.dispatchFetch(`${url}/erase`, { headers: R.singleton("Authorization", `Bearer ${token}`) })
        )
        strictEqual(reply.status, 401)
      }
      const run = "2031-01-01T00-00-00-000Z-000001"
      const capturedAt = "2031-01-01T00:00:00Z"
      const writer = { person: "invented", machine: "untrusted", account: { kind: "Unknown" } }
      const source = {
        harness: "ClaudeCode",
        repository: "example/project",
        root: "/invented",
        capture: { kind: "AppendOnly" }
      }
      const line = (id: string) =>
        bytesOf(`{"type":"user","sessionId":"${id}","timestamp":"${capturedAt}","message":{"content":"invented"}}\n`)
      const plant = Effect.fnUntraced(function* (input: {
        readonly machine: string
        readonly files: ReadonlyArray<{
          readonly file: string
          readonly bytes: Uint8Array<ArrayBuffer>
          readonly from: number
          /** What is stored for the bytes, when they are kept compressed. */
          readonly stored?: Uint8Array<ArrayBuffer>
        }>
      }): Effect.fn.Return<void, S.SchemaError> {
        const where = `evidence/example/${input.machine}/${run}`
        const entries = yield* Effect.forEach(
          input.files,
          ({ stored, ...file }) =>
            digest(stored ?? file.bytes).pipe(
              Effect.flatMap((sha256) =>
                Effect.promise(() => bucket.put(`${where}/segments/${sha256}.seg`, stored ?? file.bytes)).pipe(
                  Effect.as({
                    source,
                    writer,
                    capturedAt,
                    file: file.file,
                    size: file.bytes.length,
                    sha256,
                    cursor: { kind: "Bytes", from: file.from, to: file.from + file.bytes.length } as const
                  })
                )
              )
            ),
          { concurrency: 1 }
        )
        const text = yield* UnknownValue.FromJson.encodeEffect({
          writer,
          createdAt: capturedAt,
          redactions: [],
          segments: entries
        })
        yield* Effect.promise(() => bucket.put(`${where}/manifest.json`, text))
      })
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const home = yield* fs.makeTempDirectoryScoped()
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const programs = yield* Config.String("PATH")
      yield* fs.makeDirectory(`${home}/bin`)
      yield* fs.writeFileString(`${home}/bin/op`, opProgram)
      yield* fs.chmod(`${home}/bin/op`, 0o755)
      const cmd = (args: ReadonlyArray<string>) =>
        ChildProcess.make("bun", ["run", "beep", "agents", ...args], {
          cwd: path.resolve(import.meta.dirname, "../../../../.."),
          extendEnv: true,
          env: {
            HOME: home,
            PATH: `${home}/bin:${programs}`,
            AGENT_RECORD_WORKER: url,
            AGENT_RECORD_REBUILD: rebuild,
            AGENT_RECORD_ERASE: erase,
            AGENT_RECORD_ERASE_PAUSE: "0 millis"
          }
        })
      const db = yield* Effect.acquireRelease(
        Effect.promise(() => DuckDBInstance.create(":memory:")),
        (db) => Effect.sync(() => db.closeSync())
      )
      const connection = yield* Effect.acquireRelease(
        Effect.promise(() => db.connect()),
        (conn) => Effect.sync(() => conn.closeSync())
      )
      const common = { file: "session.jsonl", bytes: line("session"), from: 0 }
      const keep = { file: "keep.jsonl", bytes: line("keep"), from: 0 }
      const secret = "invented-☃-é"
      // Erased last, from a file that has lost its middle range to the erase of the first.
      const second = "also-invented-ü"
      const holed = [bytesOf("invented beginning\n"), bytesOf(`${secret} middle\n`), bytesOf(`${second} end\n`)]
      const body = bytesOf(`before-${secret}-after`)
      const cut = bytesOf("before-invented-").length + 1
      const left = body.subarray(0, cut)
      const right = body.subarray(cut)
      const [leftStored, rightStored] = [new Uint8Array(packSegment(left)), new Uint8Array(packSegment(right))]
      const spawnEvents = (children: ReadonlyArray<string>) =>
        bytesOf(
          A.join(
            [
              `{"type":"assistant","timestamp":"${capturedAt}","message":{"content":[{"type":"tool_use","name":"Workflow","id":"w"}]}}`,
              ...A.map(
                children,
                (child) =>
                  `{"type":"progress","parentToolUseID":"w","timestamp":"${capturedAt}","data":{"type":"workflow_agent","agentId":"${child}","state":"start"}}`
              )
            ],
            "\n"
          ) + "\n"
        )
      const oneFiles = [
        common,
        keep,
        { ...common, from: common.bytes.length, bytes: spawnEvents(["a", "b", "b", "conflict"]) },
        { ...keep, from: keep.bytes.length, bytes: spawnEvents(["conflict"]) },
        { file: "session/subagents/agent-a.jsonl", from: 0, bytes: line("a") },
        { file: "session/subagents/workflows/wf_x/agent-b.jsonl", from: 0, bytes: line("b") },
        { file: "session/subagents/agent-conflict.jsonl", from: 0, bytes: line("conflict") },
        { file: "missing/workflows/wf_x.json", from: 0, bytes: bytesOf("ab") },
        { file: "missing/workflows/wf_x.json", from: 2, bytes: bytesOf("cd") }
      ]
      yield* plant({ machine: "one", files: oneFiles })
      yield* plant({
        machine: "two",
        files: [
          common,
          { file: "embedded.jsonl", bytes: body, from: 0 },
          ...A.makeBy(12, (n) => ({ file: `embedded-${n}.jsonl`, bytes: bytesOf(`${n}-${secret}`), from: 0 })),
          { file: "split.jsonl", bytes: left, stored: leftStored, from: 0 },
          { file: "split.jsonl", bytes: right, stored: rightStored, from: cut },
          ...A.map(holed, (bytes, at) => ({
            file: "holed.jsonl",
            bytes,
            from: A.reduce(A.take(holed, at), 0, (sum, earlier) => sum + earlier.length)
          }))
        ]
      })
      const claimRows = Effect.fnUntraced(function* (): Effect.fn.Return<
        ReadonlyArray<ReadonlyArray<unknown>>,
        PlatformError.PlatformError,
        Scope.Scope
      > {
        const pointer = yield* Effect.promise(() => bucket.get("witness/current"))
        assertTrue(pointer !== null)
        const generation = yield* Effect.promise(() => pointer.text())
        const parts = yield* keys(`witness/${generation}/claim/`)
        if (A.isReadonlyArrayEmpty(parts)) return []
        const directory = yield* fs.makeTempDirectoryScoped({ directory: home })
        for (const [index, key] of parts.entries()) {
          const obj = yield* Effect.promise(() => bucket.get(key))
          assertTrue(obj !== null)
          const bytes = yield* Effect.promise(() => obj.arrayBuffer())
          yield* fs.writeFile(path.join(directory, `${index}.parquet`), new Uint8Array(bytes))
        }
        const query = yield* Effect.promise(() =>
          connection.runAndReadAll(
            'SELECT kind, "left".session.sessionId, "left".writer.machine, "right".session.sessionId, "right".writer.machine, rule.name, rule.version::INTEGER, trust, len(evidence)>0 FROM read_parquet(?) ORDER BY 1,2',
            [path.join(directory, "*.parquet")]
          )
        )
        return query.getRows()
      })
      const expectedClaims = [
        ["PartOf", "a", "one", "session", "one", "claude-code.companion-path", 1, "Derived", true],
        ["PartOf", "b", "one", "session", "one", "claude-code.companion-path", 1, "Derived", true],
        ["SameRun", "session", "one", "session", "two", "claude-code.session-and-shared-segment", 1, "Derived", true],
        ["SpawnedBy", "a", "one", "session", "one", "claude-code.recorded-child", 1, "Recorded", true],
        ["SpawnedBy", "b", "one", "session", "one", "claude-code.recorded-child", 1, "Recorded", true]
      ]
      for (const _attempt of [1, 2]) {
        const report = yield* spawner.string(cmd(["rebuild"]))
        assertTrue(Str.includes("2 sub-agent or workflow files without a resolved parent")(report))
        const actual = yield* claimRows()
        deepStrictEqual(actual, expectedClaims)
      }
      const surviving = A.filter(oneFiles, (entry) => entry.file !== "session/subagents/agent-a.jsonl")
      yield* plant({ machine: "one", files: surviving })
      const childDigest = yield* digest(line("a"))
      yield* Effect.promise(() => bucket.delete(`evidence/example/one/${run}/segments/${childDigest}.seg`))
      const reduced = yield* spawner.string(cmd(["rebuild"]))
      assertTrue(Str.includes("Wrote 3 claims")(reduced))
      const remainingClaims = yield* claimRows()
      deepStrictEqual(
        remainingClaims,
        A.filter(expectedClaims, (row) => row[1] !== "a")
      )
      const earlier = yield* keys("witness/")
      assertTrue(earlier.length > 1)
      const caseOf = (input: {
        readonly sessionId: string
        readonly merge: string
        readonly bytes: Uint8Array<ArrayBuffer>
      }) =>
        digest(input.bytes).pipe(
          Effect.map((sha256): ReplayCandidate.Encoded => ({
            repository: "example/project",
            session: { harness: "ClaudeCode", sessionId: input.sessionId },
            merge: Str.repeat(input.merge, 40),
            failure: { kind: "Reverted", by: Str.repeat("f", 40) },
            segments: [sha256],
            transcript: "PLANTED-MARKER-e5a1",
            cutBy: "replay-cut@1"
          }))
        )
      const plantCase = Effect.fnUntraced(function* (
        row: ReplayCandidate.Encoded
      ): Effect.fn.Return<string, S.SchemaError> {
        const candidate = yield* ReplayCandidate.decodeEffect(row)
        const key = candidateKey(candidate)
        const text = yield* UnknownValue.FromJson.encodeEffect(row)
        yield* Effect.promise(() => bucket.put(key, text))
        return key
      })
      const putThroughLoop = Effect.fnUntraced(function* (
        row: ReplayCandidate.Encoded
      ): Effect.fn.Return<unknown, S.SchemaError> {
        const body = yield* UnknownValue.FromJson.encodeEffect(row)
        const reply = yield* Effect.promise(() =>
          worker.dispatchFetch(`${url}/loop/candidate`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${loop}`, "content-type": "application/json" },
            body
          })
        )
        return yield* Effect.promise(() => reply.json())
      })
      const sessionCase = yield* caseOf({ sessionId: "session", merge: "1", bytes: common.bytes })
      const secretCase = yield* caseOf({ sessionId: "keep", merge: "2", bytes: body })
      const keptCase = yield* caseOf({ sessionId: "keep", merge: "3", bytes: keep.bytes })
      yield* plantCase(sessionCase)
      const secretKey = yield* plantCase(secretCase)
      const keptKey = yield* plantCase(keptCase)
      const before = yield* keys("evidence/")
      const emptyList = yield* refusedText({ entries: [] })
      const item = yield* UnknownValue.FromJson.encodeEffect({ fields: [{ id: "list", value: emptyList }] })
      yield* fs.writeFileString(`${home}/item.json`, item)
      const setUp = yield* spawner.exitCode(cmd(["refused", "--worker", url, "--reference", listReference]))
      strictEqual(setUp, 0)
      const ambiguous = yield* spawner.exitCode(cmd(["erase", "--session", "session", "--reason", "fixture cleanup"]))
      assertTrue(ambiguous !== 0)
      const stillThere = yield* keys("evidence/")
      deepStrictEqual(stillThere, before)
      const noWrites = yield* keys("erase/")
      deepStrictEqual(noWrites, [])
      const stillEmpty = yield* fs.readFileString(`${home}/item.json`)
      assertTrue(!Str.includes("sessionId")(stillEmpty))
      const chosen = cmd([
        "erase",
        "--session",
        "session",
        "--person",
        "example",
        "--machine",
        "one",
        "--reason",
        "fixture cleanup"
      ])
      yield* Effect.promise(() => bucket.put("fixture/fail-publish", "once"))
      const interrupted = yield* spawner.exitCode(chosen)
      assertTrue(interrupted !== 0)
      const pendingProof = yield* keys("erase/tombstones/")
      strictEqual(pendingProof.length, 1)
      const summary = yield* spawner.string(chosen)
      assertTrue(Str.includes("Erase complete")(summary))
      assertTrue(Str.includes("Their next lines are left out on each machine")(summary))
      const listed = yield* fs.readFileString(`${home}/item.json`)
      assertTrue(Str.includes("sessionId")(listed))
      // The rest erases a secret, which needs no list.
      yield* fs.remove(`${home}/.config/agent-record/refused`, { recursive: true })
      const afterEraseClaims = yield* claimRows()
      deepStrictEqual(afterEraseClaims, [])
      const removed = yield* digest(common.bytes)
      const afterSession = yield* keys("evidence/")
      assertTrue(!A.contains(afterSession, `evidence/example/one/${run}/segments/${removed}.seg`))
      assertTrue(A.contains(afterSession, `evidence/example/two/${run}/segments/${removed}.seg`))
      const proof = yield* keys("erase/tombstones/")
      strictEqual(proof.length, 1)
      const stored = yield* Effect.promise(() => bucket.get(proof[0] ?? "missing"))
      assertTrue(stored !== null)
      const tombstone = yield* Effect.promise(() => stored.text()).pipe(Effect.flatMap(Tombstone.FromJson.decodeEffect))
      const onWire = yield* Tombstone.encodeEffect(tombstone)
      deepStrictEqual(onWire.erased, {
        kind: "Session",
        harness: "ClaudeCode",
        sessionId: "session",
        sender: { person: "example", machine: "one" }
      })
      strictEqual(tombstone.by.person, "operator")
      strictEqual(tombstone.candidates, 1)
      const afterSessionErase = yield* keys("loop/")
      deepStrictEqual(afterSessionErase, A.sort([secretKey, keptKey], Str.Order))
      const sessionAgain = yield* putThroughLoop(sessionCase)
      strictEqual(sessionAgain, "Erased")
      const afterSessionPut = yield* keys("loop/")
      deepStrictEqual(afterSessionPut, A.sort([secretKey, keptKey], Str.Order))
      const fp = yield* digest(bytesOf(secret))
      const fingerprintCommand = cmd([
        "erase",
        "--fingerprint",
        fp,
        "--byte-length",
        String(bytesOf(secret).length),
        "--checksum",
        checksumFlag(secret),
        "--reason",
        "synthetic missed redaction"
      ])
      const orphan = bytesOf("unscanned boundary")
      const orphanKey = `evidence/example/two/${run}/segments/${yield* digest(orphan)}.seg`
      yield* Effect.promise(() => bucket.put(orphanKey, orphan))
      const inventoryBefore = yield* keys("")
      assertTrue((yield* spawner.exitCode(fingerprintCommand)) !== 0)
      const inventoryAfter = yield* keys("")
      deepStrictEqual(inventoryAfter, inventoryBefore)
      yield* Effect.promise(() => bucket.delete(orphanKey))
      const byFingerprint = yield* spawner.string(fingerprintCommand)
      assertTrue(Str.includes("Erase complete")(byFingerprint))
      const remaining = yield* keys("evidence/")
      for (const piece of [leftStored, rightStored, body]) {
        const hash = yield* digest(piece)
        assertTrue(A.contains(before, `evidence/example/two/${run}/segments/${hash}.seg`))
        assertTrue(!A.contains(remaining, `evidence/example/two/${run}/segments/${hash}.seg`))
      }
      const last = yield* keys("witness/")
      assertTrue(A.every(earlier, (key) => key === "witness/current" || !A.contains(last, key)))
      for (const scope of ["shared", "repository"]) {
        const partitions = A.filter(
          last,
          (key) => Str.includes("/session/date=")(key) && Str.includes("/reader/")(key) === (scope === "repository")
        )
        const folder = path.join(home, scope)
        yield* fs.makeDirectory(folder)
        for (const [index, part] of partitions.entries()) {
          const parquet = yield* Effect.promise(() => bucket.get(part))
          assertTrue(parquet !== null)
          const data = yield* Effect.promise(() => parquet.arrayBuffer())
          yield* fs.writeFile(path.join(folder, `${index}.parquet`), new Uint8Array(data))
        }
        const rows = yield* Effect.promise(() =>
          connection.runAndReadAll(
            "SELECT session.sessionId, writer.machine, root, file FROM read_parquet(?) ORDER BY 1",
            [path.join(folder, "*.parquet")]
          )
        )
        deepStrictEqual(rows.getRows(), [
          ["keep", "one", "/invented", "keep.jsonl"],
          ["session", "two", "/invented", "session.jsonl"]
        ])
      }
      const tombstones = yield* keys("erase/tombstones/")
      strictEqual(tombstones.length, 2)
      const secretProof = A.filter(tombstones, (key) => !A.contains(proof, key))
      const secretStored = yield* Effect.promise(() => bucket.get(secretProof[0] ?? "missing"))
      assertTrue(secretStored !== null)
      const secretTombstone = yield* Effect.promise(() => secretStored.text()).pipe(
        Effect.flatMap(Tombstone.FromJson.decodeEffect)
      )
      strictEqual(secretTombstone.candidates, 1)
      const afterSecretErase = yield* keys("loop/")
      deepStrictEqual(afterSecretErase, [keptKey])
      const secretAgain = yield* putThroughLoop(secretCase)
      strictEqual(secretAgain, "Erased")
      const keptAgain = yield* putThroughLoop(keptCase)
      strictEqual(keptAgain, "AlreadyStored")
      const afterSecretPut = yield* keys("loop/")
      deepStrictEqual(afterSecretPut, [keptKey])
      const secondPrint = yield* digest(bytesOf(second))
      const pastTheHole = yield* spawner.string(
        cmd([
          "erase",
          "--fingerprint",
          secondPrint,
          "--byte-length",
          String(bytesOf(second).length),
          "--checksum",
          checksumFlag(second),
          "--reason",
          "a second missed redaction"
        ])
      )
      assertTrue(Str.includes("Erase complete")(pastTheHole))
      assertTrue(Str.includes("Passed 1 hole in captured files")(pastTheHole))
      assertTrue(Str.includes("The files: example/two holed.jsonl.")(pastTheHole))
      assertTrue(Str.includes("This covers only what is stored now.")(pastTheHole))
      const [beginning, , ending] = yield* Effect.forEach(holed, digest, { concurrency: 1 })
      const afterSecond = yield* keys("evidence/")
      assertTrue(A.contains(afterSecond, `evidence/example/two/${run}/segments/${beginning}.seg`))
      assertTrue(!A.contains(afterSecond, `evidence/example/two/${run}/segments/${ending}.seg`))
    }),
    180_000
  )
})
