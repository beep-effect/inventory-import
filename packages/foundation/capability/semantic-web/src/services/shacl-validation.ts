/**
 * {@link ShaclValidationService} checks an RDF dataset against bounded shapes. This module defines the
 * request, the report with findings by severity and the errors a driver can return.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { Dataset, NamedNode, ObjectTerm } from "@beep/rdf/Rdf"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"
import { serviceContractMetadata } from "../internal/serviceContractMetadata.ts"

const contractMetadata = serviceContractMetadata({
  specifications: [{ name: "SHACL Core", disposition: "Informative" }],
  equivalenceBasis: "Shape and result equality by exact field comparison.",
  representations: [{ kind: "RDF/JS" }],
  implementationNotes: [
    "The v1 package surface validates a bounded SHACL-inspired subset covering targetClass, targetNode, minCount, maxCount, datatype, class, and hasValue.",
    "Full external SHACL engines can consume the optional shapesDataset while legacy callers keep using the typed bounded shapes array."
  ]
})

const ShaclSeverityDefinition = LiteralKit(["Info", "Warning", "Violation"])

/**
 * SHACL report severity.
 *
 * **Details**
 *
 * The three members name SHACL's `sh:Info`, `sh:Warning` and `sh:Violation`.
 *
 * **Example** (Check a severity)
 *
 * ```ts
 * import { ShaclSeverity } from "@beep/semantic-web/services/shacl-validation"
 *
 * ShaclSeverity.is.Violation("Violation") // => true
 * ```
 *
 * @see {@link ShaclSeverity.Encoded} for the three severity labels on a finding
 * @category models
 */
export const ShaclSeverity = ShaclSeverityDefinition.pipe(
  $I.annotate("ShaclSeverity", {
    description: "SHACL report severity."
  })
)

export type ShaclSeverity = typeof ShaclSeverity.Type

export declare namespace ShaclSeverity {
  /**
   * Encoded string literal for {@link ShaclSeverity}.
   *
   * @see {@link ShaclSeverity} for the schema that recognizes severity labels
   * @category models
   */
  export type Encoded = "Info" | "Warning" | "Violation"
}

/**
 * SHACL property shape used by the bounded service contract.
 *
 * **Details**
 *
 * `path` is the property the shape constrains; each optional constraint is checked only when present.
 *
 * **Example** (Make a property shape)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { makeNamedNode } from "@beep/rdf/Rdf"
 * import { ShaclPropertyShape } from "@beep/semantic-web/services/shacl-validation"
 *
 * const shape = ShaclPropertyShape.make({
 *   path: makeNamedNode("https://example.com/name"),
 *   minCount: O.some(1),
 *   class: O.some(makeNamedNode("https://schema.org/Person"))
 * })
 * shape.path.value // => "https://example.com/name"
 * ```
 *
 * @see {@link ShaclPropertyShape.Encoded} for the path and optional constraints on its values
 * @category models
 */
export class ShaclPropertyShape extends S.Opaque<ShaclPropertyShape, { readonly brand: unique symbol }>()(
  S.Struct({
    path: NamedNode,
    minCount: S.OptionFromOptionalKey(S.Natural).pipe(S.withConstructorDefault(Effect.succeedNone)),
    maxCount: S.OptionFromOptionalKey(S.Natural).pipe(S.withConstructorDefault(Effect.succeedNone)),
    datatype: S.OptionFromOptionalKey(NamedNode).pipe(S.withConstructorDefault(Effect.succeedNone)),
    class: S.OptionFromOptionalKey(NamedNode).pipe(S.withConstructorDefault(Effect.succeedNone)),
    hasValue: S.OptionFromOptionalKey(ObjectTerm).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("ShaclPropertyShape", {
      description: "SHACL property shape used by the bounded service contract.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "ShaclPropertyShape",
        overview: "SHACL property shape used by the bounded service contract."
      })
    })
  )
) {
  static readonly encodeEffect = S.encodeEffect(ShaclPropertyShape)
}

export declare namespace ShaclPropertyShape {
  /**
   * Wire shape of a {@link ShaclPropertyShape}.
   *
   * @see {@link ShaclPropertyShape} for the schema that checks property counts and RDF terms
   * @category models
   */
  export interface Encoded {
    readonly path: NamedNode.Encoded
    readonly minCount?: number
    readonly maxCount?: number
    readonly datatype?: NamedNode.Encoded
    readonly class?: NamedNode.Encoded
    readonly hasValue?: ObjectTerm.Encoded
  }
}

