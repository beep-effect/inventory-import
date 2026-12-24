/**
 * Why a workflow definition cannot be saved, as data a screen can show. Each problem names the state, the event or
 * the catalogue name that failed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { CatalogName } from "./CatalogName.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Whether a catalogue name was used as a guard or as an action
 *
 * @see {@link CatalogRole.Encoded} for the input alternatives `"Guard"` and `"Action"`
 * @category models
 */
export const CatalogRole = LiteralKit(["Guard", "Action"]).pipe(
  $I.annotate("CatalogRole", { description: "Whether a catalogue name was used as a guard or as an action" })
)

export type CatalogRole = typeof CatalogRole.Type

export declare namespace CatalogRole {
  /**
   * The role as stored.
   *
   * @see {@link CatalogRole} for the schema that distinguishes the cases `"Guard"` and `"Action"`
   * @category models
   */
  export type Encoded = "Guard" | "Action"
}

/**
 * A state's name is used more than once
 *
 * @see {@link DuplicateStateName.Encoded} for the `kind` and `name` fields
 * @category models
 */
export class DuplicateStateName extends S.Opaque<DuplicateStateName, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("DuplicateStateName"),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The state name that is repeated" }))
  }).pipe($I.annotate("DuplicateStateName", { description: "A state's name is used more than once" }))
) {}

export declare namespace DuplicateStateName {
  /**
   * A repeated state name as stored.
   *
   * @see {@link DuplicateStateName} for the schema that checks the `kind` and `name` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "DuplicateStateName"
    readonly name: string
  }
}

/**
 * The starting state is not one of the definition's states
 *
 * @see {@link UnknownInitial.Encoded} for the `kind` and `state` fields
 * @category models
 */
export class UnknownInitial extends S.Opaque<UnknownInitial, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("UnknownInitial"),
    state: S.NonEmptyString.pipe(S.annotateKey({ description: "The starting state that is not defined" }))
  }).pipe($I.annotate("UnknownInitial", { description: "The starting state is not one of the definition's states" }))
) {}

export declare namespace UnknownInitial {
  /**
   * An unknown starting state as stored.
   *
   * @see {@link UnknownInitial} for the schema that checks the `kind` and `state` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnknownInitial"
    readonly state: string
  }
}

/**
 * A transition leaves a state the definition does not have
 *
 * @see {@link UnknownFrom.Encoded} for fields such as `kind` and `state`
 * @category models
 */
export class UnknownFrom extends S.Opaque<UnknownFrom, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("UnknownFrom"),
    state: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the transition leaves" })),
    event: S.NonEmptyString.pipe(S.annotateKey({ description: "The event on the transition" }))
  }).pipe($I.annotate("UnknownFrom", { description: "A transition leaves a state the definition does not have" }))
) {}

export declare namespace UnknownFrom {
  /**
   * An unknown source state as stored.
   *
   * @see {@link UnknownFrom} for the schema that checks fields such as `kind` and `state`
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnknownFrom"
    readonly state: string
    readonly event: string
  }
}

/**
 * A transition arrives in a state the definition does not have
 *
 * @see {@link UnknownTo.Encoded} for fields such as `kind` and `state`
 * @category models
 */
export class UnknownTo extends S.Opaque<UnknownTo, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("UnknownTo"),
    state: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the transition arrives in" })),
    event: S.NonEmptyString.pipe(S.annotateKey({ description: "The event on the transition" }))
  }).pipe($I.annotate("UnknownTo", { description: "A transition arrives in a state the definition does not have" }))
) {}

export declare namespace UnknownTo {
  /**
   * An unknown destination as stored.
   *
   * @see {@link UnknownTo} for the schema that checks fields such as `kind` and `state`
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnknownTo"
    readonly state: string
    readonly event: string
  }
}

/**
 * Two transitions leave the same state on the same event
 *
 * @see {@link DuplicateTransition.Encoded} for fields such as `kind` and `from`
 * @category models
 */
export class DuplicateTransition extends S.Opaque<DuplicateTransition, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("DuplicateTransition"),
    from: S.NonEmptyString.pipe(S.annotateKey({ description: "The state both transitions leave" })),
    event: S.NonEmptyString.pipe(S.annotateKey({ description: "The event both transitions take" }))
  }).pipe($I.annotate("DuplicateTransition", { description: "Two transitions leave the same state on the same event" }))
) {}

