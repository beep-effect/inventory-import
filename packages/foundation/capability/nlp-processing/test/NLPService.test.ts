import { describe, expect, it } from "@effect/vitest"
import { assertSome, strictEqual } from "@effect/vitest/utils"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import * as Graph from "effect/Graph"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { NLPBackendError, NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
import { BackendCapabilities, NLPBackend } from "@beep/nlp-processing/Backend/NLPBackend"
import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
import type { Sentence } from "@beep/nlp-processing/Core/Sentence"
import type { Token } from "@beep/nlp-processing/Core/Token"
import * as Tok from "@beep/nlp-processing/Core/Tokenization"
import * as NLP from "@beep/nlp-processing/NLPService"

const noTokens: ReadonlyArray<Token> = []
const noSentences: ReadonlyArray<Sentence> = []

const lastTextPerOperation = MutableHashMap.empty<string, string>()

const capabilities: NLPBackendShape["capabilities"] = BackendCapabilities.make({
  constituencyParsing: false,
  coreferenceResolution: false,
  dependencyParsing: false,
  lemmatization: false,
  ner: false,
  posTagging: false,
  relationExtraction: false,
  sentencization: false,
  tokenization: false
})
const name: NLPBackendShape["name"] = "minimal"
const extractEntities: NLPBackendShape["extractEntities"] = (text) =>
  Effect.as(
    Effect.sync(() => MutableHashMap.set(lastTextPerOperation, "extractEntities", text)),
    []
  )
const extractRelations: NLPBackendShape["extractRelations"] = (text) =>
  Effect.as(
    Effect.sync(() => MutableHashMap.set(lastTextPerOperation, "extractRelations", text)),
    []
  )
const lemmatize: NLPBackendShape["lemmatize"] = () => Effect.succeed([])
const parseDependencies: NLPBackendShape["parseDependencies"] = () => Effect.succeed([])
const posTag: NLPBackendShape["posTag"] = (text) =>
  Effect.as(
    Effect.sync(() => MutableHashMap.set(lastTextPerOperation, "posTag", text)),
    []
  )
const sentencize: NLPBackendShape["sentencize"] = (text) => Effect.succeed([text])
const tokenize: NLPBackendShape["tokenize"] = (text) => Effect.succeed(Str.split(" ")(text))

const backend = NLPBackend.of({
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

const tokenizationLayer = Layer.sync(Tok.Tokenization, () => {
  const document: Tok.TokenizationShape["document"] = (text) =>
    Effect.succeed(
      Document.make({
        id: DocumentId.make("doc-001"),
        sentences: Chunk.empty(),
        sentiment: O.none(),
        text,
        tokens: Chunk.empty()
      })
    )
  const sentences: Tok.TokenizationShape["sentences"] = () => Effect.succeed(noSentences)
  const tokenCount: Tok.TokenizationShape["tokenCount"] = () => Effect.succeed(0)
  const tokenize: Tok.TokenizationShape["tokenize"] = () => Effect.succeed(noTokens)
  return Tok.Tokenization.of({ document, sentences, tokenCount, tokenize })
})

describe("NLPService", () => {
  it.effect(
    "forwards each backend operation through the service made from a backend",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError> {
      const service = NLP.make(backend)
      const graph = yield* service.processText("ada lovelace")

      const readBack = yield* service.getBackend
      strictEqual(readBack.name, "minimal")
      MutableHashMap.clear(lastTextPerOperation)
      const entities = yield* service.extractEntities("ada lovelace")
      expect(entities).toStrictEqual([])
      assertSome(MutableHashMap.get(lastTextPerOperation, "extractEntities"), "ada lovelace")
      MutableHashMap.clear(lastTextPerOperation)
      const relations = yield* service.extractRelations("grace hopper")
      expect(relations).toStrictEqual([])
      assertSome(MutableHashMap.get(lastTextPerOperation, "extractRelations"), "grace hopper")
      MutableHashMap.clear(lastTextPerOperation)
      const tags = yield* service.tagPartsOfSpeech("alan turing")
      expect(tags).toStrictEqual([])
      assertSome(MutableHashMap.get(lastTextPerOperation, "posTag"), "alan turing")
      strictEqual(
        MutableHashMap.size(lastTextPerOperation),
        1,
        "each service call reached its backend method, not only the stub's empty result"
      )
      expect(Graph.nodeCount(graph)).toBeGreaterThanOrEqual(2)
    })
  )

  it.layer(NLP.layer(Layer.succeed(NLPBackend, backend)), { timeout: "10 seconds" })(
    "service layer over a backend layer",
    (it) => {
      it.effect(
        "reads every operation through the module accessors",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLP.NLPService> {
          const graph = yield* NLP.processText("ada lovelace")

          MutableHashMap.clear(lastTextPerOperation)
          const entities = yield* NLP.extractEntities("ada lovelace")
          expect(entities).toStrictEqual([])
          assertSome(MutableHashMap.get(lastTextPerOperation, "extractEntities"), "ada lovelace")
          MutableHashMap.clear(lastTextPerOperation)
          const relations = yield* NLP.extractRelations("grace hopper")
          expect(relations).toStrictEqual([])
          assertSome(MutableHashMap.get(lastTextPerOperation, "extractRelations"), "grace hopper")
          MutableHashMap.clear(lastTextPerOperation)
          const tags = yield* NLP.tagPartsOfSpeech("alan turing")
          expect(tags).toStrictEqual([])
          assertSome(MutableHashMap.get(lastTextPerOperation, "posTag"), "alan turing")
          strictEqual(MutableHashMap.size(lastTextPerOperation), 1)
          expect(Graph.nodeCount(graph)).toBeGreaterThanOrEqual(2)
        })
      )
    }
  )

  it.layer(tokenizationLayer, { timeout: "10 seconds" })("tokenization accessors", (it) => {
    it.effect(
      "reads tokenization through the configured service",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Tok.TokenizationError, Tok.Tokenization> {
        const document = yield* Tok.tokenizeToDocument("typed effects")

        const tokens = yield* Tok.tokenize("typed effects")
        expect(tokens).toStrictEqual([])
        const sentences = yield* Tok.sentences("Effect works.")
        expect(sentences).toStrictEqual([])
        const tokenCount = yield* Tok.tokenCount("typed effects")
        strictEqual(tokenCount, 0)
        strictEqual(document.text, "typed effects")
      })
    )
  })
})
