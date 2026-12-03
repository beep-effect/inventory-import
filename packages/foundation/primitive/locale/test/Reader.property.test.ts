/**
 * The reader generates only values it accepts, encodes and decodes back to itself, and keeps its zone as a name.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as TestSchema from "effect/testing/TestSchema"

import { Reader } from "@beep/locale/Reader"

const asserts = new TestSchema.Asserts(Reader)

describe("Reader generates only valid values", () => {
  it("Reader generates only valid values", () => {
    asserts.arbitrary().verifyGeneration()
  })

  it.effect("Reader encodes and decodes back to itself", () => asserts.verifyRoundTripEffect())

  it.effect("Reader writes its zone as the zone's name", () =>
    asserts
      .encoding()
      .succeedEffect(Reader.make({ tag: "es-MX", zone: DateTime.zoneMakeNamedUnsafe("America/Mexico_City") }), {
        tag: "es-MX",
        zone: "America/Mexico_City"
      })
  )
})
