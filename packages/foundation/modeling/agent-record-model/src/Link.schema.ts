/**
 * The Link layer: a session belongs to a merge or to a unit of work, with the evidence for it and a confidence. A
 * pull request's word about itself is one piece of evidence, never the link.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Rule } from "./Claim.schema.ts"
import { RepositoryName } from "./Common.schema.ts"
import { CommitId } from "./Outcome.schema.ts"
import { SessionKey } from "./Witness.schema.ts"
import { $I } from "./internal/identity.ts"

const TargetKind = LiteralKit(["Merge", "Unit"]).pipe(
  $I.annotate("TargetKind", { description: "What a session is linked to" })
)

/**
 * A link to a merge
 *
 * **Details**
 *
 * A merge, by its commit.
 *
 * @see {@link ToMerge.Encoded} for fields such as `kind` and `repository`
 * @see {@link LinkTarget} for the choice between a merge and a unit of work
 * @category models
 */
export class ToMerge extends S.Opaque<ToMerge, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(TargetKind.Enum.Merge),
    repository: RepositoryName.pipe(S.annotateKey({ description: "The repository" })),
    merge: CommitId.pipe(S.annotateKey({ description: "The merge commit" }))
  }).pipe($I.annotate("ToMerge", { description: "A link to a merge" }))
) {}

export declare namespace ToMerge {
  /**
   * `ToMerge` on the wire.
   *
   * @see {@link ToMerge} for the schema that checks fields such as `kind` and `repository`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Merge"
    readonly repository: string
    readonly merge: string
  }
}

/**
 * A link to a unit of work
 *
 * **Details**
 *
 * A unit of work, by the kind and id the repository gives it.
 *
 * @see {@link ToUnit.Encoded} for fields such as `kind` and `repository`
 * @see {@link LinkTarget} for the choice between a merge and a unit of work
 * @category models
 */
export class ToUnit extends S.Opaque<ToUnit, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(TargetKind.Enum.Unit),
    repository: RepositoryName.pipe(S.annotateKey({ description: "The repository" })),
    unitKind: S.NonEmptyString.pipe(S.annotateKey({ description: "The unit's kind" })),
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The unit's id" }))
  }).pipe($I.annotate("ToUnit", { description: "A link to a unit of work" }))
) {}

export declare namespace ToUnit {
  /**
   * `ToUnit` on the wire.
   *
   * @see {@link ToUnit} for the schema that checks fields such as `kind` and `repository`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Unit"
    readonly repository: string
    readonly unitKind: string
    readonly id: string
  }
}

/**
 * What a session is linked to
 *
 * @see {@link LinkTarget.Encoded} for the input alternatives `ToMerge.Encoded` and `ToUnit.Encoded`
 * @category models
 */
export const LinkTarget = TargetKind.mapMembers(() => Tuple.make(ToMerge, ToUnit)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("LinkTarget", { description: "What a session is linked to" })
)
export type LinkTarget = typeof LinkTarget.Type
export declare namespace LinkTarget {
  /**
   * The encoded form accepted by the `LinkTarget` schema.
   *
   * @see {@link LinkTarget} for the schema that distinguishes the cases `ToMerge.Encoded` and `ToUnit.Encoded`
   * @category models
   */
  export type Encoded = ToMerge.Encoded | ToUnit.Encoded
}

/**
 * Where a piece of evidence for a link came from
 *
 * **Details**
 *
 * Where a piece of evidence for a link came from: the session's own git facts, the pull request's footer, or another
 * harness's crosswalk.
 *
 * @see {@link EvidenceKind.Encoded} for the accepted evidence kind values
 * @category models
 */
export const EvidenceKind = LiteralKit(["GitFact", "Footer", "Crosswalk"]).pipe(
  $I.annotate("EvidenceKind", { description: "Where a piece of evidence for a link came from" })
)
export type EvidenceKind = typeof EvidenceKind.Type
export declare namespace EvidenceKind {
  /**
   * The encoded form accepted by the `EvidenceKind` schema.
   *
   * @see {@link EvidenceKind} for the schema that checks the accepted evidence kind values
   * @category models
   */
  export type Encoded = EvidenceKind
}

/**
 * One piece of evidence for a link
 *
 * **Details**
 *
 * One piece of evidence for a link, said in words.
 *
 * @see {@link LinkEvidence.Encoded} for the `kind` and `detail` fields
 * @category models
 */
export class LinkEvidence extends S.Opaque<LinkEvidence, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: EvidenceKind.pipe(S.annotateKey({ description: "Where it came from" })),
    detail: S.NonEmptyString.pipe(S.annotateKey({ description: "What it says, in words" }))
  }).pipe($I.annotate("LinkEvidence", { description: "One piece of evidence for a link" }))
) {}

export declare namespace LinkEvidence {
  /**
   * `LinkEvidence` on the wire.
   *
   * @see {@link LinkEvidence} for the schema that checks the `kind` and `detail` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: EvidenceKind.Encoded
    readonly detail: string
  }
}

/**
 * A confidence from 0 to 1
 *
 * @see {@link Confidence.Encoded} for the confidence supplied as a number
 * @category models
 */
export const Confidence = S.Finite.check(
  S.isBetween({ minimum: 0, maximum: 1 }, { expected: "a confidence from 0 to 1" })
).pipe(S.brand("Confidence"), $I.annotate("Confidence", { description: "A confidence from 0 to 1" }))
export type Confidence = typeof Confidence.Type
export declare namespace Confidence {
  /**
   * The encoded form accepted by the `Confidence` schema.
   *
   * @see {@link Confidence} for the schema that checks the confidence supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A session belongs to a merge or a unit of work
 *
 * **Details**
 *
 * A session belongs to a merge or a unit of work, by the evidence listed, with a confidence the rule gave it.
 *
 * Each {@link LinkEvidence} entry supports the link. {@link Confidence} gives the range of scores.
 *
 * @see {@link Link.Encoded} for fields such as `session` and `target`
 * @category models
 */
export class Link extends S.Opaque<Link, { readonly brand: unique symbol }>()(
  S.Struct({
    session: SessionKey.pipe(S.annotateKey({ description: "The session" })),
    target: LinkTarget.pipe(S.annotateKey({ description: "What it belongs to" })),
    evidence: S.NonEmptyArray(LinkEvidence).pipe(S.annotateKey({ description: "The evidence for the link" })),
    confidence: Confidence.pipe(S.annotateKey({ description: "How sure the rule is" })),
    rule: Rule.pipe(S.annotateKey({ description: "The rule that made the link" }))
  }).pipe($I.annotate("Link", { description: "A session belongs to a merge or a unit of work" }))
) {
  static readonly FromJson = S.fromJsonString(Link).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Link {
  /**
   * `Link` on the wire.
   *
   * @see {@link Link} for the schema that checks fields such as `session` and `target`
   * @category models
   */
  export interface Encoded {
    readonly session: SessionKey.Encoded
    readonly target: LinkTarget.Encoded
    readonly evidence: A.NonEmptyReadonlyArray<LinkEvidence.Encoded>
    readonly confidence: number
    readonly rule: Rule.Encoded
  }
}
