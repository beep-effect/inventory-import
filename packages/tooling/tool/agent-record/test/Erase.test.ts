/**
 * Invented manifest entries exercise the physical extent of a session erase without touching any store.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import * as TestConsole from "effect/testing/TestConsole"

import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import { ErasedSession, EvidenceSender, Manifest, Segment, Tombstone } from "@beep/agent-record-model/Evidence"
import { RunName } from "@beep/agent-record-model/Ingest"
import { UnknownValue } from "@beep/schema/Wire"

import { eraseCommand } from "../src/Erase.command.ts"
import type { SessionEraseChanges } from "../src/Erase.rules.ts"
import { eraseSession, sessionErasePlan } from "../src/Erase.rules.ts"
import { saidFailure } from "./support/Processes.fixture.ts"
import { workerScript } from "./support/Worker.fixture.ts"

const segment = (file: string) => (sha256: string) =>
  Segment.decodeEffect({
    source: { harness: "ClaudeCode", repository: "sample/repo", root: "/invented", capture: { kind: "AppendOnly" } },
    writer: { person: "sample", machine: "fixture", account: { kind: "Unknown" } },
    file,
    sha256,
    cursor: { kind: "Bytes", from: 0, to: 1 },
    size: 1,
    capturedAt: "2031-01-01T00:00:00Z"
  })

const plan = (sessionId: string) => (segments: ReadonlyArray<Segment>) =>
  sessionErasePlan({ target: ErasedSession.make({ harness: "ClaudeCode", sessionId }), segments })

describe("Claude Code session erase selection", () => {
  it.effect(
    "keeps sibling sessions and any bytes they still reference",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const shared = Str.repeat("a", 64)
      const unique = Str.repeat("b", 64)
      const segments = yield* Effect.all(
        [
          segment("run.jsonl")(shared),
          segment("run/subagents/agent-1.jsonl")(unique),
          segment("run/workflows/part.json")(unique),
          segment("run-next.jsonl")(shared),
          segment("other/run.jsonl")(shared)
        ],
        { concurrency: 1 }
      )
      const result = plan("run")(segments)
      expect(A.map(result.retained, (entry) => entry.file)).toEqual(["run-next.jsonl", "other/run.jsonl"])
      expect(result.removed.length).toBe(3)
      expect(result.unreferenced).toEqual([unique])
    })
  )

  it.effect(
    "selects nothing for a path supplied as a session identifier",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const segments = [yield* segment("run/subagents/agent-1.jsonl")(Str.repeat("c", 64))]
      expect(plan("run/subagents/agent-1")(segments).removed).toEqual([])
    })
  )
})

describe("sender-scoped erase transaction", () => {
  it.effect(
    "refuses ambiguity before writes, then removes only the chosen sender's objects",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const unique = Str.repeat("d", 64)
      const shared = Str.repeat("e", 64)
      const first = yield* segment("sample.jsonl")(unique)
      const companion = yield* segment("sample/subagents/a.jsonl")(shared)
      const sibling = yield* segment("sibling.jsonl")(shared)
      const sender = yield* EvidenceSender.decodeEffect({ person: "fixture-a", machine: "north" })
      const other = yield* EvidenceSender.decodeEffect({ person: "fixture-b", machine: "south" })
      const run = RunName.make("2031-01-01T00-00-00-000Z-000001")
      const manifest = Manifest.make({
        writer: first.writer,
        createdAt: first.capturedAt,
        segments: [first, companion, sibling],
        redactions: []
      })
      const captures = [
        { sender, run, manifest },
        { sender: other, run, manifest }
      ]
      const located = (owner: EvidenceSender) => (file: string) =>
        `evidence/${owner.person}/${owner.machine}/${run}/${file}`
      const contents = yield* Manifest.FromJson.encodeEffect(manifest)
      const before = HashMap.fromIterable(
        A.flatMap(captures, (capture) => [
          [located(capture.sender)("manifest.json"), contents] as const,
          [located(capture.sender)(`segments/${unique}.seg`), "invented private bytes"] as const,
          [located(capture.sender)(`segments/${shared}.seg`), "invented shared bytes"] as const
        ])
      )
      let objects = before
      const commit = Effect.fnUntraced(function* (changes: SessionEraseChanges): Effect.fn.Return<void, S.SchemaError> {
        let changed = objects
        for (const update of changes.updates) {
          for (const key of update.blobs) changed = HashMap.remove(changed, key)
          if (O.isNone(update.retained)) changed = HashMap.remove(changed, update.manifestKey)
          else {
            const encoded = yield* Manifest.FromJson.encodeEffect(update.retained.value)
            changed = HashMap.set(changed, update.manifestKey, encoded)
          }
        }
        const record = yield* Tombstone.FromJson.encodeEffect(changes.tombstone)
        objects = HashMap.set(changed, "tombstone", record)
      })
      const erase = (target: ErasedSession) =>
        eraseSession({
          captures,
          target,
          by: first.writer,
          erasedAt: first.capturedAt,
          reason: "fixture cleanup",
          commit
        }).pipe(Effect.result)
      const target = ErasedSession.make({ harness: "ClaudeCode", sessionId: "sample" })
      const refused = yield* erase(target)
      assertFailure(refused, [sender, other])
      expect(objects).toBe(before)
      const erased = yield* erase(ErasedSession.make(Struct.assign(target, { sender })))
      assertSuccess(erased, undefined)
      expect(HashMap.has(objects, located(sender)(`segments/${unique}.seg`))).toBe(false)
      expect(HashMap.has(objects, located(sender)(`segments/${shared}.seg`))).toBe(true)
      expect(HashMap.get(objects, located(other)("manifest.json"))).toEqual(O.some(contents))
      expect(HashMap.has(objects, located(other)(`segments/${unique}.seg`))).toBe(true)
      const kept = yield* objects.pipe(
        HashMap.get(located(sender)("manifest.json")),
        O.getOrElse(() => ""),
        Manifest.FromJson.decodeEffect
      )
      expect(A.map(kept.segments, (entry) => entry.file)).toEqual(["sibling.jsonl"])
      const receipt = yield* objects.pipe(
        HashMap.get("tombstone"),
        O.getOrElse(() => ""),
        Tombstone.FromJson.decodeEffect
      )
      expect(receipt.erased).toEqual(ErasedSession.make(Struct.assign(target, { sender })))
      expect(receipt.objects).toBe(1)
      expect(receipt.by).toEqual(first.writer)
    })
  )
})

/** Run `bun run beep agents erase …` in process, with `config` as its environment. */
const runErase = (input: { readonly args: ReadonlyArray<string>; readonly config: R.ReadonlyRecord<string, string> }) =>
  Command.runWith(eraseCommand, { version: "0.0.0" })(input.args).pipe(
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(input.config)),
    Effect.result,
    Effect.map(saidFailure)
  )

