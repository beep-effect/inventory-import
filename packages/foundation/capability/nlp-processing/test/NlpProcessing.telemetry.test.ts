/**
 * What the package leaves on its spans: registered keys only, an attributed run's term, id, counts and outcome, a
 * cache lookup's result and a backend fallback.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import { ActivityPin } from "@beep/jsonc/ActivityStart"
import type { JsoncCanonicalizeError } from "@beep/jsonc/JsoncFingerprint"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import type { LoggedFailure } from "@beep/nlp-processing/Activity"
import { ActivityFacts, withActivity } from "@beep/nlp-processing/Activity"
import { withCaching, withFallback } from "@beep/nlp-processing/Backend/Composition"
import type { NLPBackendError, NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
import { BackendCapabilities, operationError } from "@beep/nlp-processing/Backend/NLPBackend"
import {
  ActivityGeneratedCountAttribute,
  ActivityIdAttribute,
  ActivityOutcomeAttribute,
  ActivityUsedCountAttribute,
  CacheResultAttribute,
  FallbackAttribute,
  NlpSpanKeys,
  OperationTermAttribute
} from "@beep/nlp-processing/NlpProcessingInstruments"
import { MetricLabel, SpanKey } from "@beep/observability/Keys"

import type { Entities } from "./support/PipelineDescriptor.ts"
import { StepFailure, mintInputs, stepTerm } from "./support/PipelineDescriptor.ts"
import { attributesNamed, recordSpans } from "./support/SpanRecorder.ts"

type RunError = JsoncCanonicalizeError | LoggedFailure<StepFailure | PreimageMintError>

const tokenizingOnly = BackendCapabilities.make({
  constituencyParsing: false,
  coreferenceResolution: false,
  dependencyParsing: false,
  lemmatization: false,
  ner: false,
  posTagging: false,
  relationExtraction: false,
  sentencization: false,
  tokenization: true
})

const backendNamed = (backend: {
  readonly name: string
  readonly tokenize: (text: string) => Effect.Effect<ReadonlyArray<string>, NLPBackendError>
}): NLPBackendShape => {
  const capabilities: NLPBackendShape["capabilities"] = tokenizingOnly
  const extractEntities: NLPBackendShape["extractEntities"] = () => Effect.succeed([])
  const extractRelations: NLPBackendShape["extractRelations"] = () => Effect.succeed([])
  const lemmatize: NLPBackendShape["lemmatize"] = () => Effect.succeed([])
  const name: NLPBackendShape["name"] = backend.name
  const parseDependencies: NLPBackendShape["parseDependencies"] = () => Effect.succeed([])
  const posTag: NLPBackendShape["posTag"] = () => Effect.succeed([])
  const sentencize: NLPBackendShape["sentencize"] = () => Effect.succeed([])
  const tokenize: NLPBackendShape["tokenize"] = backend.tokenize
  return {
    capabilities,
    extractEntities,
    extractRelations,
    lemmatize,
    name,
    parseDependencies,
    posTag,
    sentencize,
    tokenize
  }
}

const attributed = (fails: boolean) =>
  withActivity<Entities, Entities>({
    facts: (used) =>
      Effect.succeed(
        ActivityFacts.make({
          pin: ActivityPin.cases.Engine.make({ engine: "telemetry", edition: "1" }),
          promptDigest: O.none(),
          used
        })
      ),
    generated: (output) => output
  })({
    name: stepTerm,
    run: (used: Entities) => (fails ? Effect.fail(StepFailure.make({ step: 0 })) : Effect.succeed(used))
  })

describe("NlpProcessing telemetry", () => {
  it("writes only registered span keys, and no unbounded one is a metric label", () => {
    assertTrue(A.every(NlpSpanKeys, S.is(SpanKey)))
    assertFalse(S.is(MetricLabel)(ActivityIdAttribute))
    assertFalse(S.is(MetricLabel)(OperationTermAttribute))
  })

  it.layer(Digest.layerWebCrypto)("Operation.run", (it) => {
    it.effect(
      "notes a completed run's term, id, counts and outcome on its span",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError, Digest.Digest> {
        const inputs = yield* mintInputs([1, 2])
        const recorded = yield* recordSpans(attributed(false).run(inputs))
        const logged = yield* recorded.exit
        const ids = logged.activities.pipe(
          A.fromIterable,
          A.map((record) => record.id)
        )
        deepStrictEqual(
          A.map(attributesNamed({ spans: recorded.spans, name: "Operation.run" }), (attributes) => [
            attributes[OperationTermAttribute],
            attributes[ActivityIdAttribute],
            attributes[ActivityUsedCountAttribute],
            attributes[ActivityGeneratedCountAttribute],
            attributes[ActivityOutcomeAttribute]
          ]),
          A.map(ids, (id) => [stepTerm, id, 2, 2, "Completed"])
        )
      })
    )

    it.effect(
      "notes a failed run with an empty generated count",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
        const inputs = yield* mintInputs([3])
        const recorded = yield* recordSpans(attributed(true).run(inputs))
        const failure = yield* Effect.flip(recorded.exit)
        strictEqual(HashSet.size(failure.activities), 1)
        deepStrictEqual(
          A.map(attributesNamed({ spans: recorded.spans, name: "Operation.run" }), (attributes) => [
            attributes[ActivityGeneratedCountAttribute],
            attributes[ActivityOutcomeAttribute]
          ]),
          [[0, "Failed"]]
        )
      })
    )
  })

  it.effect(
    "notes each cache lookup's result on its span",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError> {
      const cached = yield* withCaching(
        backendNamed({ name: "primary", tokenize: (text) => Effect.succeed([text]) }),
        {}
      )
      const recorded = yield* recordSpans(cached.tokenize("same").pipe(Effect.andThen(cached.tokenize("same"))))
      yield* recorded.exit
      deepStrictEqual(
        A.map(
          attributesNamed({ spans: recorded.spans, name: "CachedBackend.tokenize" }),
          (attributes) => attributes[CacheResultAttribute]
        ),
        ["Miss", "Hit"]
      )
    })
  )

  it.effect(
    "notes a backend fallback on its span",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError> {
      const composed = withFallback(
        backendNamed({ name: "primary", tokenize: () => Effect.fail(operationError("primary", "tokenize", {})) }),
        backendNamed({ name: "secondary", tokenize: (text) => Effect.succeed([text]) })
      )
      const recorded = yield* recordSpans(composed.tokenize("fallback"))
      const tokens = yield* recorded.exit
      deepStrictEqual(tokens, ["fallback"])
      deepStrictEqual(
        A.map(
          attributesNamed({ spans: recorded.spans, name: "FallbackBackend.tokenize" }),
          (attributes) => attributes[FallbackAttribute]
        ),
        [true]
      )
    })
  )
})
