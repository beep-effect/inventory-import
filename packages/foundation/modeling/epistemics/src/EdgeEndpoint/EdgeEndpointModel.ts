/**
 * The endpoints of a bitemporal epistemic edge: a schema factory over the caller's id schemas, the structural view of
 * any bound endpoint, and its stable textual key.
 *
 * **Details**
 *
 * The endpoint key is stored: the logical edge identity digest is built on it, so its spelling never changes.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { IdCodec, SchemaIdentity } from "../Factory/FactoryModel.ts"
import { $I } from "../internal/identity.ts"

const EdgeEndpointKindBase = LiteralKit(["Claim", "Evidence", "Entity", "Observation"])

/**
 * Builds the edge endpoint vocabulary over caller-supplied claim and evidence id schemas.
 *
 * **Details**
 *
 * Returns `EdgeEntityRef`, `EdgeObservationRef`, `EdgeEndpointKind` and the `EdgeEndpoint` tagged union
 * discriminated on `kind`. Every schema is named with the caller's `identity`, so each binding owns its schema
 * identifiers. Encode a bound endpoint with {@link encodeEdgeEndpointKey}.
 *
 * **Example** (Binding endpoints to local branded ids)
 *
 * ```ts
 * import { encodeEdgeEndpointKey, makeEdgeEndpoint } from "@beep/epistemics/EdgeEndpoint/EdgeEndpointModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const ClaimId = S.String.pipe(S.brand("ClaimId"))
 * const EvidenceId = S.String.pipe(S.brand("EvidenceId"))
 * const { EdgeEndpoint } = makeEdgeEndpoint({
 *   identity: Identity.make("@beep/scratch"),
 *   ids: { candidateClaim: ClaimId, evidence: EvidenceId }
 * })
 *
 * encodeEdgeEndpointKey(EdgeEndpoint.cases.Evidence.make({ evidenceId: EvidenceId.make("e-1") })) // => "evidence:e-1"
 * ```
 *
 * @category constructors
 */
export const makeEdgeEndpoint = <CandidateClaimId extends IdCodec, EvidenceId extends IdCodec>(config: {
  readonly identity: SchemaIdentity
  readonly ids: { readonly candidateClaim: CandidateClaimId; readonly evidence: EvidenceId }
}) => {
  const { identity, ids } = config

  const EdgeEntityRef = S.NonEmptyString.pipe(
    S.brand("EdgeEntityRef"),
    identity.annotate("EdgeEntityRef", {
      description: "Opaque non-empty reference to a domain entity used as an epistemic edge endpoint."
    })
  )

  const EdgeObservationRef = S.NonEmptyString.pipe(
    S.brand("EdgeObservationRef"),
    identity.annotate("EdgeObservationRef", {
      description: "Opaque non-empty reference to an observation used as an epistemic edge endpoint."
    })
  )

  const EdgeEndpointKind = EdgeEndpointKindBase.pipe(
    identity.annotate("EdgeEndpointKind", {
      description: "Bounded vocabulary of what a bitemporal epistemic edge may point at."
    })
  )

  const EdgeEndpoint = EdgeEndpointKindBase.toTaggedUnion("kind")({
    Claim: {
      claimId: ids.candidateClaim.annotateKey({ description: "Candidate claim this endpoint points at." })
    },
    Evidence: {
      evidenceId: ids.evidence.annotateKey({ description: "Evidence row this endpoint points at." })
    },
    Entity: {
      entityRef: EdgeEntityRef.pipe(
        S.annotateKey({ description: "Opaque domain entity reference this endpoint points at." })
      )
    },
    Observation: {
      observationRef: EdgeObservationRef.pipe(
        S.annotateKey({ description: "Opaque observation reference this endpoint points at." })
      )
    }
  }).pipe(
    identity.annotate("EdgeEndpoint", {
      description: "One end of a bitemporal epistemic edge, discriminated on endpoint kind."
    })
  )

  return { EdgeEntityRef, EdgeObservationRef, EdgeEndpointKind, EdgeEndpoint }
}

const EndpointIdValue = S.Union([S.String, S.Finite])

