/**
 * The replay cut keeps one candidate for each failed merge with one linked session, counts every merge it could not
 * cut with its reason, and writes nothing new on a second run. Every session here is invented: its text is a planted
 * marker, and the record is a temporary folder.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import type { CandidateStoreFailed } from "@beep/agent-record-model/AgentRecord"
import { CandidateStore, layerMemory } from "@beep/agent-record-model/CandidateStore"
import { RepositoryName } from "@beep/agent-record-model/Common"
import { ObjectKey } from "@beep/agent-record-model/Evidence"
import { WitnessSession } from "@beep/agent-record-model/Witness"
import type { RebuildStopped, TransferStopped, ViewStopped } from "@beep/agent-record/AgentRecordTool"
import { LocalEnrollment } from "@beep/agent-record/LocalEnrollment"
import { UnknownValue } from "@beep/schema/Wire"

import { openParquet, writePartition } from "../src/Parquet.task.ts"
import {
  CutSummary,
  FailedMerge,
  cutFailedMerges,
  cutLines,
  localSegments,
  replayCandidates,
  weeklyReplayCandidates
} from "../src/ReplayCut.task.ts"
import { packSegment } from "../src/SegmentBytes.rules.ts"
import { answerOf, effectfulSpawner, scriptedSpawner } from "./support/Processes.fixture.ts"

const marker = "PLANTED-MARKER-c41e"
const unknown = { kind: "Unknown" } as const
const settings = {
  modelAsked: unknown,
  modelAnswered: unknown,
  effort: unknown,
  ultracode: unknown,
  fastMode: unknown,
  harnessVersion: unknown,
  route: unknown
}
const commit = (digit: string) => Str.repeat(digit, 40)

const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto, layerMemory)

layer(services)("the replay cut", (it) => {
  it.effect(
    "cuts each failed merge once, says why the rest were not cut, and adds nothing on a second run",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError | CandidateStoreFailed,
      FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest | CandidateStore
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const digest = yield* Digest.Digest
      const data = yield* fs.makeTempDirectoryScoped()
      const segments = path.join(data, "sent", "run-1", "segments")
      yield* fs.makeDirectory(segments, { recursive: true })
      const keep = Effect.fnUntraced(function* (
        bytes: Uint8Array
      ): Effect.fn.Return<string, PlatformError.PlatformError> {
        const sha256 = yield* digest.digestHex(Digest.sha256, bytes)
        yield* fs.writeFile(path.join(segments, `${sha256}.seg`), bytes)
        return sha256
      })
      const asked = `{"type":"user","text":"${marker}"}\n`
      const answered = `{"type":"assistant","text":"done"}\n`
      // The first was stored before segments were compressed, the second after.
      const first = yield* keep(new TextEncoder().encode(asked))
      const second = yield* keep(packSegment(new TextEncoder().encode(answered)))
      const tampered = yield* keep(new TextEncoder().encode("original"))
      yield* fs.writeFileString(path.join(segments, `${tampered}.seg`), "changed")
      const absent = Str.repeat("e", 64)
      const sessionOf = (input: { readonly sessionId: string; readonly evidence: ReadonlyArray<string> }) => ({
        kind: "session",
        session: { harness: "ClaudeCode", sessionId: input.sessionId },
        writer: { person: "octocat", machine: "invented", account: unknown },
        repository: "example/widgets",
        worktree: unknown,
        branch: { kind: "Known", value: "topic" },
        settings,
        startedAt: "2031-01-01T00:00:00.000Z",
        parsedBy: "claude-code@1",
        evidence: input.evidence
      })
      const good = sessionOf({ sessionId: "s-good", evidence: [first, second] })
      const missing = sessionOf({ sessionId: "s-missing", evidence: [absent] })
      const corrupt = sessionOf({ sessionId: "s-corrupt", evidence: [tampered] })
      const failed = yield* Effect.forEach(
        [
          { merge: commit("1"), failure: { kind: "Reworked", by: [commit("9")], lines: 4 }, sessions: [good] },
          { merge: commit("2"), failure: { kind: "Reverted", by: commit("8") }, sessions: [missing] },
          { merge: commit("3"), failure: { kind: "Reverted", by: commit("7") }, sessions: [corrupt] },
          { merge: commit("4"), failure: { kind: "Reverted", by: commit("6") }, sessions: [good, missing] }
        ],
        (row) => FailedMerge.decodeUnknownEffect(row),
        { concurrency: 1 }
      )
      const repository = yield* RepositoryName.decodeEffect("example/widgets")
      const read = yield* localSegments({ data })
      const once = yield* cutFailedMerges({ repository, failed, read })
      expect(once.written).toBe(1)
      expect(once.alreadyStored).toBe(0)
      expect(A.map(once.uncut, (row) => [row.merge, row.reason])).toEqual([
        [commit("2"), "SegmentsMissing"],
        [commit("3"), "DigestMismatch"],
        [commit("4"), "SeveralSessions"]
      ])
      const again = yield* cutFailedMerges({ repository, failed, read })
      expect(again.written).toBe(0)
      expect(again.alreadyStored).toBe(1)

      const store = yield* CandidateStore
      const keys = yield* store.keys(repository)
      expect(keys.length).toBe(1)
      const kept = yield* Effect.forEach(keys, (key) => store.get(key), { concurrency: 1 }).pipe(
        Effect.map((rows) => O.flatten(A.head(rows)))
      )
      assertSome(
        O.map(kept, (row) => row.transcript),
        `${asked}${answered}`
      )
      assertSome(
        O.map(kept, (row) => row.failure.kind),
        "Reworked"
      )

      const lines = cutLines(
        CutSummary.make({ sessionsRead: 3, mergesJudged: 4, mergesUnjudged: 1, failed: 4, ...once })
      )
      const printed = A.join(lines, "\n")
      expect(printed).toContain("Read 3 sessions")
      expect(printed).toContain("1 could not be judged")
      expect(printed).toContain("Wrote 1 replay candidates")
      expect(printed).toContain("3 could not be cut")
      expect(printed).not.toContain(marker)
    })
  )

  it.effect(
    "judges each linked merge once: a revert or a rework fails it, an unknown or unreadable outcome leaves it unjudged",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | PlatformError.PlatformError
      | S.SchemaError
      | CandidateStoreFailed
      | TransferStopped
      | ViewStopped
      | RebuildStopped,
      FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest | CandidateStore
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const digest = yield* Digest.Digest
      const root = yield* fs.makeTempDirectoryScoped()
      const data = path.join(root, "data")
      const file = path.join(root, "enrollment.json")
      const segments = path.join(data, "sent", "run-1", "segments")
      yield* fs.makeDirectory(segments, { recursive: true })
      const repository = "example/gadgets"
      const reverter = commit("9")
      const rewriter = commit("8")
      // 1 reverted, 2 reworked, 3 rework unknown, 4 no rework, 5 a reading of another merge, 6 unreadable, 7 reworked
      // with no rewrite named.
      const digits = ["1", "2", "3", "4", "5", "6", "7"]
      const evidence = yield* Effect.forEach(
        digits,
        Effect.fnUntraced(function* (digit): Effect.fn.Return<string, PlatformError.PlatformError> {
          const bytes = new TextEncoder().encode(`{"type":"user","text":"${marker}-${digit}"}\n`)
          const sha256 = yield* digest.digestHex(Digest.sha256, bytes)
          yield* fs.writeFile(path.join(segments, `${sha256}.seg`), bytes)
          return sha256
        }),
        { concurrency: 1 }
      )
      const witnessed = yield* Effect.forEach(
        A.zip(digits, evidence),
        ([digit, sha256]) =>
          S.decodeEffect(WitnessSession)({
            kind: "session",
            session: { harness: "ClaudeCode", sessionId: `s-${digit}` },
            writer: { person: "octocat", machine: "invented", account: unknown },
            repository,
            root: "/invented",
            file: `s-${digit}.jsonl`,
            worktree: unknown,
            branch: { kind: "Known", value: `topic-${digit}` },
            settings,
            startedAt: digit === "7" ? "2031-01-14T00:00:00.000Z" : "2031-01-01T00:00:00.000Z",
            parsedBy: "claude-code@1",
            evidence: [sha256]
          }),
        { concurrency: 1 }
      )
      const partition = path.join(data, "tables", "session", "date=2031-01-01")
      yield* fs.makeDirectory(partition, { recursive: true })
      const json = yield* WitnessSession.Collection.FromJson.encodeEffect(witnessed)
      const connection = yield* openParquet()
      yield* writePartition({ connection, table: "session", file: path.join(partition, "part-1.parquet"), json })
      const pulls = yield* UnknownValue.FromJson.encodeUnknownEffect(
        A.map(digits, (digit) => ({
          merge: commit(digit),
          headRepository: repository,
          headBranch: `topic-${digit}`,
          claims: []
        }))
      )
      const reading = (input: {
        readonly merge: string
        readonly mark: string
        readonly lines: ReadonlyArray<number>
      }) =>
        UnknownValue.FromJson.encodeUnknownEffect({
          repository,
          through: commit("f"),
          merge: input.merge,
          mark: input.mark,
          rewrites: A.map(input.lines, (lines) => ({
            kind: "Rework",
            repository,
            merge: input.merge,
            by: rewriter,
            lines,
            at: "2031-01-10T00:00:00Z"
          }))
        })
      const readings: R.ReadonlyRecord<string, string> = {
        [commit("2")]: yield* reading({ merge: commit("2"), mark: "Reworked", lines: [3, 2] }),
        [commit("3")]: yield* reading({ merge: commit("3"), mark: "Unknown", lines: [] }),
        [commit("4")]: yield* reading({ merge: commit("4"), mark: "NoReworkObserved", lines: [] }),
        [commit("5")]: yield* reading({ merge: commit("1"), mark: "Reworked", lines: [4] }),
        [commit("7")]: yield* reading({ merge: commit("7"), mark: "Reworked", lines: [] })
      }
      const answer = answerOf({
        exact: {
          "git config --get remote.origin.url": `https://github.com/${repository}.git`,
          "git rev-parse --is-shallow-repository": "false",
          "git rev-parse refs/remotes/origin/main": commit("f"),
          ...R.mapKeys(
            readings,
            (merge) => `beep-cli docs rework ${repository} --enrollment ${file} --merge ${merge}` as const
          )
        },
        prefixes: [
          ["beep-cli pr opener-claims ", pulls],
          ["git fetch ", ""],
          ["git log -z ", `${reverter}\nThis reverts commit ${commit("1")}.\n`],
          [
            "git log ",
            A.join(
              A.map(digits, (digit) => `${commit(digit)} 2031-01-15T00:00:00Z`),
              "\n"
            )
          ]
        ]
      })
      const enrollment = yield* LocalEnrollment.decodeUnknownEffect({
        person: "octocat",
        machine: "invented",
        repositories: [{ repository, clones: [path.join(root, "clone")] }]
      })
      const input = { repository, enrollment, file, data }
      const short = yield* weeklyReplayCandidates({ ...input, stored: [] }).pipe(
        Effect.provideService(
          ChildProcessSpawner.ChildProcessSpawner,
          scriptedSpawner((command) => {
            expect(command.args).not.toContain("rework")
            return answer(command)
          })
        )
      )
      expect(short).toContain("At most 7 distinct sessions over 13 days")
      expect(short).toContain("Read 7 sessions. Linked merges: 7 with one session, 0 with multiple sessions.")
      expect(short).toContain("Skipped rework for 7 linked merges. Outcomes unjudged: 7.")
      const summary = yield* replayCandidates(input).pipe(
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(answer))
      )
      expect([
        summary.sessionsRead,
        summary.mergesJudged,
        summary.mergesUnjudged,
        summary.failed,
        summary.written,
        summary.alreadyStored,
        summary.uncut.length
      ]).toEqual([7, 3, 4, 2, 2, 0, 0])

      const store = yield* CandidateStore
      const keys = yield* store.keys(RepositoryName.make(repository))
      const kept = yield* Effect.forEach(keys, (key) => store.get(key), { concurrency: 1 }).pipe(Effect.map(A.getSomes))
      const failureOf = (merge: string) =>
        A.findFirst(kept, (row) => row.merge === merge).pipe(O.map((row) => row.failure))
      expect(failureOf(commit("1"))).toEqual(O.some({ kind: "Reverted", by: reverter }))
      expect(failureOf(commit("2"))).toEqual(O.some({ kind: "Reworked", by: [rewriter], lines: 5 }))
      expect(kept.length).toBe(2)

      // A previously stored key outside the current links prevents a premature refusal.
      const started = yield* Deferred.make<void>()
      const slow = effectfulSpawner((command) =>
        A.contains(command.args, commit("2"))
          ? Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never))
          : Effect.succeed(answer(command))
      )
      const prior = { ...input, stored: [ObjectKey.make("loop/older.json")] }
      const bounded = yield* weeklyReplayCandidates(prior).pipe(
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, slow),
        Effect.forkChild({ startImmediately: true })
      )
      yield* Deferred.await(started)
      yield* TestClock.adjust("30 seconds")
      const timed = yield* Fiber.join(bounded)
      expect(timed).toMatchObject({ mergesJudged: 2, mergesUnjudged: 5, failed: 1, alreadyStored: 1 })

      const expired = effectfulSpawner((command) => {
        expect(command.args).not.toContain("rework")
        const elapsed = A.contains(command.args, "-z") ? TestClock.adjust("8 minutes") : Effect.void
        return elapsed.pipe(Effect.as(answer(command)))
      })
      const exhausted = yield* weeklyReplayCandidates(prior).pipe(
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, expired)
      )
      expect(exhausted).toMatchObject({ mergesJudged: 1, mergesUnjudged: 6, failed: 1, alreadyStored: 1 })
    })
  )
})
