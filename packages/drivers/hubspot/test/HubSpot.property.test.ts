/**
 * The HubSpot schemas generate only values they accept, survive a trip through their encoded form, and read an origin
 * the way the driver sends to it.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { HubSpotBaseUrl, HubSpotConfigInput, HubSpotUrl } from "@beep/hubspot/HubSpotConfig"
import { HubSpotError } from "@beep/hubspot/HubSpotError"
import {
  HubSpotFormContext,
  HubSpotFormField,
  HubSpotSubmitFormRequest,
  HubSpotSubmitFormResponse,
  HubSpotUpsertContactRequest,
  HubSpotUpsertContactResponse
} from "@beep/hubspot/HubSpotModels"

const config = new TestSchema.Asserts(HubSpotConfigInput)
const url = new TestSchema.Asserts(HubSpotUrl)
const field = new TestSchema.Asserts(HubSpotFormField)
const context = new TestSchema.Asserts(HubSpotFormContext)
const submitRequest = new TestSchema.Asserts(HubSpotSubmitFormRequest)
const submitResponse = new TestSchema.Asserts(HubSpotSubmitFormResponse)
const upsertRequest = new TestSchema.Asserts(HubSpotUpsertContactRequest)
const upsertResponse = new TestSchema.Asserts(HubSpotUpsertContactResponse)
const error = new TestSchema.Asserts(HubSpotError)

describe("the HubSpot schemas", () => {
  it("generate only valid values", () => {
    config.arbitrary().verifyGeneration()
    url.arbitrary().verifyGeneration()
    field.arbitrary().verifyGeneration()
    context.arbitrary().verifyGeneration()
    submitRequest.arbitrary().verifyGeneration()
    submitResponse.arbitrary().verifyGeneration()
    upsertRequest.arbitrary().verifyGeneration()
    upsertResponse.arbitrary().verifyGeneration()
    error.arbitrary().verifyGeneration()
  })

  it.effect("a configuration encodes and decodes back to itself", () => config.verifyRoundTripEffect())
  it.effect("a form submission encodes and decodes back to itself", () => submitRequest.verifyRoundTripEffect())
  it.effect("a form answer encodes and decodes back to itself", () => submitResponse.verifyRoundTripEffect())
  it.effect("a contact upsert encodes and decodes back to itself", () => upsertRequest.verifyRoundTripEffect())
  it.effect("an upsert answer encodes and decodes back to itself", () => upsertResponse.verifyRoundTripEffect())
  it.effect("a driver failure encodes and decodes back to itself", () => error.verifyRoundTripEffect())
})

describe("an API origin", () => {
  const origins = new TestSchema.Asserts(HubSpotBaseUrl)

  it.effect("drops its trailing slashes when it is read", () =>
    origins.decoding().succeedEffect("https://api.hubapi.com///", "https://api.hubapi.com")
  )

  it.effect(
    "is refused when it is not a URL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refused = yield* Effect.isFailure(HubSpotBaseUrl.decodeEffect("api.hubapi.com"))
      assertTrue(refused)
    })
  )
})