/**
 * SHACL node shape used by the bounded service contract.
 *
 * **Details**
 *
 * The shape selects its focus nodes by `targetNode` or `targetClass` and checks each of its property shapes on them.
 *
 * **Example** (Decode a node shape)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { ShaclNodeShape } from "@beep/semantic-web/services/shacl-validation"
 *
 * const shape = ShaclNodeShape.decodeUnknownResult({
 *   targetClass: { termType: "NamedNode", value: "https://example.com/Person" },
 *   properties: [{ path: { termType: "NamedNode", value: "https://example.com/name" }, minCount: 1 }]
 * })
 * Result.isSuccess(shape) // => true
 * ```
 *
 * @see {@link ShaclNodeShape.Encoded} for the target and its property constraints
 * @see {@link ShaclPropertyShape} for the constraints checked on each path
 * @category models
 */
export class ShaclNodeShape extends S.Opaque<ShaclNodeShape, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.OptionFromOptionalKey(NamedNode).pipe(S.withConstructorDefault(Effect.succeedNone)),
    targetNode: S.OptionFromOptionalKey(NamedNode).pipe(S.withConstructorDefault(Effect.succeedNone)),
    targetClass: S.OptionFromOptionalKey(NamedNode).pipe(S.withConstructorDefault(Effect.succeedNone)),
    properties: S.Array(ShaclPropertyShape)
  }).pipe(
    $I.annotate("ShaclNodeShape", {
      description: "SHACL node shape used by the bounded service contract.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "ShaclNodeShape",
        overview: "SHACL node shape used by the bounded service contract."
      })
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(ShaclNodeShape)
  static readonly encodeEffect = S.encodeEffect(ShaclNodeShape)
}

export declare namespace ShaclNodeShape {
  /**
   * Wire shape of a {@link ShaclNodeShape}.
   *
   * @see {@link ShaclNodeShape} for the schema that reads a node shape
   * @category models
   */
  export interface Encoded {
    readonly id?: NamedNode.Encoded
    readonly targetNode?: NamedNode.Encoded
    readonly targetClass?: NamedNode.Encoded
    readonly properties: ReadonlyArray<ShaclPropertyShape.Encoded>
  }
}

const makeShaclValidationViolationMember = <Severity extends ShaclSeverity>(severity: S.Literal<Severity>) =>
  S.Struct({
    focusNode: S.String,
    path: NamedNode,
    message: S.String,
    severity: S.tag(severity.literal),
    sourceShape: S.OptionFromOptionalKey(NamedNode).pipe(S.withConstructorDefault(Effect.succeedNone)),
    sourceConstraintComponent: S.OptionFromOptionalKey(NamedNode).pipe(S.withConstructorDefault(Effect.succeedNone)),
    value: S.OptionFromOptionalKey(ObjectTerm).pipe(S.withConstructorDefault(Effect.succeedNone))
  })

/**
 * SHACL validation finding classified by report severity.
 *
 * **Details**
 *
 * Each severity is one case with the same fields: the focus node, the path, the message and, when the engine names
 * them, the source shape, the constraint component and the offending value.
 *
 * **Example** (Make a violation)
 *
 * ```ts
 * import { makeNamedNode } from "@beep/rdf/Rdf"
 * import { ShaclValidationViolation } from "@beep/semantic-web/services/shacl-validation"
 *
 * const finding = ShaclValidationViolation.cases.Violation.make({
 *   focusNode: "https://example.com/alice",
 *   path: makeNamedNode("https://example.com/name"),
 *   message: "Expected at least one value."
 * })
 * finding.severity // => "Violation"
 * ```
 *
 * @see {@link ShaclValidationViolation.Encoded} for the fields recorded for each finding
 * @category models
 */
export const ShaclValidationViolation = ShaclSeverityDefinition.mapMembers(([info, warning, violation]) =>
  Tuple.make(
    makeShaclValidationViolationMember(info),
    makeShaclValidationViolationMember(warning),
    makeShaclValidationViolationMember(violation)
  )
).pipe(
  S.toTaggedUnion("severity"),
  $I.annotate("ShaclValidationViolation", {
    description: "SHACL validation finding classified by report severity.",
    semanticSchemaMetadata: contractMetadata({
      canonicalName: "ShaclValidationViolation",
      overview: "SHACL validation finding classified by report severity."
    })
  })
)

