/**
 * The Outcome layer, swept from the repository: a merge with its pull request and check runs, a rework mark, a revert,
 * and a unit of work of a kind the repository declares. An outcome never defaults to success: a check whose result
 * was not read is unknown.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { jsonCollection } from "@beep/schema/Wire"

import { RepositoryName } from "./Common.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A commit, as its full hex id
 *
 * **Details**
 *
 * A commit, as its full 40-digit hex id.
 *
 * @category models
 */
export const CommitId = S.String.check(
  S.isPattern(/^[0-9a-f]{40}$/, { expected: "a commit as 40 lower-case hex digits" })
).pipe(
  S.brand("CommitId"),
  $I.annotate("CommitId", { description: "A commit, as its full hex id" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type CommitId = typeof CommitId.Type
export declare namespace CommitId {
  /**
   * The encoded form accepted by the `CommitId` schema.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * The state GitHub reports for a pull request
 *
 * @category models
 */
// literal-case: GitHub returns these state names through gh pr view and gh pr list
export const PullState = LiteralKit(["OPEN", "CLOSED", "MERGED"]).pipe(
  $I.annotate("PullState", { description: "The state GitHub reports for a pull request" })
)
export type PullState = typeof PullState.Type
export declare namespace PullState {
  /**
   * The state as returned by GitHub.
   *
   * @category models
   */
  export type Encoded = PullState
}

/**
 * How a check run ended
 *
 * **Details**
 *
 * How a check run ended; "Unknown" when its result was not read.
 *
 * @category models
 */
export const Conclusion = LiteralKit(["Success", "Failure", "Cancelled", "Skipped", "Unknown"]).pipe(
  $I.annotate("Conclusion", { description: "How a check run ended" })
)
export type Conclusion = typeof Conclusion.Type
export declare namespace Conclusion {
  /**
   * The encoded form accepted by the `Conclusion` schema.
   *
   * @category models
   */
  export type Encoded = Conclusion
}

/**
 * One check run
 *
 * **Details**
 *
 * One check run of a merge's pull request.
 *
 * @category models
 */
export class CheckRun extends S.Opaque<CheckRun, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The check's name" })),
    conclusion: Conclusion.pipe(S.annotateKey({ description: "How it ended" }))
  }).pipe($I.annotate("CheckRun", { description: "One check run" }))
) {
  static readonly Collection = jsonCollection(CheckRun)
}

export declare namespace CheckRun {
  /**
   * `CheckRun` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly conclusion: Conclusion.Encoded
  }
}

const OutcomeKind = LiteralKit(["Merge", "Rework", "Revert", "Unit", "Decision"]).pipe(
  $I.annotate("OutcomeKind", { description: "Which outcome a row records" })
)

const repository = RepositoryName.pipe(S.annotateKey({ description: "The repository" }))
const merge = CommitId.pipe(S.annotateKey({ description: "The merge commit on the main line" }))

/**
 * A merge to the main line
 *
 * **Details**
 *
 * A merge to the main line, its pull request and its check runs.
 *
 * @category models
 */
export class Merge extends S.Opaque<Merge, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(OutcomeKind.Enum.Merge),
    repository,
    merge,
    mergedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it merged" })),
    pullRequest: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The pull request's number, when it had one" }),
      S.OptionFromOptionalKey
    ),
    checks: S.Array(CheckRun).pipe(S.annotateKey({ description: "Its check runs" }))
  }).pipe($I.annotate("Merge", { description: "A merge to the main line" }))
) {
  static readonly decodeEffect = S.decodeEffect(Merge)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Merge)
  static readonly FromJson = S.fromJsonString(Merge).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Merge {
  /**
   * `Merge` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Merge"
    readonly repository: string
    readonly merge: string
    readonly mergedAt: string
    readonly pullRequest?: number
    readonly checks: ReadonlyArray<CheckRun.Encoded>
  }
}

/**
 * Lines a merge added that a later commit rewrote
 *
 * @category models
 */
export class Rework extends S.Opaque<Rework, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(OutcomeKind.Enum.Rework),
    repository,
    merge,
    by: CommitId.pipe(S.annotateKey({ description: "The commit that rewrote them" })),
    lines: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "How many lines" })),
    at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When they were rewritten" }))
  }).pipe($I.annotate("Rework", { description: "Lines a merge added that a later commit rewrote" }))
) {
  static readonly decodeEffect = S.decodeEffect(Rework)

  static readonly Collection = S.Array(Rework).pipe(
    withStatics((collection) => ({ encodeEffect: S.encodeEffect(collection) }))
  )
}

