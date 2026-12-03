import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { describe, expect, it } from "vitest"

import { sourceAndConfidence, sourceLead } from "@inventory/ui/ProposalSource.rules"

import { ProposalAttribution } from "../src/values/ProposalAttribution.value.ts"

const read = S.decodeResult(ProposalAttribution)
const write = S.encodeResult(ProposalAttribution)

describe("proposal attribution", () => {
  it("generates valid attributions that survive a round trip", () => {
    const result = Effect.runSync(
      Arbitrary.checkEffect(
        Arbitrary.schema(ProposalAttribution),
        (attribution) =>
          S.is(ProposalAttribution)(attribution) &&
          Eq.equals(write(attribution).pipe(Result.flatMap(read)), Result.succeed(attribution))
      )
    )
    expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
  })

  it("keeps both omitted keys absent when written", () => {
    const absent = ProposalAttribution.make({ by: O.none(), confidence: O.none() })
    expect(read({})).toEqual(Result.succeed(absent))
    expect(write(absent)).toEqual(Result.succeed({}))
  })

  it.each([
    [{}, "Suggested"],
    [{ by: "Rule" }, "Rule"],
    [{ by: "Model", confidence: "Low" }, "Model · Low"]
  ] satisfies ReadonlyArray<readonly [ProposalAttribution.Encoded, string]>)(
    "formats the reason from %j",
    (input, expected) => {
      expect(Result.map(read(input), sourceAndConfidence)).toEqual(Result.succeed(expected))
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
      expect(Result.map(read(input), sourceLead)).toEqual(Result.succeed(expected))
    }
  )
})