/**
 * Structural view of any bound edge endpoint: string or number ids and plain string references.
 *
 * **Example** (Recognising an evidence endpoint shape)
 *
 * ```ts
 * import { EdgeEndpointShape } from "@beep/epistemics/EdgeEndpoint/EdgeEndpointModel"
 * import * as S from "effect/Schema"
 *
 * S.is(EdgeEndpointShape)({ kind: "Evidence", evidenceId: 7 }) // => true
 * ```
 *
 * @see {@link EdgeEndpointShape.Encoded} for the input alternatives including `Claim.Encoded` and `Evidence.Encoded`
 * @category models
 */
export const EdgeEndpointShape = EdgeEndpointKindBase.toTaggedUnion("kind")({
  Claim: { claimId: EndpointIdValue },
  Evidence: { evidenceId: EndpointIdValue },
  Entity: { entityRef: S.String },
  Observation: { observationRef: S.String }
}).pipe(
  $I.annotate("EdgeEndpointShape", {
    description: "Structural view of any bound edge endpoint: string or number ids and plain string references."
  })
)

export type EdgeEndpointShape = typeof EdgeEndpointShape.Type

export declare namespace EdgeEndpointShape {
  /**
   * An endpoint that points at a candidate claim.
   *
   * @category models
   */
  export type Claim = Extract<EdgeEndpointShape, { readonly kind: "Claim" }>
  /**
   * The wire representation of the `Claim` case of `EdgeEndpointShape` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Claim {
    /**
     * Encoded representation of {@link EdgeEndpointShape.Claim}.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Claim"
      readonly claimId: string | number
    }
  }
  /**
   * An endpoint that points at an evidence row.
   *
   * @category models
   */
  export type Evidence = Extract<EdgeEndpointShape, { readonly kind: "Evidence" }>
  /**
   * The wire representation of the `Evidence` case of `EdgeEndpointShape` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Evidence {
    /**
     * Encoded representation of {@link EdgeEndpointShape.Evidence}.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Evidence"
      readonly evidenceId: string | number
    }
  }
  /**
   * An endpoint that points at a domain entity.
   *
   * @category models
   */
  export type Entity = Extract<EdgeEndpointShape, { readonly kind: "Entity" }>
  /**
   * The wire representation of the `Entity` case of `EdgeEndpointShape` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Entity {
    /**
     * Encoded representation of {@link EdgeEndpointShape.Entity}.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Entity"
      readonly entityRef: string
    }
  }
  /**
   * An endpoint that points at an observation.
   *
   * @category models
   */
  export type Observation = Extract<EdgeEndpointShape, { readonly kind: "Observation" }>
  /**
   * The wire representation of the `Observation` case of `EdgeEndpointShape` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Observation {
    /**
     * Encoded representation of {@link EdgeEndpointShape.Observation}.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Observation"
      readonly observationRef: string
    }
  }
  /**
   * Encoded representation of {@link EdgeEndpointShape}.
   *
   * @see {@link EdgeEndpointShape} for the schema that distinguishes the cases including `Claim.Encoded` and `Evidence.Encoded`
   * @category models
   */
  export type Encoded = Claim.Encoded | Evidence.Encoded | Entity.Encoded | Observation.Encoded
}

/**
 * The stable textual key of one endpoint: its kind and reference joined by `:`.
 *
 * **Details**
 *
 * Id values are rendered with template interpolation, so string and number ids both encode verbatim. The kind is
 * written in lower case (`claim`, `evidence`, `entity`, `observation`): the key is stored and the logical edge
 * identity digest builds on it, so its bytes never change.
 *
 * **Example** (Encoding a claim endpoint key)
 *
 * ```ts
 * import { encodeEdgeEndpointKey } from "@beep/epistemics/EdgeEndpoint/EdgeEndpointModel"
 *
 * encodeEdgeEndpointKey({ kind: "Claim", claimId: 1 }) // => "claim:1"
 * ```
 *
 * @category converting
 */
export const encodeEdgeEndpointKey = (endpoint: EdgeEndpointShape): string =>
  EdgeEndpointShape.match(endpoint, {
    Claim: (value) => `claim:${value.claimId}`,
    Evidence: (value) => `evidence:${value.evidenceId}`,
    Entity: (value) => `entity:${value.entityRef}`,
    Observation: (value) => `observation:${value.observationRef}`
  })
