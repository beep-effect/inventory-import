import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as PubSub from "effect/PubSub"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { ConfigCodec } from "@beep/config-file/ConfigCodec"
import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { ConfigEvents } from "@beep/config-file/ConfigEvent"
import type { ConfigLoadError, ConfigReadError } from "@beep/config-file/ConfigFile"
import {
  ConfigFile,
  ConfigFileNotFoundError,
  ConfigFileReadError,
  ConfigValidationError
} from "@beep/config-file/ConfigFile"
import { ConfigResolver } from "@beep/config-file/ConfigResolver"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { $I } from "../src/internal/identity.ts"
import { eventName } from "./support/eventName.ts"

class AppShape extends S.Class<AppShape, { readonly brand: unique symbol }>("AppShape")({ port: S.Finite }) {}
class AppConfig extends ConfigFile.Service<AppConfig, AppShape>()("test/AppConfig") {}

interface LayerRequest {
  readonly files: MemoryFileSystem.Seed
  readonly resolvers: ReadonlyArray<ConfigResolver<FileSystem.FileSystem | Path.Path>>
  readonly validate: O.Option<(value: AppShape) => Effect.Effect<AppShape, ConfigValidationError>>
}

const explicitApp = [ConfigResolver.explicitPath("/app/.apprc")]

const buildLayer = ({ files, resolvers, validate }: LayerRequest) =>
  ConfigFile.layer(AppConfig, {
    schema: AppShape,
    codec: JsonCodec,
    resolvers,
    strategy: MergeStrategy.firstMatch<AppShape>(),
    ...O.match(validate, {
      onNone: () => ({}),
      onSome: (hook) => ({ validate: hook })
    })
  }).pipe(Layer.provide(Layer.mergeAll(MemoryFileSystem.layerWith(files), Path.layer)))

const layerFor = (files: MemoryFileSystem.Seed) => buildLayer({ files, resolvers: explicitApp, validate: O.none() })

