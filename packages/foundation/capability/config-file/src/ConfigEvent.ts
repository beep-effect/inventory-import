/**
 * The opt-in event hook for config loading: the `ConfigEventPayload` union, the timestamped `ConfigEvent`, and the
 * `ConfigEvents` PubSub service a consumer subscribes to.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as PubSub from "effect/PubSub"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/**
 * A reference to one configuration source that contributed to a load.
 *
 * **Details**
 *
 * Carries the resolver's name alongside the path so a subscriber can tell `/etc/app/.apprc` found by `systemEtc` from
 * the same path passed explicitly.
 *
 * **Example** (Decode a discovered source reference)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ConfigSourceRef } from "@beep/config-file/ConfigEvent"
 *
 * const source = Effect.runSync(ConfigSourceRef.decodeUnknownEffect({ path: "/etc/app/.apprc", resolver: "systemEtc" }))
 * source.resolver // => "systemEtc"
 * ```
 *
 * @see {@link ConfigSourceRef.Encoded} for the `path` and `resolver` fields
 * @category models
 */
export class ConfigSourceRef extends S.Opaque<ConfigSourceRef, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The filesystem path the value was read from." })),
    resolver: S.String.pipe(S.annotateKey({ description: "The name of the resolver that found it." }))
  }).pipe(
    $I.annotate("ConfigSourceRef", {
      description: "A reference to one configuration source that contributed to a load."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(ConfigSourceRef)
}

export declare namespace ConfigSourceRef {
  /**
   * `ConfigSourceRef` as it is encoded.
   *
   * @see {@link ConfigSourceRef} for the schema that checks the `path` and `resolver` fields
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly resolver: string
  }
}

/**
 * Every event published during config discovery, parsing, validation and persistence.
 *
 * **Details**
 *
 * There is no discovery-failure case: under this package's resolver-absorption contract a resolver's error channel is
 * `never` (every filesystem failure becomes `Option.none()`), so the pipeline never observes a discovery failure to
 * report.
 *
 * The failure cases carry the structured typed error in `error`, not a `reason` string, so every field a subscriber
 * might branch on survives; a subscriber that wants prose can read `error.message`.
 *
 * The cases: `Discovered` (a resolver matched a path, emitted before the file is read, so a corrupt file is still
 * reported as found), `NotFound` (the resolver chain matched nothing), `Parsed` and `ParseFailed` (the codec did or did
 * not turn file content into a document), `Validated` and `ValidationFailed` (the document did or did not satisfy the
 * schema and any caller-supplied `validate`), `Resolved` (the merge strategy combined the discovered sources, carrying
 * every contributing source), `Loaded` (the load completed), `StringifyFailed` (the codec could not serialize a value
 * on a write path; never emitted by `encode`), `Written` (`write` persisted a value to an explicit path), `Saved`
 * (`save` persisted a value to the configured `defaultPath`) and `Updated` (`update` loaded, transformed and persisted
 * a value, emitted alone without a `Saved`).
 *
 * **Example** (Decode a parsed event payload)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ConfigEventPayload } from "@beep/config-file/ConfigEvent"
 *
 * const payload = Effect.runSync(
 *   ConfigEventPayload.decodeUnknownEffect({ _tag: "Parsed", path: "/app/config.json", codec: "json" })
 * )
 * ConfigEventPayload.guards.Parsed(payload) // => true
 * ```
 *
 * @see {@link ConfigEventPayload.Encoded} for the input alternatives including `Discovered.Encoded` and `NotFound.Encoded`
 * @see {@link ConfigSourceRef} for how an event identifies its source
 * @category models
 */
export const ConfigEventPayload = S.TaggedUnion({
  Discovered: { path: S.String, resolver: S.String },
  NotFound: {},
  Parsed: { path: S.String, codec: S.String },
  ParseFailed: { path: S.String, codec: S.String, error: S.Defect() },
  Validated: { path: S.String },
  ValidationFailed: { path: S.String, error: S.Defect() },
  Resolved: { sources: S.Array(ConfigSourceRef), strategy: S.String },
  Loaded: { sources: S.Array(ConfigSourceRef) },
  StringifyFailed: { codec: S.String, error: S.Defect() },
  Written: { path: S.String },
  Saved: { path: S.String },
  Updated: { path: S.String }
}).pipe(
  $I.annotate("ConfigEventPayload", {
    description: "Every event published during config discovery, parsing, validation and persistence."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

export type ConfigEventPayload = typeof ConfigEventPayload.Type

export declare namespace ConfigEventPayload {
  /**
   * The `Discovered` case: a resolver matched a path, before the file is read.
   *
   * @category models
   */
  export type Discovered = Extract<ConfigEventPayload, { readonly _tag: "Discovered" }>
  /**
   * The `Discovered` case, encoded.
   *
   * @category models
   */
  export namespace Discovered {
    /**
     * The `Discovered` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Discovered"
      readonly path: string
      readonly resolver: string
    }
  }
  /**
   * The `NotFound` case: the resolver chain matched nothing.
   *
   * @category models
   */
  export type NotFound = Extract<ConfigEventPayload, { readonly _tag: "NotFound" }>
  /**
   * The `NotFound` case, encoded.
   *
   * @category models
   */
  export namespace NotFound {
    /**
     * The `NotFound` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotFound"
    }
  }
  /**
   * The `Parsed` case: the codec turned file content into a document.
   *
   * @category models
   */
  export type Parsed = Extract<ConfigEventPayload, { readonly _tag: "Parsed" }>
  /**
   * The `Parsed` case, encoded.
   *
   * @category models
   */
  export namespace Parsed {
    /**
     * The `Parsed` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Parsed"
      readonly path: string
      readonly codec: string
    }
  }
  /**
   * The `ParseFailed` case: the codec could not turn file content into a document.
   *
   * @category models
   */
  export type ParseFailed = Extract<ConfigEventPayload, { readonly _tag: "ParseFailed" }>
  /**
   * The `ParseFailed` case, encoded.
   *
   * @category models
   */
  export namespace ParseFailed {
    /**
     * The `ParseFailed` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ParseFailed"
      readonly path: string
      readonly codec: string
      readonly error: S.Json
    }
  }
  /**
   * The `Validated` case: the document satisfied the schema and any caller-supplied `validate`.
   *
   * @category models
   */
  export type Validated = Extract<ConfigEventPayload, { readonly _tag: "Validated" }>
  /**
   * The `Validated` case, encoded.
   *
   * @category models
   */
  export namespace Validated {
    /**
     * The `Validated` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Validated"
      readonly path: string
    }
  }
  /**
   * The `ValidationFailed` case: the document did not satisfy the schema or a caller-supplied `validate`.
   *
   * @category models
   */
  export type ValidationFailed = Extract<ConfigEventPayload, { readonly _tag: "ValidationFailed" }>
  /**
   * The `ValidationFailed` case, encoded.
   *
   * @category models
   */
  export namespace ValidationFailed {
    /**
     * The `ValidationFailed` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ValidationFailed"
      readonly path: string
      readonly error: S.Json
    }
  }
  /**
   * The `Resolved` case: the merge strategy combined the discovered sources.
   *
   * @category models
   */
  export type Resolved = Extract<ConfigEventPayload, { readonly _tag: "Resolved" }>
  /**
   * The `Resolved` case, encoded.
   *
   * @category models
   */
  export namespace Resolved {
    /**
     * The `Resolved` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Resolved"
      readonly sources: ReadonlyArray<ConfigSourceRef.Encoded>
      readonly strategy: string
    }
  }
  /**
   * The `Loaded` case: the load completed.
   *
   * @category models
   */
  export type Loaded = Extract<ConfigEventPayload, { readonly _tag: "Loaded" }>
  /**
   * The `Loaded` case, encoded.
   *
   * @category models
   */
  export namespace Loaded {
    /**
     * The `Loaded` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Loaded"
      readonly sources: ReadonlyArray<ConfigSourceRef.Encoded>
    }
  }
  /**
   * The `StringifyFailed` case: the codec could not serialize a value on a write path.
   *
   * @category models
   */
  export type StringifyFailed = Extract<ConfigEventPayload, { readonly _tag: "StringifyFailed" }>
  /**
   * The `StringifyFailed` case, encoded.
   *
   * @category models
   */
  export namespace StringifyFailed {
    /**
     * The `StringifyFailed` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "StringifyFailed"
      readonly codec: string
      readonly error: S.Json
    }
  }
  /**
   * The `Written` case: `write` persisted a value to an explicit path.
   *
   * @category models
   */
  export type Written = Extract<ConfigEventPayload, { readonly _tag: "Written" }>
  /**
   * The `Written` case, encoded.
   *
   * @category models
   */
  export namespace Written {
    /**
     * The `Written` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Written"
      readonly path: string
    }
  }
  /**
   * The `Saved` case: `save` persisted a value to the configured `defaultPath`.
   *
   * @category models
   */
  export type Saved = Extract<ConfigEventPayload, { readonly _tag: "Saved" }>
  /**
   * The `Saved` case, encoded.
   *
   * @category models
   */
  export namespace Saved {
    /**
     * The `Saved` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Saved"
      readonly path: string
    }
  }
  /**
   * The `Updated` case: `update` loaded, transformed and persisted a value.
   *
   * @category models
   */
  export type Updated = Extract<ConfigEventPayload, { readonly _tag: "Updated" }>
  /**
   * The `Updated` case, encoded.
   *
   * @category models
   */
  export namespace Updated {
    /**
     * The `Updated` case as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Updated"
      readonly path: string
    }
  }
  /**
   * `ConfigEventPayload` as it is encoded: one of its cases, encoded.
   *
   * @see {@link ConfigEventPayload} for the schema that distinguishes the cases including `Discovered.Encoded` and `NotFound.Encoded`
   * @category models
   */
  export type Encoded =
    | Discovered.Encoded
    | NotFound.Encoded
    | Parsed.Encoded
    | ParseFailed.Encoded
    | Validated.Encoded
    | ValidationFailed.Encoded
    | Resolved.Encoded
    | Loaded.Encoded
    | StringifyFailed.Encoded
    | Written.Encoded
    | Saved.Encoded
    | Updated.Encoded
}

/**
 * A published event: the payload plus the instant it occurred.
 *
 * **Example** (Timestamp a missing configuration event)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 *
 * import { ConfigEvent, ConfigEventPayload } from "@beep/config-file/ConfigEvent"
 *
 * const event = ConfigEvent.make({
 *   timestamp: DateTime.makeUnsafe(0),
 *   event: ConfigEventPayload.cases.NotFound.make({})
 * })
 * ConfigEventPayload.guards.NotFound(event.event) // => true
 * ```
 *
 * @see {@link ConfigEvent.Encoded} for the `timestamp` and `event` fields
 * @see {@link ConfigEventPayload} for the events that can carry this timestamp
 * @category models
 */
export class ConfigEvent extends S.Opaque<ConfigEvent, { readonly brand: unique symbol }>()(
  S.Struct({
    timestamp: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the event occurred." })),
    event: ConfigEventPayload.pipe(S.annotateKey({ description: "What happened." }))
  }).pipe($I.annotate("ConfigEvent", { description: "A published event: the payload plus the instant it occurred." }))
) {}

export declare namespace ConfigEvent {
  /**
   * `ConfigEvent` as it is encoded.
   *
   * @see {@link ConfigEvent} for the schema that checks the `timestamp` and `event` fields
   * @category models
   */
  export interface Encoded {
    readonly timestamp: DateTime.Utc
    readonly event: ConfigEventPayload.Encoded
  }
}

/**
 * The service shape {@link ConfigEvents} provides: the hub every {@link ConfigEvent} is published to.
 *
 * @category services
 */
export interface ConfigEventsShape {
  /** The hub every {@link ConfigEvent} is published to. */
  readonly events: PubSub.PubSub<ConfigEvent>
}

/**
 * The opt-in event hook: a PubSub of {@link ConfigEvent} that consumers subscribe to.
 *
 * **Details**
 *
 * Opt-in and zero-cost: when `ConfigFileOptions.events` is omitted the pipeline's `emit` is `Effect.void` and never
 * even looks the service up.
 *
 * Events are a consumer-facing hook, not the package's observability channel: every public fallible method is also an
 * `Effect.fn` named span, and the library stays telemetry-agnostic.
 *
 * **Example** (Subscribe to the shared hub)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as PubSub from "effect/PubSub"
 *
 * import { ConfigEvents } from "@beep/config-file/ConfigEvent"
 *
 * const subscriber = Effect.gen(function* () {
 *   const hub = yield* ConfigEvents
 *   return yield* PubSub.subscribe(hub.events)
 * })
 * Effect.isEffect(subscriber) // => true
 * ```
 *
 * @category services
 */
export class ConfigEvents extends Context.Service<ConfigEvents, ConfigEventsShape>()($I.id("ConfigEvents")) {
  /**
   * An unbounded PubSub of config events.
   *
   * **Gotchas**
   *
   * Unbounded on purpose: a slow subscriber must never apply backpressure to a config load. Bind this to a const and
   * provide that const: building it twice mints two hubs, and the subscriber would watch the one `emit` does not
   * publish to.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ConfigEvents> = Layer.effect(
    ConfigEvents,
    Effect.gen(function* () {
      const events: ConfigEventsShape["events"] = yield* PubSub.unbounded<ConfigEvent>()
      return ConfigEvents.of({ events })
    })
  )
}
