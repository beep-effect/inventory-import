/**
 * The opt-in event hook for config loading: the `ConfigEventPayload` union, the timestamped `ConfigEvent`, and the
 * `ConfigEvents` PubSub service a consumer subscribes to.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as PubSub from "effect/PubSub"
import * as S from "effect/Schema"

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
  })
)

export type ConfigEventPayload = typeof ConfigEventPayload.Type

export declare namespace ConfigEventPayload {
  export type Discovered = Extract<ConfigEventPayload, { readonly _tag: "Discovered" }>
  export namespace Discovered {
    export interface Encoded {
      readonly _tag: "Discovered"
      readonly path: string
      readonly resolver: string
    }
  }
  export type NotFound = Extract<ConfigEventPayload, { readonly _tag: "NotFound" }>
  export namespace NotFound {
    export interface Encoded {
      readonly _tag: "NotFound"
    }
  }
  export type Parsed = Extract<ConfigEventPayload, { readonly _tag: "Parsed" }>
  export namespace Parsed {
    export interface Encoded {
      readonly _tag: "Parsed"
      readonly path: string
      readonly codec: string
    }
  }
  export type ParseFailed = Extract<ConfigEventPayload, { readonly _tag: "ParseFailed" }>
  export namespace ParseFailed {
    export interface Encoded {
      readonly _tag: "ParseFailed"
      readonly path: string
      readonly codec: string
      readonly error: S.Json
    }
  }
  export type Validated = Extract<ConfigEventPayload, { readonly _tag: "Validated" }>
  export namespace Validated {
    export interface Encoded {
      readonly _tag: "Validated"
      readonly path: string
    }
  }
  export type ValidationFailed = Extract<ConfigEventPayload, { readonly _tag: "ValidationFailed" }>
  export namespace ValidationFailed {
    export interface Encoded {
      readonly _tag: "ValidationFailed"
      readonly path: string
      readonly error: S.Json
    }
  }
  export type Resolved = Extract<ConfigEventPayload, { readonly _tag: "Resolved" }>
  export namespace Resolved {
    export interface Encoded {
      readonly _tag: "Resolved"
      readonly sources: ReadonlyArray<ConfigSourceRef.Encoded>
      readonly strategy: string
    }
  }
  export type Loaded = Extract<ConfigEventPayload, { readonly _tag: "Loaded" }>
  export namespace Loaded {
    export interface Encoded {
      readonly _tag: "Loaded"
      readonly sources: ReadonlyArray<ConfigSourceRef.Encoded>
    }
  }
  export type StringifyFailed = Extract<ConfigEventPayload, { readonly _tag: "StringifyFailed" }>
  export namespace StringifyFailed {
    export interface Encoded {
      readonly _tag: "StringifyFailed"
      readonly codec: string
      readonly error: S.Json
    }
  }
  export type Written = Extract<ConfigEventPayload, { readonly _tag: "Written" }>
  export namespace Written {
    export interface Encoded {
      readonly _tag: "Written"
      readonly path: string
    }
  }
  export type Saved = Extract<ConfigEventPayload, { readonly _tag: "Saved" }>
  export namespace Saved {
    export interface Encoded {
      readonly _tag: "Saved"
      readonly path: string
    }
  }
  export type Updated = Extract<ConfigEventPayload, { readonly _tag: "Updated" }>
  export namespace Updated {
    export interface Encoded {
      readonly _tag: "Updated"
      readonly path: string
    }
  }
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
   * @category models
   */
  export interface Encoded {
    readonly timestamp: string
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
 * }).pipe(Effect.provide(ConfigEvents.layer))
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
