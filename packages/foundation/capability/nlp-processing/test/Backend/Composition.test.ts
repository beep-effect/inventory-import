import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Composition from "@beep/nlp-processing/Backend/Composition"
import * as Backend from "@beep/nlp-processing/Backend/NLPBackend"

import { fcRuns } from "../support/fcRuns.ts"

const baseCapabilities = Backend.BackendCapabilities.make({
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

interface StubParts {
  readonly capabilities: Backend.BackendCapabilities
  readonly name: string
  readonly tokenize: Backend.NLPBackendShape["tokenize"]
}

const stub = (parts: StubParts): Backend.NLPBackendShape => ({
  capabilities: parts.capabilities,
  extractEntities: () => Effect.succeed([]),
  extractRelations: () => Effect.succeed([]),
  lemmatize: () => Effect.succeed([]),
  name: parts.name,
  parseDependencies: () => Effect.succeed([]),
  posTag: () => Effect.succeed([]),
  sentencize: () => Effect.succeed([]),
  tokenize: parts.tokenize
})

describe("withFallback", () => {
  it.effect(
    "uses the secondary backend when the primary fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Backend.NLPBackendError> {
      const primary = stub({
        capabilities: Backend.BackendCapabilities.make(Struct.assign(baseCapabilities, { tokenization: true })),
        name: "primary",
        tokenize: () => Effect.fail(Backend.operationError("primary", "tokenize", { reason: "boom" }))
      })
      const secondary = stub({
        capabilities: Backend.BackendCapabilities.make(Struct.assign(baseCapabilities, { ner: true })),
        name: "secondary",
        tokenize: () => Effect.succeed(["fallback"])
      })
      const composed = Composition.withFallback(primary, secondary)
      const tokens = yield* composed.tokenize("x")
      expect(tokens).toStrictEqual(["fallback"])
      strictEqual(composed.name, "primary+secondary")
      assertTrue(composed.capabilities.tokenization)
      assertTrue(composed.capabilities.ner)
    })
  )

  it.effect(
    "keeps the primary result when it succeeds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Backend.NLPBackendError> {
      const primary = stub({
        capabilities: baseCapabilities,
        name: "primary",
        tokenize: () => Effect.succeed(["primary"])
      })
      const secondary = stub({
        capabilities: baseCapabilities,
        name: "secondary",
        tokenize: () => Effect.succeed(["secondary"])
      })
      const tokens = yield* Composition.withFallback(secondary)(primary).tokenize("x")
      expect(tokens).toStrictEqual(["primary"])
    })
  )
})

describe("withCaching", () => {
  const equivalent = S.toEquivalence(Composition.CachingOptions)
  it.effect.prop(
    "round-trips schema-derived cache options",
    [Arbitrary.schema(Composition.CachingOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(Composition.CachingOptions)(value)
      const decoded = yield* S.decodeEffect(Composition.CachingOptions)(encoded)
      assertTrue(equivalent(decoded, value))
    }),
    { arbitrary: fcRuns(50) }
  )

  it("fills the capacity and the time to live when neither is given", () => {
    const defaults = Composition.CachingOptions.make({})
    strictEqual(defaults.capacity, 1024)
    assertTrue(defaults.timeToLive.pipe(Duration.equals(Duration.minutes(10))))
  })

  it.effect(
    "memoizes a lookup so the backend runs once per key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Backend.NLPBackendError> {
      const calls = yield* Ref.make(0)
      const backend = stub({
        capabilities: Backend.BackendCapabilities.make(Struct.assign(baseCapabilities, { tokenization: true })),
        name: "counting",
        tokenize: (text) => calls.pipe(Ref.update(Num.increment), Effect.as([text]))
      })
      const cached = yield* Composition.withCaching(backend, { capacity: 8 })
      const first = yield* cached.tokenize("hello")
      const second = yield* cached.tokenize("hello")
      expect(first).toStrictEqual(["hello"])
      expect(second).toStrictEqual(["hello"])
      const callCount = yield* Ref.get(calls)
      strictEqual(callCount, 1)
      strictEqual(cached.name, "cached(counting)")
    })
  )
})

describe("selectByCapability", () => {
  it("picks the first backend that supports the capability", () => {
    const a = stub({ capabilities: baseCapabilities, name: "a", tokenize: () => Effect.succeed([]) })
    const b = stub({
      capabilities: Backend.BackendCapabilities.make(Struct.assign(baseCapabilities, { ner: true })),
      name: "b",
      tokenize: () => Effect.succeed([])
    })
    assertSome(
      O.map(Composition.selectByCapability([a, b], "ner"), (picked) => picked.name),
      "b"
    )
  })

  it("returns none when no backend supports the capability", () => {
    const a = stub({ capabilities: baseCapabilities, name: "a", tokenize: () => Effect.succeed([]) })
    assertNone(Composition.selectByCapability("ner")([a]))
  })
})
