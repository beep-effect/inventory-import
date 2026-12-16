import { expect, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type * as ShaclEngine from "shacl-engine"
import { vi } from "vitest"

import { makeDataset } from "@beep/rdf/Rdf"
import type { ShaclValidationError } from "@beep/semantic-web/services/shacl-validation"
import { ShaclValidationRequest, ShaclValidationService } from "@beep/semantic-web/services/shacl-validation"
import { ShaclValidationServiceLive } from "@beep/shacl/ShaclValidation"

const engine = vi.hoisted(() => {
  const loaded: Array<typeof ShaclEngine> = []
  return { imports: 0, constructions: 0, loaded }
})

// The stand-in is built from the engine the test loaded itself and counts each validator made. The factory runs when
// the driver first imports `shacl-engine`, never before.
vi.mock("shacl-engine", () => {
  engine.imports += 1
  const actual = O.getOrThrow(A.head(engine.loaded))
  class CountingValidator extends actual.Validator {
    constructor(...args: ConstructorParameters<typeof actual.Validator>) {
      super(...args)
      engine.constructions += 1
    }
  }
  return { ...actual, Validator: CountingValidator }
})

const importObservation = { imports: engine.imports, constructions: engine.constructions }

it.layer(ShaclValidationServiceLive, { timeout: "30 seconds" })("@beep/shacl lazy service surface", (it) => {
  it.effect(
    "imports the live layer without constructing a SHACL validator",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ShaclValidationError, ShaclValidationService> {
      expect(ShaclValidationServiceLive).toBeDefined()
      deepStrictEqual(importObservation, { imports: 0, constructions: 0 })
      const actual = yield* Effect.promise(() => vi.importActual<typeof ShaclEngine>("shacl-engine"))
      engine.loaded.push(actual)
      const service = yield* ShaclValidationService
      const result = yield* service.validate(
        ShaclValidationRequest.make({
          dataset: makeDataset([]),
          shapes: [],
          shapesDataset: O.none(),
          maxResults: O.none()
        })
      )
      strictEqual(engine.imports, 1)
      strictEqual(engine.constructions, 1)
      assertTrue(result.conforms)
      expect(result.violations).toHaveLength(0)
      assertFalse(result.truncated)
    })
  )
})