export declare namespace DuplicateTransition {
  /**
   * A repeated state and event as stored.
   *
   * @see {@link DuplicateTransition} for the schema that checks fields such as `kind` and `from`
   * @category models
   */
  export interface Encoded {
    readonly kind: "DuplicateTransition"
    readonly from: string
    readonly event: string
  }
}

/**
 * The definition has no state that ends the workflow
 *
 * @see {@link NoEndingState.Encoded} for the `kind` field
 * @category models
 */
export class NoEndingState extends S.Opaque<NoEndingState, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("NoEndingState")
  }).pipe($I.annotate("NoEndingState", { description: "The definition has no state that ends the workflow" }))
) {}

export declare namespace NoEndingState {
  /**
   * The missing ending state as stored.
   *
   * @see {@link NoEndingState} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "NoEndingState"
  }
}

/**
 * A state cannot be reached from the start
 *
 * @see {@link UnreachableState.Encoded} for the `kind` and `name` fields
 * @category models
 */
export class UnreachableState extends S.Opaque<UnreachableState, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("UnreachableState"),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The state that cannot be reached" }))
  }).pipe($I.annotate("UnreachableState", { description: "A state cannot be reached from the start" }))
) {}

export declare namespace UnreachableState {
  /**
   * An unreachable state as stored.
   *
   * @see {@link UnreachableState} for the schema that checks the `kind` and `name` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnreachableState"
    readonly name: string
  }
}

/**
 * A transition names a guard or an action the catalogue does not hold
 *
 * @see {@link UnknownName.Encoded} for fields such as `kind` and `role`
 * @category models
 */
export class UnknownName extends S.Opaque<UnknownName, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("UnknownName"),
    role: CatalogRole.pipe(S.annotateKey({ description: "Whether the missing name is a guard or an action" })),
    name: CatalogName.pipe(S.annotateKey({ description: "The name the catalogue does not hold" }))
  }).pipe(
    $I.annotate("UnknownName", {
      description: "A transition names a guard or an action the catalogue does not hold"
    })
  )
) {
  static readonly decodeOption = S.decodeOption(this)
}

export declare namespace UnknownName {
  /**
   * An unknown catalogue name as stored.
   *
   * @see {@link UnknownName} for the schema that checks fields such as `kind` and `role`
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnknownName"
    readonly role: CatalogRole.Encoded
    readonly name: CatalogName.Encoded
  }
}

/**
 * Why a workflow definition cannot be saved
 *
 * @see {@link DefinitionProblem.Encoded} for the input alternatives including `DuplicateStateName.Encoded` and `UnknownInitial.Encoded`
 * @category models
 */
export const DefinitionProblem = S.Union([
  DuplicateStateName,
  UnknownInitial,
  UnknownFrom,
  UnknownTo,
  DuplicateTransition,
  NoEndingState,
  UnreachableState,
  UnknownName
]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("DefinitionProblem", { description: "Why a workflow definition cannot be saved" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type DefinitionProblem = typeof DefinitionProblem.Type

export declare namespace DefinitionProblem {
  /**
   * A save-time problem as stored.
   *
   * @see {@link DefinitionProblem} for the schema that distinguishes the cases including `DuplicateStateName.Encoded` and `UnknownInitial.Encoded`
   * @category models
   */
  export type Encoded =
    | DuplicateStateName.Encoded
    | UnknownInitial.Encoded
    | UnknownFrom.Encoded
    | UnknownTo.Encoded
    | DuplicateTransition.Encoded
    | NoEndingState.Encoded
    | UnreachableState.Encoded
    | UnknownName.Encoded
}