const stopped = (reason: string) => ({ tag: "RebuildStopped", reason })
const fingerprint = Str.repeat("a", 64)
/** An invented secret, and the hashes of its plain form and of the one a transcript stores, by another program. */
const quotedSecret = 'plugh "xyzzy" ☃ quux'
const plainHash = "de501d3e5329a16b924c0590fb2438115769c6b6011f60e8e2215344790c3a1a"
const escapedHash = "ee588185c4d7af20c3005c5c6a21a498b4e64901d26b4086a6b542febd23e85f"
const escapedSecret = 'plugh \\"xyzzy\\" ☃ quux'
const secretReason = (input: { readonly hash: string; readonly length: string; readonly written: string }) =>
  ["--fingerprint", input.hash, "--byte-length", input.length, "--reason", `remove ${input.written} now`] as const
const inReason = "The reason contains the value selected for erasure. Give a reason without the secret."
const notHttps = { tag: "TransferStopped", reason: "Give the Worker HTTPS origin with --worker or in the enrollment." }

type Needs =
  | Command.Environment
  | Digest.Digest
  | SecureRandom.SecureRandom
  | HttpClient.HttpClient
  | FileSystem.FileSystem
  | Scope.Scope

const services = Layer.mergeAll(
  NodeServices.layer,
  FetchHttpClient.layer,
  Digest.layerWebCrypto,
  SecureRandom.layerWebCrypto
)

