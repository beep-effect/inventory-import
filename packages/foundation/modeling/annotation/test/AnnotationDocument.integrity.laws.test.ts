import { expect, it } from "@effect/vitest"
import { assertEquals, assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { constFalse, constTrue, dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import {
  DocumentAssemblyRefused,
  DocumentKeyMismatch,
  DocumentKeyRepeated,
  makeAnnotationDocument,
  referencesResolve
} from "@beep/annotation/AnnotationDocument"
import { AnnotationId } from "@beep/annotation/AnnotationId"
import { defineKind } from "@beep/annotation/Kind"
import { DocumentKinds, StructureKinds, TextDocument } from "@beep/annotation/Kinds"
import { merge } from "@beep/annotation/Merge"
import { RestrictionNotClosed, closure, restrict } from "@beep/annotation/Restrict"
import { TermIri } from "@beep/rdf/Term"
import { ContentHash } from "@beep/schema/ContentHash"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"
import { anchoredOn } from "@beep/text/Arbitrary"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { codec, fixtureMentions, fixtureParts, fixtureRows, fixtureText } from "./support/fixtures.ts"
import { documentCase, kindSet, kindSetCase, mergeTripleCase, runOf } from "./support/generators.ts"

const Note = defineKind({
  name: "Note",
  iri: TermIri.make("https://example.org/Note"),
  body: S.String,
  references: [],
  referencedIds: () => A.empty()
})

const parts = makeAnnotationDocument({ Note })
class DocumentFields extends S.Opaque<DocumentFields, { readonly brand: unique symbol }>()(
  S.Struct(parts.fields).pipe(
    $I.annotate("DocumentFields", { description: "Annotation document fields before integrity checks." })
  )
) {
  static readonly JsonValue = S.toCodecJson(DocumentFields).pipe(
    withStatics((wire) => ({ decodeResult: S.decodeResult(wire) }))
  )
}
const decodeDocument = S.decodeUnknownResult(S.toCodecJson(DocumentFields.check(parts.checks)))
const text = {
  extractor: { name: "utf8", version: "1" },
  locator: "documents/office-action.txt",
  normalizationVersion: "raw/1",
  scopeRef: "matter:example",
  sourceDigest: "sha256:f9f36e4b907305c0ee611ba089d5aeccfe3f61c6c899b128582d445ed63a6295",
  sourceRef: "source:office-action",
  textDigest: "sha256:be31c93675d4c936f69624f66ed528d75b87713f05a242eea1febcc0ea27251a"
}

it("accepts an empty annotation document over a known capture", () => {
  const decoded = decodeDocument({ text, anchors: [], annotations: [], attribution: [] }).pipe(Result.getOrThrow)
  expect(decoded.text.scopeRef).toBe(text.scopeRef)
  expect(HashMap.size(decoded.annotations)).toBe(0)
})

it("rejects a generation whose annotation is absent", () => {
  const content = "sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9"
  const generation = {
    content,
    activity: "sha256:2a2b259a63e6402ee336c2e1d4f1023b98bee9880bfa586fface844bca277388",
    run: "sha256:e1303854ed5d9fddcba55d0d0ae4e4dd5d9ca20c4e4738e0ba643f5696575acd"
  }
  const wire = { text, anchors: [], annotations: [], attribution: [[content, [generation]]] }
  const decoded = DocumentFields.JsonValue.decodeResult(wire).pipe(Result.getOrThrow)
  expect(HashMap.size(decoded.attribution)).toBe(1)
  assertFailure(Result.mapError(decodeDocument(wire), S.isSchemaError), true)
})

const runs = { arbitrary: fcRuns(100) }

const decodeBare = S.decodeUnknownEffect(S.toCodecJson(TextDocument))

const isTextDocument = S.is(TextDocument)

const resolves = referencesResolve(DocumentKinds)

const restrictTo = restrict(DocumentKinds)

const closed = closure(DocumentKinds)

type AssembleError = Effect.Error<ReturnType<typeof codec.assemble>>

type DecodeError = Effect.Error<ReturnType<typeof codec.decode>>

const json = (value: unknown): unknown => value

const fake = ContentHash.make(`sha256:${Str.repeat(64)("f")}`)

const replaceEverywhere: {
  (from: string, to: string): (value: unknown) => unknown
  (value: unknown, from: string, to: string): unknown
} = dual(3, (value: unknown, from: string, to: string): unknown =>
  UnknownValue.FromJson.encodeResult(value).pipe(
    Result.map(Str.replaceAll(from, to)),
    Result.flatMap(UnknownValue.FromJson.decodeUnknownResult),
    Result.getOrThrow
  )
)

const isStructure = Match.type<{ readonly _tag: string }>().pipe(
  Match.tags(R.map(StructureKinds, () => constTrue)),
  Match.orElse(constFalse)
)

const expectIntegrity = Effect.fnUntraced(function* (
  document: TextDocument
): Effect.fn.Return<void, DecodeError | S.SchemaError, Digest.Digest> {
  for (const annotation of HashMap.values(document.annotations)) {
    for (const target of annotation.targets) {
      expect(HashMap.has(document.anchors, target)).toBe(true)
    }
  }
  expect(resolves(document)).toBe(true)
  expect(isTextDocument(document)).toBe(true)
  const reread = yield* codec.encode(document).pipe(Effect.flatMap(codec.decode))
  assertEquals(reread, document)
})

it.layer(Digest.layerWebCrypto, { timeout: "30 seconds" })("@beep/annotation referential integrity", (it) => {
  it.effect.prop(
    "L2-4 targets and body references resolve after merge and restriction",
    [mergeTripleCase, kindSetCase],
    Effect.fnUntraced(function* ([{ triple }, keep]): Effect.fn.Return<
      void,
      DecodeError | S.SchemaError,
      Digest.Digest
    > {
      const [a, b] = triple
      const documents = Result.match(merge(a, b), {
        onFailure: () => triple,
        onSuccess: (merged) => A.append(triple, merged)
      })
      const closedKeep = closed(keep)
      for (const document of documents) {
        yield* expectIntegrity(document)
        const restricted = restrictTo(closedKeep)(document).pipe(Result.getOrThrow)
        yield* expectIntegrity(restricted)
        const missing = HashSet.difference(closedKeep, keep)
        assertEquals(
          restrictTo(keep)(document),
          HashSet.isEmpty(missing) ? Result.succeed(restricted) : Result.fail(RestrictionNotClosed.make({ missing }))
        )
      }
    }),
    runs
  )

  it.effect(
    "L2-4 restricting to relation candidates refuses with the missing Mention",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AssembleError, Digest.Digest> {
      const document = yield* codec.assemble(fixtureParts)
      assertEquals(
        restrictTo(kindSet("RelationCandidate"))(document),
        Result.fail(RestrictionNotClosed.make({ missing: HashSet.make("Mention") }))
      )
    })
  )

  it.effect.prop(
    "L2-4 a consistently forged annotation key passes the bare schema and fails the checked decode",
    [documentCase],
    Effect.fnUntraced(function* ([{ document }]): Effect.fn.Return<void, S.SchemaError | TextDocument, Digest.Digest> {
      const encoded = yield* codec.encode(document)
      const leastUnreferencedStructureKey = document.annotations.pipe(
        HashMap.filter(isStructure),
        HashMap.keys,
        A.fromIterable,
        A.sort(Str.Order),
        A.head,
        O.getOrThrow
      )
      const generations = document.attribution.pipe(
        HashMap.get(leastUnreferencedStructureKey),
        O.getOrThrow,
        A.fromIterable
      )
      const forged = replaceEverywhere(
        A.reduce(generations, json(encoded), (json, { run, activity }) =>
          replaceEverywhere(json, run, runOf({ content: AnnotationId.make(fake), activity }))
        ),
        leastUnreferencedStructureKey,
        fake
      )
      yield* decodeBare(forged)
      const refused = yield* Effect.flip(codec.decode(forged))
      expect(refused).toEqual(DocumentKeyMismatch.make({ table: "annotations", key: fake }))
      const head = O.getOrThrow(A.head(encoded.annotations))
      const repeated = { ...encoded, annotations: A.append(encoded.annotations, head) }
      const refusedRepeat = yield* Effect.flip(codec.decode(repeated))
      expect(refusedRepeat, "a repeated annotation key, which the bare schema would collapse, is refused").toEqual(
        DocumentKeyRepeated.make({ table: "annotations", key: head[0] })
      )
    }),
    runs
  )

  it.effect(
    "L2-4 assemble refuses an anchor off the capture, a target without an anchor and an unresolved reference",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TextDocument, Digest.Digest> {
      const otherCapture = SourceTextIdentity.make(Struct.assign(fixtureParts.text, { scopeRef: "matter:other" }))
      const cases = [
        [
          { anchors: A.append(fixtureParts.anchors, anchoredOn(otherCapture, fixtureText, { start: 0, end: 3 })) },
          "AnchorOffCapture"
        ],
        [{ anchors: A.filter(fixtureParts.anchors, (row) => row !== fixtureRows.examiner) }, "TargetWithoutAnchor"],
        [
          { annotations: A.filter(fixtureParts.annotations, (annotation) => annotation !== fixtureMentions.claim) },
          "ReferenceUnresolved"
        ]
      ] as const
      for (const [change, reason] of cases) {
        const refused = yield* Effect.flip(codec.assemble({ ...fixtureParts, ...change }))
        expect(refused).toEqual(DocumentAssemblyRefused.make({ reason }))
      }
    })
  )
})
