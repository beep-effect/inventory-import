import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { makeAnnotationDocument, makeDocumentCodec, referencesResolve } from "@beep/annotation/AnnotationDocument"
import { AnnotationTargets } from "@beep/annotation/AnnotationId"
import type { ClosedKindRegistry, KindRegistry } from "@beep/annotation/Kind"
import { defineKind } from "@beep/annotation/Kind"
import {
  Chunk,
  CorefCandidate,
  DocumentKinds,
  ExtractionDocument,
  ExtractionKinds,
  Figure,
  OaKinds,
  Section,
  StructureKinds,
  TextDocument
} from "@beep/annotation/Kinds"
import { expand } from "@beep/rdf/Registry"
import { TermIri } from "@beep/rdf/Term"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { fixtureAnnotations, fixtureMentions, fixtureParts } from "./support/fixtures.ts"
import { annotationIdOf, kindNameOf } from "./support/generators.ts"

const closedAtTypeLevel: ReadonlyArray<ClosedKindRegistry<KindRegistry>> = [
  ExtractionKinds satisfies ClosedKindRegistry<typeof ExtractionKinds>,
  StructureKinds satisfies ClosedKindRegistry<typeof StructureKinds>,
  DocumentKinds satisfies ClosedKindRegistry<typeof DocumentKinds>,
  OaKinds satisfies ClosedKindRegistry<typeof OaKinds>
]

const extractionCodec = makeDocumentCodec({ schema: ExtractionDocument, kinds: ExtractionKinds })

type ExtractionAssembleError = Effect.Error<ReturnType<typeof extractionCodec.assemble>>

const AnyCase = makeAnnotationDocument(DocumentKinds).Annotation

const ExtractionCase = makeAnnotationDocument(ExtractionKinds).Annotation

