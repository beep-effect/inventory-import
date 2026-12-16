import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { alignCandidate, alignCandidates, spanFromMatch } from "@beep/langextract/Alignment/AlignmentBehavior"
import { DEFAULT_MAX_EXTRACTIONS, MAX_MINIMAL_FOLD_TRANSITIONS } from "@beep/langextract/Alignment/AlignmentConfig"
import {
  AlignedMatchFromMatchedText,
  AlignmentSource,
  CurrentAlignmentSource,
  GroundedExtractionFromCandidate,
  GroundedExtractionsFromCandidates,
  MatchedTextFromScored,
  SpanFromMatch
} from "@beep/langextract/Alignment/AlignmentModel"
import {
  ExtractionCandidate,
  GroundedExtraction,
  LangExtractOptions
} from "@beep/langextract/Extraction/ExtractionModel"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { TextAnchor } from "@beep/text/TextAnchor"

import { fcRuns } from "./support/fcRuns.ts"

const decodeGroundedExtractionFromCandidate = S.decodeEffect(GroundedExtractionFromCandidate)
const decodeGroundedExtractionsFromCandidates = S.decodeEffect(GroundedExtractionsFromCandidates)
const decodeMatchedTextFromScored = S.decodeEffect(MatchedTextFromScored)
const decodeSpanFromMatch = S.decodeEffect(SpanFromMatch)
const encodeGroundedExtractionFromCandidate = S.encodeEffect(GroundedExtractionFromCandidate)
const encodeMatchedTextFromScored = S.encodeEffect(MatchedTextFromScored)
const encodeSpanFromMatch = S.encodeEffect(SpanFromMatch)
const ExactMatch = AlignedMatchFromMatchedText("MatchExact")
const decodeExactMatch = S.decodeEffect(ExactMatch)
const encodeExactMatch = S.encodeEffect(ExactMatch)

const ExtractionCandidateArbitrary = Arbitrary.schema(ExtractionCandidate)

const sourceOf = (sourceText: string) => AlignmentSource.make({ sourceText })

