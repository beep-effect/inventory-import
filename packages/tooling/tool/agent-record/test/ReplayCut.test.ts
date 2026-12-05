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
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { CandidateStoreFailed } from "@beep/agent-record-model/AgentRecord"
import { CandidateStore, layerMemory } from "@beep/agent-record-model/CandidateStore"
import { RepositoryName } from "@beep/agent-record-model/Common"

import { CutSummary, FailedMerge, cutFailedMerges, cutLines, localSegments } from "../src/ReplayCut.task.ts"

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
      const keep = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string, PlatformError.PlatformError> {
        const bytes = new TextEncoder().encode(text)
        const sha256 = yield* digest.digestHex(Digest.sha256, bytes)
        yield* fs.writeFile(path.join(segments, `${sha256}.seg`), bytes)
        return sha256
      })
      const first = yield* keep(`{"type":"user","text":"${marker}"}\n`)
      const second = yield* keep(`{"type":"assistant","text":"done"}\n`)
      const tampered = yield* keep("original")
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
      const decodeFailed = S.decodeUnknownEffect(FailedMerge)
      const failed = yield* Effect.forEach(
        [
          { merge: commit("1"), failure: { kind: "Reworked", by: [commit("9")], lines: 4 }, sessions: [good] },
          { merge: commit("2"), failure: { kind: "Reverted", by: commit("8") }, sessions: [missing] },
          { merge: commit("3"), failure: { kind: "Reverted", by: commit("7") }, sessions: [corrupt] },
          { merge: commit("4"), failure: { kind: "Reverted", by: commit("6") }, sessions: [good, missing] }
        ],
        (row) => decodeFailed(row),
        { concurrency: 1 }
      )
      const repository = yield* S.decodeEffect(RepositoryName)("example/widgets")
      const read = yield* localSegments(data)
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
        O.map(kept, (row) => Str.includes(marker)(row.transcript)),
        true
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
})
