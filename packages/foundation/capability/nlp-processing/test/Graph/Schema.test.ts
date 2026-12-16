import { describe, expect, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"

import * as GraphSchema from "@beep/nlp-processing/Graph/Schema"
import { Position } from "@beep/text/OffsetUnit"

import { fcRuns } from "../support/fcRuns.ts"

const decodeGraphSchemaDependencyNode = S.decodeEffect(GraphSchema.DependencyNode)
const decodeGraphSchemaEntityNode = S.decodeEffect(GraphSchema.EntityNode)
const decodeGraphSchemaLemmaNode = S.decodeEffect(GraphSchema.LemmaNode)
const decodeGraphSchemaNLPAnalysis = S.decodeEffect(GraphSchema.NLPAnalysis)
const decodeGraphSchemaPOSNode = S.decodeEffect(GraphSchema.POSNode)
const decodeGraphSchemaRelationNode = S.decodeEffect(GraphSchema.RelationNode)
const decodeGraphSchemaTextEdge = S.decodeEffect(GraphSchema.TextEdge)
const decodeGraphSchemaTextNode = S.decodeEffect(GraphSchema.TextNode)
const decodeUnknownGraphSchemaTextEdge = S.decodeUnknownEffect(GraphSchema.TextEdge)
const decodeUnknownGraphSchemaTextNode = S.decodeUnknownEffect(GraphSchema.TextNode)
const encodeGraphSchemaDependencyNode = S.encodeEffect(GraphSchema.DependencyNode)
const encodeGraphSchemaEntityNode = S.encodeEffect(GraphSchema.EntityNode)
const encodeGraphSchemaLemmaNode = S.encodeEffect(GraphSchema.LemmaNode)
const encodeGraphSchemaNLPAnalysis = S.encodeEffect(GraphSchema.NLPAnalysis)
const encodeGraphSchemaPOSNode = S.encodeEffect(GraphSchema.POSNode)
const encodeGraphSchemaRelationNode = S.encodeEffect(GraphSchema.RelationNode)
const encodeGraphSchemaTextEdge = S.encodeEffect(GraphSchema.TextEdge)
const encodeGraphSchemaTextNode = S.encodeEffect(GraphSchema.TextNode)

const encodedSpan = ({
  end,
  start
}: {
  readonly end: number
  readonly start: number
}): Effect.Effect<Position.Encoded, S.SchemaError> =>
  pipe(Position.make({ end, start, unit: "Utf16CodeUnit" }), Position.encodeResult, Effect.fromResult)

const TextNodeArbitrary = Arbitrary.schema(GraphSchema.TextNode)
const TextEdgeArbitrary = Arbitrary.schema(GraphSchema.TextEdge)
const EntityNodeArbitrary = Arbitrary.schema(GraphSchema.EntityNode)
const POSNodeArbitrary = Arbitrary.schema(GraphSchema.POSNode)
const LemmaNodeArbitrary = Arbitrary.schema(GraphSchema.LemmaNode)
const DependencyNodeArbitrary = Arbitrary.schema(GraphSchema.DependencyNode)
const RelationNodeArbitrary = Arbitrary.schema(GraphSchema.RelationNode)
const NLPAnalysisArbitrary = Arbitrary.schema(GraphSchema.NLPAnalysis)

describe("TextNode", () => {
  it.effect(
    "decodes a valid node and round-trips",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeGraphSchemaTextNode({ text: "Hello world.", type: "Sentence", timestamp: 0 })
      strictEqual(decoded.text, "Hello world.")
      strictEqual(decoded.type, "Sentence")
      const encoded = yield* encodeGraphSchemaTextNode(decoded)
      const redecoded = yield* decodeGraphSchemaTextNode(encoded)
      strictEqual(redecoded.text, decoded.text)
    })
  )

  it.effect(
    "rejects an unknown node type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GraphSchema.TextNode> {
      const refused = yield* Effect.flip(decodeUnknownGraphSchemaTextNode({ text: "x", type: "bogus", timestamp: 0 }))
      assertTrue(S.isSchemaError(refused))
    })
  )
})

