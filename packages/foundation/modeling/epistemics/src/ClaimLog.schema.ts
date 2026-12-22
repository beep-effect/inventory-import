/**
 * The schemas of the claim log: a core's append projection, the refusals of an invalid append, an append's result
 * and a claim's knowledge interval.
 *
 * **Details**
 *
 * A refusal names only the implicated claim ids, and a refused append always keeps the original log.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { CanonicalHashSet } from "@beep/schema/CanonicalHashSet"

import { ValidTime } from "./Claim/ClaimModel.ts"
import { ClaimId } from "./ClaimCore.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A core's append-law projection; generation end is explicit.
 *
 * **Details**
 *
 * The partition (`scope` and `logicalKey`), the dependencies (`supersedes`, `derivedFrom`) and the times of an
 * immutable core, with the time its generation ended.
 *
 * **Example** (Reading a projection field)
 *
 * ```ts
 * import { ClaimLogEntry } from "@beep/epistemics/ClaimLogSchema"
 *
 * "knowledgeStart" in ClaimLogEntry.fields // => true
 * ```
 *
 * @see {@link ClaimLogEntry.Encoded} for fields such as `claim` and `scope`
 * @category models
 */
export class ClaimLogEntry extends S.Opaque<ClaimLogEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    claim: ClaimId.pipe(S.annotateKey({ description: "The claim this entry projects." })),
    scope: S.Union([S.String, S.Finite]).pipe(S.annotateKey({ description: "The claim's scope." })),
    logicalKey: S.NonEmptyString.pipe(S.annotateKey({ description: "The claim's logical key within its scope." })),
    supersedes: ClaimId.pipe(
      S.annotateKey({ description: "The claim this one supersedes, when it supersedes one." }),
      S.OptionFromOptionalKey
    ),
    derivedFrom: CanonicalHashSet(ClaimId).pipe(S.annotateKey({ description: "The claims this one derives from." })),
    knowledgeStart: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When the claim became known." })),
    generatedAt: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When the claim's generation ended." })),
    valid: ValidTime.pipe(S.annotateKey({ description: "When the claim holds in the world." }))
  }).pipe($I.annotate("ClaimLogEntry", { description: "A core's append-law projection; generation end is explicit." }))
) {}

export declare namespace ClaimLogEntry {
  /**
   * Encoded representation of {@link ClaimLogEntry}.
   *
   * @see {@link ClaimLogEntry} for the schema that checks fields such as `claim` and `scope`
   * @category models
   */
  export interface Encoded {
    readonly claim: ClaimId.Encoded
    readonly scope: string | number
    readonly logicalKey: string
    readonly supersedes?: ClaimId.Encoded
    readonly derivedFrom: ReadonlyArray<ClaimId.Encoded>
    readonly knowledgeStart: number
    readonly generatedAt: number
    readonly valid: ValidTime.Encoded
  }
}

/**
 * An append-prefix law violation with implicated claim ids only.
 *
 * **Details**
 *
 * The refusals come in a stable order for every invalid append prefix.
 *
 * **Example** (Naming a duplicate)
 *
 * ```ts
 * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
 * import { ClaimLogViolation } from "@beep/epistemics/ClaimLogSchema"
 * import * as Str from "effect/String"
 *
 * const claim = ClaimId.make(`sha256:${Str.repeat(64)("a")}`)
 * ClaimLogViolation.cases.DuplicateId.make({ claim })._tag // => "DuplicateId"
 * ```
 *
 * @see {@link ClaimLogViolation.Encoded} for the input alternatives including `DuplicateId.Encoded` and `CoreKeyMismatch.Encoded`
 * @category models
 */
export const ClaimLogViolation = S.TaggedUnion({
  DuplicateId: { claim: ClaimId },
  CoreKeyMismatch: { claim: ClaimId },
  SupersessionFork: { superseded: ClaimId, superseders: CanonicalHashSet(ClaimId) },
  SupersededMissing: { claim: ClaimId, superseded: ClaimId },
  PredecessorNotEarlier: { claim: ClaimId, superseded: ClaimId },
  SupersededAcrossPartitions: { claim: ClaimId, superseded: ClaimId },
  StartsBeforeSuperseded: { claim: ClaimId, superseded: ClaimId },
  StartsBeforeGeneration: { claim: ClaimId },
  KnowledgeStartRegression: { claim: ClaimId, previous: ClaimId },
  ParentMissing: { claim: ClaimId, parent: ClaimId },
  ParentStartsLater: { claim: ClaimId, parent: ClaimId },
  ValidTimeOverlap: { left: ClaimId, right: ClaimId }
}).pipe(
  $I.annotate("ClaimLogViolation", {
    description: "An append-prefix law violation with implicated claim ids only."
  })
)

export type ClaimLogViolation = typeof ClaimLogViolation.Type