class EncodedCase extends S.Opaque<EncodedCase, { readonly brand: unique symbol }>()(
  S.Struct({ body: S.Unknown }).pipe(
    $I.annotate("EncodedCase", { description: "The JSON body of one encoded annotation." })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(EncodedCase)
}

const Unregistered = defineKind({
  name: "Unknown",
  iri: TermIri.make("https://example.org/Unknown"),
  body: S.Struct({}),
  references: [],
  referencedIds: () => A.empty()
})

const widen = S.decodeUnknownEffect(S.toType(TextDocument))

class Bodies extends S.Opaque<Bodies, { readonly brand: unique symbol }>()(
  S.Struct({ section: Section, chunk: Chunk, figure: Figure }).pipe(
    $I.annotate("Bodies", { description: "One body of each of three kinds, for the JSON round trip." })
  )
) {
  static readonly Json = S.toCodecJson(Bodies).pipe(
    withStatics((wire) => ({ encodeResult: S.encodeResult(wire), decodeUnknownResult: S.decodeUnknownResult(wire) }))
  )
}

const bodiesCase = Arbitrary.map(
  Arbitrary.all({
    section: Arbitrary.schema(Section),
    chunk: Arbitrary.schema(Chunk),
    figure: Arbitrary.schema(Figure)
  }),
  (bodies) => Bodies.make(bodies)
)

const encodeCase = flow(
  S.encodeResult(S.toCodecJson(AnyCase)),
  Result.flatMap(EncodedCase.decodeUnknownResult),
  Result.getOrThrow
)

describe("@beep/annotation kinds", () => {
  it("keeps every registry closed: each name is its key and every reference is registered", () => {
    expect(closedAtTypeLevel).toHaveLength(4)
    const registries: ReadonlyArray<KindRegistry> = [ExtractionKinds, StructureKinds, DocumentKinds, OaKinds]
    for (const kinds of registries) {
      for (const [key, kind] of R.toEntries(kinds)) {
        expect(kind.name).toBe(key)
        expect(A.every(kind.references, (reference) => R.has(kinds, reference))).toBe(true)
      }
    }
  })

  it("reads every kind IRI from the annotation namespace of the registry", () => {
    for (const [name, kind] of R.toEntries(DocumentKinds)) {
      assertSome(expand(`annotation:${name}`), kind.iri)
    }
  })

  it("gives levels to the structure and segmentation kinds only", () => {
    expect(R.map(StructureKinds, (kind) => O.getOrThrow(kind.level))).toEqual({
      Section: 0,
      Title: 1,
      Figure: 1,
      Paragraph: 1,
      Sentence: 2,
      Word: 3
    })
    assertTrue(A.every(R.values(ExtractionKinds), (kind) => O.isNone(kind.level)))
  })

  it("holds the five OA kinds as the document kinds themselves", () => {
    expect(R.keys(OaKinds)).toEqual(["Mention", "Title", "Paragraph", "Sentence", "Word"])
    for (const [name, kind] of R.toEntries(OaKinds)) {
      expect(kind).toBe(DocumentKinds[name])
    }
    expect(R.keys(DocumentKinds)).toHaveLength(10)
  })

  it("encodes each body to its JSON form", () => {
    const encoded = A.map(fixtureAnnotations, (annotation) => {
      const { body } = encodeCase(annotation)
      return [kindNameOf(annotation), body] as const
    })
    const examiner = annotationIdOf(fixtureMentions.examiner)
    const claim = annotationIdOf(fixtureMentions.claim)
    expect(encoded).toEqual([
      ["Section", { depth: 1 }],
      ["Paragraph", {}],
      ["Title", {}],
      ["Sentence", {}],
      ["Sentence", {}],
      ["Word", {}],
      ["Figure", { label: "Figure 2" }],
      ["Chunk", { ordinal: 0 }],
      ["Mention", { class: "https://beep-effect.com/ns/semantica/person" }],
      ["Mention", { class: "https://beep-effect.com/ns/office-action/claim" }],
      [
        "RelationCandidate",
        { subject: examiner, predicate: "https://beep-effect.com/ns/semantica/selected", object: claim }
      ],
      ["CorefCandidate", { members: A.sort([examiner, claim], Str.Order) }]
    ])
    assertSuccess(S.encodeResult(Figure)(Figure.make({ label: O.none() })), {})
  })

  it.prop(
    "round-trips generated bodies through their kinds' JSON codecs",
    [bodiesCase],
    ([bodies]) => {
      const reread = Bodies.Json.encodeResult(bodies).pipe(Result.flatMap(Bodies.Json.decodeUnknownResult))
      expect(
        Result.getOrThrow(reread),
        "Arbitrary.schema draws null-prototype objects, so compare structurally"
      ).toEqual(bodies)
    },
    { arbitrary: fcRuns(100) }
  )

  it("refuses an empty target set, a one-member cluster and a heading depth outside 1 to 6", () => {
    assertNone(S.decodeOption(AnnotationTargets)([]))
    const member = annotationIdOf(fixtureMentions.claim)
    assertNone(S.decodeOption(CorefCandidate)({ members: [member, member] }))
    expect(A.map([0, 1, 6, 7], (depth) => S.is(Section)({ depth }))).toEqual([false, true, true, false])
  })

  it("does not resolve the references of an annotation whose kind is not registered", () => {
    const [first] = fixtureAnnotations
    const view = {
      text: fixtureParts.text,
      anchors: HashMap.empty(),
      annotations: HashMap.make([annotationIdOf(first), Unregistered.case.make({ targets: first.targets, body: {} })]),
      attribution: HashMap.empty()
    }
    expect(referencesResolve(DocumentKinds)(view)).toBe(false)
    expect(referencesResolve(DocumentKinds)({ ...view, annotations: HashMap.empty() })).toBe(true)
  })
})

it.layer(Digest.layerWebCrypto)("@beep/annotation documents over the kinds", (it) => {
  it.effect(
    "widens an extraction document to a text document by decoding its type side",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionAssembleError | S.SchemaError, Digest.Digest> {
      const extraction = A.filter(fixtureAnnotations, S.is(ExtractionCase))
      const document = yield* extractionCodec.assemble({ ...fixtureParts, annotations: extraction })
      const widened = yield* widen(document)
      expect(HashMap.size(widened.annotations)).toBe(5)
      expect(widened.annotations.pipe(HashMap.keys, HashSet.fromIterable)).toEqual(
        document.annotations.pipe(HashMap.keys, HashSet.fromIterable)
      )
    })
  )
})