export declare namespace Rework {
  /**
   * `Rework` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Rework"
    readonly repository: string
    readonly merge: string
    readonly by: string
    readonly lines: number
    readonly at: string
  }
}

/**
 * A merge undone by a revert
 *
 * @category models
 */
export class Revert extends S.Opaque<Revert, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(OutcomeKind.Enum.Revert),
    repository,
    merge,
    by: CommitId.pipe(S.annotateKey({ description: "The commit that reverted it" }))
  }).pipe($I.annotate("Revert", { description: "A merge undone by a revert" }))
) {}

export declare namespace Revert {
  /**
   * `Revert` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Revert"
    readonly repository: string
    readonly merge: string
    readonly by: string
  }
}

/**
 * A unit of work the repository declares
 *
 * **Details**
 *
 * A unit of work, of a kind the repository declares (an exploration, a goal, a step): one neutral record, so the
 * model names no repository's own things.
 *
 * @category models
 */
export class UnitOfWork extends S.Opaque<UnitOfWork, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(OutcomeKind.Enum.Unit),
    repository,
    unitKind: S.NonEmptyString.pipe(S.annotateKey({ description: "The kind, as the repository declares it" })),
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The unit's id within the repository" })),
    state: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The state the repository recorded for the unit, when available" }),
      S.OptionFromOptionalKey
    ),
    parent: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The id of the unit it belongs to, when it belongs to one" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("UnitOfWork", { description: "A unit of work the repository declares" }))
) {}

export declare namespace UnitOfWork {
  /**
   * `UnitOfWork` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Unit"
    readonly repository: string
    readonly unitKind: string
    readonly id: string
    readonly state?: string
    readonly parent?: string
  }
}

/**
 * Whether the recorded answer followed the recommendation
 *
 * @category models
 */
export const Agreement = LiteralKit(["Agree", "Against", "Unknown"]).pipe(
  $I.annotate("Agreement", { description: "Whether the recorded answer followed the recommendation" })
)

export type Agreement = typeof Agreement.Type

export declare namespace Agreement {
  /**
   * The encoded decision agreement.
   *
   * @category models
   */
  export type Encoded = "Agree" | "Against" | "Unknown"
}

/**
 * Agreement for one decision in a committed tree
 *
 * @category models
 */
export class DecisionOutcome extends S.Opaque<DecisionOutcome, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(OutcomeKind.Enum.Decision),
    repository,
    through: CommitId.pipe(S.annotateKey({ description: "The main commit whose decision files were read" })),
    decision: S.NonEmptyString.pipe(S.annotateKey({ description: "The repository-relative decision file" })),
    agreement: Agreement.pipe(S.annotateKey({ description: "Whether the answer followed the recorded recommendation" }))
  }).pipe($I.annotate("DecisionOutcome", { description: "Agreement for one decision in a committed tree" }))
) {
  static readonly FromJson = S.fromJsonString(DecisionOutcome).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace DecisionOutcome {
  /**
   * A decision outcome on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Decision"
    readonly repository: string
    readonly through: string
    readonly decision: string
    readonly agreement: Agreement.Encoded
  }
}

/**
 * A row of the Outcome layer
 *
 * @category models
 */
export const Outcome = OutcomeKind.mapMembers(() =>
  Tuple.make(Merge, Rework, Revert, UnitOfWork, DecisionOutcome)
).pipe(S.toTaggedUnion("kind"), $I.annotate("Outcome", { description: "A row of the Outcome layer" }))
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  /**
   * The encoded form accepted by the `Outcome` schema.
   *
   * @category models
   */
  export type Encoded = Merge.Encoded | Rework.Encoded | Revert.Encoded | UnitOfWork.Encoded | DecisionOutcome.Encoded
}