export declare namespace ClaimLogViolation {
  /**
   * The `DuplicateId` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type DuplicateId = Extract<ClaimLogViolation, { readonly _tag: "DuplicateId" }>
  /**
   * The wire representation of the `DuplicateId` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DuplicateId {
    /**
     * Encoded representation of the `DuplicateId` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DuplicateId"
      readonly claim: ClaimId.Encoded
    }
  }
  /**
   * The `CoreKeyMismatch` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type CoreKeyMismatch = Extract<ClaimLogViolation, { readonly _tag: "CoreKeyMismatch" }>
  /**
   * The wire representation of the `CoreKeyMismatch` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CoreKeyMismatch {
    /**
     * Encoded representation of the `CoreKeyMismatch` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CoreKeyMismatch"
      readonly claim: ClaimId.Encoded
    }
  }
  /**
   * The `SupersessionFork` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type SupersessionFork = Extract<ClaimLogViolation, { readonly _tag: "SupersessionFork" }>
  /**
   * The wire representation of the `SupersessionFork` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SupersessionFork {
    /**
     * Encoded representation of the `SupersessionFork` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SupersessionFork"
      readonly superseded: ClaimId.Encoded
      readonly superseders: ReadonlyArray<ClaimId.Encoded>
    }
  }
  /**
   * The `SupersededMissing` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type SupersededMissing = Extract<ClaimLogViolation, { readonly _tag: "SupersededMissing" }>
  /**
   * The wire representation of the `SupersededMissing` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SupersededMissing {
    /**
     * Encoded representation of the `SupersededMissing` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SupersededMissing"
      readonly claim: ClaimId.Encoded
      readonly superseded: ClaimId.Encoded
    }
  }
  /**
   * The `PredecessorNotEarlier` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type PredecessorNotEarlier = Extract<ClaimLogViolation, { readonly _tag: "PredecessorNotEarlier" }>
  /**
   * The wire representation of the `PredecessorNotEarlier` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PredecessorNotEarlier {
    /**
     * Encoded representation of the `PredecessorNotEarlier` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PredecessorNotEarlier"
      readonly claim: ClaimId.Encoded
      readonly superseded: ClaimId.Encoded
    }
  }
  /**
   * The `SupersededAcrossPartitions` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type SupersededAcrossPartitions = Extract<ClaimLogViolation, { readonly _tag: "SupersededAcrossPartitions" }>
  /**
   * The wire representation of the `SupersededAcrossPartitions` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SupersededAcrossPartitions {
    /**
     * Encoded representation of the `SupersededAcrossPartitions` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SupersededAcrossPartitions"
      readonly claim: ClaimId.Encoded
      readonly superseded: ClaimId.Encoded
    }
  }
  /**
   * The `StartsBeforeSuperseded` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type StartsBeforeSuperseded = Extract<ClaimLogViolation, { readonly _tag: "StartsBeforeSuperseded" }>
  /**
   * The wire representation of the `StartsBeforeSuperseded` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace StartsBeforeSuperseded {
    /**
     * Encoded representation of the `StartsBeforeSuperseded` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "StartsBeforeSuperseded"
      readonly claim: ClaimId.Encoded
      readonly superseded: ClaimId.Encoded
    }
  }
  /**
   * The `StartsBeforeGeneration` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type StartsBeforeGeneration = Extract<ClaimLogViolation, { readonly _tag: "StartsBeforeGeneration" }>
  /**
   * The wire representation of the `StartsBeforeGeneration` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace StartsBeforeGeneration {
    /**
     * Encoded representation of the `StartsBeforeGeneration` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "StartsBeforeGeneration"
      readonly claim: ClaimId.Encoded
    }
  }
  /**
   * The `KnowledgeStartRegression` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type KnowledgeStartRegression = Extract<ClaimLogViolation, { readonly _tag: "KnowledgeStartRegression" }>
  /**
   * The wire representation of the `KnowledgeStartRegression` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace KnowledgeStartRegression {
    /**
     * Encoded representation of the `KnowledgeStartRegression` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "KnowledgeStartRegression"
      readonly claim: ClaimId.Encoded
      readonly previous: ClaimId.Encoded
    }
  }
  /**
   * The `ParentMissing` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type ParentMissing = Extract<ClaimLogViolation, { readonly _tag: "ParentMissing" }>
  /**
   * The wire representation of the `ParentMissing` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ParentMissing {
    /**
     * Encoded representation of the `ParentMissing` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ParentMissing"
      readonly claim: ClaimId.Encoded
      readonly parent: ClaimId.Encoded
    }
  }
  /**
   * The `ParentStartsLater` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type ParentStartsLater = Extract<ClaimLogViolation, { readonly _tag: "ParentStartsLater" }>
  /**
   * The wire representation of the `ParentStartsLater` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ParentStartsLater {
    /**
     * Encoded representation of the `ParentStartsLater` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ParentStartsLater"
      readonly claim: ClaimId.Encoded
      readonly parent: ClaimId.Encoded
    }
  }
  /**
   * The `ValidTimeOverlap` case of {@link ClaimLogViolation}.
   *
   * @category models
   */
  export type ValidTimeOverlap = Extract<ClaimLogViolation, { readonly _tag: "ValidTimeOverlap" }>
  /**
   * The wire representation of the `ValidTimeOverlap` case of `ClaimLogViolation` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ValidTimeOverlap {
    /**
     * Encoded representation of the `ValidTimeOverlap` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ValidTimeOverlap"
      readonly left: ClaimId.Encoded
      readonly right: ClaimId.Encoded
    }
  }
  /**
   * Encoded representation of {@link ClaimLogViolation}.
   *
   * @see {@link ClaimLogViolation} for the schema that distinguishes the cases including `DuplicateId.Encoded` and `CoreKeyMismatch.Encoded`
   * @category models
   */
  export type Encoded =
    | DuplicateId.Encoded
    | CoreKeyMismatch.Encoded
    | SupersessionFork.Encoded
    | SupersededMissing.Encoded
    | PredecessorNotEarlier.Encoded
    | SupersededAcrossPartitions.Encoded
    | StartsBeforeSuperseded.Encoded
    | StartsBeforeGeneration.Encoded
    | KnowledgeStartRegression.Encoded
    | ParentMissing.Encoded
    | ParentStartsLater.Encoded
    | ValidTimeOverlap.Encoded
}