describe("alignCandidate", () => {
  it("constructs alignment sources through the data-last options form", () => {
    const source = AlignmentSource.fromOptions(LangExtractOptions.make({ maxExtractions: S.Natural.makeOption(3) }))(
      "Ada Lovelace"
    )

    expect(source.maxExtractions).toBe(3)
  })

  it("finds exact source matches", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "person", text: "Alice" }),
      sourceOf("Alice founded Acme.")
    )

    expect(extraction).toMatchObject({
      alignmentStatus: "MatchExact",
      anchor: { endChar: 5, startChar: 0 }
    })
  })

  it("leaves repeated exact candidate text unaligned", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "person", text: "Ada" }),
      sourceOf("Ada wrote notes. Ada praised Engine.")
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("aligns through the data-last pipeable form", () => {
    const extraction = alignCandidate(sourceOf("Alice founded Acme."))(
      ExtractionCandidate.make({ label: "person", text: "Alice" })
    )

    expect(extraction.alignmentStatus).toBe("MatchExact")
  })

  it("falls back to case-insensitive lesser matches", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "organization", text: "acme" }),
      sourceOf("Alice founded Acme.")
    )

    expect(extraction).toMatchObject({ alignmentStatus: "MatchLesser", anchor: { quote: "Acme" } })
  })

  it("leaves repeated case-insensitive candidate text unaligned", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "person", text: "ada" }),
      sourceOf("Ada wrote notes. ADA praised Engine.")
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("keeps lesser match spans anchored to source offsets after Unicode lowercase expansion", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "person", text: "alice" }),
      sourceOf("Aİ Alice founded Acme.")
    )

    expect(extraction).toMatchObject({
      alignmentStatus: "MatchLesser",
      anchor: { endChar: 8, quote: "Alice", startChar: 3 }
    })
  })

  it("matches decomposed source text when the query lowercases to more code units", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "person", text: "İ" }),
      sourceOf("i̇ founded Acme.")
    )

    expect(extraction).toMatchObject({
      alignmentStatus: "MatchLesser",
      anchor: { endChar: 2, quote: "i̇", startChar: 0 }
    })
  })

  it("collapses whitespace while retaining the raw canonical source slice", () => {
    const sourceText = "Alpha \r\n\t beta supports Gamma."
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "alpha beta supports gamma." }),
      sourceOf(sourceText)
    )

    expect(extraction).toMatchObject({
      alignmentStatus: "MatchMinimalFold",
      anchor: { endChar: Str.length(sourceText), quote: sourceText, startChar: 0 }
    })
  })

  it("drops an end-of-line hyphen for a split word", () => {
    const sourceText = "probabil-\n  istic predictions"
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "probabilistic predictions" }),
      sourceOf(sourceText)
    )

    expect(extraction).toMatchObject({
      alignmentStatus: "MatchMinimalFold",
      anchor: { endChar: Str.length(sourceText), quote: sourceText, startChar: 0 }
    })
  })

  it("keeps an end-of-line hyphen for a compound", () => {
    const sourceText = "evidence-\r\nquote contract"
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "evidence-quote contract" }),
      sourceOf(sourceText)
    )

    expect(extraction).toMatchObject({
      alignmentStatus: "MatchMinimalFold",
      anchor: { endChar: Str.length(sourceText), quote: sourceText, startChar: 0 }
    })
  })

  it("interprets each end-of-line hyphen independently", () => {
    const sourceText = "probabil-\nistic evidence-\nbased"
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "probabilistic evidence-based" }),
      sourceOf(sourceText)
    )

    expect(extraction).toMatchObject({
      alignmentStatus: "MatchMinimalFold",
      anchor: { endChar: Str.length(sourceText), quote: sourceText, startChar: 0 }
    })
  })

  it("interprets each candidate end-of-line hyphen independently", () => {
    const sourceText = "probabilistic evidence-based"
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "probabil-\nistic evidence-\nbased" }),
      sourceOf(sourceText)
    )

    expect(extraction).toMatchObject({
      alignmentStatus: "MatchMinimalFold",
      anchor: { endChar: Str.length(sourceText), quote: sourceText, startChar: 0 }
    })
  })

  it("retains a hyphen when dropping every candidate segment would be empty", () => {
    const extraction = alignCandidate(ExtractionCandidate.make({ label: "relation", text: "-\n" }), sourceOf("-"))

    expect(extraction).toMatchObject({
      alignmentStatus: "MatchMinimalFold",
      anchor: { endChar: 1, quote: "-", startChar: 0 }
    })
  })

  it("fails closed when a trailing optional candidate segment yields two source spans", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "alpha-\n" }),
      sourceOf("alpha-\n")
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("fails closed when the two end-of-line-hyphen variants locate different source slices", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "well-\nbeing" }),
      sourceOf("wellbeing differs from well-being")
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("fails closed when a folded query occurs more than once", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "probabilistic" }),
      sourceOf("probabil-\nistic differs from probabil-\r\nistic")
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("fails closed when an exact occurrence has a second fold-equivalent occurrence", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "Alpha beta" }),
      sourceOf("Alpha beta differs from Alpha\n beta")
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("fails closed when a lesser occurrence has a second fold-equivalent occurrence", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "alpha beta" }),
      sourceOf("Alpha beta differs from Alpha\n beta")
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("rejects the former repeated-hyphen backtracking case deterministically", () => {
    const repeatedHyphens = Str.repeat(12)("-\n")
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: `a${repeatedHyphens}b` }),
      AlignmentSource.make({ fuzzyThreshold: UnitInterval.make(1), sourceText: `a${repeatedHyphens}c` })
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("shares the minimal-fold transition ceiling across a batch and suppresses fuzzy fallback", () => {
    expect(MAX_MINIMAL_FOLD_TRANSITIONS).toBe(1_000_000)
    const repeatedHyphens = Str.repeat(1_050)("-\n")
    const aligned = alignCandidates(
      [
        ExtractionCandidate.make({ label: "relation", text: `a${repeatedHyphens}b` }),
        ExtractionCandidate.make({ label: "relation", text: "target" })
      ],
      AlignmentSource.make({
        fuzzyThreshold: UnitInterval.make(0),
        sourceText: `a${repeatedHyphens}c target`
      })
    )

    expect(A.map(aligned, ({ alignmentStatus }) => alignmentStatus)).toStrictEqual(["Unaligned", "Unaligned"])
  })

  it("uses bounded fuzzy matching", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "organization", text: "Acmee" }),
      AlignmentSource.make({ fuzzyThreshold: UnitInterval.make(0.75), sourceText: "Alice founded Acme." })
    )

    expect(extraction).toMatchObject({ alignmentStatus: "MatchFuzzy", anchor: { quote: "Acme." } })
  })

  it("retains the earlier fuzzy window when a later candidate does not score higher", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "relation", text: "Alpha beta" }),
      AlignmentSource.make({
        fuzzyThreshold: UnitInterval.make(0.7),
        sourceText: "Alpha betta. Alpha betu."
      })
    )

    expect(extraction).toMatchObject({ alignmentStatus: "MatchFuzzy", anchor: { quote: "Alpha betta." } })
  })

  it("skips fuzzy work when the caller requests exact similarity", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "organization", text: "Acmee" }),
      AlignmentSource.make({ fuzzyThreshold: UnitInterval.make(1), sourceText: "Alice founded Acme." })
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("scores fuzzy matching by Unicode code points", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "event", text: "\u{1F38A}" }),
      AlignmentSource.make({ fuzzyThreshold: UnitInterval.make(0.25), sourceText: "\u{1F389}" })
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
  })

  it("marks candidates unaligned when no match passes", () => {
    const extraction = alignCandidate(
      ExtractionCandidate.make({ label: "place", text: "Paris" }),
      sourceOf("Alice founded Acme.")
    )

    expect(extraction.alignmentStatus).toBe("Unaligned")
    expect(GroundedExtraction.guards.Unaligned(extraction)).toBe(true)
  })

  it.prop(
    "keeps schema-derived aligned spans inside the source text",
    { candidate: ExtractionCandidateArbitrary, prefix: Arbitrary.schema(S.String), suffix: Arbitrary.schema(S.String) },
    ({ candidate, prefix, suffix }) => {
      const sourceText = `${prefix}${candidate.text}${suffix}`
      const extraction = alignCandidate(candidate, sourceOf(sourceText))

      if (GroundedExtraction.isAnyOf(["MatchExact", "MatchLesser", "MatchMinimalFold", "MatchFuzzy"])(extraction)) {
        expect(extraction.anchor.startChar).toBeGreaterThanOrEqual(0)
        expect(extraction.anchor.endChar).toBeLessThanOrEqual(Str.length(sourceText))
        expect(extraction.anchor.quote).toBe(
          Str.slice(extraction.anchor.startChar, extraction.anchor.endChar)(sourceText)
        )
      }
    },
    { arbitrary: fcRuns(50) }
  )

  it.prop(
    "honors maxExtractions for schema-derived candidates",
    {
      candidates: Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 32 }))).pipe(
        Arbitrary.flatMap((count) => ExtractionCandidateArbitrary.pipe(A.replicate(count), Arbitrary.all))
      ),
      maxExtractions: Arbitrary.schema(S.Int.check(S.isGreaterThanOrEqualTo(0), S.isLessThanOrEqualTo(32)))
    },
    ({ candidates, maxExtractions }) => {
      const aligned = alignCandidates(
        candidates,
        AlignmentSource.make({
          maxExtractions: S.Natural.make(maxExtractions),
          sourceText: ""
        })
      )

      expect(A.length(aligned)).toBeLessThanOrEqual(maxExtractions)
      expect(A.length(aligned)).toBeLessThanOrEqual(A.length(candidates))
      expect(A.length(aligned)).toBe(Num.min(A.length(candidates), maxExtractions))
      expect(
        A.map(aligned, ({ attributes, confidence, label, text }) => ({ attributes, confidence, label, text }))
      ).toEqual(A.take(candidates, maxExtractions))
    },
    { arbitrary: fcRuns(50) }
  )

  it("returns an empty batch when the resolved extraction cap is zero", () => {
    const aligned = alignCandidates(
      [ExtractionCandidate.make({ label: "person", text: "Ada" })],
      AlignmentSource.make({ maxExtractions: S.Natural.make(0), sourceText: "Ada" })
    )

    expect(aligned).toEqual([])
  })

  it("resolves the default extraction cap and supports data-last batch alignment", () => {
    const candidates = A.makeBy(Num.increment(DEFAULT_MAX_EXTRACTIONS), () =>
      ExtractionCandidate.make({ label: "place", text: "Paris" })
    )
    const aligned = alignCandidates(sourceOf(""))(candidates)

    expect(A.length(aligned)).toBe(DEFAULT_MAX_EXTRACTIONS)
  })
})

