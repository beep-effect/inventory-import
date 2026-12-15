import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LangExtractError } from "@beep/langextract/Extraction/Extraction"
import { parseModelOutput } from "@beep/langextract/Extraction/ExtractionBehavior"
import { MAX_CANDIDATE_TEXT_LENGTH } from "@beep/langextract/Extraction/ExtractionConfig"
import {
  ExtractionCandidate,
  GroundedExtraction,
  LangExtractRequest
} from "@beep/langextract/Extraction/ExtractionModel"
import { TargetAnnotation } from "@beep/langextract/Target/TargetModel"
import { TermIri } from "@beep/rdf/Term"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { TextAnchor } from "@beep/text/TextAnchor"

import { fcRuns } from "./support/fcRuns.ts"
import { sourceForText } from "./support/handoff.ts"

const decodeExtractionCandidate = S.decodeEffect(ExtractionCandidate)
const decodeGroundedExtraction = S.decodeEffect(GroundedExtraction)
const decodeLangExtractRequest = S.decodeEffect(LangExtractRequest)
const decodeUnknownGroundedExtraction = S.decodeUnknownEffect(GroundedExtraction)
const decodeUnknownLangExtractRequest = S.decodeUnknownEffect(LangExtractRequest)

const ExtractionCandidates = S.Array(ExtractionCandidate).pipe(
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema),
    FromJson: S.fromJsonString(schema).pipe(
      withStatics((json) => ({ encodeUnknownEffect: S.encodeUnknownEffect(json) }))
    )
  }))
)
const ExtractionCandidatesArbitrary = Arbitrary.schema(ExtractionCandidates)
const encodeCandidateEnvelopeJson = S.encodeUnknownEffect(
  S.fromJsonString(S.Struct({ extractions: ExtractionCandidates }))
)
const encodeGroundedExtraction = S.encodeUnknownEffect(GroundedExtraction)
const encodeLangExtractRequest = S.encodeUnknownEffect(LangExtractRequest)