layer(services)("the erase command", (it) => {
  it.effect(
    "refuses flags given wrongly and a session given as a path, and reads its Worker from --worker or the environment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Needs> {
      const refusals = [
        [["--reason", "fixture cleanup"], "Give a reason and exactly one of --session or --fingerprint."],
        [["--session", "sample", "--reason", " "], "Give a reason and exactly one of --session or --fingerprint."],
        [
          ["--session", "sample", "--person", "example", "--reason", "fixture cleanup"],
          "Use --person and --machine together for a session erase."
        ],
        [
          ["--fingerprint", fingerprint, "--reason", "fixture cleanup"],
          "A fingerprint erase requires its original UTF-8 --byte-length."
        ],
        [
          ["--fingerprint", fingerprint, "--byte-length", "3", "--harness", "codex", "--reason", "fixture cleanup"],
          "Use --harness only with --session."
        ],
        [
          ["--session", "sample", "--checksum", "8c03", "--reason", "fixture cleanup"],
          "Use --checksum only with --fingerprint."
        ],
        [
          ["--session", "../escape", "--reason", "fixture cleanup"],
          "Give a session identifier without a path or a file ending."
        ],
        [
          ["--session", "..", "--reason", "fixture cleanup"],
          "Give a session identifier without a path or a file ending."
        ],
        [
          ["--session", "sample.jsonl", "--reason", "fixture cleanup"],
          "Give a session identifier without a path or a file ending."
        ],
        [
          ["--session", "two words", "--reason", "fixture cleanup"],
          "Give a session identifier without a path or a file ending."
        ],
        [secretReason({ hash: plainHash, length: "22", written: quotedSecret }), inReason],
        [secretReason({ hash: escapedHash, length: "24", written: quotedSecret }), inReason],
        [secretReason({ hash: plainHash, length: "22", written: escapedSecret }), inReason],
        [secretReason({ hash: plainHash, length: "22", written: `the "old" ${escapedSecret}` }), inReason]
      ] as const
      for (const [args, reason] of refusals) {
        const refused = yield* runErase({ args, config: {} })
        assertFailure(refused, stopped(reason))
      }
      const flagged = yield* runErase({
        args: ["--session", "sample", "--harness", "codex", "--worker", "http://example.test", "--reason", "cleanup"],
        config: {}
      })
      assertFailure(flagged, notHttps)
      const configured = yield* runErase({
        args: ["--session", "sample", "--person", "example", "--machine", "one", "--reason", "fixture cleanup"],
        config: { AGENT_RECORD_WORKER: "http://example.test" }
      })
      assertFailure(configured, notHttps)
    })
  )

  it.effect(
    "journals a chosen sender's session erase, refuses another while it is unfinished, and resumes it to completion",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | PlatformError.PlatformError, Needs> {
      const fs = yield* FileSystem.FileSystem
      const digest = yield* Digest.Digest
      const home = yield* fs.makeTempDirectoryScoped()
      const script = yield* workerScript
      const eraseToken = "synthetic-erase-credential"
      const rebuildToken = "synthetic-rebuild-credential"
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
                  AGENT_RECORD_ADMIN: "synthetic-admin",
                  AGENT_RECORD_ERASE: eraseToken,
                  AGENT_RECORD_REBUILD: rebuildToken,
                  AGENT_LOOP: "synthetic-loop",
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
        `{"type":"user","sessionId":"${id}","timestamp":"${capturedAt}","message":{"content":"invented"}}\n`
      const plant = Effect.fnUntraced(function* (input: {
        readonly machine: string
        readonly files: ReadonlyArray<{ readonly file: string; readonly text: string }>
      }): Effect.fn.Return<void, S.SchemaError> {
        const where = `evidence/example/${input.machine}/${run}`
        const segments = yield* Effect.forEach(
          input.files,
          (entry) => {
            const bytes = new TextEncoder().encode(entry.text)
            return digest.digestHex(Digest.sha256, bytes).pipe(
              Effect.tap((sha256) => Effect.promise(() => bucket.put(`${where}/segments/${sha256}.seg`, bytes))),
              Effect.map((sha256) => ({
                source,
                writer,
                capturedAt,
                file: entry.file,
                size: bytes.length,
                sha256,
                cursor: { kind: "Bytes", from: 0, to: bytes.length }
              }))
            )
          },
          { concurrency: 1 }
        )
        const text = yield* UnknownValue.FromJson.encodeEffect({
          writer,
          createdAt: capturedAt,
          redactions: [],
          segments
        })
        yield* Effect.promise(() => bucket.put(`${where}/manifest.json`, text))
      })
      yield* plant({
        machine: "one",
        files: [
          { file: "session.jsonl", text: line("session") },
          { file: "keep.jsonl", text: line("keep") }
        ]
      })
      yield* plant({ machine: "two", files: [{ file: "session.jsonl", text: line("session") }] })
      const config = {
        HOME: home,
        AGENT_RECORD_WORKER: url,
        AGENT_RECORD_ERASE: eraseToken,
        AGENT_RECORD_REBUILD: rebuildToken
      }
      const chosen = ["--session", "session", "--person", "example", "--machine", "one", "--reason", "fixture cleanup"]

      const unauthorized = yield* runErase({
        args: chosen,
        config: { ...config, AGENT_RECORD_ERASE: "not-the-erase-credential" }
      })
      assertFailure(
        unauthorized,
        stopped("Could not authorize erase. Check the dedicated erase credential and its operator binding.")
      )
      const unchecked = yield* runErase({
        args: ["--fingerprint", fingerprint, "--byte-length", "3", "--reason", "fixture cleanup"],
        config
      })
      assertFailure(
        unchecked,
        stopped("Give --checksum. `bun run beep agents fingerprint` prints it with the hash and the length.")
      )
      const unjournaled = yield* keys("erase/")
      strictEqual(unjournaled.length, 0)

      yield* Effect.promise(() => bucket.put("fixture/fail-publish", "once"))
      const interrupted = yield* runErase({ args: chosen, config })
      assertFailure(
        interrupted,
        stopped("Could not confirm publication of the Witness generation. Check the Worker and retry.")
      )
      const pending = yield* keys("erase/tombstones/")
      strictEqual(pending.length, 1)

      const another = yield* runErase({
        args: ["--session", "keep", "--person", "example", "--machine", "one", "--reason", "fixture cleanup"],
        config
      })
      assertFailure(another, stopped("Another erase is unfinished. Resume its original command first."))

      // A run that was killed leaves its folder in the kept evidence. The erase names it and leaves it alone.
      const kept = `${home}/.cache/agent-record/evidence/${Str.replaceAll(":", "_")(new URL(url).host)}`
      const abandoned = `${kept}/.run-abandoned`
      yield* fs.makeDirectory(abandoned, { recursive: true })
      const resumed = yield* runErase({ args: chosen, config })
      assertSuccess(resumed, undefined)
      const printed = yield* TestConsole.logLines
      const said = A.findLast(printed, (line) => P.isString(line) && Str.startsWith("Erase complete. Tombstone ")(line))
      const text = yield* said.pipe(O.filter(P.isString), Effect.fromOption, Effect.orDie)
      assertTrue(
        Str.endsWith(
          " Each capturing machine still keeps what it sent under `sent/` in its data folder, and nothing removes that " +
            "copy: a rebuild with `--data` over that folder reads it again." +
            ` Other runs' folders are still in ${kept} and may hold copies of what was erased: .run-abandoned. ` +
            "Delete each one by hand once no run is working in it."
        )(text)
      )
      const untouched = yield* fs.exists(abandoned)
      assertTrue(untouched)
      const removed = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(line("session")))
      const remaining = yield* keys("evidence/")
      assertTrue(!A.contains(remaining, `evidence/example/one/${run}/segments/${removed}.seg`))
      assertTrue(A.contains(remaining, `evidence/example/two/${run}/segments/${removed}.seg`))
      const proof = yield* keys("erase/tombstones/")
      strictEqual(proof.length, 1)
    }),
    120_000
  )
})
