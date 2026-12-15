import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Backend from "@beep/nlp-processing/Backend/NLPBackend"

import { fcRuns } from "../support/fcRuns.ts"

const capabilities = Backend.BackendCapabilities.make({
  constituencyParsing: false,
  coreferenceResolution: false,
  dependencyParsing: false,
  lemmatization: false,
  ner: true,
  posTagging: true,
  relationExtraction: false,
  sentencization: true,
  tokenization: true
})

const stub: Backend.NLPBackendShape = {
  capabilities,
  extractEntities: () => Effect.succeed([]),
  extractRelations: () => Effect.succeed([]),
  lemmatize: () => Effect.succeed([]),
  name: "stub",
  parseDependencies: () => Effect.succeed([]),
  posTag: () => Effect.succeed([]),
  sentencize: () => Effect.succeed([]),
  tokenize: () => Effect.succeed([])
}

describe("BackendCapabilities", () => {
  it("supportsCapability reads a single flag", () => {
    assertTrue(Backend.supportsCapability(stub, "tokenization"))
    assertTrue(Backend.supportsCapability("tokenization")(stub))
    assertFalse(Backend.supportsCapability(stub, "lemmatization"))
  })

  it("getSupportedCapabilities lists only enabled flags", () => {
    expect(Backend.getSupportedCapabilities(stub)).toStrictEqual([
      "ner",
      "posTagging",
      "sentencization",
      "tokenization"
    ])
  })
})

describe("Failure constructors", () => {
  it("notSupported carries backend and operation with a default message", () => {
    const failure = Backend.notSupported("wink", "parseDependencies")
    strictEqual(failure._tag, "BackendNotSupported")
    strictEqual(failure.backend, "wink")
    strictEqual(failure.operation, "parseDependencies")
    assertTrue(Str.includes("parseDependencies")(failure.message))
  })

  it("notSupported honors an explicit message", () => {
    strictEqual(
      Backend.notSupported("wink", "extractRelations", { message: "lite model has no RE" }).message,
      "lite model has no RE"
    )
  })

  it("initError records the backend and keeps the cause", () => {
    const raised = { reason: "boom" }
    const failure = Backend.initError("spacy", raised)
    strictEqual(failure._tag, "BackendInitError")
    strictEqual(failure.backend, "spacy")
    assertTrue(Str.includes("spacy")(failure.message))
    strictEqual(failure.cause, raised)
  })

  it("operationError records the operation and keeps the cause", () => {
    const raised = { reason: "nope" }
    const failure = Backend.operationError("corenlp", "posTag", raised)
    strictEqual(failure._tag, "BackendOperationError")
    strictEqual(failure.operation, "posTag")
    assertTrue(Str.includes("posTag")(failure.message))
    strictEqual(failure.cause, raised)
  })
})

describe("Tagged errors are schema-decodable", () => {
  const equivalent = S.toEquivalence(Backend.BackendNotSupported)
  it.effect.prop(
    "round-trips schema-derived backend not-supported errors",
    [Arbitrary.schema(Backend.BackendNotSupported)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(Backend.BackendNotSupported)(value)
      const decoded = yield* S.decodeUnknownEffect(Backend.BackendNotSupported)(encoded)
      assertTrue(equivalent(decoded, value))
    }),
    { arbitrary: fcRuns(50) }
  )

  it("recognizes constructed backend errors through the union's guard", () => {
    assertTrue(Backend.NLPBackendError.is(Backend.notSupported("wink", "posTag")))
    assertTrue(Backend.NLPBackendError.is(Backend.initError("wink", { reason: "boom" })))
    assertTrue(Backend.NLPBackendError.is(Backend.operationError("wink", "posTag", { reason: "boom" })))
  })

  it.effect(
    "BackendNotSupported round-trips through encode and decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(Backend.BackendNotSupported)(Backend.notSupported("wink", "posTag"))
      const decoded = yield* S.decodeEffect(Backend.BackendNotSupported)(encoded)
      strictEqual(decoded.backend, "wink")
      strictEqual(decoded.operation, "posTag")
    })
  )
})