export type ShaclValidationViolation = typeof ShaclValidationViolation.Type

export declare namespace ShaclValidationViolation {
  /**
   * Wire shape of one finding of the given severity.
   *
   * @see {@link ShaclValidationViolation.Encoded} for the union of all three severities
   * @category models
   */
  export interface Finding<Severity extends ShaclSeverity.Encoded> {
    readonly focusNode: string
    readonly path: NamedNode.Encoded
    readonly message: string
    readonly severity: Severity
    readonly sourceShape?: NamedNode.Encoded
    readonly sourceConstraintComponent?: NamedNode.Encoded
    readonly value?: ObjectTerm.Encoded
  }

  /**
   * Wire shape of a {@link ShaclValidationViolation}.
   *
   * @see {@link ShaclValidationViolation} for the schema that distinguishes findings by severity
   * @category models
   */
  export type Encoded = Finding<"Info"> | Finding<"Warning"> | Finding<"Violation">
}

/**
 * SHACL validation request.
 *
 * **Details**
 *
 * `shapes` are the bounded shapes every engine reads. `shapesDataset` carries full SHACL shapes for an engine that
 * reads them. `maxResults`, when given, bounds the findings returned; the result then says whether it was truncated.
 *
 * **Example** (Make a request with no shapes)
 *
 * ```ts
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import { ShaclValidationRequest } from "@beep/semantic-web/services/shacl-validation"
 *
 * const request = ShaclValidationRequest.make({ dataset: makeDataset([]), shapes: [] })
 * request.shapes // => []
 * ```
 *
 * @see {@link ShaclValidationRequest.Encoded} for the dataset, shapes and optional result limit
 * @category models
 */
export class ShaclValidationRequest extends S.Opaque<ShaclValidationRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    dataset: Dataset,
    shapes: S.Array(ShaclNodeShape),
    shapesDataset: S.OptionFromOptionalKey(Dataset).pipe(S.withConstructorDefault(Effect.succeedNone)),
    maxResults: S.OptionFromOptionalKey(S.Natural).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("ShaclValidationRequest", {
      description: "SHACL validation request.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "ShaclValidationRequest",
        overview: "Request to validate RDF data against bounded SHACL-inspired shapes."
      })
    })
  )
) {
  static readonly encodeEffect = S.encodeEffect(ShaclValidationRequest)
}

export declare namespace ShaclValidationRequest {
  /**
   * Wire shape of a {@link ShaclValidationRequest}.
   *
   * @see {@link ShaclValidationRequest} for the schema that decodes shapes and an optional result limit for the engine
   * @category models
   */
  export interface Encoded {
    readonly dataset: Dataset.Encoded
    readonly shapes: ReadonlyArray<ShaclNodeShape.Encoded>
    readonly shapesDataset?: Dataset.Encoded
    readonly maxResults?: number
  }
}

/**
 * SHACL validation result.
 *
 * **Example** (Make a conforming result)
 *
 * ```ts
 * import { ShaclValidationResult } from "@beep/semantic-web/services/shacl-validation"
 *
 * const result = ShaclValidationResult.make({ conforms: true, violations: [], truncated: false })
 * result.conforms // => true
 * ```
 *
 * @see {@link ShaclValidationResult.Encoded} for the conformance flag, findings and truncation flag
 * @see {@link ShaclValidationViolation} for the contents of each finding
 * @see {@link ShaclValidationError} for failures that prevent a report
 * @category models
 */
export class ShaclValidationResult extends S.Opaque<ShaclValidationResult, { readonly brand: unique symbol }>()(
  S.Struct({
    conforms: S.Boolean,
    violations: S.Array(ShaclValidationViolation),
    truncated: S.Boolean
  }).pipe(
    $I.annotate("ShaclValidationResult", {
      description: "SHACL validation result.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "ShaclValidationResult",
        overview: "SHACL validation result."
      })
    })
  )
) {}

export declare namespace ShaclValidationResult {
  /**
   * Wire shape of a {@link ShaclValidationResult}.
   *
   * @see {@link ShaclValidationResult} for the schema that checks each reported finding
   * @category models
   */
  export interface Encoded {
    readonly conforms: boolean
    readonly violations: ReadonlyArray<ShaclValidationViolation.Encoded>
    readonly truncated: boolean
  }
}

