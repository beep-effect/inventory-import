/// <reference path="../types/shaclVendor.d.ts" />
/**
 * The SHACL validation service backed by shacl-engine: it hands a data graph and a shapes graph to the engine and reads
 * the engine's report back into the contract's findings. The engine and its RDF/JS packages are imported on the first
 * validation, never when the module is.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type * as RdfJsFactory from "@rdfjs/data-model"
import type * as RdfJsDataset from "@rdfjs/dataset"
import type { Validator } from "shacl-engine"

import * as Rdf from "@beep/rdf/Rdf"
import { RDF_TYPE } from "@beep/rdf/Vocab/Rdf"
import {
  SH_CLASS,
  SH_DATATYPE,
  SH_HAS_VALUE,
  SH_INFO,
  SH_MAX_COUNT,
  SH_MIN_COUNT,
  SH_NODE_SHAPE,
  SH_PATH,
  SH_PROPERTY,
  SH_TARGET_CLASS,
  SH_TARGET_NODE,
  SH_WARNING
} from "@beep/rdf/Vocab/Shacl"
import { XSD_INTEGER } from "@beep/rdf/Vocab/Xsd"
import type {
  ShaclNodeShape,
  ShaclPropertyShape,
  ShaclValidationServiceShape
} from "@beep/semantic-web/services/shacl-validation"
import {
  ShaclValidationError,
  ShaclValidationRequest,
  ShaclValidationResult,
  ShaclValidationService,
  ShaclValidationViolation
} from "@beep/semantic-web/services/shacl-validation"
import { getSomesStruct } from "@beep/utils/Option"

import { ShaclEngineError, ShaclEngineErrorReason } from "./Shacl.errors.ts"
import { $I } from "./internal/identity.ts"

type RdfJsRuntimeFactory = RdfJsFactory.DataFactory & RdfJsDataset.DatasetFactory

interface RdfJsRuntime {
  readonly Validator: typeof Validator
  readonly factory: RdfJsRuntimeFactory
  readonly targetResolvers: unknown
}

interface EngineReport {
  readonly conforms: boolean
  readonly results: ReadonlyArray<unknown>
}

const UNKNOWN_PATH = Rdf.makeNamedNode("urn:beep:shacl:path:unknown")

/**
 * The parts of one engine result the contract needs and the engine may leave out, each with what stands in for it.
 */
class EngineFinding extends S.Opaque<EngineFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    focusNode: S.String.pipe(S.withConstructorDefault(Effect.succeed("urn:beep:shacl:focus:unknown"))),
    path: Rdf.NamedNode.pipe(S.withConstructorDefault(Effect.succeed(UNKNOWN_PATH))),
    message: S.String.pipe(S.withConstructorDefault(Effect.succeed("SHACL validation violation.")))
  }).pipe(
    $I.annotate("EngineFinding", {
      description: "The focus node, path and message of one engine result, each with what stands in when it is absent."
    })
  )
) {}

const driverError =
  (failure: { readonly reason: ShaclEngineErrorReason; readonly fallback: string }) =>
  (cause: unknown): ShaclEngineError =>
    ShaclEngineError.make({
      reason: failure.reason,
      message: P.hasProperty(cause, "message") && P.isString(cause.message) ? cause.message : failure.fallback
    })

const semanticError = (error: ShaclEngineError): ShaclValidationError =>
  ShaclValidationError.make({
    reason: ShaclEngineErrorReason.is.ValidationFailed(error.reason) ? "EngineFailure" : "InvalidShape",
    message: error.message
  })

const adapterInvariant = (message: string): ShaclEngineError =>
  ShaclEngineError.make({ reason: "AdapterInvariant", message })

const runtimeFactory = (packages: {
  readonly terms: RdfJsFactory.DataFactory
  readonly datasets: RdfJsDataset.DatasetFactory
}): RdfJsRuntimeFactory => ({
  namedNode: packages.terms.namedNode.bind(packages.terms),
  blankNode: packages.terms.blankNode.bind(packages.terms),
  defaultGraph: packages.terms.defaultGraph.bind(packages.terms),
  literal: packages.terms.literal.bind(packages.terms),
  quad: packages.terms.quad.bind(packages.terms),
  variable: packages.terms.variable.bind(packages.terms),
  dataset: packages.datasets.dataset.bind(packages.datasets)
})

