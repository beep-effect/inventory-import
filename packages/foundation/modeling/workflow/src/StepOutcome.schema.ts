/**
 * What one event did to a running workflow: it moved, it finished, or it was refused and the snapshot stayed as it
 * was.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CatalogName } from "./CatalogName.schema.ts"
import { WorkflowSnapshot } from "./WorkflowSnapshot.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The workflow had already finished
 *
 * @category models
 */
export class AlreadyFinished extends S.Opaque<AlreadyFinished, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("AlreadyFinished")
  }).pipe($I.annotate("AlreadyFinished", { description: "The workflow had already finished" }))
) {}

export declare namespace AlreadyFinished {
  /**
   * A finished workflow's refusal as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "AlreadyFinished"
  }
}

/**
 * No transition leaves the current state on this event
 *
 * @category models
 */
export class NoTransition extends S.Opaque<NoTransition, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("NoTransition"),
    event: S.NonEmptyString.pipe(S.annotateKey({ description: "The event that had no transition" }))
  }).pipe($I.annotate("NoTransition", { description: "No transition leaves the current state on this event" }))
) {}

export declare namespace NoTransition {
  /**
   * A missing transition as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "NoTransition"
    readonly event: string
  }
}

/**
 * More than one transition leaves the current state on this event
 *
 * @category models
 */
export class Ambiguous extends S.Opaque<Ambiguous, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Ambiguous"),
    event: S.NonEmptyString.pipe(S.annotateKey({ description: "The event that had more than one transition" }))
  }).pipe($I.annotate("Ambiguous", { description: "More than one transition leaves the current state on this event" }))
) {}

export declare namespace Ambiguous {
  /**
   * An ambiguous event as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Ambiguous"
    readonly event: string
  }
}

/**
 * A guard on the transition did not pass
 *
 * @category models
 */
export class GuardRefused extends S.Opaque<GuardRefused, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("GuardRefused"),
    name: CatalogName.pipe(S.annotateKey({ description: "The guard that did not pass" }))
  }).pipe($I.annotate("GuardRefused", { description: "A guard on the transition did not pass" }))
) {}

export declare namespace GuardRefused {
  /**
   * A refused guard as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "GuardRefused"
    readonly name: CatalogName.Encoded
  }
}

/**
 * A guard on the transition was not answered
 *
 * @category models
 */
export class GuardNotAnswered extends S.Opaque<GuardNotAnswered, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("GuardNotAnswered"),
    name: CatalogName.pipe(S.annotateKey({ description: "The guard that was not answered" }))
  }).pipe($I.annotate("GuardNotAnswered", { description: "A guard on the transition was not answered" }))
) {}

export declare namespace GuardNotAnswered {
  /**
   * An unanswered guard as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "GuardNotAnswered"
    readonly name: CatalogName.Encoded
  }
}

/**
 * The snapshot's state is not one of its definition's states
 *
 * @category models
 */
export class UnknownState extends S.Opaque<UnknownState, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("UnknownState"),
    state: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The state the snapshot names and the definition does not" })
    )
  }).pipe($I.annotate("UnknownState", { description: "The snapshot's state is not one of its definition's states" }))
) {}

export declare namespace UnknownState {
  /**
   * An unknown current state as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnknownState"
    readonly state: string
  }
}

/**
 * The transition arrives in a state its definition does not have
 *
 * @category models
 */
export class UnknownDestination extends S.Opaque<UnknownDestination, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("UnknownDestination"),
    state: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the transition arrives in" }))
  }).pipe(
    $I.annotate("UnknownDestination", { description: "The transition arrives in a state its definition does not have" })
  )
) {}

export declare namespace UnknownDestination {
  /**
   * An unknown destination as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnknownDestination"
    readonly state: string
  }
}

/**
 * Why one event was refused
 *
 * @category models
 */
export const StepRefusal = S.Union([
  AlreadyFinished,
  NoTransition,
  Ambiguous,
  GuardRefused,
  GuardNotAnswered,
  UnknownState,
  UnknownDestination
]).pipe(S.toTaggedUnion("kind"), $I.annotate("StepRefusal", { description: "Why one event was refused" }))

export type StepRefusal = typeof StepRefusal.Type

export declare namespace StepRefusal {
  /**
   * A refusal as stored.
   *
   * @category models
   */
  export type Encoded =
    | AlreadyFinished.Encoded
    | NoTransition.Encoded
    | Ambiguous.Encoded
    | GuardRefused.Encoded
    | GuardNotAnswered.Encoded
    | UnknownState.Encoded
    | UnknownDestination.Encoded
}

const actions = S.Array(CatalogName.pipe(S.annotateKey({ description: "One action the transition named" }))).pipe(
  S.annotateKey({ description: "The actions named on the transition that was taken" })
)

/**
 * The workflow moved to another state and has not finished
 *
 * @category models
 */
export class Moved extends S.Opaque<Moved, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Moved"),
    snapshot: WorkflowSnapshot.pipe(S.annotateKey({ description: "The snapshot after the event" })),
    actions: actions
  }).pipe($I.annotate("Moved", { description: "The workflow moved to another state and has not finished" }))
) {}

export declare namespace Moved {
  /**
   * A move as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Moved"
    readonly snapshot: WorkflowSnapshot.Encoded
    readonly actions: ReadonlyArray<CatalogName.Encoded>
  }
}

/**
 * The workflow moved into a state that ends it
 *
 * @category models
 */
export class Finished extends S.Opaque<Finished, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Finished"),
    snapshot: WorkflowSnapshot.pipe(S.annotateKey({ description: "The snapshot after the event" })),
    actions: actions
  }).pipe($I.annotate("Finished", { description: "The workflow moved into a state that ends it" }))
) {}

export declare namespace Finished {
  /**
   * A finish as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Finished"
    readonly snapshot: WorkflowSnapshot.Encoded
    readonly actions: ReadonlyArray<CatalogName.Encoded>
  }
}

/**
 * The workflow was refused and stayed where it was
 *
 * @category models
 */
export class Refused extends S.Opaque<Refused, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Refused"),
    refusal: StepRefusal.pipe(S.annotateKey({ description: "Why the event was refused" })),
    snapshot: WorkflowSnapshot.pipe(S.annotateKey({ description: "The snapshot, unchanged" }))
  }).pipe($I.annotate("Refused", { description: "The workflow was refused and stayed where it was" }))
) {}

export declare namespace Refused {
  /**
   * A refusal outcome as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Refused"
    readonly refusal: StepRefusal.Encoded
    readonly snapshot: WorkflowSnapshot.Encoded
  }
}

/**
 * What one event did to a running workflow
 *
 * @category models
 */
export const StepOutcome = S.Union([Moved, Finished, Refused]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("StepOutcome", { description: "What one event did to a running workflow" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type StepOutcome = typeof StepOutcome.Type

export declare namespace StepOutcome {
  /**
   * An outcome as stored.
   *
   * @category models
   */
  export type Encoded = Moved.Encoded | Finished.Encoded | Refused.Encoded
}
