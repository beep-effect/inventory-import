/**
 * Observe only the proposal's own merge. A synthetic forge and clock exercise the observation boundary
 * without a session, a credential or a network call.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { loopPrediction } from "@beep/agent-record-model/LoopProposal"
import type { Rework } from "@beep/agent-record-model/Outcome"
import type { TransferStopped } from "@beep/agent-record/AgentRecordTool"
import { LocalEnrollment } from "@beep/agent-record/LocalEnrollment"
import { UnknownValue } from "@beep/schema/Wire"

import { LoopSettlement } from "../src/LoopSettlement.schema.ts"
import { SettlementReader, settlementLines, settlementLive } from "../src/LoopSettlement.service.ts"
import { answerOf, scriptedSpawner } from "./support/Processes.fixture.ts"

const repository = "octocat/example"
const merge = Str.repeat("a", 40)
const tip = Str.repeat("b", 40)
const forecast = loopPrediction({ expects: "ReworkRate", settleBy: "2031-02-01" })
const proposal = {
  number: 7,
  state: "MERGED",
  body: `private-marker\n${forecast}\n`,
  baseRefName: "main",
  mergedAt: "2031-01-10T12:00:00Z",
  mergeCommit: { oid: merge }
}

const rewrite: Rework.Encoded = {
  kind: "Rework",
  repository,
  merge,
  by: tip,
  lines: 3,
  at: "2031-01-15T12:00:00Z"
}

const fixture = {
  pulls: [proposal],
  linked: 7,
  through: tip,
  mark: "NoReworkObserved",
  rewrites: A.empty<Rework.Encoded>(),
  checks: '{"name":"CI","conclusion":"Failure"}',
  reverted: ""
}

type Fails = TransferStopped | PlatformError.PlatformError | S.SchemaError
type Needs = Path.Path | SettlementReader

const readRows = Effect.fnUntraced(function* (
  input: typeof fixture
): Effect.fn.Return<ReadonlyArray<LoopSettlement>, Fails, Needs> {
  const reader = yield* SettlementReader
  const enrollment = yield* LocalEnrollment.decodeUnknownEffect({
    person: "octocat",
    machine: "invented",
    repositories: [{ repository, clones: ["/repo"] }]
  })
  const pulls = yield* UnknownValue.FromJson.encodeUnknownEffect(input.pulls)
  const rework = yield* UnknownValue.FromJson.encodeUnknownEffect({
    repository,
    merge,
    through: input.through,
    mark: input.mark,
    rewrites: input.rewrites
  })
  const answer = answerOf({
    exact: {
      "git config --get remote.origin.url": `https://github.com/${repository}.git`,
      "git rev-parse --is-shallow-repository": "false",
      "git rev-parse refs/remotes/origin/main": tip
    },
    prefixes: [
      ["git fetch ", ""],
      ["git log -z ", input.reverted],
      ["git log --first-parent ", `${tip}\n${merge}`],
      ["gh pr list ", pulls],
      [
        `gh api --hostname github.com --paginate repos/${repository}/commits/${merge}/pulls`,
        `[${input.linked},"${tip}"]`
      ],
      [
        `gh api --hostname github.com --paginate repos/${repository}/commits/${tip}/check-runs`,
        '{"name":"PR","conclusion":"Success"}'
      ],
      [`gh api --hostname github.com --paginate repos/${repository}/commits/${merge}/check-runs`, input.checks],
      [`beep-cli docs rework ${repository} --enrollment /enrollment --merge ${merge}`, rework]
    ]
  })
  return yield* reader
    .read({ enrollment, repository, file: "/enrollment" })
    .pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(answer)))
})

const observe = (input: typeof fixture) => Effect.map(readRows(input), (rows) => A.join(settlementLines(rows), "\n"))

const clock = (date: string) => DateTime.makeUnsafe(date).pipe(DateTime.toEpochMillis, TestClock.setTime)

layer(Layer.merge(NodeServices.layer, settlementLive))("proposal settlement", (it) => {
  it.effect(
    "encodes only the dated prediction and known outcomes without any proposal text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      yield* clock("2031-02-09T12:00:00Z")
      const rows = yield* readRows({ ...fixture, mark: "Unknown" })
      const encode = S.Array(LoopSettlement).pipe(S.encodeEffect)
      const encoded = yield* encode(rows)
      const expected: ReadonlyArray<LoopSettlement.Encoded> = [
        {
          number: 7,
          state: "MERGED",
          status: "Observed",
          prediction: { expects: "ReworkRate", day: "2031-02-01T00:00:00.000Z" },
          due: "2031-02-09T12:00:00.000Z",
          red: true,
          reverted: false
        }
      ]
      expect(encoded).toStrictEqual(expected)
    })
  )

  it.effect(
    "waits for the later boundary and reports red main independently of rework or PR checks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      yield* clock("2031-02-09T11:59:59Z")
      const early = yield* observe(fixture)
      expect(early).toContain("not yet judged (observation window open)")
      yield* clock("2031-02-09T12:00:00Z")
      const report = yield* observe(fixture)
      expect(report).toContain("#7 MERGED")
      expect(report).toContain("reworked no, reverted no, red main yes")
      expect(report).toContain("Red main: 1 of 1 judged, 0 unknown")
      expect(report).not.toContain("private-marker")
      const body = loopPrediction({ expects: "RedMainRate", settleBy: "2031-03-01" })
      const waiting = yield* observe({ ...fixture, pulls: [{ ...proposal, body }] })
      expect(waiting).toContain("not yet judged (observation window open)")
      yield* clock("2031-03-01T00:00:00Z")
      const later = yield* observe({
        ...fixture,
        pulls: [{ ...proposal, body }],
        mark: "Reworked",
        rewrites: [rewrite],
        reverted: `${tip}\nThis reverts commit ${merge}.`
      })
      expect(later).toContain("reworked yes, reverted yes, red main yes")
      expect(later).toContain("targeted failure occurred")
    })
  )

  it.effect(
    "keeps inconsistent rewrite rows out of both judged counts and predictions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      yield* clock("2031-05-01T00:00:00Z")
      for (const change of [
        { mark: "Reworked", rewrites: [] },
        { mark: "NoReworkObserved", rewrites: [rewrite] },
        { mark: "Reworked", rewrites: [{ ...rewrite, merge: tip }] },
        { mark: "Reworked", rewrites: [{ ...rewrite, repository: "octocat/another" }] }
      ]) {
        const report = yield* observe({ ...fixture, ...change })
        expect(report).toContain("Reworked: 0 of 0 judged, 1 unknown")
        expect(report).toContain("1 not yet judged")
        expect(report).toContain("Red main: 1 of 1 judged, 0 unknown")
      }
    })
  )

  it.effect(
    "refuses missing or unrelated rows, an ambiguous forecast and a mismatched rework tip",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      yield* clock("2031-05-01T00:00:00Z")
      const unlinked = yield* observe({ ...fixture, linked: 8 })
      expect(unlinked).toContain("reworked unknown, reverted unknown, red main unknown")
      expect(unlinked).toContain("not yet judged (merge outcome unavailable)")
      expect(unlinked).toContain("1 not yet judged")
      const missing = yield* observe({ ...fixture, checks: "", mark: "Unknown" })
      expect(missing).toContain("red main unknown")
      expect(missing).toContain("Reworked: 0 of 0 judged, 1 unknown")
      const changed = yield* observe({ ...fixture, through: merge })
      expect(changed).toContain("reworked unknown")
      const ambiguous = yield* observe({ ...fixture, pulls: [{ ...proposal, body: `${forecast}\n${forecast}` }] })
      expect(ambiguous).toContain("prediction unknown")
      expect(ambiguous).toContain("not yet judged (prediction or merge date unavailable)")
      const empty = yield* observe({ ...fixture, pulls: [] })
      expect(empty).toContain("Loop proposals: 0")
    })
  )

  it.effect(
    "accepts only a main merge present on the pinned first-parent history",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      yield* clock("2031-04-01T00:00:00Z")
      const otherBranch = { ...proposal, baseRefName: "release" }
      const absent = { ...proposal, mergeCommit: { oid: Str.repeat("c", 40) } }
      for (const pull of [otherBranch, absent]) {
        const report = yield* observe({ ...fixture, pulls: [pull] })
        expect(report).toContain("not yet judged (merge outcome unavailable)")
        expect(report).toContain("reworked unknown, reverted unknown, red main unknown")
      }
    })
  )

  it.effect(
    "counts closed and open proposals separately from judged merges",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      yield* clock("2031-04-01T00:00:00Z")
      const report = yield* observe({
        ...fixture,
        pulls: [proposal, { ...proposal, state: "CLOSED", number: 8 }, { ...proposal, state: "OPEN", number: 9 }]
      })
      expect(report).toMatch(/#8 CLOSED[^\n]*not yet judged \(no merge to judge\)/)
      expect(report).toMatch(/#9 OPEN[^\n]*not yet judged \(no merge to judge\)/)
      expect(report).toContain("Reworked: 0 of 1 judged, 2 unknown")
    })
  )
})