describe("Schema-derived graph payloads", () => {
  it.effect.prop(
    "round-trips generated graph schemas",
    [
      TextNodeArbitrary,
      TextEdgeArbitrary,
      EntityNodeArbitrary,
      POSNodeArbitrary,
      LemmaNodeArbitrary,
      DependencyNodeArbitrary,
      RelationNodeArbitrary,
      NLPAnalysisArbitrary
    ],
    Effect.fnUntraced(function* ([
      textNode,
      textEdge,
      entityNode,
      posNode,
      lemmaNode,
      dependencyNode,
      relationNode,
      analysis
    ]): Effect.fn.Return<void, S.SchemaError> {
      const encodedTextNode = yield* encodeGraphSchemaTextNode(textNode)
      const encodedTextEdge = yield* encodeGraphSchemaTextEdge(textEdge)
      const encodedEntityNode = yield* encodeGraphSchemaEntityNode(entityNode)
      const encodedPOSNode = yield* encodeGraphSchemaPOSNode(posNode)
      const encodedLemmaNode = yield* encodeGraphSchemaLemmaNode(lemmaNode)
      const encodedDependencyNode = yield* encodeGraphSchemaDependencyNode(dependencyNode)
      const encodedRelationNode = yield* encodeGraphSchemaRelationNode(relationNode)
      const encodedAnalysis = yield* encodeGraphSchemaNLPAnalysis(analysis)

      const decodedTextNode = yield* decodeGraphSchemaTextNode(encodedTextNode)
      const decodedTextEdge = yield* decodeGraphSchemaTextEdge(encodedTextEdge)
      const decodedEntityNode = yield* decodeGraphSchemaEntityNode(encodedEntityNode)
      const decodedPOSNode = yield* decodeGraphSchemaPOSNode(encodedPOSNode)
      const decodedLemmaNode = yield* decodeGraphSchemaLemmaNode(encodedLemmaNode)
      const decodedDependencyNode = yield* decodeGraphSchemaDependencyNode(encodedDependencyNode)
      const decodedRelationNode = yield* decodeGraphSchemaRelationNode(encodedRelationNode)
      const decodedAnalysis = yield* decodeGraphSchemaNLPAnalysis(encodedAnalysis)
      expect(decodedTextNode).toEqual(textNode)
      expect(decodedTextEdge).toEqual(textEdge)
      expect(decodedEntityNode).toEqual(entityNode)
      expect(decodedPOSNode).toEqual(posNode)
      expect(decodedLemmaNode).toEqual(lemmaNode)
      expect(decodedDependencyNode).toEqual(dependencyNode)
      expect(decodedRelationNode).toEqual(relationNode)
      expect(decodedAnalysis).toEqual(analysis)
    }),
    { arbitrary: fcRuns(50) }
  )
})

describe("TextEdge", () => {
  it.effect(
    "accepts every declared relation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* Effect.forEach(
        GraphSchema.TextEdgeRelation.literals,
        (relation) => decodeGraphSchemaTextEdge({ relation }),
        { concurrency: 1 }
      )
      deepStrictEqual(
        A.map(decoded, (edge) => edge.relation),
        [
          "Contains",
          "Follows",
          "DerivedFrom",
          "ParentOf",
          "TaggedAs",
          "LemmaOf",
          "HeadOf",
          "DependentOf",
          "EntityMention",
          "RelatesTo"
        ]
      )
    })
  )

  it.effect(
    "rejects an unknown relation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GraphSchema.TextEdge> {
      const refused = yield* Effect.flip(decodeUnknownGraphSchemaTextEdge({ relation: "nope" }))
      assertTrue(S.isSchemaError(refused))
    })
  )
})

describe("Annotation nodes round-trip", () => {
  it.effect(
    "EntityNode preserves span and type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const span = yield* encodedSpan({ end: 10, start: 0 })
      const decoded = yield* decodeGraphSchemaEntityNode({
        text: "Apple Inc.",
        entityType: "ORG",
        span,
        timestamp: 0
      })
      strictEqual(decoded.entityType, "ORG")
      expect(decoded.span).toEqual(Position.makeOption({ unit: "Utf16CodeUnit", start: 0, end: 10 }))
      const encoded = yield* encodeGraphSchemaEntityNode(decoded)
      const redecoded = yield* decodeGraphSchemaEntityNode(encoded)
      strictEqual(redecoded.text, "Apple Inc.")
    })
  )

  it.effect(
    "POSNode and LemmaNode decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pos = yield* decodeGraphSchemaPOSNode({ text: "runs", tag: "VBZ", position: 1, timestamp: 0 })
      strictEqual(pos.tag, "VBZ")
      const lemma = yield* decodeGraphSchemaLemmaNode({ tokenText: "running", lemma: "run", position: 0, timestamp: 0 })
      strictEqual(lemma.lemma, "run")
    })
  )

  it.effect(
    "DependencyNode and RelationNode decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const dep = yield* decodeGraphSchemaDependencyNode({
        relation: "nsubj",
        head: { text: "runs", position: 2 },
        dependent: { text: "dog", position: 1 },
        distance: 1,
        timestamp: 0
      })
      strictEqual(dep.relation, "nsubj")
      const subjectSpan = yield* encodedSpan({ end: 10, start: 0 })
      const objectSpan = yield* encodedSpan({ end: 24, start: 14 })
      const rel = yield* decodeGraphSchemaRelationNode({
        relationType: "FOUNDED_BY",
        subject: {
          text: "Apple Inc.",
          entityType: "ORG",
          span: subjectSpan
        },
        object: {
          text: "Steve Jobs",
          entityType: "PERSON",
          span: objectSpan
        },
        timestamp: 0
      })
      strictEqual(rel.relationType, "FOUNDED_BY")
    })
  )
})

describe("NLPAnalysis", () => {
  it.effect(
    "decodes a summary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeGraphSchemaNLPAnalysis({
        text: "Hi there. Bye.",
        sentences: ["Hi there.", "Bye."],
        tokens: ["Hi", "there", ".", "Bye", "."],
        wordCount: 5
      })
      strictEqual(A.length(decoded.sentences), 2)
      strictEqual(decoded.wordCount, 5)
    })
  )
})
