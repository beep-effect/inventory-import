/**
 * The Claim layer: that two witness records are one run, or that one is part of the other, or was spawned by it. Each
 * claim names its rule, the rule's version and how far its source is trusted, so it can be recomputed and never
 * merges the records it joins.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { jsonCollection } from "@beep/schema/Wire"

import { RepositoryName, Sha256, Writer } from "./Common.schema.ts"
import { SessionKey } from "./Witness.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A rule and its version
 *
 * **Details**
 *
 * A rule that makes claims or links, and its version: a better rule is a new version, and a rebuild says which one
 * wrote each row.
 *
 * @see {@link Rule.Encoded} for the `name` and `version` fields
 * @category models
 */
export class Rule extends S.Opaque<Rule, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The rule's name" })),
    version: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "The rule's version" }))
  }).pipe($I.annotate("Rule", { description: "A rule and its version" }))
) {}

export declare namespace Rule {
  /**
   * `Rule` on the wire.
   *
   * @see {@link Rule} for the schema that checks the `name` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: number
  }
}

/**
 * How far a claim's source is trusted
 *
 * **Details**
 *
 * How far a claim's source is trusted: the harness wrote the relation down, it follows from what the harness wrote,
 * or it is inferred from times and places.
 *
 * @see {@link Trust.Encoded} for the accepted trust values
 * @category models
 */
export const Trust = LiteralKit(["Recorded", "Derived", "Inferred"]).pipe(
  $I.annotate("Trust", { description: "How far a claim's source is trusted" })
)
export type Trust = typeof Trust.Type
export declare namespace Trust {
  /**
   * The encoded form accepted by the `Trust` schema.
   *
   * @see {@link Trust} for the schema that checks the accepted trust values
   * @category models
   */
  export type Encoded = Trust
}

const ClaimKind = LiteralKit(["SameRun", "PartOf", "SpawnedBy"]).pipe(
  $I.annotate("ClaimKind", { description: "What a claim says of two witness records" })
)

/**
 * A session observation in one sender's source file
 *
 * **Details**
 *
 * A source file observed by one sender, extended by successive captures.
 *
 * The observation endpoint on the wire.
 *
 * @see {@link Observation.Encoded} for fields such as `session` and `writer`
 * @category models
 */
export class Observation extends S.Opaque<Observation, { readonly brand: unique symbol }>()(
  S.Struct({
    session: SessionKey,
    writer: Writer,
    repository: RepositoryName,
    root: S.NonEmptyString,
    file: S.NonEmptyString
  }).pipe($I.annotate("Observation", { description: "A session observation in one sender's source file" }))
) {}

export declare namespace Observation {
  /**
   * The source identity as stored in a claim partition.
   *
   * @see {@link Observation} for the schema that checks fields such as `session` and `writer`
   * @category models
   */
  export interface Encoded {
    readonly session: SessionKey.Encoded
    readonly writer: Writer.Encoded
    readonly repository: string
    readonly root: string
    readonly file: string
  }
}

const left = Observation.pipe(S.annotateKey({ description: "The record the claim is about" }))
const right = Observation.pipe(S.annotateKey({ description: "The record it is related to" }))
const rule = Rule.pipe(S.annotateKey({ description: "The rule that made the claim" }))
const trust = Trust.pipe(S.annotateKey({ description: "How far its source is trusted" }))

/**
 * Two records are one run
 *
 * **Details**
 *
 * Two records, from two recorders, are one run.
 *
 * @see {@link SameRun.Encoded} for fields such as `kind` and `left`
 * @category models
 */
export class SameRun extends S.Opaque<SameRun, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(ClaimKind.Enum.SameRun), left, right, rule, trust, evidence: S.Array(Sha256) }).pipe(
    $I.annotate("SameRun", { description: "Two records are one run" })
  )
) {}

export declare namespace SameRun {
  /**
   * `SameRun` on the wire.
   *
   * @see {@link SameRun} for the schema that checks fields such as `kind` and `left`
   * @category models
   */
  export interface Encoded {
    readonly kind: "SameRun"
    readonly left: Observation.Encoded
    readonly right: Observation.Encoded
    readonly rule: Rule.Encoded
    readonly evidence: ReadonlyArray<string>
    readonly trust: Trust.Encoded
  }
}

/**
 * One record is part of another
 *
 * **Details**
 *
 * The left record is part of the right one: a sub-agent's file of its session.
 *
 * @see {@link PartOf.Encoded} for fields such as `kind` and `left`
 * @category models
 */
export class PartOf extends S.Opaque<PartOf, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(ClaimKind.Enum.PartOf), left, right, rule, trust, evidence: S.Array(Sha256) }).pipe(
    $I.annotate("PartOf", { description: "One record is part of another" })
  )
) {}

export declare namespace PartOf {
  /**
   * `PartOf` on the wire.
   *
   * @see {@link PartOf} for the schema that checks fields such as `kind` and `left`
   * @category models
   */
  export interface Encoded {
    readonly kind: "PartOf"
    readonly left: Observation.Encoded
    readonly right: Observation.Encoded
    readonly rule: Rule.Encoded
    readonly evidence: ReadonlyArray<string>
    readonly trust: Trust.Encoded
  }
}

/**
 * One record was spawned by another
 *
 * **Details**
 *
 * The left record was spawned by the right one: a workflow child by its orchestrator.
 *
 * @see {@link SpawnedBy.Encoded} for fields such as `kind` and `left`
 * @category models
 */
export class SpawnedBy extends S.Opaque<SpawnedBy, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(ClaimKind.Enum.SpawnedBy), left, right, rule, trust, evidence: S.Array(Sha256) }).pipe(
    $I.annotate("SpawnedBy", { description: "One record was spawned by another" })
  )
) {}

export declare namespace SpawnedBy {
  /**
   * `SpawnedBy` on the wire.
   *
   * @see {@link SpawnedBy} for the schema that checks fields such as `kind` and `left`
   * @category models
   */
  export interface Encoded {
    readonly kind: "SpawnedBy"
    readonly left: Observation.Encoded
    readonly right: Observation.Encoded
    readonly rule: Rule.Encoded
    readonly evidence: ReadonlyArray<string>
    readonly trust: Trust.Encoded
  }
}

/**
 * A claim about two witness records
 *
 * @see {@link Claim.Encoded} for the input alternatives including `SameRun.Encoded` and `PartOf.Encoded`
 * @category models
 */
export const Claim = ClaimKind.mapMembers(() => Tuple.make(SameRun, PartOf, SpawnedBy)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Claim", { description: "A claim about two witness records" }),
  withStatics((schema) => ({
    Collection: jsonCollection(schema)
  }))
)
export type Claim = typeof Claim.Type
export declare namespace Claim {
  /**
   * The encoded form accepted by the `Claim` schema.
   *
   * @see {@link Claim} for the schema that distinguishes the cases including `SameRun.Encoded` and `PartOf.Encoded`
   * @category models
   */
  export type Encoded = SameRun.Encoded | PartOf.Encoded | SpawnedBy.Encoded
}
