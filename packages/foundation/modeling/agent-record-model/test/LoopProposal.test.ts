/**
 * A loop proposal decodes only above the bar of five cases over two weeks, carries no redaction placeholder, and a body
 * that quotes the session a case was cut from is caught; a run with one loop pull request open opens none. Every
 * session here is invented; the marker string stands for session content.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LoopProposal, loopBody, loopLabel, openRefusal, quotesSession } from "@beep/agent-record-model/LoopProposal"

const marker = "PLANTED-MARKER-7f3a"
const transcript = `{"role":"assistant","text":"I will now ${marker} the build"}`
const sample: LoopProposal.Encoded = {
  repository: "example/widgets",
  kind: "Skill",
  path: ".agents/skills/example/SKILL.md",
  pattern: "Five sessions merged a change whose new test was rewritten within a week.",
  reworked: 4,
  reverted: 1,
  notJudged: 2,
  spanDays: 15,
  expects: "ReworkRate",
  settleBy: "2027-01-15"
}

describe("LoopProposal", () => {
  it("refuses a proposal below five cases or two weeks", () => {
    expect(LoopProposal.is(sample)).toBe(true)
    expect(LoopProposal.is({ ...sample, reworked: 3 })).toBe(false)
    expect(LoopProposal.is({ ...sample, spanDays: 13 })).toBe(false)
    expect(LoopProposal.is({ ...sample, notJudged: -1 })).toBe(false)
  })

  it("refuses a redaction placeholder and a path that leaves the repository", () => {
    expect(LoopProposal.is({ ...sample, pattern: "The key [REDACTED:api key] was pasted into a session." })).toBe(false)
    expect(LoopProposal.is({ ...sample, pattern: "" })).toBe(false)
    expect(LoopProposal.is({ ...sample, path: "../outside.md" })).toBe(false)
    expect(LoopProposal.is({ ...sample, kind: "Prompt" })).toBe(false)
  })

  it.effect(
    "writes a body of counts that quotes no session, and catches one that does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const proposal = yield* LoopProposal.decodeEffect(sample)
      const body = loopBody(proposal)
      expect(body).toContain(loopLabel)
      expect(body).toContain("| Sessions it could not judge | 2 |")
      expect(body).toContain("2027-01-15")
      expect(quotesSession(body, [transcript])).toBe(false)
      const quoting = yield* LoopProposal.decodeEffect({ ...sample, pattern: `Sessions said ${marker} first.` })
      expect(quotesSession(loopBody(quoting), [transcript])).toBe(true)
    })
  )

  it("opens none while one of the loop's pull requests is open, and says so", () => {
    expect(openRefusal(0)).toEqual(O.none())
    expect(openRefusal(1)).toEqual(O.some("Loop pull requests open: 1, allowed: 1. This run opens none."))
  })
})