describe("parseModelOutput", () => {
  it("constructs typed errors through the data-last form", () => {
    const error = LangExtractError.fromReason({ message: "Invalid model output." })("ModelOutputSchemaInvalid")

    expect(error.reason).toBe("ModelOutputSchemaInvalid")
  })

  it.effect(
    "decodes fenced JSON objects",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const candidates = yield* parseModelOutput(`\`\`\`json
{"extractions":[{"label":"person","text":"Alice","confidence":0.9}]}
\`\`\``)

      expect(candidates).toHaveLength(1)
      expect(candidates[0]?.label).toBe("person")
      assertSome(A.head(candidates).pipe(O.flatMap((candidate) => candidate.confidence)), UnitInterval.make(0.9))
    })
  )

  it.effect(
    "decodes top-level arrays",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const candidates = yield* parseModelOutput(`[{"label":"organization","text":"Acme"}]`)

      expect(candidates).toHaveLength(1)
      expect(candidates[0]?.text).toBe("Acme")
    })
  )

  it.effect.prop(
    "round-trips schema-derived candidates from both accepted wire shapes",
    { candidates: ExtractionCandidatesArbitrary },
    Effect.fnUntraced(function* ({
      candidates
    }: {
      readonly candidates: ReadonlyArray<ExtractionCandidate>
    }): Effect.fn.Return<void, unknown> {
      const arrayJson = yield* ExtractionCandidates.FromJson.encodeUnknownEffect(candidates)
      const fromArray = yield* parseModelOutput(arrayJson)
      const envelopeJson = yield* encodeCandidateEnvelopeJson({ extractions: candidates })
      const fromEnvelope = yield* parseModelOutput(envelopeJson)

      expect(ExtractionCandidates.equivalence(fromArray, candidates)).toBe(true)
      expect(ExtractionCandidates.equivalence(fromEnvelope, candidates)).toBe(true)
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect(
    "keeps grounded-case encoded optional-key shape unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const unaligned = GroundedExtraction.cases.Unaligned.make({ label: "person", text: "Ada Lovelace" })
      const aligned = GroundedExtraction.cases.MatchExact.make({
        attributes: O.some({ source: "fixture" }),
        anchor: TextAnchor.make({ endChar: S.Natural.make(12), quote: "Ada Lovelace", startChar: S.Natural.make(0) }),
        confidence: UnitInterval.makeOption(0.9),
        label: "person",
        text: "Ada Lovelace"
      })

      const encodedUnaligned = yield* encodeGroundedExtraction(unaligned)
      const encodedAligned = yield* encodeGroundedExtraction(aligned)

      expect(encodedUnaligned).toEqual({
        alignmentStatus: "Unaligned",
        label: "person",
        text: "Ada Lovelace"
      })
      expect(encodedAligned).toEqual({
        alignmentStatus: "MatchExact",
        anchor: { endChar: 12, quote: "Ada Lovelace", startChar: 0 },
        attributes: { source: "fixture" },
        confidence: 0.9,
        label: "person",
        text: "Ada Lovelace"
      })
    })
  )

  it.effect(
    "rejects aligned extraction payloads without complete source evidence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const missingAnchor = yield* decodeUnknownGroundedExtraction({
        alignmentStatus: "MatchExact",
        label: "person",
        text: "Ada Lovelace"
      }).pipe(Effect.flip)
      const emptyAnchor = yield* decodeUnknownGroundedExtraction({
        alignmentStatus: "MatchExact",
        anchor: { endChar: 0, quote: "Ada Lovelace", startChar: 0 },
        label: "person",
        text: "Ada Lovelace"
      }).pipe(Effect.flip)
      const widthMismatch = yield* decodeUnknownGroundedExtraction({
        alignmentStatus: "MatchExact",
        anchor: { endChar: 5, quote: "Ada Lovelace", startChar: 0 },
        label: "person",
        text: "Ada Lovelace"
      }).pipe(Effect.flip)

      expect(missingAnchor).toBeInstanceOf(S.SchemaError)
      expect(emptyAnchor).toBeInstanceOf(S.SchemaError)
      expect(widthMismatch).toBeInstanceOf(S.SchemaError)
    })
  )

  it.effect(
    "reuses candidate bounds for grounded extraction fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const oversizedText = Str.repeat(MAX_CANDIDATE_TEXT_LENGTH + 1)("x")
      const error = yield* decodeGroundedExtraction({
        alignmentStatus: "Unaligned",
        label: "person",
        text: oversizedText
      }).pipe(Effect.flip)

      expect(error).toBeInstanceOf(S.SchemaError)
    })
  )

  it.effect(
    "rejects whitespace-only candidate evidence without normalizing source text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* decodeExtractionCandidate({
        label: "person",
        text: "   \n"
      }).pipe(Effect.flip)

      expect(error).toBeInstanceOf(S.SchemaError)
    })
  )

  it.effect(
    "maps invalid output to a typed LangExtract error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* parseModelOutput(`{"extractions":[{"label":"","text":"Alice"}]}`).pipe(Effect.flip)

      expect(error).toBeInstanceOf(LangExtractError)
      expect(error.reason).toBe("ModelOutputSchemaInvalid")
      assertSome(error.details, { cause: "schema-decode-failed" })
    })
  )

  it.effect(
    "maps malformed JSON to a parse failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* parseModelOutput(`{"extractions":[`).pipe(Effect.flip)

      expect(error).toBeInstanceOf(LangExtractError)
      expect(error.reason).toBe("ModelOutputParseFailed")
      assertSome(error.details, { cause: "json-parse-failed" })
    })
  )

  it.effect(
    "requires at least one extraction target",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* decodeUnknownLangExtractRequest({
        source: sourceForText(""),
        targets: [],
        text: "Alice founded Acme."
      }).pipe(Effect.flip)

      expect(error).toBeInstanceOf(S.SchemaError)

      const annotates = TargetAnnotation.cases.Mention.make({ class: TermIri.make("https://example.org/person") })
      const annotatesWire = yield* TargetAnnotation.encodeEffect(annotates)
      expect(annotatesWire).toMatchObject({ class: "https://example.org/person" })
      expect(P.hasProperty(annotatesWire, "coreference")).toBe(false)
      const request = yield* decodeLangExtractRequest({
        source: sourceForText(""),
        targets: [{ annotates: annotatesWire, kind: "Entity", name: "person" }],
        text: "Alice founded Acme."
      })
      expect(request.targets[0].annotates).toEqual(annotates)

      expect(request.targets).toHaveLength(1)
      expect(request.targets[0].attributes).toEqual([])
      assertNone(request.targets[0].description)
      expect(request.examples).toEqual([])
      assertNone(request.options.fuzzyThreshold)
      assertNone(request.options.maxExtractions)

      const encodedLangExtractRequest = yield* encodeLangExtractRequest(request)
      expect(encodedLangExtractRequest).toEqual({
        source: sourceForText(""),
        examples: [],
        options: {},
        targets: [
          {
            annotates: annotatesWire,
            attributes: [],
            kind: "Entity",
            name: "person"
          }
        ],
        text: "Alice founded Acme."
      })
    })
  )
})
