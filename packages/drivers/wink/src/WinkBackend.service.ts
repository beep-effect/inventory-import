/**
 * The `NLPBackend` of `@beep/nlp-processing`, answered by the live wink engine: tokens, sentences, part-of-speech
 * tags, lemmas and entities, each located in its source text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { Detail, ItsFunction } from "wink-nlp"

import type { NLPBackendError, NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
import { BackendCapabilities, NLPBackend, notSupported, operationError } from "@beep/nlp-processing/Backend/NLPBackend"
import * as GraphSchema from "@beep/nlp-processing/Graph/Schema"
import { Position } from "@beep/text/OffsetUnit"
import { Resolution, resolve } from "@beep/text/Resolution"

import { WinkEngine } from "./Wink.service.ts"

const BACKEND_NAME = "wink-nlp"

const capabilities: BackendCapabilities = BackendCapabilities.make({
  constituencyParsing: false,
  coreferenceResolution: false,
  dependencyParsing: false,
  lemmatization: true,
  ner: true,
  posTagging: true,
  relationExtraction: false,
  sentencization: true,
  tokenization: true
})

interface CharSpan {
  readonly end: number
  readonly start: number
}

const tokenCharSpans = (input: {
  readonly text: string
  readonly values: ReadonlyArray<string>
}): O.Option<ReadonlyArray<CharSpan>> => {
  const [, spans] = A.mapAccum(input.values, O.some(0), (cursor, value) => {
    const start = O.flatMap(cursor, (from) => O.map(Str.indexOf(value)(Str.slice(from)(input.text)), Num.sum(from)))
    return [
      O.map(start, Num.sum(Str.length(value))),
      O.map(start, (at): CharSpan => ({ end: at + Str.length(value), start: at }))
    ]
  })
  return O.all(spans)
}

const entityCharSpan = (input: {
  readonly tokens: ReadonlyArray<CharSpan>
  readonly inclusiveTokenRange: ReadonlyArray<number>
}): O.Option<CharSpan> =>
  A.get(input.inclusiveTokenRange, 0).pipe(
    O.flatMap((first) => A.get(input.tokens, first)),
    O.zipWith(
      A.get(input.inclusiveTokenRange, 1).pipe(O.flatMap((last) => A.get(input.tokens, last))),
      (first, last): CharSpan => ({ end: last.end, start: first.start })
    )
  )

const entityPosition = (input: {
  readonly text: string
  readonly located: CharSpan
  readonly value: string
}): O.Option<Position> =>
  O.flatMap(
    Position.makeOption({ end: input.located.end, start: input.located.start, unit: "Utf16CodeUnit" }),
    (position) =>
      Resolution.match(resolve(input.text, position), {
        Unique: (unique) => (Str.Equivalence(unique.quote, input.value) ? O.some(unique.position) : O.none()),
        Ambiguous: () => O.none(),
        NotFound: () => O.none()
      })
  )

const toOpError = (operation: string) => (cause: unknown) => operationError(BACKEND_NAME, operation, cause)

const makeWinkBackend = Effect.gen(function* () {
  const engine = yield* WinkEngine

  const tokenize: NLPBackendShape["tokenize"] = Effect.fn("WinkBackend.tokenize")(function* (
    text: string
  ): Effect.fn.Return<ReadonlyArray<string>, NLPBackendError> {
    const document = yield* Effect.mapError(engine.getWinkDoc(text), toOpError("tokenize"))
    return document.tokens().out()
  })

  const sentencize: NLPBackendShape["sentencize"] = Effect.fn("WinkBackend.sentencize")(function* (
    text: string
  ): Effect.fn.Return<ReadonlyArray<string>, NLPBackendError> {
    const document = yield* Effect.mapError(engine.getWinkDoc(text), toOpError("sentencize"))
    return document.sentences().out()
  })

  const posTag: NLPBackendShape["posTag"] = Effect.fn("WinkBackend.posTag")(function* (
    text: string
  ): Effect.fn.Return<ReadonlyArray<GraphSchema.POSNode>, NLPBackendError> {
    const document = yield* Effect.mapError(engine.getWinkDoc(text), toOpError("posTag"))
    const its = yield* Effect.mapError(engine.its, toOpError("posTag"))
    const timestamp = yield* Clock.currentTimeMillis
    const valueAccessor: ItsFunction<string> = its.value
    const posAccessor: ItsFunction<string> = its.pos
    const tags = document.tokens().out(posAccessor)
    return A.map(document.tokens().out(valueAccessor), (token, index) => {
      const tag = A.get(tags, index)
      return GraphSchema.POSNode.make({
        position: index,
        tag: O.isSome(tag) ? tag.value : "UNKNOWN",
        text: token,
        timestamp
      })
    })
  })

  const lemmatize: NLPBackendShape["lemmatize"] = Effect.fn("WinkBackend.lemmatize")(function* (
    text: string
  ): Effect.fn.Return<ReadonlyArray<GraphSchema.LemmaNode>, NLPBackendError> {
    const document = yield* Effect.mapError(engine.getWinkDoc(text), toOpError("lemmatize"))
    const its = yield* Effect.mapError(engine.its, toOpError("lemmatize"))
    const timestamp = yield* Clock.currentTimeMillis
    const valueAccessor: ItsFunction<string> = its.value
    const lemmaAccessor: ItsFunction<string> = (index, token, _cache, addons) => its.lemma(index, token, addons)
    const lemmas = document.tokens().out(lemmaAccessor)
    return A.map(document.tokens().out(valueAccessor), (token, index) => {
      const lemma = A.get(lemmas, index)
      return GraphSchema.LemmaNode.make({
        lemma: O.isSome(lemma) ? lemma.value : token,
        position: index,
        timestamp,
        tokenText: token
      })
    })
  })

  const extractEntities: NLPBackendShape["extractEntities"] = Effect.fn("WinkBackend.extractEntities")(function* (
    text: string
  ): Effect.fn.Return<ReadonlyArray<GraphSchema.EntityNode>, NLPBackendError> {
    const document = yield* Effect.mapError(engine.getWinkDoc(text), toOpError("extractEntities"))
    const its = yield* Effect.mapError(engine.its, toOpError("extractEntities"))
    const timestamp = yield* Clock.currentTimeMillis
    const detailAccessor: ItsFunction<Detail> = its.detail
    const spanAccessor: ItsFunction<Array<number>> = its.span
    const details = document.entities().out(detailAccessor)
    const tokenRanges: ReadonlyArray<ReadonlyArray<number> | string> = document.entities().out(spanAccessor)
    const tokens = tokenCharSpans({ text, values: document.tokens().out() })
    return A.map(details, (element, index) => {
      const detail = P.isString(element) ? { type: "UNKNOWN", value: element } : element
      const span = O.flatMap(A.get(tokenRanges, index), (tokenRange) =>
        P.isString(tokenRange)
          ? O.none()
          : O.flatMap(tokens, (located) => entityCharSpan({ inclusiveTokenRange: tokenRange, tokens: located }))
      ).pipe(O.flatMap((located) => entityPosition({ located, text, value: detail.value })))
      return GraphSchema.EntityNode.make({
        confidence: 1,
        entityType: detail.type,
        span,
        text: detail.value,
        timestamp
      })
    })
  })

  const parseDependencies: NLPBackendShape["parseDependencies"] = Effect.fn("WinkBackend.parseDependencies")(function* (
    _sentence: string
  ): Effect.fn.Return<ReadonlyArray<GraphSchema.DependencyNode>, NLPBackendError> {
    return yield* notSupported(BACKEND_NAME, "parseDependencies", {
      message: "wink-nlp does not support dependency parsing"
    })
  })

  const extractRelations: NLPBackendShape["extractRelations"] = Effect.fn("WinkBackend.extractRelations")(function* (
    _text: string
  ): Effect.fn.Return<ReadonlyArray<GraphSchema.RelationNode>, NLPBackendError> {
    return yield* notSupported(BACKEND_NAME, "extractRelations", {
      message: "wink-nlp does not support relation extraction"
    })
  })

  return NLPBackend.of({
    capabilities,
    extractEntities,
    extractRelations,
    lemmatize,
    name: BACKEND_NAME,
    parseDependencies,
    posTag,
    sentencize,
    tokenize
  })
})

/**
 * The wink `NLPBackend` layer; it needs the `WinkEngine` service.
 *
 * **Example** (Tagging parts of speech)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { NLPBackend } from "@beep/nlp-processing/Backend/NLPBackend"
 * import { WinkEngineLive } from "@beep/wink/Wink"
 * import { WinkBackendLive } from "@beep/wink/WinkBackend"
 *
 * const work = Effect.gen(function* () {
 *   const backend = yield* NLPBackend
 *   return yield* backend.posTag("Ada wrote code.")
 * })
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(WinkBackendLive.pipe(Layer.provide(WinkEngineLive)))
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category layers
 */
export const WinkBackendLive: Layer.Layer<NLPBackend, never, WinkEngine> = Layer.effect(NLPBackend, makeWinkBackend)