describe("ConfigFile.load", () => {
  it.layer(layerFor({ "/app/.apprc": `{"port":8080}` }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "loads, decodes and validates the highest-priority source",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const value = yield* cfg.load
        assert.strictEqual(value.port, 8080)
        assert.instanceOf(value, AppShape)
      })
    )
  })

  it.layer(layerFor({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "fails with ConfigFileNotFoundError when no resolver matches",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.load)
        assert.instanceOf(error, ConfigFileNotFoundError)
        assert.isTrue(ConfigFileNotFoundError.is(error))
        assert.include(error.searched, "explicit", "the error names each tier that was probed")
        assert.deepStrictEqual(error.candidates, ["/app/.apprc"], "one tier name can hide several candidate paths")
      })
    )
  })

  it.layer(
    buildLayer({
      files: {},
      validate: O.none(),
      resolvers: [
        ConfigResolver.explicitPath("/app/.apprc"),
        ConfigResolver.upwardWalk({
          filenames: [".app.json", "app.json"],
          cwd: "/repo/pkg",
          stopAt: "/repo",
          name: "walk:project"
        })
      ]
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "ConfigFileNotFoundError.candidates carries the full walk, in probe order",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.load)
        assert.instanceOf(error, ConfigFileNotFoundError)
        assert.deepStrictEqual(error.searched, ["explicit", "walk:project"])
        assert.deepStrictEqual(error.candidates, [
          "/app/.apprc",
          "/repo/pkg/.app.json",
          "/repo/pkg/app.json",
          "/repo/.app.json",
          "/repo/app.json"
        ])
        assert.include(
          error.message,
          "walk:project",
          "the message names the search; the candidates field carries the paths"
        )
        assert.include(error.message, "candidate paths checked: 5")
      })
    )
  })

  it.layer(
    buildLayer({
      files: {},
      resolvers: [{ name: "hand-rolled", resolve: Effect.succeedNone }, ConfigResolver.explicitPath("/app/.apprc")],
      validate: O.none()
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "a resolver without resolveProbe contributes no candidates but still names itself",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.load)
        assert.instanceOf(error, ConfigFileNotFoundError)
        assert.deepStrictEqual(error.searched, ["hand-rolled", "explicit"])
        assert.deepStrictEqual(
          error.candidates,
          ["/app/.apprc"],
          "a hand-rolled tier is opaque; the built-in still reports its probe"
        )
        assert.include(
          error.message,
          "candidate paths checked: 1",
          "the message counts only what the candidates field holds"
        )
      })
    )
  })

  it.layer(layerFor({ "/app/.apprc": "{ not json" }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "fails with ConfigCodecError: distinguishable from NotFound",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.load)
        assert.instanceOf(error, ConfigCodecError)
        assert.instanceOf(error, ConfigCodecError)
      })
    )
  })

  it.layer(layerFor({ "/app/.apprc": `{"port":"nope"}` }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "fails with ConfigValidationError carrying a structured issue, not a string",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.load)
        assert.instanceOf(error, ConfigValidationError)
        assert.isTrue(ConfigValidationError.is(error))
        const { issue } = error
        assert.notStrictEqual(typeof issue, "string")
        assert.strictEqual(typeof issue, "object", "the schema issue tree survives, not String(ParseError)")
        assert.isTrue(P.isObjectKeyword(issue))
        assert.isTrue(O.isSome(error.schemaIssue), "the issue is a schema issue tree")
      })
    )
  })

  it.layer(layerFor({ "/app/.apprc": `{"port":"nope"}` }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "ConfigValidationError names the offending path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.load)
        assert.instanceOf(error, ConfigValidationError)
        assert.isTrue(ConfigValidationError.is(error))
        assertSome(error.path, "/app/.apprc")
      })
    )
  })

  it.layer(layerFor({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "preserves the read failure structurally rather than stringifying it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.loadFrom("/nope/.apprc"))
        assert.instanceOf(error, ConfigFileReadError)
        assert.isTrue(ConfigFileReadError.is(error))
        const cause = error.cause
        assert.instanceOf(cause, PlatformError.PlatformError, "the host's typed PlatformError survives, not String(e)")
        assert.isTrue(PlatformError.isPlatformError(cause))
        assert.instanceOf(cause.reason, PlatformError.SystemError)
        assert.propertyVal(cause.reason, "pathOrDescriptor", "/nope/.apprc")
      })
    )
  })

  it.layer(layerFor({ "/app/.apprc": "{ not json" }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "the three failure modes are routable by catchTag: the v3 defect this fixes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const label = yield* cfg.load.pipe(
          Effect.as("ok"),
          Effect.catchTags({
            ConfigFileNotFoundError: () => Effect.succeed("not-found"),
            ConfigCodecError: () => Effect.succeed("bad-syntax"),
            ConfigValidationError: () => Effect.succeed("bad-shape"),
            ConfigFileReadError: () => Effect.succeed("unreadable")
          })
        )
        assert.strictEqual(label, "bad-syntax")
      })
    )
  })
})

class ExclusiveFields extends S.Opaque<ExclusiveFields, { readonly brand: unique symbol }>()(
  S.Struct({ a: S.optionalKey(S.Int), b: S.optionalKey(S.Int) })
    .check(
      S.makeFilter((value) => !(P.hasProperty(value, "a") && P.hasProperty(value, "b")), {
        identifier: "ExclusiveFields",
        title: "Mutually exclusive fields",
        description: "A document may contain a or b, but not both."
      })
    )
    .pipe($I.annotate("ExclusiveFields", { description: "A document holding a or b, never both." }))
) {
  static readonly is = S.is(ExclusiveFields)
}

class Transformed extends S.Opaque<Transformed, { readonly brand: unique symbol }>()(
  S.Struct({ port: S.FiniteFromString, host: S.optionalKey(S.String) }).pipe(
    $I.annotate("TransformedDocument", { description: "A port read from text and an optional host." })
  )
) {}

class Cyclic extends S.Opaque<Cyclic, { readonly brand: unique symbol }>()(
  S.Struct({ self: S.Unknown }).pipe(
    $I.annotate("CyclicDocument", { description: "A document that may refer to itself." })
  )
) {
  static readonly is = S.is(Cyclic)
}

/**
 * The plain records the layered tests load. A layered merge folds plain records key by key, so each of these
 * services holds the struct an Opaque schema decodes to, not the Opaque type, which the schema's rebuild cannot
 * produce.
 */