describe("SpanFromMatch", () => {
  it.effect(
    "decodes a matched slice into the anchor it covers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const anchor = yield* decodeSpanFromMatch([4, "Lovelace"])

      expect(anchor.startChar).toBe(4)
      expect(anchor.endChar).toBe(12)
      expect(anchor.quote).toBe("Lovelace")
      expect(anchor).toStrictEqual(spanFromMatch([S.Natural.make(4), "Lovelace"]))
    })
  )

  it.effect(
    "encodes an anchor back to its matched slice from its own quote",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const anchor = TextAnchor.make({ endChar: S.Natural.make(12), quote: "Lovelace", startChar: S.Natural.make(4) })
      const match = yield* encodeSpanFromMatch(anchor)

      expect(match).toStrictEqual([4, "Lovelace"])
    })
  )

  it.effect(
    "refuses an empty matched slice, since an anchor is never empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* decodeSpanFromMatch([4, ""]).pipe(Effect.flip)

      expect(error).toBeInstanceOf(S.SchemaError)
    })
  )
})

describe("MatchedTextFromScored", () => {
  it.effect(
    "drops the similarity score on decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const decodedMatchedTextFromScored = yield* decodeMatchedTextFromScored([0, "Acme.", 0.8])
      expect(decodedMatchedTextFromScored).toStrictEqual([0, "Acme."])
    })
  )

  it.effect(
    "forbids encoding because scores are not recoverable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const match = yield* decodeMatchedTextFromScored([0, "Acme.", 0.8])
      const error = yield* encodeMatchedTextFromScored(match).pipe(Effect.flip)

      expect(error).toBeInstanceOf(S.SchemaError)
    })
  )
})

