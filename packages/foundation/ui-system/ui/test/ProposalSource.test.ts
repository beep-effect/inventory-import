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
    [{ by: "rule" }, "Rule"],
    [{ by: "model", confidence: "low" }, "Model · Low"]
  ] satisfies ReadonlyArray<readonly [ProposalAttribution.Encoded, string]>)(
    "formats the reason from %j",
    (input, expected) => {
      expect(Result.map(read(input), sourceAndConfidence)).toEqual(Result.succeed(expected))
    }
  )

  it.each([
    [{}, "Suggestion"],
    [{ confidence: "high" }, "Suggestion, high confidence"],
    [{ by: "rule" }, "Rule"],
    [{ by: "rule", confidence: "high" }, "Rule"],
    [{ by: "rule", confidence: "low" }, "Rule, low confidence"],
    [{ by: "person", confidence: "low" }, "You"],
    [{ by: "model" }, "Model's suggestion"],
    [{ by: "model", confidence: "medium" }, "Model's suggestion, medium confidence"]
  ] satisfies ReadonlyArray<readonly [ProposalAttribution.Encoded, string]>)(
    "leads the Why answer from %j",
    (input, expected) => {
      expect(Result.map(read(input), sourceLead)).toEqual(Result.succeed(expected))
    }
  )
})