interface ExclusiveValue {
  readonly a?: number
  readonly b?: number
}
interface TransformedValue {
  readonly port: number
  readonly host?: string
}
interface CyclicValue {
  readonly self: unknown
}

describe("ConfigFile merged schema validation", () => {
  class ExclusiveConfig extends ConfigFile.Service<ExclusiveConfig, ExclusiveValue>()("test/ExclusiveConfig") {}
  const exclusiveLayer = (files: MemoryFileSystem.Seed) =>
    Layer.mergeAll(
      ConfigEvents.layer,
      ConfigFile.layer(ExclusiveConfig, {
        schema: ExclusiveFields,
        codec: JsonCodec,
        resolvers: [ConfigResolver.explicitPath("/higher"), ConfigResolver.explicitPath("/lower")],
        strategy: MergeStrategy.layeredMerge<ExclusiveValue>(),
        events: ConfigEvents
      }).pipe(Layer.provide(Layer.mergeAll(MemoryFileSystem.layerWith(files), Path.layer)))
    )

  it.layer(exclusiveLayer({ "/higher": `{"a":1}`, "/lower": `{"b":2}` }), { timeout: "1 second" })((it) => {
    for (const method of ["load", "loadOrDefault"] as const) {
      it.effect(
        `${method} rejects a merged cross-field violation with no path and no Loaded event`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | ExclusiveConfig | Scope.Scope> {
          assert.isTrue(ExclusiveFields.is({ a: 1 }))
          assert.isTrue(ExclusiveFields.is({ b: 2 }))
          assert.isFalse(ExclusiveFields.is({ a: 1, b: 2 }))
          const hub = yield* ConfigEvents
          const sub = yield* PubSub.subscribe(hub.events)
          const cfg = yield* ExclusiveConfig
          const error = yield* Effect.flip(method === "load" ? cfg.load : cfg.loadOrDefault(ExclusiveFields.make({})))
          assert.instanceOf(error, ConfigValidationError)
          assertNone(error.path)
          assert.isTrue(P.isObjectKeyword(error.issue))
          assert.isTrue(O.isSome(error.schemaIssue))
          const events = yield* PubSub.takeAll(sub)
          assert.deepStrictEqual(
            A.map(events, (event) => eventName(event.event)),
            ["Discovered", "Parsed", "Validated", "Discovered", "Parsed", "Validated"]
          )
        })
      )
    }
  })

  it.layer(exclusiveLayer({}), { timeout: "1 second" })((it) => {
    it.effect(
      "loadOrDefault preserves an empty-source default without schema validation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | ExclusiveConfig> {
        const cfg = yield* ExclusiveConfig
        const defaultValue = ExclusiveFields.make({ a: 1, b: 2 }, { disableChecks: true })
        assert.isFalse(ExclusiveFields.is(defaultValue))
        const loadedOrDefault = yield* cfg.loadOrDefault(defaultValue)
        assert.strictEqual(loadedOrDefault, defaultValue)
      })
    )
  })

  class TransformedConfig extends ConfigFile.Service<TransformedConfig, TransformedValue>()("test/TransformedConfig") {}
  it.layer(
    ConfigFile.layer(TransformedConfig, {
      schema: Transformed,
      codec: JsonCodec,
      resolvers: [ConfigResolver.explicitPath("/higher"), ConfigResolver.explicitPath("/lower")],
      strategy: MergeStrategy.layeredMerge<TransformedValue>()
    }).pipe(
      Layer.provide(
        Layer.mergeAll(
          MemoryFileSystem.layerWith({ "/higher": `{"port":"8080"}`, "/lower": `{"port":"80","host":"base"}` }),
          Path.layer
        )
      )
    ),
    { timeout: "1 second" }
  )((it) => {
    it.effect(
      "validates the decoded type after merging without repeating wire transformations",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TransformedConfig> {
        const cfg = yield* TransformedConfig
        const loaded = yield* cfg.load
        assert.deepStrictEqual(loaded, { port: 8080, host: "base" })
        const loadedOrDefault1 = yield* cfg.loadOrDefault(Transformed.make({ port: 1 }))
        assert.deepStrictEqual(loadedOrDefault1, { port: 8080, host: "base" })
      })
    )
  })
})

