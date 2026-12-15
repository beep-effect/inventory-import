/**
 * Proofs for the NLPService facade over the wink backend: processText builds an annotated text graph, and the entity
 * and part-of-speech accessors delegate to the backend.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as EffectGraph from "effect/Graph"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"

import * as Graph from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
import { TextNodeType } from "@beep/nlp-processing/Graph/Schema"
import * as NLPService from "@beep/nlp-processing/NLPService"
import { WinkEngineLive } from "@beep/wink/Wink"
import { WinkBackendLive } from "@beep/wink/WinkBackend"

const TestLayer = WinkBackendLive.pipe(NLPService.layer, Layer.provide(WinkEngineLive))

describe("NLPService", () => {
  it.layer(TestLayer, { timeout: "30 seconds" })(
    "processText builds an annotated text graph with a document root",
    (it) => {
      it.effect(
        "processText builds an annotated text graph with a document root",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, NLPService.NLPService> {
          const graph = yield* NLPService.processText("The cat sat. The dog ran.")
          assertTrue(EffectGraph.nodeCount(graph) > 0)
          const documents = graph.pipe(
            Graph.getTextNodes,
            A.filter((entry) => TextNodeType.is.Document(entry.node.type))
          )
          strictEqual(A.length(documents), 1)
        })
      )
    }
  )

  it.layer(TestLayer, { timeout: "30 seconds" })("tagPartsOfSpeech delegates to the backend", (it) => {
    it.effect(
      "tagPartsOfSpeech delegates to the backend",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, NLPService.NLPService> {
        const tagged = yield* NLPService.tagPartsOfSpeech("dogs run")
        strictEqual(A.length(tagged), 2)
      })
    )
  })

  it.layer(TestLayer, { timeout: "30 seconds" })("extractEntities delegates to the backend", (it) => {
    it.effect(
      "extractEntities delegates to the backend",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, NLPService.NLPService> {
        const entities = yield* NLPService.extractEntities("Meet me at 5pm.")
        assertTrue(A.isReadonlyArrayNonEmpty(entities))
        assertTrue(A.every(entities, (entity) => P.isString(entity.entityType)))
      })
    )
  })
})
