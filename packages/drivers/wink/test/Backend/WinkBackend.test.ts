/**
 * Proofs for the wink-nlp backend: tokenize, sentencize, posTag, lemmatize and extractEntities produce the expected
 * node shapes, and the unsupported operations (parseDependencies, extractRelations) fail with BackendNotSupported.
 * Runs against the real wink-nlp model through WinkEngineLive.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { NLPBackend, NLPBackendError } from "@beep/nlp-processing/Backend/NLPBackend"
import type { EntityNode } from "@beep/nlp-processing/Graph/Schema"
import type { WinkEngineShape } from "@beep/wink/Wink"
import { WinkEngine, WinkEngineLive } from "@beep/wink/Wink"
import { WinkBackendLive } from "@beep/wink/WinkBackend"

interface Offsets {
  readonly end: number
  readonly start: number
}

const offsetsOf = (entity: EntityNode): O.Option<Offsets> => O.map(entity.span, ({ end, start }) => ({ end, start }))

const TestLayer = Layer.provide(WinkBackendLive, WinkEngineLive)

const UnresolvableSpanEngine = Layer.effect(
  WinkEngine,
  Effect.gen(function* () {
    const live = yield* WinkEngine
    const as: WinkEngineShape["as"] = live.as
    const getCurrentCustomEntities: WinkEngineShape["getCurrentCustomEntities"] = live.getCurrentCustomEntities
    const getRef: WinkEngineShape["getRef"] = live.getRef
    const getWinkDoc: WinkEngineShape["getWinkDoc"] = live.getWinkDoc
    const getWinkTokenCount: WinkEngineShape["getWinkTokenCount"] = live.getWinkTokenCount
    const getWinkTokens: WinkEngineShape["getWinkTokens"] = live.getWinkTokens
    const intrinsicNoun: WinkEngineShape["intrinsicNoun"] = live.intrinsicNoun
    const learnCustomEntities: WinkEngineShape["learnCustomEntities"] = live.learnCustomEntities
    const its: WinkEngineShape["its"] = Effect.map(live.its, (helpers) =>
      Struct.assign(helpers, { span: (): Array<number> => [] })
    )
    return WinkEngine.of({
      as,
      getCurrentCustomEntities,
      getRef,
      getWinkDoc,
      getWinkTokenCount,
      getWinkTokens,
      intrinsicNoun,
      its,
      learnCustomEntities
    })
  })
).pipe(Layer.provide(WinkEngineLive))

const UnresolvableSpanLayer = Layer.provide(WinkBackendLive, UnresolvableSpanEngine)

describe("WinkBackend", () => {
  it.layer(TestLayer, { timeout: "30 seconds" })("resolves a repeated entity surface once per mention", (it) => {
    it.effect(
      "resolves a repeated entity surface once per mention",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const entities = yield* backend.extractEntities("Meet Monday and Monday.")
        const offsets = A.map(entities, offsetsOf)
        deepStrictEqual(offsets, [O.some({ end: 11, start: 5 }), O.some({ end: 22, start: 16 })])
      })
    )
  })

  it.layer(TestLayer, { timeout: "30 seconds" })("tokenizes text into words", (it) => {
    it.effect(
      "tokenizes text into words",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const tokens = yield* backend.tokenize("Hello world")
        assertTrue(A.isReadonlyArrayNonEmpty(tokens))
        assertTrue(A.contains(tokens, "Hello"))
      })
    )
  })

  it.layer(TestLayer, { timeout: "30 seconds" })("splits text into sentences", (it) => {
    it.effect(
      "splits text into sentences",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const sentences = yield* backend.sentencize("Hello world. How are you?")
        strictEqual(A.length(sentences), 2)
      })
    )
  })

  it.layer(TestLayer, { timeout: "30 seconds" })("tags parts of speech, one POSNode per token", (it) => {
    it.effect(
      "tags parts of speech, one POSNode per token",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const tagged = yield* backend.posTag("dogs run")
        const first = A.head(tagged)
        strictEqual(A.length(tagged), 2)
        assertSome(first.pipe(O.map((node) => node.text)), "dogs")
        assertTrue(first.pipe(O.exists((node) => P.isString(node.tag))))
        assertSome(first.pipe(O.map((node) => node.position)), 0)
      })
    )
  })

  it.layer(TestLayer, { timeout: "30 seconds" })("lemmatizes tokens to canonical forms", (it) => {
    it.effect(
      "lemmatizes tokens to canonical forms",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const lemmas = yield* backend.lemmatize("running dogs")
        const first = A.head(lemmas)
        strictEqual(A.length(lemmas), 2)
        assertSome(first.pipe(O.map((node) => node.tokenText)), "running")
        assertTrue(first.pipe(O.exists((node) => P.isString(node.lemma))))
      })
    )
  })

  it.layer(TestLayer, { timeout: "30 seconds" })("extracts entities with a type and span", (it) => {
    it.effect(
      "extracts entities with a type and span",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const entities = yield* backend.extractEntities("Meet me at 5pm on Monday.")
        const located = A.every(
          entities,
          (entity) => P.isString(entity.entityType) && O.exists(entity.span, (span) => span.start < span.end)
        )
        assertTrue(A.isReadonlyArrayNonEmpty(entities))
        assertTrue(located)
      })
    )
  })

  it.layer(TestLayer, { timeout: "30 seconds" })("gives each repeated entity mention its own span", (it) => {
    it.effect(
      "gives each repeated entity mention its own span",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const text = "Email a@b.com then a@b.com again."
        const entities = yield* backend.extractEntities(text)
        const offsets = A.map(entities, offsetsOf)
        const eachSpanReadsItsText = A.every(entities, (entity) =>
          O.exists(entity.span, (span) => Str.slice(span.start, span.end)(text) === entity.text)
        )
        deepStrictEqual(offsets, [O.some({ end: 13, start: 6 }), O.some({ end: 26, start: 19 })])
        assertTrue(eachSpanReadsItsText)
      })
    )
  })

  it.layer(TestLayer, { timeout: "30 seconds" })("takes entity spans from the original text", (it) => {
    it.effect(
      "takes entity spans from the original text",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const entities = yield* backend.extractEntities(`${Str.repeat(65_535)(" ")}a@b.com`)
        const offsets = A.map(entities, offsetsOf)
        deepStrictEqual(
          offsets,
          [O.some({ end: 65_542, start: 65_535 })],
          "wink caps stored preceding spaces at 65,534, so offsets rebuilt from them would drift"
        )
      })
    )
  })

  it.layer(UnresolvableSpanLayer, { timeout: "30 seconds" })(
    "leaves an entity without a token span unresolved",
    (it) => {
      it.effect(
        "leaves an entity without a token span unresolved",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
          const backend = yield* NLPBackend
          const entities = yield* backend.extractEntities("Email a@b.com today.")
          assertTrue(A.isReadonlyArrayNonEmpty(entities))
          A.forEach(entities, (entity) => assertNone(entity.span))
        })
      )
    }
  )

  it.layer(TestLayer, { timeout: "30 seconds" })("fails parseDependencies with BackendNotSupported", (it) => {
    it.effect(
      "fails parseDependencies with BackendNotSupported",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const result = yield* Effect.result(backend.parseDependencies("a sentence"))
        assertTrue(result.pipe(Result.getFailure, O.exists(NLPBackendError.guards.BackendNotSupported)))
      })
    )
  })

  it.layer(TestLayer, { timeout: "30 seconds" })("fails extractRelations with BackendNotSupported", (it) => {
    it.effect(
      "fails extractRelations with BackendNotSupported",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const backend = yield* NLPBackend
        const result = yield* Effect.result(backend.extractRelations("a sentence"))
        assertTrue(result.pipe(Result.getFailure, O.exists(NLPBackendError.guards.BackendNotSupported)))
      })
    )
  })
})
