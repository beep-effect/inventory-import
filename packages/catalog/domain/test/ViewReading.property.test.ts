/**
 * A model's reading of a request for a view generates only values its schema accepts: the changes held to
 * `ViewCommand`, and the provider and model that gave them.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { ViewReading } from "@inventory/catalog-domain/Assistant/values/ViewReading.value"

describe("a model's reading of a request for a view", () => {
  it("ViewReading generates only valid values", () => {
    new TestSchema.Asserts(ViewReading).arbitrary().verifyGeneration()
  })
})
