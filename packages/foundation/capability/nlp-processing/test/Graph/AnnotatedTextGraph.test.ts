import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { NLPBackendError, NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
import { BackendCapabilities, NLPBackend } from "@beep/nlp-processing/Backend/NLPBackend"
import * as ATG from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
import { EntityNode, LemmaNode, POSNode } from "@beep/nlp-processing/Graph/Schema"
import { Position } from "@beep/text/OffsetUnit"

import { fcRuns } from "../support/fcRuns.ts"
import { provideScopedLayer } from "../support/provideScopedLayer.ts"

const words = (text: string): ReadonlyArray<string> => A.filter(Str.split(/\s+/)(text), Str.isNonEmpty)

const isCapitalized = (word: string): boolean => /^[A-Z]/.test(word)

const capabilities: NLPBackendShape["capabilities"] = BackendCapabilities.make({
  constituencyParsing: false,
  coreferenceResolution: false,
  dependencyParsing: true,
  lemmatization: true,
  ner: true,
  posTagging: true,
  relationExtraction: false,
  sentencization: true,
  tokenization: true
})
const name: NLPBackendShape["name"] = "stub"
const tokenize: NLPBackendShape["tokenize"] = (text) => Effect.succeed(words(text))
const sentencize: NLPBackendShape["sentencize"] = (text) =>
  Effect.succeed(pipe(Str.split(/(?<=[.!?])\s+/)(text), A.filter(Str.isNonEmpty)))
const posTag: NLPBackendShape["posTag"] = (text) =>
  Effect.succeed(
    A.map(words(text), (word, position) => POSNode.make({ position, tag: "NOUN", text: word, timestamp: 0 }))
  )
const lemmatize: NLPBackendShape["lemmatize"] = (text) =>
  Effect.succeed(
    A.map(words(text), (word, position) => LemmaNode.make({ lemma: word, position, timestamp: 0, tokenText: word }))
  )
const extractEntities: NLPBackendShape["extractEntities"] = (text) =>
  Effect.succeed(
    pipe(
      words(text),
      A.filter(isCapitalized),
      A.map((word) =>
        EntityNode.make({
          entityType: "MISC",
          span: Position.makeOption({ end: word.length, start: 0, unit: "Utf16CodeUnit" }),
          text: word,
          timestamp: 0
        })
      )
    )
  )
const parseDependencies: NLPBackendShape["parseDependencies"] = () => Effect.succeed([])
const extractRelations: NLPBackendShape["extractRelations"] = () => Effect.succeed([])

const StubBackend = Layer.succeed(
  NLPBackend,
  NLPBackend.of({
    capabilities,
    extractEntities,
    extractRelations,
    lemmatize,
    name,
    parseDependencies,
    posTag,
    sentencize,
    tokenize
  })
)

describe("AnnotatedTextGraph construction", () => {
  const equivalent = S.toEquivalence(ATG.AnnotatedNode)
  it.effect.prop(
    "round-trips schema-derived annotated nodes",
    [Arbitrary.schema(ATG.AnnotatedNode)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(ATG.AnnotatedNode)(value)
      const decoded = yield* S.decodeEffect(ATG.AnnotatedNode)(encoded)
      assertTrue(equivalent(decoded, value))
    }),
    { arbitrary: fcRuns(50) }
  )

  it("empty has no nodes", () => {
    strictEqual(ATG.nodeCount(ATG.empty()), 0)
  })

  it.effect(
    "fromDocumentAnnotated builds the document, its sentences and their annotations",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError> {
      const graph = yield* ATG.fromDocumentAnnotated("Apple makes phones. Steve founded it.", {}).pipe(
        provideScopedLayer(StubBackend)
      )
      strictEqual(ATG.getTextNodes(graph).length, 3)
      expect(ATG.getPOSNodes(graph).length).toBeGreaterThan(0)
      expect(ATG.getLemmaNodes(graph).length).toBeGreaterThan(0)
      expect(ATG.getEntityNodes(graph).length).toBeGreaterThan(0)
    })
  )
})

describe("AnnotatedTextGraph annotation passes are idempotent", () => {
  it.effect(
    "re-running addPOSAnnotations does not duplicate",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError> {
      const first = yield* ATG.fromDocumentAnnotated("One two three.", {
        includeEntities: false,
        includeLemmas: false,
        includePOS: true
      }).pipe(provideScopedLayer(StubBackend))
      const second = yield* ATG.addPOSAnnotations(first).pipe(provideScopedLayer(StubBackend))
      strictEqual(ATG.getPOSNodes(second).length, ATG.getPOSNodes(first).length)
    })
  )

  it.effect(
    "re-running addEntityAnnotations does not duplicate",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError> {
      const first = yield* ATG.fromDocumentAnnotated({
        includeEntities: true,
        includeLemmas: false,
        includePOS: false
      })("Apple Steve Jobs.").pipe(provideScopedLayer(StubBackend))
      const entitiesAfterFirst = ATG.getEntityNodes(first).length
      expect(entitiesAfterFirst).toBeGreaterThan(0)
      const second = yield* ATG.addEntityAnnotations(first).pipe(provideScopedLayer(StubBackend))
      strictEqual(ATG.getEntityNodes(second).length, entitiesAfterFirst)
    })
  )
})

describe("AnnotatedTextGraph queries", () => {
  it.effect(
    "countNodesByType sums to the node count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError> {
      const graph = yield* ATG.fromDocumentAnnotated("Hello world.", {}).pipe(provideScopedLayer(StubBackend))
      const sum = pipe(graph, ATG.countNodesByType, R.values, Num.sumAll)
      strictEqual(sum, ATG.nodeCount(graph))
    })
  )

  it.effect(
    "filterByPOSTag returns only matching nodes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError> {
      const graph = yield* ATG.fromDocumentAnnotated("Alpha beta gamma.", {
        includeEntities: false,
        includeLemmas: false,
        includePOS: true
      }).pipe(provideScopedLayer(StubBackend))
      const nouns = ATG.filterByPOSTag(graph, "NOUN")
      expect(nouns.length).toBeGreaterThan(0)
      assertTrue(A.every(nouns, (node) => node.tag === "NOUN"))
      strictEqual(ATG.filterByPOSTag("VB")(graph).length, 0)
    })
  )

  it.effect(
    "type guards tell the node union apart",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError> {
      const graph = yield* ATG.fromDocumentAnnotated("Hi.", {
        includeEntities: false,
        includeLemmas: false,
        includePOS: true
      }).pipe(provideScopedLayer(StubBackend))
      const nodes = ATG.toArray(graph)
      assertTrue(A.some(nodes, ATG.isTextNode))
      assertTrue(A.some(nodes, ATG.isPOSNode))
      assertFalse(A.some(nodes, ATG.isRelationNode))
    })
  )
})