const importFailed = driverError({
  reason: "ImportFailed",
  fallback: "Failed to import shacl-engine runtime packages."
})

const loadShaclRuntime: Effect.Effect<RdfJsRuntime, ShaclEngineError> = Effect.all(
  {
    engine: Effect.tryPromise({ try: () => import("shacl-engine"), catch: importFailed }),
    sparql: Effect.tryPromise({ try: () => import("shacl-engine/sparql.js"), catch: importFailed }),
    dataModel: Effect.tryPromise({ try: () => import("@rdfjs/data-model"), catch: importFailed }),
    datasetModule: Effect.tryPromise({ try: () => import("@rdfjs/dataset"), catch: importFailed })
  },
  { concurrency: "unbounded" }
).pipe(
  Effect.filterOrFail(
    ({ engine }) => P.isFunction(engine.Validator),
    () => adapterInvariant("Invalid shacl-engine module.")
  ),
  Effect.map(({ engine, sparql, dataModel, datasetModule }): RdfJsRuntime => ({
    Validator: engine.Validator,
    factory: runtimeFactory({ terms: dataModel.default, datasets: datasetModule.default }),
    targetResolvers: sparql.targetResolvers
  }))
)

/** A named node and a blank node, each written as the factory's own term. */
interface ToNodeArms {
  readonly NamedNode: (value: { readonly value: string }) => ReturnType<RdfJsFactory.DataFactory["namedNode"]>
  readonly BlankNode: (value: { readonly value: string }) => ReturnType<RdfJsFactory.DataFactory["blankNode"]>
}

const toNodeArms = (factory: RdfJsFactory.DataFactory): ToNodeArms => ({
  NamedNode: (value) => factory.namedNode(value.value),
  BlankNode: (value) => factory.blankNode(value.value)
})

const toRdfJsSubject =
  (factory: RdfJsFactory.DataFactory) =>
  (subject: Rdf.Subject): RdfJsFactory.Subject =>
    Rdf.Subject.match(subject, toNodeArms(factory))

const toRdfJsLiteral =
  (factory: RdfJsFactory.DataFactory) =>
  (value: Rdf.Literal): RdfJsFactory.Literal =>
    Rdf.LiteralForm.match(value.form, {
      Simple: () => factory.literal(value.value),
      Typed: (form) => factory.literal(value.value, factory.namedNode(form.datatype.value)),
      LangTagged: (form) => factory.literal(value.value, form.language)
    })

const toRdfJsObject =
  (factory: RdfJsFactory.DataFactory) =>
  (object: Rdf.ObjectTerm): RdfJsFactory.Object =>
    Rdf.ObjectTerm.match(object, {
      ...toNodeArms(factory),
      Literal: toRdfJsLiteral(factory)
    })

const toRdfJsGraph =
  (factory: RdfJsFactory.DataFactory) =>
  (graph: Rdf.GraphTerm): RdfJsFactory.Graph =>
    Rdf.GraphTerm.match(graph, {
      DefaultGraph: () => factory.defaultGraph(),
      ...toNodeArms(factory)
    })

const toRdfJsQuad =
  (factory: RdfJsFactory.DataFactory) =>
  (quad: Rdf.Quad): RdfJsFactory.Quad =>
    factory.quad(
      toRdfJsSubject(factory)(quad.subject),
      factory.namedNode(quad.predicate.value),
      toRdfJsObject(factory)(quad.object),
      toRdfJsGraph(factory)(quad.graph)
    )

const toRdfJsDataset =
  (runtime: RdfJsRuntime) =>
  (dataset: Rdf.Dataset): Effect.Effect<RdfJsDataset.DatasetCore, ShaclEngineError> => {
    const target = runtime.factory.dataset()
    const toQuad = toRdfJsQuad(runtime.factory)
    return Effect.forEach(
      dataset.quads,
      (quad) =>
        Effect.try({
          try: () => target.add(toQuad(quad)),
          catch: driverError({
            reason: "DatasetLoadFailed",
            fallback: "Failed to load a quad into the SHACL engine dataset."
          })
        }),
      { concurrency: 1, discard: true }
    ).pipe(Effect.as(target))
  }

