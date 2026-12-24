/**
 * Why a workflow catalogue, a saved definition or a run could not do what it was asked. Each one is data the caller
 * can match.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { CatalogName } from "./CatalogName.schema.ts"
import { CatalogRole, DefinitionProblem } from "./DefinitionProblem.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A definition was refused because the save-time check found problems
 *
 * @see {@link DefinitionRefused.Encoded} for the `_tag` and `problems` fields
 * @category errors
 */
export class DefinitionRefused extends S.TaggedError<DefinitionRefused, { readonly brand: unique symbol }>(
  $I.id("DefinitionRefused")
)(
  "DefinitionRefused",
  {
    problems: S.Array(DefinitionProblem.pipe(S.annotateKey({ description: "One problem the check found" }))).pipe(
      S.annotateKey({ description: "The problems that stopped the save" })
    )
  },
  { description: "A definition was refused because the save-time check found problems" }
) {
  static readonly is = S.is(this)
}

export declare namespace DefinitionRefused {
  /**
   * A refused save as stored.
   *
   * @see {@link DefinitionRefused} for the schema that checks the `_tag` and `problems` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DefinitionRefused"
    readonly problems: ReadonlyArray<DefinitionProblem.Encoded>
  }
}

/**
 * A definition with this id and version is already stored
 *
 * @see {@link VersionTaken.Encoded} for fields such as `_tag` and `id`
 * @category errors
 */
export class VersionTaken extends S.TaggedError<VersionTaken, { readonly brand: unique symbol }>($I.id("VersionTaken"))(
  "VersionTaken",
  {
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The definition's id" })),
    version: S.Int.pipe(S.annotateKey({ description: "The version that is already stored" }))
  },
  { description: "A definition with this id and version is already stored" }
) {
  static readonly is = S.is(this)
}

export declare namespace VersionTaken {
  /**
   * A taken version as stored.
   *
   * @see {@link VersionTaken} for the schema that checks fields such as `_tag` and `id`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "VersionTaken"
    readonly id: string
    readonly version: number
  }
}

/**
 * No definition is stored for this id and version
 *
 * @see {@link DefinitionNotFound.Encoded} for fields such as `_tag` and `id`
 * @category errors
 */
export class DefinitionNotFound extends S.TaggedError<DefinitionNotFound, { readonly brand: unique symbol }>(
  $I.id("DefinitionNotFound")
)(
  "DefinitionNotFound",
  {
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The definition's id" })),
    version: S.Int.pipe(S.annotateKey({ description: "The version that is not stored" }))
  },
  { description: "No definition is stored for this id and version" }
) {
  static readonly is = S.is(this)
}

export declare namespace DefinitionNotFound {
  /**
   * A missing definition as stored.
   *
   * @see {@link DefinitionNotFound} for the schema that checks fields such as `_tag` and `id`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DefinitionNotFound"
    readonly id: string
    readonly version: number
  }
}

/**
 * No run is stored for this id
 *
 * @see {@link RunNotFound.Encoded} for the `_tag` and `run` fields
 * @category errors
 */
export class RunNotFound extends S.TaggedError<RunNotFound, { readonly brand: unique symbol }>($I.id("RunNotFound"))(
  "RunNotFound",
  {
    run: S.NonEmptyString.pipe(S.annotateKey({ description: "The run id that is not stored" }))
  },
  { description: "No run is stored for this id" }
) {}

export declare namespace RunNotFound {
  /**
   * A missing run as stored.
   *
   * @see {@link RunNotFound} for the schema that checks the `_tag` and `run` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RunNotFound"
    readonly run: string
  }
}

/**
 * The catalogue has no payload for this event, or the payload does not match it
 *
 * @see {@link EventRejected.Encoded} for the `_tag` and `event` fields
 * @category errors
 */
export class EventRejected extends S.TaggedError<EventRejected, { readonly brand: unique symbol }>(
  $I.id("EventRejected")
)(
  "EventRejected",
  {
    event: S.String.pipe(S.annotateKey({ description: "The event name that was offered" }))
  },
  { description: "The catalogue has no payload for this event, or the payload does not match it" }
) {}

export declare namespace EventRejected {
  /**
   * A rejected event as stored.
   *
   * @see {@link EventRejected} for the schema that checks the `_tag` and `event` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "EventRejected"
    readonly event: string
  }
}

/**
 * The catalogue was asked to run a guard or an action it does not hold
 *
 * @see {@link CatalogMiss.Encoded} for fields such as `_tag` and `role`
 * @category errors
 */
export class CatalogMiss extends S.TaggedError<CatalogMiss, { readonly brand: unique symbol }>($I.id("CatalogMiss"))(
  "CatalogMiss",
  {
    role: CatalogRole.pipe(S.annotateKey({ description: "Whether the missing name is a guard or an action" })),
    entry: CatalogName.pipe(S.annotateKey({ description: "The name the catalogue does not hold" }))
  },
  { description: "The catalogue was asked to run a guard or an action it does not hold" }
) {}

export declare namespace CatalogMiss {
  /**
   * A missing catalogue entry as stored.
   *
   * @see {@link CatalogMiss} for the schema that checks fields such as `_tag` and `role`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CatalogMiss"
    readonly role: CatalogRole.Encoded
    readonly entry: CatalogName.Encoded
  }
}

/**
 * A definition the save-time check refuses was stored
 *
 * **Details**
 *
 * A broken invariant of the definitions service, never a refusal a person reads.
 *
 * @see {@link CheckBypassed.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class CheckBypassed extends S.TaggedError<CheckBypassed, { readonly brand: unique symbol }>(
  $I.id("CheckBypassed")
)(
  "CheckBypassed",
  {
    message: S.String.pipe(S.annotateKey({ description: "What the check should have stopped, with no row content" }))
  },
  { description: "A definition the save-time check refuses was stored" }
) {}

export declare namespace CheckBypassed {
  /**
   * A bypassed check as stored.
   *
   * @see {@link CheckBypassed} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CheckBypassed"
    readonly message: string
  }
}
