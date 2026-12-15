import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Confidence, ReportedConfidence } from "@beep/epistemics/Confidence"
import { EvidencePosition, ExtractorConfidence } from "@beep/epistemics/EvidencePosition"
import { withStatics } from "@beep/schema/SchemaUtils"
import { TextAnchor } from "@beep/text/TextAnchor"

const decodePosition = S.decodeUnknownResult(EvidencePosition)
const positionEquivalent = S.toEquivalence(EvidencePosition)
const json = S.fromJsonString(EvidencePosition).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)
const anchor = TextAnchor.make({ startChar: S.Natural.make(0), endChar: S.Natural.make(4), quote: "fact" })

const wire = (input: { readonly quote: string; readonly endChar: number }) => ({
  version: "evidence-position/v2",
  position: { startChar: 0, endChar: input.endChar, quote: input.quote },
  extractorConfidence: { _tag: "Absent", reason: "not-assessed" }
})

const presentAt = (value: number) =>
  EvidencePosition.make({
    position: anchor,
    extractorConfidence: ExtractorConfidence.cases.Present.make({
      value: ReportedConfidence.make({ value: Confidence.make(value), method: "synthetic-fixture", producer: O.none() })
    })
  })

describe("independent evidence position and extraction observation", () => {
  it.effect.prop(
    "round-trips coherent positions and total confidence carriers",
    [Arbitrary.schema(EvidencePosition)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* json.encodeEffect(value)
      const decoded = yield* json.decodeEffect(encoded)
      expect(positionEquivalent(value, decoded)).toBe(true)
      expect(TextAnchor.isInternallyConsistent(decoded.position)).toBe(true)
    })
  )

  it("bounds evidence pages and refuses inconsistent widths and unknown versions", () => {
    assertTrue(Result.isSuccess(decodePosition(wire({ quote: Str.repeat(65_536)("a"), endChar: 65_536 }))))
    assertTrue(Result.isFailure(decodePosition(wire({ quote: Str.repeat(65_537)("a"), endChar: 65_537 }))))
    assertTrue(Result.isFailure(decodePosition(wire({ quote: "fact", endChar: 1 }))))
    assertTrue(
      Result.isFailure(decodePosition({ ...wire({ quote: "fact", endChar: 4 }), version: "evidence-position/v3" }))
    )
    assertTrue(Result.isFailure(decodePosition(wire({ quote: "", endChar: 0 }))))
  })

  it("preserves explicit zero and one independently of an unchanged anchor", () => {
    const absent = EvidencePosition.make({
      position: anchor,
      extractorConfidence: ExtractorConfidence.cases.Absent.make({ reason: "not-assessed" })
    })
    const zero = presentAt(0)

    const one = presentAt(1)
    expect(TextAnchor.equivalence(absent.position, zero.position)).toBe(true)
    expect(zero.extractorConfidence).toMatchObject({ _tag: "Present", value: { value: 0 } })
    expect(TextAnchor.equivalence(absent.position, one.position)).toBe(true)
    expect(one.extractorConfidence).toMatchObject({ _tag: "Present", value: { value: 1 } })
    expect(absent.extractorConfidence).toEqual({ _tag: "Absent", reason: "not-assessed" })
  })
})