// The engine's report is read as unknown data: each reader below names the property it looks for and gives back
// nothing when the property is absent or of another shape.
const property =
  (key: string) =>
  (value: unknown): O.Option<unknown> =>
    P.hasProperty(value, key) ? O.some(value[key]) : O.none()

const stringProperty =
  (key: string) =>
  (value: unknown): O.Option<string> =>
    pipe(value, property(key), O.filter(P.isString))

const termValue = stringProperty("value")

const isNamedNodeType = (termType: string): boolean => termType === "NamedNode"

const namedNodeFromUnknown = (value: unknown): O.Option<Rdf.NamedNode> =>
  pipe(
    value,
    stringProperty("termType"),
    O.filter(isNamedNodeType),
    O.flatMap(() => termValue(value)),
    O.map(Rdf.makeNamedNode)
  )

const namedNodeLikeFromUnknown = (value: unknown): O.Option<Rdf.NamedNode> =>
  pipe(
    namedNodeFromUnknown(value),
    O.orElse(() => pipe(value, property("term"), O.flatMap(namedNodeFromUnknown))),
    O.orElse(() => pipe(value, property("ptr"), O.flatMap(namedNodeLikeFromUnknown)))
  )

const literalParts = (value: unknown): O.Option<Rdf.LiteralParts.Encoded> =>
  pipe(
    O.all({
      datatype: pipe(value, property("datatype"), O.flatMap(namedNodeLikeFromUnknown)),
      lexical: termValue(value)
    }),
    O.map(({ datatype, lexical }) =>
      O.match(pipe(value, stringProperty("language"), O.filter(Str.isNonEmpty)), {
        onNone: (): Rdf.LiteralParts.Encoded => ({ value: lexical, datatype: datatype.value }),
        onSome: (language): Rdf.LiteralParts.Encoded => ({ value: lexical, datatype: datatype.value, language })
      })
    )
  )

const literalFromUnknown = (value: unknown): O.Option<Rdf.ObjectTerm> =>
  pipe(
    literalParts(value),
    O.flatMap((parts) => Result.getSuccess(Rdf.Literal.fromParts(parts)))
  )

const termFromUnknown = (value: unknown): O.Option<Rdf.ObjectTerm> =>
  pipe(
    value,
    stringProperty("termType"),
    O.flatMap((termType) =>
      Match.value(termType).pipe(
        Match.when("NamedNode", () => pipe(termValue(value), O.map(Rdf.makeNamedNode))),
        Match.when("BlankNode", () => pipe(termValue(value), O.map(Rdf.makeBlankNode))),
        Match.when("Literal", () => literalFromUnknown(value)),
        Match.orElse(O.none<Rdf.ObjectTerm>)
      )
    )
  )

const objectTermFromUnknown = (value: unknown): O.Option<Rdf.ObjectTerm> =>
  pipe(
    termFromUnknown(value),
    O.orElse(() => pipe(value, property("term"), O.flatMap(objectTermFromUnknown))),
    O.orElse(() => pipe(value, property("ptr"), O.flatMap(objectTermFromUnknown)))
  )

const arrayHead = (value: unknown): O.Option<unknown> => (A.isArray(value) ? A.head(value) : O.none())

const pathStepPredicate = (value: unknown): O.Option<Rdf.NamedNode> =>
  pipe(value, property("predicates"), O.flatMap(arrayHead), O.flatMap(namedNodeLikeFromUnknown))

const pathFromUnknown = (value: unknown): O.Option<Rdf.NamedNode> =>
  pipe(
    value,
    property("path"),
    O.flatMap((path) =>
      pipe(
        namedNodeLikeFromUnknown(path),
        O.orElse(() => pathStepPredicate(path)),
        O.orElse(() => pipe(arrayHead(path), O.flatMap(pathStepPredicate)))
      )
    )
  )

const messageFromUnknown = (value: unknown): O.Option<string> =>
  pipe(
    value,
    stringProperty("message"),
    O.orElse(() => pipe(value, property("message"), O.flatMap(arrayHead), O.flatMap(termValue))),
    O.orElse(() => stringProperty("resultMessage")(value))
  )