describe("AlignedMatchFromMatchedText", () => {
  it.effect(
    "tags and untags a matched slice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const aligned = yield* decodeExactMatch([0, "Ada"])

      expect(aligned).toStrictEqual(["MatchExact", 0, "Ada"])
      const encodedExactMatch = yield* encodeExactMatch(aligned)
      expect(encodedExactMatch).toStrictEqual([0, "Ada"])
    })
  )
})

describe("GroundedExtractionFromCandidate", () => {
  it.effect(
    "grounds a candidate against the current alignment source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const grounded = yield* decodeGroundedExtractionFromCandidate({
        label: "person",
        text: "Ada Lovelace"
      }).pipe(Effect.provideService(CurrentAlignmentSource, sourceOf("Ada Lovelace wrote notes.")))

      expect(grounded).toMatchObject({
        alignmentStatus: "MatchExact",
        anchor: { endChar: 12, quote: "Ada Lovelace", startChar: 0 }
      })
    })
  )

  it.effect(
    "grounds unmatched candidates as unaligned instead of failing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const grounded = yield* decodeGroundedExtractionFromCandidate({
        label: "place",
        text: "Paris"
      }).pipe(Effect.provideService(CurrentAlignmentSource, sourceOf("Ada Lovelace wrote notes.")))

      expect(grounded.alignmentStatus).toBe("Unaligned")
      expect(GroundedExtraction.guards.Unaligned(grounded)).toBe(true)
    })
  )

  it.effect(
    "encodes a grounded extraction back to its validated candidate",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const grounded = yield* decodeGroundedExtractionFromCandidate({
        label: "person",
        text: "Ada Lovelace"
      }).pipe(Effect.provideService(CurrentAlignmentSource, sourceOf("Ada Lovelace wrote notes.")))
      const candidate = yield* encodeGroundedExtractionFromCandidate(grounded)

      expect(candidate.label).toBe("person")
      expect(candidate.text).toBe("Ada Lovelace")
    })
  )
})

describe("GroundedExtractionsFromCandidates", () => {
  it.effect(
    "grounds a batch and honors the resolved extraction cap",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const grounded = yield* decodeGroundedExtractionsFromCandidates([
        { label: "person", text: "Ada Lovelace" },
        { label: "topic", text: "notes" }
      ]).pipe(
        Effect.provideService(
          CurrentAlignmentSource,
          AlignmentSource.make({
            maxExtractions: S.Natural.make(1),
            sourceText: "Ada Lovelace wrote notes."
          })
        )
      )

      expect(A.length(grounded)).toBe(1)
      assertSome(
        O.map(A.head(grounded), (extraction) => extraction.alignmentStatus),
        "MatchExact"
      )
    })
  )
})