/**
 * An immutable append result; refusal preserves the original log.
 *
 * **Details**
 *
 * `Appended` carries the lawful extended log, and `Refused` the original log with every violation.
 *
 * **Example** (Building an empty appended log)
 *
 * ```ts
 * import { AppendResult } from "@beep/epistemics/ClaimLogSchema"
 *
 * AppendResult.cases.Appended.make({ log: [] })._tag // => "Appended"
 * ```
 *
 * @see {@link AppendResult.Encoded} for the input alternatives `Appended.Encoded` and `Refused.Encoded`
 * @see {@link ClaimLogViolation} for the reasons an append can be refused
 * @category models
 */
export const AppendResult = S.TaggedUnion({
  Appended: { log: S.Array(ClaimLogEntry) },
  Refused: { log: S.Array(ClaimLogEntry), violations: S.NonEmptyArray(ClaimLogViolation) }
}).pipe($I.annotate("AppendResult", { description: "An immutable append result; refusal preserves the original log." }))

export type AppendResult = typeof AppendResult.Type

export declare namespace AppendResult {
  /**
   * The `Appended` case of {@link AppendResult}.
   *
   * @category models
   */
  export type Appended = Extract<AppendResult, { readonly _tag: "Appended" }>
  /**
   * The wire representation of the `Appended` case of `AppendResult` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Appended {
    /**
     * Encoded representation of the `Appended` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Appended"
      readonly log: ReadonlyArray<ClaimLogEntry.Encoded>
    }
  }
  /**
   * The `Refused` case of {@link AppendResult}.
   *
   * @category models
   */
  export type Refused = Extract<AppendResult, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `AppendResult` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * Encoded representation of the `Refused` case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly log: ReadonlyArray<ClaimLogEntry.Encoded>
      readonly violations: readonly [ClaimLogViolation.Encoded, ...ReadonlyArray<ClaimLogViolation.Encoded>]
    }
  }
  /**
   * Encoded representation of {@link AppendResult}.
   *
   * @see {@link AppendResult} for the schema that distinguishes the cases `Appended.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Appended.Encoded | Refused.Encoded
}

const knowledgeOrdered = (interval: { readonly start: DateTime.Utc; readonly end: O.Option<DateTime.Utc> }) =>
  O.exists(interval.end, (upper) => DateTime.isLessThan(upper, interval.start))
    ? "Expected the knowledge end to be no earlier than its start."
    : undefined

/**
 * A claim's half-open knowledge interval ending at its explicit superseder.
 *
 * **Details**
 *
 * An explicit end never precedes the start, and equal bounds stay legal: a superseder may start at the same time.
 *
 * **Example** (Holding an open interval)
 *
 * ```ts
 * import { ClaimKnowledgeInterval } from "@beep/epistemics/ClaimLogSchema"
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 *
 * const interval = ClaimKnowledgeInterval.make({ start: DateTime.makeUnsafe(0), end: O.none() })
 * O.isNone(interval.end) // => true
 * ```
 *
 * @see {@link ClaimKnowledgeInterval.Encoded} for the `start` and `end` fields
 * @category models
 */
export class ClaimKnowledgeInterval extends S.Opaque<ClaimKnowledgeInterval, { readonly brand: unique symbol }>()(
  S.Struct({
    start: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When the claim became known." })),
    end: S.DateTimeUtcFromMillis.pipe(
      S.annotateKey({ description: "When the claim's explicit superseder became known, when it has one." }),
      S.OptionFromOptionalKey
    )
  })
    .check(
      S.makeFilter(knowledgeOrdered, {
        description: "Knowledge order: an explicit end never precedes the start; equal bounds stay legal."
      })
    )
    .pipe(
      $I.annotate("ClaimKnowledgeInterval", {
        description: "A claim's half-open knowledge interval ending at its explicit superseder."
      })
    )
) {}

export declare namespace ClaimKnowledgeInterval {
  /**
   * Encoded representation of {@link ClaimKnowledgeInterval}.
   *
   * @see {@link ClaimKnowledgeInterval} for the schema that checks the `start` and `end` fields
   * @category models
   */
  export interface Encoded {
    readonly start: number
    readonly end?: number
  }
}