describe("ConfigFile cyclic codec documents", () => {
  class CyclicConfig extends ConfigFile.Service<CyclicConfig, CyclicValue>()("test/CyclicConfig") {}
  const codec: ConfigCodec = {
    name: "cyclic",
    parse: Effect.fnUntraced(function* (_raw: string): Effect.fn.Return<Record<string, unknown>> {
      const record: Record<string, unknown> = R.empty<string, unknown>()
      record.self = record
      return record
    }),
    stringify: () => Effect.succeed("cyclic")
  }
  it.layer(
    Layer.mergeAll(
      ConfigEvents.layer,
      ConfigFile.layer(CyclicConfig, {
        schema: Cyclic,
        codec,
        resolvers: [ConfigResolver.explicitPath("/higher"), ConfigResolver.explicitPath("/lower")],
        strategy: MergeStrategy.layeredMerge<CyclicValue>(),
        events: ConfigEvents
      }).pipe(
        Layer.provide(
          Layer.mergeAll(MemoryFileSystem.layerWith({ "/higher": "higher", "/lower": "lower" }), Path.layer)
        )
      )
    ),
    { timeout: "1 second" }
  )((it) => {
    it.effect(
      "load succeeds with compatible cyclic decoded sources and emits Loaded",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, CyclicConfig | ConfigEvents | Scope.Scope> {
        const cfg = yield* CyclicConfig
        const sources = yield* cfg.discover
        assert.lengthOf(sources, 2)
        assert.isTrue(A.every(sources, (source) => Cyclic.is(source.value)))
        const hub = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(hub.events)
        const value = yield* cfg.load
        assert.isTrue(Cyclic.is(value))
        if (!Cyclic.is(value.self)) return assert.fail("expected the merged cyclic record")
        assert.strictEqual(value.self.self, value.self)
        const events = yield* PubSub.takeAll(sub)
        assert.deepStrictEqual(
          A.map(events, (event) => eventName(event.event)),
          ["Discovered", "Parsed", "Validated", "Discovered", "Parsed", "Validated", "Resolved", "Loaded"]
        )
      })
    )
  })
})

describe("ConfigFile bare non-object documents", () => {
  for (const [label, raw] of [
    ["null", "null"],
    ["a bare number", "42"],
    ["a bare string", `"hello"`],
    ["an array", "[]"]
  ] as const) {
    it.layer(layerFor({ "/app/.apprc": raw }), { timeout: "30 seconds" })((it) => {
      it.effect(
        `rejects ${label} as ConfigValidationError, not a defect`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const error = yield* Effect.flip(cfg.load)
          assert.instanceOf(
            error,
            ConfigValidationError,
            "JsonCodec parses bare non-object documents; the schema rejects them"
          )
          assert.isTrue(ConfigValidationError.is(error))
        })
      )
    })
  }
})

describe("ConfigFile.loadOrDefault", () => {
  it.layer(layerFor({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "returns the default when nothing is found",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const value = yield* cfg.loadOrDefault(AppShape.make({ port: 1 }))
        assert.strictEqual(value.port, 1)
      })
    )
  })

  it.layer(layerFor({ "/app/.apprc": "{ not json" }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "still propagates a codec failure: a corrupt file is not a missing file",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.loadOrDefault(AppShape.make({ port: 1 })))
        assert.instanceOf(error, ConfigCodecError)
      })
    )
  })
})

describe("ConfigFile.discover", () => {
  it.layer(layerFor({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "returns an empty array rather than failing when nothing is found",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const sources = yield* cfg.discover
        assert.deepStrictEqual(sources, [])
      })
    )
  })

  it.layer(layerFor({ "/app/.apprc": `{"port":8080}` }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "labels each source with the resolver that found it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const sources = yield* cfg.discover
        const source = yield* A.head(sources).pipe(Effect.fromOption)
        assert.strictEqual(source.resolver, "explicit")
        assert.strictEqual(source.path, "/app/.apprc")
      })
    )
  })
})

