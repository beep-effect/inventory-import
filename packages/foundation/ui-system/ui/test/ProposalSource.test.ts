import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { describe, expect, it } from "vitest"

import { sourceAndConfidence, sourceLead } from "@inventory/ui/ProposalSource.rules"

import { ProposalAttribution } from "../src/values/ProposalAttribution.value.ts"

describe("proposal attribution", () => {
  it("generates valid attributions that survive a round trip", () => {
    const result = Effect.runSync(
      Arbitrary.checkEffect(
        Arbitrary.schema(ProposalAttribution),
        (attribution) =>
          ProposalAttribution.is(attribution) &&
          Eq.equals(
            ProposalAttribution.encodeResult(attribution).pipe(Result.flatMap(ProposalAttribution.decodeResult)),
            Result.succeed(attribution)
          )
      )
    )
    expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
  })

  it("keeps both omitted keys absent when written", () => {
    const absent = ProposalAttribution.make({ by: O.none(), confidence: O.none() })
    expect(ProposalAttribution.decodeResult({})).toEqual(Result.succeed(absent))
    expect(ProposalAttribution.encodeResult(absent)).toEqual(Result.succeed({}))
  })

  it.each([
    [{}, "Suggested"],
    [{ by: "Rule" }, "Rule"],
    [{ by: "Model", confidence: "Low" }, "Model · Low"]
  ] satisfies ReadonlyArray<readonly [ProposalAttribution.Encoded, string]>)(
    "formats the reason from %j",
    (input, expected) => {
      expect(Result.map(ProposalAttribution.decodeResult(input), sourceAndConfidence)).toEqual(Result.succeed(expected))
    }
  )

  it.each([
    [{}, "Suggestion"],
    [{ confidence: "High" }, "Suggestion, high confidence"],
    [{ by: "Rule" }, "Rule"],
    [{ by: "Rule", confidence: "High" }, "Rule"],
    [{ by: "Rule", confidence: "Low" }, "Rule, low confidence"],
    [{ by: "Person", confidence: "Low" }, "You"],
    [{ by: "Model" }, "Model's suggestion"],
    [{ by: "Model", confidence: "Medium" }, "Model's suggestion, medium confidence"]
  ] satisfies ReadonlyArray<readonly [ProposalAttribution.Encoded, string]>)(
    "leads the Why answer from %j",
    (input, expected) => {
      expect(Result.map(ProposalAttribution.decodeResult(input), sourceLead)).toEqual(Result.succeed(expected))
    }
  )
})