const findingOf = (value: unknown): EngineFinding =>
  EngineFinding.make(
    getSomesStruct({
      focusNode: pipe(value, property("focusNode"), O.flatMap(termValue)),
      path: pathFromUnknown(value),
      message: messageFromUnknown(value)
    })
  )

const severityIs =
  (value: unknown) =>
  (severity: Rdf.NamedNode): boolean =>
    pipe(
      value,
      property("severity"),
      O.flatMap(termValue),
      O.exists((iri) => iri === severity.value)
    )

const violationFromUnknown = (value: unknown): ShaclValidationViolation => {
  const finding = findingOf(value)
  const fields = {
    focusNode: finding.focusNode,
    path: finding.path,
    message: finding.message,
    sourceShape: pipe(
      value,
      property("sourceShape"),
      O.orElse(() => property("shape")(value)),
      O.flatMap(namedNodeLikeFromUnknown)
    ),
    sourceConstraintComponent: pipe(value, property("constraintComponent"), O.flatMap(namedNodeLikeFromUnknown)),
    value: pipe(value, property("value"), O.flatMap(objectTermFromUnknown))
  }
  const hasSeverity = severityIs(value)
  if (hasSeverity(SH_INFO)) {
    return ShaclValidationViolation.cases.Info.make(fields)
  }
  return hasSeverity(SH_WARNING)
    ? ShaclValidationViolation.cases.Warning.make(fields)
    : ShaclValidationViolation.cases.Violation.make(fields)
}

const isUnknownArray = (candidate: unknown): candidate is ReadonlyArray<unknown> => A.isArray(candidate)

const reportFromUnknown = (value: unknown): Effect.Effect<EngineReport, ShaclEngineError> => {
  if (!P.isObject(value)) {
    return Effect.fail(adapterInvariant("SHACL engine returned a non-object report."))
  }
  const listed = pipe(value, property("results"), O.filter(isUnknownArray), O.toArray)
  return Effect.succeed({
    conforms: pipe(
      value,
      property("conforms"),
      O.exists((conforms) => conforms === true)
    ),
    results: A.flatten(listed)
  })
}

const integerLiteral = (value: number): Rdf.Literal => Rdf.Literal.typed(`${value}`, XSD_INTEGER.value)

const propertyShapeQuads = (place: {
  readonly node: Rdf.Subject
  readonly propertyShape: ShaclPropertyShape
  readonly shapeIndex: number
  readonly propertyIndex: number
}): ReadonlyArray<Rdf.Quad> => {
  const { propertyShape } = place
  const propertyNode = Rdf.makeBlankNode(`shape-${place.shapeIndex}-property-${place.propertyIndex}`)
  const constraint = (predicate: Rdf.NamedNode) => (object: Rdf.ObjectTerm) =>
    Rdf.makeQuad(propertyNode, predicate, object)
  return [
    Rdf.makeQuad(place.node, SH_PROPERTY, propertyNode),
    Rdf.makeQuad(propertyNode, SH_PATH, propertyShape.path),
    ...propertyShape.minCount.pipe(
      O.map((count) => constraint(SH_MIN_COUNT)(integerLiteral(count))),
      O.toArray
    ),
    ...propertyShape.maxCount.pipe(
      O.map((count) => constraint(SH_MAX_COUNT)(integerLiteral(count))),
      O.toArray
    ),
    ...propertyShape.datatype.pipe(O.map(constraint(SH_DATATYPE)), O.toArray),
    ...propertyShape.class.pipe(O.map(constraint(SH_CLASS)), O.toArray),
    ...propertyShape.hasValue.pipe(O.map(constraint(SH_HAS_VALUE)), O.toArray)
  ]
}

const nodeShapeQuads =
  (shape: { readonly shape: ShaclNodeShape; readonly shapeIndex: number }) =>
  (node: Rdf.Subject): ReadonlyArray<Rdf.Quad> => [
    Rdf.makeQuad(node, RDF_TYPE, SH_NODE_SHAPE),
    ...shape.shape.targetClass.pipe(
      O.map((targetClass) => Rdf.makeQuad(node, SH_TARGET_CLASS, targetClass)),
      O.toArray
    ),
    ...shape.shape.targetNode.pipe(
      O.map((targetNode) => Rdf.makeQuad(node, SH_TARGET_NODE, targetNode)),
      O.toArray
    ),
    ...A.flatMap(shape.shape.properties, (propertyShape, propertyIndex) =>
      propertyShapeQuads({ node, propertyShape, shapeIndex: shape.shapeIndex, propertyIndex })
    )
  ]

