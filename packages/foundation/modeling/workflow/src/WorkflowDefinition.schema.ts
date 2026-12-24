/**
 * A customer's workflow as data: states, the state it starts in, and transitions that name catalogue guards and
 * actions. The schema checks each field on its own. Whether the states connect, and whether the names are in a
 * catalogue, is decided when the definition is saved.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CatalogName } from "./CatalogName.schema.ts"
import { $I } from "./internal/identity.ts"

const emptyNames = Effect.succeed<ReadonlyArray<CatalogName>>([])

/**
 * One state a workflow can be in
 *
 * @see {@link WorkflowState.Encoded} for the `name` and `ending` fields
 * @category models
 */
export class WorkflowState extends S.Class<WorkflowState, { readonly brand: unique symbol }>($I.id("WorkflowState"))(
  {
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The state's name" })),
    ending: S.Boolean.pipe(S.annotateKey({ description: "Whether a workflow in this state has finished" }))
  },
  { description: "One state a workflow can be in" }
) {
  static readonly decodeOption = S.decodeOption(this)
}

export declare namespace WorkflowState {
  /**
   * One state as stored.
   *
   * @see {@link WorkflowState} for the schema that checks the `name` and `ending` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly ending: boolean
  }
}

/**
 * One way a workflow leaves a state when an event arrives
 *
 * **Details**
 *
 * Guards and actions are names. The transition holds no code. An empty list of either is a transition that names
 * none, and a missing list is read as empty.
 *
 * @see {@link Transition.Encoded} for fields such as `from` and `event`
 * @category models
 */
export class Transition extends S.Class<Transition, { readonly brand: unique symbol }>($I.id("Transition"))(
  {
    from: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the transition leaves" })),
    event: S.NonEmptyString.pipe(S.annotateKey({ description: "The event that takes the transition" })),
    guards: S.Array(CatalogName.pipe(S.annotateKey({ description: "One guard that must pass" }))).pipe(
      S.annotateKey({ description: "Guards that must pass, in order" }),
      S.withConstructorDefault(emptyNames),
      S.withDecodingDefaultTypeKey(emptyNames)
    ),
    actions: S.Array(CatalogName.pipe(S.annotateKey({ description: "One action the transition names" }))).pipe(
      S.annotateKey({ description: "Actions the transition names, in order" }),
      S.withConstructorDefault(emptyNames),
      S.withDecodingDefaultTypeKey(emptyNames)
    ),
    to: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the transition arrives in" }))
  },
  { description: "One way a workflow leaves a state when an event arrives" }
) {
  static readonly decodeOption = S.decodeOption(this)
}

export declare namespace Transition {
  /**
   * One transition as stored. Guard and action lists may be omitted, and are then empty.
   *
   * @see {@link Transition} for the schema that checks fields such as `from` and `event`
   * @category models
   */
  export interface Encoded {
    readonly from: string
    readonly event: string
    readonly guards?: ReadonlyArray<CatalogName.Encoded>
    readonly actions?: ReadonlyArray<CatalogName.Encoded>
    readonly to: string
  }
}

const version = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("Version", { description: "The definition's version, counting from 1" })
)

const emptyTransitions = Effect.succeed<ReadonlyArray<Transition>>([])

/**
 * A workflow a customer defines
 *
 * **Details**
 *
 * Its states, where it starts, and its transitions. The version counts from 1. A snapshot keeps the whole definition
 * it started on, so a later version does not change a workflow that is already running.
 *
 * @see {@link WorkflowDefinition.Encoded} for fields such as `id` and `version`
 * @category models
 */
export class WorkflowDefinition extends S.Class<WorkflowDefinition, { readonly brand: unique symbol }>(
  $I.id("WorkflowDefinition")
)(
  {
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The definition's id" })),
    version: version.pipe(S.annotateKey({ description: "The definition's version, counting from 1" })),
    states: S.NonEmptyArray(WorkflowState.pipe(S.annotateKey({ description: "One state" }))).pipe(
      S.annotateKey({ description: "The states the workflow can be in" })
    ),
    initial: S.NonEmptyString.pipe(S.annotateKey({ description: "The state a new workflow starts in" })),
    transitions: S.Array(Transition.pipe(S.annotateKey({ description: "One transition" }))).pipe(
      S.annotateKey({ description: "The transitions between states" }),
      S.withConstructorDefault(emptyTransitions),
      S.withDecodingDefaultTypeKey(emptyTransitions)
    )
  },
  { description: "A workflow a customer defines" }
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )
  static readonly decodeOption = S.decodeOption(this)
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

export declare namespace WorkflowDefinition {
  /**
   * A definition as stored. The transition list may be omitted, and is then empty.
   *
   * @see {@link WorkflowDefinition} for the schema that checks fields such as `id` and `version`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly version: number
    readonly states: readonly [WorkflowState.Encoded, ...ReadonlyArray<WorkflowState.Encoded>]
    readonly initial: string
    readonly transitions?: ReadonlyArray<Transition.Encoded>
  }
}

/**
 * An event offered to a running workflow
 *
 * **Details**
 *
 * The payload is what the catalogue decodes.
 *
 * @see {@link WorkflowEvent.Encoded} for the `name` and `payload` fields
 * @category models
 */
export class WorkflowEvent extends S.Class<WorkflowEvent, { readonly brand: unique symbol }>($I.id("WorkflowEvent"))(
  {
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The event's name" })),
    payload: S.Json.pipe(S.annotateKey({ description: "The event's payload" }))
  },
  { description: "An event offered to a running workflow" }
) {
  static readonly decodeOption = S.decodeOption(this)
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

export declare namespace WorkflowEvent {
  /**
   * An event as stored.
   *
   * @see {@link WorkflowEvent} for the schema that checks the `name` and `payload` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly payload: S.Json
  }
}