describe("ConfigFile.loadFrom / validate", () => {
  it.layer(layerFor({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "loadFrom fails with ConfigFileReadError on an unreadable path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.loadFrom("/nope/.apprc"))
        assert.instanceOf(error, ConfigFileReadError)
        assert.isTrue(ConfigFileReadError.is(error))
        assert.strictEqual(error.path, "/nope/.apprc")
      })
    )
  })

  it.layer(layerFor({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "validate decodes an unknown value",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const value = yield* cfg.validate({ port: 3000 })
        assert.strictEqual(value.port, 3000)
      })
    )
  })

  it.layer(layerFor({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "validate fails with ConfigValidationError carrying no path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.validate({ port: "nope" }))
        assert.instanceOf(error, ConfigValidationError)
        assert.isTrue(ConfigValidationError.is(error))
        assertNone(error.path)
      })
    )
  })
})

describe("ConfigFile options.validate", () => {
  const rejectPort0 = (value: AppShape): Effect.Effect<AppShape, ConfigValidationError> =>
    value.port === 0
      ? Effect.fail(
          ConfigValidationError.make({
            path: O.none(),
            issue: "port must not be 0"
          })
        )
      : Effect.succeed(value)

  it.layer(
    buildLayer({ files: { "/app/.apprc": `{"port":0}` }, resolvers: explicitApp, validate: O.some(rejectPort0) }),
    {
      timeout: "30 seconds"
    }
  )((it) => {
    it.effect(
      "cfg.load fails with ConfigValidationError when the caller hook rejects a schema-valid document",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const error = yield* Effect.flip(cfg.load)
        assert.instanceOf(error, ConfigValidationError)
        assert.isTrue(ConfigValidationError.is(error))
      })
    )
  })

  it.layer(
    buildLayer({ files: { "/app/.apprc": `{"port":8080}` }, resolvers: explicitApp, validate: O.some(rejectPort0) }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "cfg.load succeeds when the caller hook passes the value through",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const value = yield* cfg.load
        assert.strictEqual(value.port, 8080)
      })
    )
  })

  it.layer(buildLayer({ files: {}, resolvers: explicitApp, validate: O.some(rejectPort0) }), { timeout: "30 seconds" })(
    (it) => {
      it.effect(
        "cfg.validate(value) also runs the caller hook, not just the schema",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const error = yield* Effect.flip(cfg.validate({ port: 0 }))
          assert.instanceOf(error, ConfigValidationError)
          assert.isTrue(ConfigValidationError.is(error))
        })
      )
    }
  )

  it.layer(buildLayer({ files: {}, resolvers: explicitApp, validate: O.some(rejectPort0) }), { timeout: "30 seconds" })(
    (it) => {
      it.effect(
        "loadOrDefault returns defaultValue as-is, without running the schema or options.validate on it",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
          const cfg = yield* AppConfig
          const defaultValue = AppShape.make({ port: 0 })
          const value = yield* cfg.loadOrDefault(defaultValue)
          assert.strictEqual(
            value,
            defaultValue,
            "port 0 fails rejectPort0 and the schema, so an untouched return proves neither ran"
          )
          assert.strictEqual(value.port, 0)
        })
      )
    }
  )
})

describe("ConfigFile error-union narrowing (type-level)", () => {
  it.layer(layerFor({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "narrows each method's error channel: the typed bindings fail the typecheck if one widens",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig

        const _load: Effect.Effect<AppShape, ConfigLoadError, never> = cfg.load
        const _loadFrom: (p: string) => Effect.Effect<AppShape, ConfigReadError, never> = cfg.loadFrom
        const _discover: Effect.Effect<
          ReadonlyArray<{ readonly value: AppShape }>,
          ConfigReadError,
          never
        > = cfg.discover
        const _loadOrDefault: (d: AppShape) => Effect.Effect<AppShape, ConfigReadError, never> = cfg.loadOrDefault
        const _validate: (v: unknown) => Effect.Effect<AppShape, ConfigValidationError, never> = cfg.validate

        assert.isFunction(_validate, "validate fails only with ConfigValidationError")
        assert.isFunction(_loadFrom, "loadFrom has no ConfigFileNotFoundError: the path is explicit")
        assert.isFunction(_loadOrDefault, "loadOrDefault has no ConfigFileNotFoundError: it handles that branch")
        assert.isDefined(_load)
        assert.isDefined(_discover, "discover has no ConfigFileNotFoundError: an empty array is success")
      })
    )
  })
})