// A shape with no id of its own is named by a blank node from its place in the request.
const typedShapeQuads = (placed: {
  readonly shape: ShaclNodeShape
  readonly shapeIndex: number
}): ReadonlyArray<Rdf.Quad> => {
  const quadsAt = nodeShapeQuads(placed)
  return O.match(placed.shape.id, {
    onNone: () => quadsAt(Rdf.makeBlankNode(`shape-${placed.shapeIndex}`)),
    onSome: quadsAt
  })
}

const validateShacl = Effect.fn("Shacl.validate")(function* (
  request: ShaclValidationRequest
): Effect.fn.Return<ShaclValidationResult, ShaclEngineError> {
  const runtime = yield* loadShaclRuntime
  const toDataset = toRdfJsDataset(runtime)
  const shapes = yield* O.match(request.shapesDataset, {
    onNone: () =>
      toDataset(
        Rdf.makeDataset(A.flatMap(request.shapes, (shape, shapeIndex) => typedShapeQuads({ shape, shapeIndex })))
      ),
    onSome: toDataset
  })
  const data = yield* toDataset(request.dataset)
  const validator = new runtime.Validator(shapes, {
    factory: runtime.factory,
    targetResolvers: runtime.targetResolvers
  })
  const rawReport = yield* Effect.tryPromise({
    try: () => validator.validate({ dataset: data }),
    catch: driverError({ reason: "ValidationFailed", fallback: "shacl-engine failed to validate the dataset." })
  })
  const report = yield* reportFromUnknown(rawReport)
  const findings = A.map(report.results, violationFromUnknown)
  const violations = O.match(request.maxResults, {
    onNone: () => findings,
    onSome: (maxResults) => A.take(findings, maxResults)
  })

  return ShaclValidationResult.make({
    conforms: report.conforms && A.isReadonlyArrayEmpty(violations),

    violations,
    truncated: A.length(report.results) > A.length(violations)
  })
})

/**
 * The SHACL validation service backed by shacl-engine.
 *
 * **When to use**
 *
 * Where a program asks for `ShaclValidationService` and needs its data graphs checked; the contract alone holds no
 * engine.
 *
 * **Details**
 *
 * `shacl-engine` and its RDF/JS packages are imported on the first validation, so browser and worker bundles can
 * import this layer before any validation runs. A request's `shapesDataset` is handed to the engine as it is; without
 * one, the request's typed shapes are written out as a shapes graph first. `maxResults` keeps the first findings and
 * marks the result truncated. A result the engine leaves without a focus node, path or message names an unknown
 * focus node, the path `urn:beep:shacl:path:unknown`, or a generic message. An engine that cannot finish fails with
 * `EngineFailure`; any other failure is `InvalidShape`.
 *
 * **Example** (Validate an empty data graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 *
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import { ShaclValidationRequest, ShaclValidationService } from "@beep/semantic-web/services/shacl-validation"
 * import { ShaclValidationServiceLive } from "@beep/shacl/ShaclValidation"
 *
 * const request = ShaclValidationRequest.make({ dataset: makeDataset([]), shapes: [] })
 * const program = ShaclValidationService.use((service) => service.validate(request))
 * Effect.isEffect(program) // => true
 * // The application provides the layer once, where it runs the program.
 * Layer.isLayer(ShaclValidationServiceLive) // => true
 * ```
 *
 * @category layers
 */
export const ShaclValidationServiceLive: Layer.Layer<ShaclValidationService> = Layer.sync(
  ShaclValidationService,
  () => {
    const validate: ShaclValidationServiceShape["validate"] = Effect.fn("ShaclValidationService.validate")(function* (
      request: ShaclValidationRequest
    ): Effect.fn.Return<ShaclValidationResult, ShaclValidationError> {
      return yield* validateShacl(request).pipe(Effect.mapError(semanticError))
    })
    return ShaclValidationService.of({ validate })
  }
)
