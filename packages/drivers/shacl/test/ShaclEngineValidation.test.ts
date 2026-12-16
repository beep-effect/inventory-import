import { expect, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { Dataset } from "@beep/rdf/Rdf"
import { Literal, makeBlankNode, makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
import { OWL_CLASS } from "@beep/rdf/Vocab/Owl"
import { RDF_TYPE } from "@beep/rdf/Vocab/Rdf"
import {
  SH_DATATYPE,
  SH_HAS_VALUE,
  SH_MIN_COUNT,
  SH_NODE_SHAPE,
  SH_PATH,
  SH_PROPERTY,
  SH_TARGET_NODE
} from "@beep/rdf/Vocab/Shacl"
import { XSD_INTEGER, XSD_STRING } from "@beep/rdf/Vocab/Xsd"
import type { ShaclValidationError, ShaclValidationResult } from "@beep/semantic-web/services/shacl-validation"
import { ShaclValidationRequest, ShaclValidationService } from "@beep/semantic-web/services/shacl-validation"
import { ShaclValidationServiceLive } from "@beep/shacl/ShaclValidation"

const material = makeNamedNode("https://example.test/materials#Material")
const marker = makeNamedNode("https://example.test/marker")
const markerValue = makeNamedNode("https://example.test/marker-value")
const shape = makeNamedNode("urn:shape:material-class")
const property = makeBlankNode("shape-material-class-property")

const shapesDataset = makeDataset([
  makeQuad(shape, RDF_TYPE, SH_NODE_SHAPE),
  makeQuad(shape, SH_TARGET_NODE, material),
  makeQuad(shape, SH_PROPERTY, property),
  makeQuad(property, SH_PATH, RDF_TYPE),
  makeQuad(property, SH_HAS_VALUE, OWL_CLASS),
  makeQuad(property, SH_MIN_COUNT, Literal.typed("1", XSD_INTEGER.value))
])

const violatingDataset = makeDataset([makeQuad(material, marker, markerValue)])

const validationRequest = (dataset: Dataset): ShaclValidationRequest =>
  ShaclValidationRequest.make({
    dataset,
    shapes: [],
    shapesDataset: O.some(shapesDataset),
    maxResults: O.none()
  })

const label = makeNamedNode("https://example.test/label")
const labelShape = makeNamedNode("urn:shape:string-label")
const labelProperty = makeBlankNode("shape-string-label-property")

const labelRequest = (text: string): ShaclValidationRequest =>
  ShaclValidationRequest.make({
    dataset: makeDataset([makeQuad(material, label, makeLiteral(text))]),
    shapes: [],
    shapesDataset: O.some(
      makeDataset([
        makeQuad(labelShape, RDF_TYPE, SH_NODE_SHAPE),
        makeQuad(labelShape, SH_TARGET_NODE, material),
        makeQuad(labelShape, SH_PROPERTY, labelProperty),
        makeQuad(labelProperty, SH_PATH, label),
        makeQuad(labelProperty, SH_DATATYPE, XSD_STRING)
      ])
    ),
    maxResults: O.none()
  })

const runValidation = Effect.fn("ShaclEngineValidation.runValidation")(function* (
  request: ShaclValidationRequest
): Effect.fn.Return<ShaclValidationResult, ShaclValidationError, ShaclValidationService> {
  const service = yield* ShaclValidationService
  return yield* service.validate(request)
})

it.layer(ShaclValidationServiceLive, { timeout: "30 seconds" })("@beep/shacl real shacl-engine validation", (it) => {
  it.effect(
    "reports focusNode and path for hasValue plus minCount violations",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ShaclValidationError, ShaclValidationService> {
      const result = yield* runValidation(validationRequest(violatingDataset))

      assertFalse(result.conforms)
      expect(result.violations.length).toBeGreaterThan(0)
      assertFalse(result.truncated)

      const violation = A.head(result.violations)
      deepStrictEqual(
        O.map(violation, (found) => found.focusNode),
        O.some(material.value)
      )
      deepStrictEqual(
        O.map(violation, (found) => found.path.value),
        O.some(RDF_TYPE.value)
      )
    })
  )

  it.effect(
    "returns zero violations for a conforming data graph",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ShaclValidationError, ShaclValidationService> {
      const result = yield* runValidation(validationRequest(makeDataset([makeQuad(material, RDF_TYPE, OWL_CLASS)])))

      assertTrue(result.conforms)
      expect(result.violations).toHaveLength(0)
      assertFalse(result.truncated)
    })
  )

  it.effect.each(["plain text", "lobster \u{1F99E} emoji", "a \u{1D712} 2-test"])(
    "accepts astral-plane characters as xsd:string (%s)",
    Effect.fnUntraced(function* (text: string): Effect.fn.Return<void, ShaclValidationError, ShaclValidationService> {
      const result = yield* runValidation(labelRequest(text))

      assertTrue(result.conforms)
    })
  )

  it.effect(
    "rejects a lone surrogate as xsd:string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ShaclValidationError, ShaclValidationService> {
      const result = yield* runValidation(labelRequest("broken \uD83E pair"))

      assertFalse(result.conforms)
    })
  )
})
