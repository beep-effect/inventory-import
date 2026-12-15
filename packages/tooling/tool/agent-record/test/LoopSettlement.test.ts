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
import * as Str from "effect/String"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { loopPrediction } from "@beep/agent-record-model/LoopProposal"
import { UnknownValue } from "@beep/schema/Wire"

import { LocalEnrollment } from "../src/LocalEnrollment.schema.ts"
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

const fixture = {
  pulls: [proposal],
  linked: 7,
  through: tip,
  mark: "NoReworkObserved",
  checks: '{"name":"CI","conclusion":"Failure"}',
  reverted: ""
}

const observe = (input: typeof fixture) =>
  Effect.gen(function* () {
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
      mark: input.mark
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
    const rows = yield* reader
      .read({ enrollment, repository, file: "/enrollment" })
      .pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(answer)))
    return A.join(settlementLines(rows), "\n")
  })

const clock = (date: string) => TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe(date)))

layer(Layer.merge(NodeServices.layer, settlementLive))("proposal settlement", (it) => {
  it.effect("waits for the later boundary and reports red main independently of rework or PR checks", () =>
    Effect.gen(function* () {
      yield* clock("2031-02-09T11:59:59Z")
      expect(yield* observe(fixture)).toContain("observation window open")
      yield* clock("2031-02-09T12:00:00Z")
      const report = yield* observe(fixture)
      expect(report).toContain("#7 MERGED")
      expect(report).toContain("reworked no, reverted no, red main yes")
      expect(report).toContain("Red main: 1 of 1 judged, 0 unknown")
      expect(report).not.toContain("private-marker")
      const body = loopPrediction({ expects: "RedMainRate", settleBy: "2031-03-01" })
      expect(yield* observe({ ...fixture, pulls: [{ ...proposal, body }] })).toContain("observation window open")
      yield* clock("2031-03-01T00:00:00Z")
      const later = yield* observe({
        ...fixture,
        pulls: [{ ...proposal, body }],
        mark: "Reworked",
        reverted: `${tip}\nThis reverts commit ${merge}.`
      })
      expect(later).toContain("reworked yes, reverted yes, red main yes")
      expect(later).toContain("targeted failure occurred")
    })
  )

  it.effect("refuses missing or unrelated rows, an ambiguous forecast and a mismatched rework tip", () =>
    Effect.gen(function* () {
      yield* clock("2031-05-01T00:00:00Z")
      const unlinked = yield* observe({ ...fixture, linked: 8 })
      expect(unlinked).toContain("reworked unknown, reverted unknown, red main unknown")
      expect(unlinked).toContain("1 not yet judged")
      const missing = yield* observe({ ...fixture, checks: "", mark: "Unknown" })
      expect(missing).toContain("red main unknown")
      expect(missing).toContain("Reworked: 0 of 0 judged, 1 unknown")
      expect(yield* observe({ ...fixture, through: merge })).toContain("reworked unknown")
      const ambiguous = yield* observe({ ...fixture, pulls: [{ ...proposal, body: `${forecast}\n${forecast}` }] })
      expect(ambiguous).toContain("prediction unknown")
      expect(yield* observe({ ...fixture, pulls: [] })).toContain("Loop proposals: 0")
    })
  )

  it.effect("counts closed and open proposals separately from judged merges", () =>
    Effect.gen(function* () {
      yield* clock("2031-04-01T00:00:00Z")
      const report = yield* observe({
        ...fixture,
        pulls: [proposal, { ...proposal, state: "CLOSED", number: 8 }, { ...proposal, state: "OPEN", number: 9 }]
      })
      expect(report).toContain("#8 CLOSED")
      expect(report).toContain("#9 OPEN")
      expect(report).toContain("Reworked: 0 of 1 judged, 2 unknown")
    })
  )
})
