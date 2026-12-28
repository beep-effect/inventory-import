/**
 * Invented manifest entries exercise the physical extent of a session erase without touching any store.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { GitHubLogin, MachineName, Sha256 } from "@beep/agent-record-model/Common"
import { ErasedSession, EvidenceSender, Manifest, Segment, Tombstone } from "@beep/agent-record-model/Evidence"
import { RunName } from "@beep/agent-record-model/Ingest"
import type { RefusalsStopped, TransferStopped } from "@beep/agent-record/AgentRecordTool"

import { eraseCommand } from "../src/Erase.command.ts"
import type { SessionEraseChanges, StoredCapture } from "../src/Erase.rules.ts"
import { SessionPlan, eraseSession, partlyStored, planSession, sessionErasePlan } from "../src/Erase.rules.ts"
import { lastWords } from "../src/EraseWords.rules.ts"
import { LocalWorker, eraseStore, onRoute, plantedRun, turnOf, unavailable } from "./support/EraseStore.fixture.ts"
import { saidFailure } from "./support/Processes.fixture.ts"
import { refusedList, refusedSession } from "./support/Refused.fixture.ts"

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

describe("what the store allows for one session", () => {
  const north = "2031-01-01T00-00-00-000Z-000001"

  it("names the senders of runs that have segments and no manifest, each once", () => {
    const partly = partlyStored([
      `evidence/example/one/${north}/manifest.json`,
      `evidence/example/one/${north}/segments/a.seg`,
      "evidence/example/two/later/segments/a.seg",
      "evidence/example/two/later/segments/b.seg",
      "evidence/example/two/last/segments/a.seg",
      "evidence/example/three/receipts-only/receipts.json",
      "witness/example/four/later/segments/a.seg"
    ])
    deepStrictEqual(partly, ["example/two"])
  })

  it.effect(
    "tells a session that is stored from one with several senders, half stored, gone or never seen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const hash = Str.repeat("a", 64)
      const first = yield* segment("sample.jsonl")(hash)
      const one = yield* EvidenceSender.decodeEffect({ person: "example", machine: "one" })
      const two = yield* EvidenceSender.decodeEffect({ person: "example", machine: "two" })
      const run = RunName.make(north)
      const manifest = Manifest.make({
        writer: first.writer,
        createdAt: first.capturedAt,
        segments: [first],
        redactions: []
      })
      const listed = yield* refusedList({ entries: [refusedSession({ sessionId: "gone" })] })
      const scanned = (keys: ReadonlyArray<string>) =>
        HashMap.fromIterable(A.map(keys, (key) => [key, { digest: first.sha256 }] as const))
      const stored = [
        `evidence/example/one/${north}/manifest.json`,
        `evidence/example/one/${north}/segments/${hash}.seg`
      ]
      const half = [...stored, "evidence/example/two/later/segments/b.seg"]
      const from = { sender: one, run, manifest }
      const both = [from, { sender: two, run, manifest }]
      const planned = (input: {
        readonly id: string
        readonly sender?: EvidenceSender
        readonly captures?: ReadonlyArray<StoredCapture>
        readonly keys?: ReadonlyArray<string>
      }) => {
        const { id, sender, captures = [from], keys = stored } = input
        const session = { harness: "ClaudeCode", sessionId: id } as const
        const target = ErasedSession.make(sender === undefined ? session : { ...session, sender })
        return planSession({ target, captures, objects: scanned(keys), listed })
      }

      const ready = planned({ id: "sample", keys: half })
      assertTrue(SessionPlan.$is("Ready")(ready))
      if (SessionPlan.$is("Ready")(ready)) {
        deepStrictEqual(ready.erased.sender, one)
        deepStrictEqual(
          A.map(ready.edits, ({ key }) => key),
          stored
        )
      }
      deepStrictEqual(planned({ id: "sample", keys: [] }), SessionPlan.Unscanned())
      const several = SessionPlan.Several({ senders: ["example/one", "example/two"] })
      deepStrictEqual(planned({ id: "sample", captures: both }), several)
      const three = yield* EvidenceSender.decodeEffect({ person: "example", machine: "three" })
      deepStrictEqual(planned({ id: "sample", captures: both, sender: three }), several)

      const partly = (named: boolean) => SessionPlan.Partly({ senders: ["example/two"], listed: named })
      deepStrictEqual(planned({ id: "gone", keys: half }), partly(true))
      deepStrictEqual(planned({ id: "never", keys: half, sender: two }), partly(false))
      deepStrictEqual(planned({ id: "gone", keys: half, sender: one }), SessionPlan.Gone())
      deepStrictEqual(planned({ id: "gone" }), SessionPlan.Gone())
      deepStrictEqual(planned({ id: "never" }), SessionPlan.Absent())
      deepStrictEqual(planned({ id: "gone", sender: two }), SessionPlan.Absent())
    })
  )

  it.effect(
    "asks for the stored spelling of a login, and never calls a stored session gone for its case",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const hash = Str.repeat("a", 64)
      const back = yield* segment("gone.jsonl")(hash)
      const run = RunName.make(plantedRun)
      const manifest = Manifest.make({
        writer: back.writer,
        createdAt: back.capturedAt,
        segments: [back],
        redactions: []
      })
      const sender = yield* EvidenceSender.decodeEffect({ person: "example", machine: "one" })
      const listed = yield* refusedList({ entries: [refusedSession({ sessionId: "gone" })] })
      const planned = Effect.fnUntraced(function* (input: {
        readonly machine: string
        readonly captures: ReadonlyArray<StoredCapture>
      }): Effect.fn.Return<SessionPlan, S.SchemaError> {
        const typed = yield* EvidenceSender.decodeEffect({ person: "Example", machine: input.machine })
        const target = ErasedSession.make({ harness: "ClaudeCode", sessionId: "gone", sender: typed })
        const objects = HashMap.make([`evidence/example/two/later/segments/${hash}.seg`, { digest: back.sha256 }])
        return planSession({ target, captures: input.captures, objects, listed })
      })
      const stored = yield* planned({ machine: "one", captures: [{ sender, run, manifest }] })
      deepStrictEqual(stored, SessionPlan.Several({ senders: ["example/one"] }))
      const gone = yield* planned({ machine: "one", captures: [] })
      deepStrictEqual(gone, SessionPlan.Gone())
      const partly = yield* planned({ machine: "two", captures: [] })
      deepStrictEqual(partly, SessionPlan.Partly({ senders: ["example/two"], listed: false }))
    })
  )
})

describe("the last words of an erase", () => {
  const says = (text: string) => (words: string) => assertTrue(Str.includes(text)(words))
  const jobs = A.map(["first", "second"], (sessionId) => ({
    target: {
      erased: ErasedSession.make({
        harness: "ClaudeCode",
        sessionId,
        sender: EvidenceSender.make({ person: GitHubLogin.make("example"), machine: MachineName.make("one") })
      }),
      fingerprint: undefined
    },
    request: Sha256.make(Str.repeat("a", 64)),
    named: O.none()
  }))
  const lastly = (last: Parameters<typeof lastWords>[0]["last"]) =>
    lastWords({ kept: "/invented/kept", done: [], gone: jobs, last })

  it("says what the sent copies still hold when the list cannot be read at the end", () => {
    const words = lastly(O.none().pipe(Result.fail))
    says("The list of erased sessions could not be checked at the end.")(words)
    says("Each capturing machine keeps its copy of these sessions under `sent/` in its data folder until")(words)
  })

  it.effect(
    "says it for the listed session too when another one is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = yield* refusedList({ entries: [refusedSession({ sessionId: "first" })] })
      const words = pipe(list, O.some, Result.succeed, lastly)
      says("Session second is not on the list of erased sessions")(words)
      says("The next lines of first are left out on each machine where")(words)
      says("such a machine also removes them from its copies of what it sent, under `sent/`")(words)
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

const needsOne = "Give a reason and either --session, once for each session, or --fingerprint."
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
  | LocalWorker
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
  SecureRandom.layerWebCrypto,
  LocalWorker.layer
)

layer(services)("the erase command", (it) => {
  it.effect(
    "refuses flags given wrongly and a session given as a path, and reads its Worker from --worker or the environment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Needs> {
      const refusals = [
        [["--reason", "fixture cleanup"], needsOne],
        [["--session", "sample", "--reason", " "], needsOne],
        [
          ["--session", "sample", "--fingerprint", fingerprint, "--byte-length", "3", "--reason", "fixture cleanup"],
          needsOne
        ],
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
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | CliError.CliError
      | Config.ConfigError
      | PlatformError.PlatformError
      | RefusalsStopped
      | S.SchemaError
      | TransferStopped,
      Needs
    > {
      const fs = yield* FileSystem.FileSystem
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({
        machine: "one",
        files: [
          { file: "session.jsonl", text: turnOf("session") },
          { file: "keep.jsonl", text: turnOf("keep") }
        ]
      })
      yield* store.plant({ machine: "two", files: [{ file: "session.jsonl", text: turnOf("session") }] })
      const from = (session: string) =>
        ["--session", session, "--person", "example", "--machine", "one", "--reason", "fixture cleanup"] as const

      const unauthorized = yield* store.erase({
        args: from("session"),
        config: { AGENT_RECORD_ERASE: "not-the-erase-credential" }
      })
      assertFailure(
        unauthorized.value,
        stopped("Could not authorize erase. Check the dedicated erase credential and its operator binding.")
      )
      const unchecked = yield* store.erase({
        args: ["--fingerprint", fingerprint, "--byte-length", "3", "--reason", "fixture cleanup"]
      })
      assertFailure(
        unchecked.value,
        stopped("Give --checksum. `bun run beep agents fingerprint` prints it with the hash and the length.")
      )
      const unjournaled = yield* store.keys("erase/")
      strictEqual(unjournaled.length, 0)
      const untouchedList = yield* store.list
      deepStrictEqual(untouchedList, { ids: [], holds: 0 })

      const interrupted = yield* store.erase({
        args: from("session"),
        onTheWay: onRoute({
          method: "PUT",
          path: "/rebuild/current",
          change: ({ request }) => request.pipe(unavailable, Effect.succeed)
        })
      })
      assertFailure(
        interrupted.value,
        stopped("Could not confirm publication of the Witness generation. Check the Worker and retry.")
      )
      assertTrue(
        A.some(interrupted.lines, Str.includes("Machines with the list of erased sessions send nothing until "))
      )
      const pending = yield* store.keys("erase/tombstones/")
      strictEqual(pending.length, 1)
      const held = yield* store.list
      deepStrictEqual(held, { ids: ["session"], holds: 1 })

      const another = yield* store.erase({ args: from("keep") })
      assertFailure(another.value, stopped("Another erase is unfinished. Resume its original command first."))

      // A run that was killed leaves its folder in the kept evidence. The erase names it and leaves it alone.
      const abandoned = `${store.kept}/.run-abandoned`
      yield* fs.makeDirectory(abandoned, { recursive: true })
      const resumed = yield* store.erase({ args: from("session") })
      assertSuccess(resumed.value, undefined)
      const said = yield* A.last(resumed.lines).pipe(Effect.fromOption, Effect.orDie)
      assertTrue(Str.startsWith("Erase complete. Tombstone ")(said))
      assertTrue(
        Str.endsWith(
          " Their next lines are left out on each machine where `bun run beep agents refused` was run for this store." +
            " At its next `bun run beep agents send`, such a machine also removes them from its copies of what it " +
            "sent, under `sent/` in its data folder. Any other machine keeps its copies, and a rebuild with `--data` " +
            "over that folder reads them again. The machine that builds the " +
            "briefings keeps a copy of the evidence under `tables` in its data folder until `bun run beep agents " +
            "build-briefings` runs again." +
            ` Other runs' folders are still in ${store.kept} and may hold copies of what was erased: .run-abandoned. ` +
            "Delete each one by hand once no run is working in it."
        )(said)
      )
      const lifted = yield* store.list
      deepStrictEqual(lifted, { ids: ["session"], holds: 0 })
      const untouched = yield* fs.exists(abandoned)
      assertTrue(untouched)
      const removed = yield* store.hashOf(turnOf("session"))
      const remaining = yield* store.keys("evidence/")
      assertTrue(!A.contains(remaining, `evidence/example/one/${plantedRun}/segments/${removed}.seg`))
      assertTrue(A.contains(remaining, `evidence/example/two/${plantedRun}/segments/${removed}.seg`))
      const proof = yield* store.keys("erase/tombstones/")
      strictEqual(proof.length, 1)
    }),
    120_000
  )
})
