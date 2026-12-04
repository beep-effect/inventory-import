/**
 * A replay candidate decodes only with a failure the outcomes can state, is kept under the loop's own prefix, and a
 * second put of the same case writes nothing new. Every session here is invented; the marker string stands for
 * session content.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { CandidateStoreFailed } from "@beep/agent-record-model/AgentRecord"
import { CandidateStore, layerMemory, PutResult } from "@beep/agent-record-model/CandidateStore"
import { RepositoryName } from "@beep/agent-record-model/Common"
import { candidateKey, loopPrefix, ReplayCandidate, uncutWords } from "@beep/agent-record-model/ReplayCandidate"

const marker = "PLANTED-MARKER-7f3a"
const merge = Str.repeat("c", 40)
const by = Str.repeat("d", 40)
const sample: ReplayCandidate.Encoded = {
  repository: "example/widgets",
  session: { harness: "ClaudeCode", sessionId: "session/with:odd chars" },
  merge,
  failure: { kind: "Reworked", by: [by], lines: 3 },
  segments: [Str.repeat("a", 64)],
  transcript: `{"text":"${marker}"}`,
  cutBy: "replay-cut@1"
}
const decodeResult = S.decodeUnknownResult(ReplayCandidate)

describe("ReplayCandidate", () => {
  it("refuses a failure no outcome states, and an empty cut", () => {
    expect(Result.isSuccess(decodeResult(sample))).toBe(true)
    expect(Result.isFailure(decodeResult({ ...sample, failure: { kind: "Reworked", by: [by], lines: 0 } }))).toBe(true)
    expect(Result.isFailure(decodeResult({ ...sample, failure: { kind: "Reworked", by: [], lines: 1 } }))).toBe(true)
    expect(Result.isFailure(decodeResult({ ...sample, failure: { kind: "Unknown" } }))).toBe(true)
    expect(Result.isFailure(decodeResult({ ...sample, transcript: "" }))).toBe(true)
    expect(Result.isFailure(decodeResult({ ...sample, segments: [] }))).toBe(true)
  })

  it.effect(
    "keys a case under the loop's prefix, whatever characters the session id holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const candidate = yield* S.decodeEffect(ReplayCandidate)(sample)
      const key = candidateKey(candidate)
      expect(Str.startsWith(`${loopPrefix}candidates/example/widgets/${merge}/claude-code-`)(key)).toBe(true)
      expect(key).not.toContain(marker)
      expect(key).not.toContain(" ")
    })
  )

  it("says each reason a case could not be cut in words", () => {
    expect(uncutWords("SeveralSessions")).toContain("more than one session")
    expect(uncutWords("SegmentsMissing")).toContain("not in the record")
  })
})

layer(layerMemory)("the in-memory candidate store", (it) => {
  it.effect(
    "writes a case once and leaves it as it was on a second put",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | CandidateStoreFailed, CandidateStore> {
      const store = yield* CandidateStore
      const candidate = yield* S.decodeEffect(ReplayCandidate)(sample)
      const first = yield* store.put(candidate)
      expect(first).toBe(PutResult.Enum.Written)
      const changed = yield* S.decodeEffect(ReplayCandidate)({ ...sample, transcript: "another cut" })
      const second = yield* store.put(changed)
      expect(second).toBe(PutResult.Enum.AlreadyStored)
      const repository = yield* S.decodeEffect(RepositoryName)("example/widgets")
      const keys = yield* store.keys(repository)
      expect(keys).toEqual([candidateKey(candidate)])
      const other = yield* S.decodeEffect(RepositoryName)("example/gadgets")
      const none = yield* store.keys(other)
      expect(none).toEqual([])
      const kept = yield* store.get(candidateKey(candidate))
      expect(O.map(kept, (row) => row.transcript)).toEqual(O.some(candidate.transcript))
    })
  )
})