/**
 * SHACL validation error reason.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { ShaclValidationErrorReason } from "@beep/semantic-web/services/shacl-validation"
 *
 * ShaclValidationErrorReason.is.InvalidShape("InvalidShape") // => true
 * ```
 *
 * @see {@link ShaclValidationErrorReason.Encoded} for the two failure codes
 * @category models
 */
export const ShaclValidationErrorReason = LiteralKit(["InvalidShape", "EngineFailure"]).pipe(
  $I.annotate("ShaclValidationErrorReason", {
    description: "SHACL validation error reason.",
    semanticSchemaMetadata: contractMetadata({
      canonicalName: "ShaclValidationErrorReason",
      overview: "SHACL validation error reason."
    })
  })
)

export type ShaclValidationErrorReason = typeof ShaclValidationErrorReason.Type

export declare namespace ShaclValidationErrorReason {
  /**
   * Encoded string literal for {@link ShaclValidationErrorReason}.
   *
   * @see {@link ShaclValidationErrorReason} for the distinction between invalid shapes and engine failures
   * @category models
   */
  export type Encoded = "InvalidShape" | "EngineFailure"
}

/**
 * Typed SHACL validation error.
 *
 * **Example** (Refuse a shape)
 *
 * ```ts
 * import { ShaclValidationError } from "@beep/semantic-web/services/shacl-validation"
 *
 * const error = ShaclValidationError.make({
 *   reason: "InvalidShape",
 *   message: "maxCount must be greater than or equal to minCount."
 * })
 * error.reason // => "InvalidShape"
 * ```
 *
 * @see {@link ShaclValidationError.Encoded} for the validation failure tag, reason and message
 * @category errors
 */
export class ShaclValidationError extends S.TaggedError<ShaclValidationError, { readonly brand: unique symbol }>(
  $I.id("ShaclValidationError")
)(
  "ShaclValidationError",
  {
    reason: ShaclValidationErrorReason,
    message: S.String
  },
  {
    description: "Typed SHACL validation error.",
    semanticSchemaMetadata: contractMetadata({
      canonicalName: "ShaclValidationError",
      overview: "Typed SHACL validation error."
    })
  }
) {
  static readonly equivalence = S.toEquivalence(ShaclValidationError)
}

export declare namespace ShaclValidationError {
  /**
   * Wire shape of a {@link ShaclValidationError}.
   *
   * @see {@link ShaclValidationError} for the typed failure returned when validation cannot finish
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ShaclValidationError"
    readonly reason: ShaclValidationErrorReason.Encoded
    readonly message: string
  }
}

/**
 * SHACL validation service contract shape: validate a dataset against shapes.
 *
 * @see {@link ShaclValidationService} for the service tag a validation driver provides
 * @category services
 */
export interface ShaclValidationServiceShape {
  readonly validate: (request: ShaclValidationRequest) => Effect.Effect<ShaclValidationResult, ShaclValidationError>
}

/**
 * SHACL validation service tag: a driver provides it, a program asks for it.
 *
 * **Example** (Validate with a stand-in service)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import {
 *   ShaclValidationRequest,
 *   ShaclValidationResult,
 *   ShaclValidationService
 * } from "@beep/semantic-web/services/shacl-validation"
 * import type { ShaclValidationServiceShape } from "@beep/semantic-web/services/shacl-validation"
 *
 * const validate: ShaclValidationServiceShape["validate"] = () =>
 *   Effect.succeed(ShaclValidationResult.make({ conforms: true, violations: [], truncated: false }))
 *
 * const request = ShaclValidationRequest.make({ dataset: makeDataset([]), shapes: [] })
 * const program = ShaclValidationService.use((service) => service.validate(request))
 *
 * const result = Effect.runSync(
 *   program.pipe(Effect.provideService(ShaclValidationService, ShaclValidationService.of({ validate })))
 * )
 * result.conforms // => true
 * ```
 *
 * @see {@link ShaclValidationServiceShape} for the input and outcomes of validate
 * @category services
 */
export class ShaclValidationService extends Context.Service<ShaclValidationService, ShaclValidationServiceShape>()(
  $I.id("ShaclValidationService")
) {}
