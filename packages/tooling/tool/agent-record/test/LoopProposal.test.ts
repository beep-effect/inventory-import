/**
 * Exercise the loop's evidence and privacy gates with invented replay candidates.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepositoryName, Sha256 } from "@beep/agent-record-model/Common"
import { loopBody } from "@beep/agent-record-model/LoopProposal"
import { ReplayCandidate, candidateKey } from "@beep/agent-record-model/ReplayCandidate"

import { LoopAssessment, assessLoop, carriesLoopEvidence } from "../src/LoopProposal.task.ts"

const pattern = "The same validation was missed before each change reached main."
const marker = "PLANTED-MARKER-df02"
const now = DateTime.makeUnsafe("2031-01-20T00:00:00Z")

const fixture = Effect.gen(function* () {
  const repository = RepositoryName.make("example/widgets")
  const candidates = yield* Effect.forEach(
    ["1", "2", "3", "4", "5", "6"],
    (digit) =>
      S.decodeEffect(ReplayCandidate)({
        repository,
        session: { harness: "ClaudeCode", sessionId: `example-session-${digit}` },
        merge: Str.repeat(digit, 40),
        failure:
          digit === "1"
            ? { kind: "Reworked", by: [Str.repeat("a", 40)], lines: 2 }
            : { kind: "Reverted", by: Str.repeat("b", 40) },
        segments: [Str.repeat(digit, 64)],
        transcript: `{"text":"${marker}"}`,
        cutBy: "replay-cut@1"
      }),
    { concurrency: 1 }
  )
  const sessions = A.map(candidates, (row, index) => ({
    session: row.session,
    evidence: row.segments,
    startedAt: DateTime.makeUnsafe(index === 0 ? "2031-01-01T00:00:00Z" : "2031-01-15T00:00:00Z")
  }))
  const assessment = yield* S.decodeEffect(LoopAssessment)({
    kind: "Doc",
    path: "docs/example.md",
    expects: "ReworkRate",
    pattern,
    cases: A.map(candidates, (row, index) => ({
      key: candidateKey(row),
      pattern: index < 5 ? pattern : "Another failure."
    }))
  })
  return { repository, candidates, sessions, assessment, now }
})

describe("the loop proposal runner", () => {
  it.effect(
    "counts each outcome once, groups by pattern, and uses witnessed time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const input = yield* fixture
      const result = assessLoop(input)
      expect(result).toMatchObject({ sessionsRead: 6, reworked: 1, reverted: 4, notJudged: 0, spanDays: 14 })
      expect(O.map(result.proposal, (proposal) => proposal.settleBy)).toEqual(O.some("2031-02-20"))
      expect(O.map(result.proposal, (proposal) => loopBody(proposal))).toEqual(
        O.some(expect.stringContaining("at least thirty days after merge"))
      )
      const tooSoon = assessLoop({
        ...input,
        sessions: A.map(input.sessions, (row, index) =>
          index === 0 ? { ...row, startedAt: DateTime.makeUnsafe("2031-01-01T00:00:01Z") } : row
        )
      })
      expect(tooSoon.spanDays).toBe(13)
      expect(tooSoon.proposal).toEqual(O.none())
    })
  )

  it.effect(
    "refuses ambiguous or stale evidence and counts an unavailable session as unjudged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const input = yield* fixture
      const duplicated = assessLoop({
        ...input,
        candidates: [...input.candidates, ...A.take(input.candidates, 1)]
      })
      expect(duplicated).toMatchObject({ reworked: 0, reverted: 4, notJudged: 1, proposal: O.none() })
      const stale = assessLoop({
        ...input,
        sessions: A.map(input.sessions, (row, index) =>
          index === 0 ? { ...row, evidence: [Sha256.make(Str.repeat("f", 64))] as const } : row
        )
      })
      expect(stale).toMatchObject({ reworked: 0, reverted: 4, notJudged: 1, proposal: O.none() })
    })
  )

  it.effect(
    "refuses the planted transcript text and a redaction placeholder anywhere in publication text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { candidates } = yield* fixture
      expect(carriesLoopEvidence("The validation was missed.", candidates)).toBe(false)
      expect(carriesLoopEvidence(`The commit contains ${marker}.`, candidates)).toBe(true)
      expect(carriesLoopEvidence("The commit contains [REDACTED:key].", candidates)).toBe(true)
    })
  )
})
