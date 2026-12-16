/**
 * The Phoenix schemas generate only values they accept, survive a trip through their encoded form, and fill the
 * defaults the driver relies on when a value is read.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as TestSchema from "effect/testing/TestSchema"

import { PHOENIX_API_URL, PhoenixConfigInput } from "@beep/phoenix/PhoenixConfig"
import { PhoenixError, PhoenixSpanReadError } from "@beep/phoenix/PhoenixError"
import {
  PhoenixAnnotationInput,
  PhoenixAnnotationWriteResult,
  PhoenixDatasetCreateInput,
  PhoenixDatasetExample,
  PhoenixDatasetSelector,
  PhoenixExperimentCreateInput,
  PhoenixExperimentInfoResult,
  PhoenixPromptCreateInput,
  PhoenixPromptSelector,
  PhoenixSpanLookup,
  PhoenixStoredSpan
} from "@beep/phoenix/PhoenixModels"

const config = new TestSchema.Asserts(PhoenixConfigInput)
const datasetSelector = new TestSchema.Asserts(PhoenixDatasetSelector)
const datasetExample = new TestSchema.Asserts(PhoenixDatasetExample)
const datasetCreate = new TestSchema.Asserts(PhoenixDatasetCreateInput)
const promptCreate = new TestSchema.Asserts(PhoenixPromptCreateInput)
const promptSelector = new TestSchema.Asserts(PhoenixPromptSelector)
const experimentCreate = new TestSchema.Asserts(PhoenixExperimentCreateInput)
const experimentInfo = new TestSchema.Asserts(PhoenixExperimentInfoResult)
const annotation = new TestSchema.Asserts(PhoenixAnnotationInput)
const annotationWrite = new TestSchema.Asserts(PhoenixAnnotationWriteResult)
const spanLookup = new TestSchema.Asserts(PhoenixSpanLookup)
const storedSpan = new TestSchema.Asserts(PhoenixStoredSpan)
const error = new TestSchema.Asserts(PhoenixError)
const spanReadError = new TestSchema.Asserts(PhoenixSpanReadError)

describe("the Phoenix schemas", () => {
  it("generate only valid values", () => {
    config.arbitrary().verifyGeneration()
    datasetSelector.arbitrary().verifyGeneration()
    datasetExample.arbitrary().verifyGeneration()
    datasetCreate.arbitrary().verifyGeneration()
    promptCreate.arbitrary().verifyGeneration()
    promptSelector.arbitrary().verifyGeneration()
    experimentCreate.arbitrary().verifyGeneration()
    experimentInfo.arbitrary().verifyGeneration()
    annotation.arbitrary().verifyGeneration()
    annotationWrite.arbitrary().verifyGeneration()
    spanLookup.arbitrary().verifyGeneration()
    storedSpan.arbitrary().verifyGeneration()
    error.arbitrary().verifyGeneration()
    spanReadError.arbitrary().verifyGeneration()
  })

  it.effect("a configuration encodes and decodes back to itself", () => config.verifyRoundTripEffect())
  it.effect("a dataset selector encodes and decodes back to itself", () => datasetSelector.verifyRoundTripEffect())
  it.effect("a prompt selector encodes and decodes back to itself", () => promptSelector.verifyRoundTripEffect())
  it.effect("an annotation write encodes and decodes back to itself", () => annotationWrite.verifyRoundTripEffect())
  it.effect("a span lookup encodes and decodes back to itself", () => spanLookup.verifyRoundTripEffect())
  it.effect("a stored span encodes and decodes back to itself", () => storedSpan.verifyRoundTripEffect())
  it.effect("a driver failure encodes and decodes back to itself", () => error.verifyRoundTripEffect())
  it.effect("a span lookup failure encodes and decodes back to itself", () => spanReadError.verifyRoundTripEffect())
})

describe("the defaults a value is read with", () => {
  it.effect("a configuration with nothing set reads the local origin, no key and no headers", () =>
    config.decoding().succeedEffect({}, PhoenixConfigInput.make({}))
  )

  it.effect("an origin drops its trailing slashes when it is read", () =>
    config
      .decoding()
      .succeedEffect(
        { baseUrl: "https://phoenix.example///" },
        PhoenixConfigInput.make({ baseUrl: "https://phoenix.example" })
      )
  )

  it.effect("a prompt is written for OpenAI with Mustache variables unless set", () =>
    promptCreate.decoding().succeedEffect(
      { name: "review-evaluator", modelName: "gpt-6.2-sol", template: [] },
      PhoenixPromptCreateInput.make({
        name: "review-evaluator",
        modelName: "gpt-6.2-sol",
        modelProvider: "OPENAI",
        template: [],
        templateFormat: "MUSTACHE"
      })
    )
  )

  it.effect("an annotation is written by code and synchronously unless set", () =>
    annotation.decoding().succeedEffect(
      { name: "agent.outcome", targetKind: "Trace", targetId: "trace-id", label: "passed" },
      PhoenixAnnotationInput.make({
        name: "agent.outcome",
        targetKind: "Trace",
        targetId: "trace-id",
        label: O.some("passed"),
        annotatorKind: "CODE",
        sync: true
      })
    )
  )

  it.effect(
    "a configuration is refused when its origin is not a URL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refused = yield* Effect.isFailure(PhoenixConfigInput.decodeEffect({ baseUrl: "phoenix.example" }))
      assertTrue(refused)
    })
  )

  it("the local origin is the default one", () => {
    assertTrue(PhoenixConfigInput.make({}).baseUrl === PHOENIX_API_URL)
  })
})
