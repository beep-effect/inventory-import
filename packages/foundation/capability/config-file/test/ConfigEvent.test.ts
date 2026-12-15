import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as PubSub from "effect/PubSub"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import type { ConfigEvent, ConfigEventsShape } from "@beep/config-file/ConfigEvent"
import { ConfigEventPayload, ConfigEvents } from "@beep/config-file/ConfigEvent"
import { ConfigFile, ConfigValidationError } from "@beep/config-file/ConfigFile"
import { ConfigResolver } from "@beep/config-file/ConfigResolver"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { throwInTest } from "@beep/test-throw"

import { TestFailure } from "./support/TestFailure.ts"
import { deliberatelyInvalid } from "./support/deliberatelyInvalid.ts"
import type { RecordingFs } from "./support/recordingFs.ts"
import { recordingFs } from "./support/recordingFs.ts"

class AppShape extends S.Class<AppShape, { readonly brand: unique symbol }>("AppShape")({ port: S.Finite }) {}
class AppConfig extends ConfigFile.Service<AppConfig, AppShape>()("test/EventConfig") {}

const sharedEventsLayer = ConfigEvents.layer

const drain = (sub: PubSub.Subscription<ConfigEvent>): Effect.Effect<ReadonlyArray<ConfigEvent>> =>
  PubSub.takeUpTo(sub, Number.MAX_SAFE_INTEGER)

const payloadsOf = (events: ReadonlyArray<ConfigEvent>): ReadonlyArray<ConfigEventPayload> =>
  A.map(events, (e) => e.event)

interface ReadLayerOptions {
  readonly files: MemoryFileSystem.Seed
  readonly resolvers: ReadonlyArray<ConfigResolver<FileSystem.FileSystem | Path.Path>>
}

const explicitApp = [ConfigResolver.explicitPath("/app/.apprc")]

const readLayer = ({ files, resolvers }: ReadLayerOptions) =>
  Layer.mergeAll(
    sharedEventsLayer,
    ConfigFile.layer(AppConfig, {
      schema: AppShape,
      codec: JsonCodec,
      resolvers,
      strategy: MergeStrategy.layeredMerge<AppShape>(),
      events: ConfigEvents
    }).pipe(Layer.provide(Layer.mergeAll(MemoryFileSystem.layerWith(files), Path.layer)))
  )

const writeLayer = (host: RecordingFs) =>
  Layer.mergeAll(
    sharedEventsLayer,
    ConfigFile.layer(AppConfig, {
      schema: AppShape,
      codec: JsonCodec,
      resolvers: [ConfigResolver.explicitPath("/app/.apprc")],
      strategy: MergeStrategy.firstMatch<AppShape>(),
      defaultPath: Effect.succeed("/app/.apprc"),
      events: ConfigEvents
    }).pipe(Layer.provide(Layer.mergeAll(host.layer, Path.layer)))
  )

describe("ConfigEventPayload", () => {
  it.effect(
    "does not define the never-emitted v3 variants",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      for (const tag of ["Stringified", "ResolutionFailed"] as const) {
        const result = yield* Effect.result(ConfigEventPayload.decodeUnknownEffect(R.singleton("_tag", tag)))
        assertFailure(
          result,
          Result.match(result, {
            onFailure: (error) => error,
            onSuccess: () => assert.fail(`"${tag}" must not be a ConfigEventPayload variant: it is never emitted`)
          })
        )
      }
    })
  )

  it.effect(
    "still defines the variants the pipeline does emit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const notFound = ConfigEventPayload.cases.NotFound.make({})
      const result = yield* Effect.result(ConfigEventPayload.decodeEffect(notFound))
      assertSuccess(result, notFound)
    })
  )
})

describe("ConfigEvent source reporting", () => {
  it.layer(
    readLayer({
      files: { "/a/.apprc": `{"port":8080}`, "/etc/.apprc": `{"port":80}` },
      resolvers: [ConfigResolver.explicitPath("/a/.apprc"), ConfigResolver.explicitPath("/etc/.apprc")]
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "Resolved carries every contributing source under layeredMerge",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | AppConfig | Scope.Scope> {
        const svc = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(svc.events)
        const cfg = yield* AppConfig
        yield* cfg.load

        const collected = yield* drain(sub)
        const resolved = yield* A.findFirst(payloadsOf(collected), ConfigEventPayload.guards.Resolved).pipe(
          Effect.fromOption
        )

        assert.deepStrictEqual(
          A.map(resolved.sources, (s) => s.path),
          ["/a/.apprc", "/etc/.apprc"],
          "every layeredMerge source contributed, so naming only the first would be wrong"
        )
        assert.deepStrictEqual(
          A.map(resolved.sources, (s) => s.resolver),
          ["explicit", "explicit"]
        )
        assert.strictEqual(resolved.strategy, "layered-merge")
      })
    )
  })

  it.layer(
    readLayer({
      files: { "/a/.apprc": `{"port":8080}`, "/etc/.apprc": `{"port":80}` },
      resolvers: [ConfigResolver.explicitPath("/a/.apprc"), ConfigResolver.explicitPath("/etc/.apprc")]
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "Loaded carries every contributing source too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | AppConfig | Scope.Scope> {
        const svc = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(svc.events)
        const cfg = yield* AppConfig
        yield* cfg.load

        const collected = yield* drain(sub)
        const loaded = yield* A.findFirst(payloadsOf(collected), ConfigEventPayload.guards.Loaded).pipe(
          Effect.fromOption
        )

        assert.deepStrictEqual(
          A.map(loaded.sources, (s) => s.path),
          ["/a/.apprc", "/etc/.apprc"],
          "Loaded names every layeredMerge source, not only the first"
        )
      })
    )
  })
})

describe("ConfigEvent per-operation granularity", () => {
  it.layer(writeLayer(recordingFs({ "/explicit": MemoryFileSystem.directory() })), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "write emits Written",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | AppConfig | Scope.Scope> {
        const svc = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(svc.events)
        const cfg = yield* AppConfig
        yield* cfg.write(AppShape.make({ port: 3 }), "/explicit/.apprc")

        const drain1 = yield* drain(sub)
        assert.isTrue(
          A.some(payloadsOf(drain1), ConfigEventPayload.guards.Written),
          "Written is live, so the update test cannot pass vacuously; write never mkdirs, so /explicit pre-exists"
        )
      })
    )
  })

  it.layer(writeLayer(recordingFs({})), { timeout: "30 seconds" })((it) => {
    it.effect(
      "save emits Saved",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | AppConfig | Scope.Scope> {
        const svc = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(svc.events)
        const cfg = yield* AppConfig
        yield* cfg.save(AppShape.make({ port: 3 }))

        const drain2 = yield* drain(sub)
        assert.isTrue(
          A.some(payloadsOf(drain2), ConfigEventPayload.guards.Saved),
          "Saved is live, so the update test cannot pass vacuously"
        )
      })
    )
  })

  it.layer(writeLayer(recordingFs({ "/app/.apprc": `{"port":1}` })), { timeout: "30 seconds" })((it) => {
    it.effect(
      "update emits Updated exactly once and does not emit Written or Saved",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | AppConfig | Scope.Scope> {
        const svc = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(svc.events)
        const cfg = yield* AppConfig
        yield* cfg.update((current) => AppShape.make({ port: current.port + 1 }))

        const drain3 = yield* drain(sub)
        const payloads = payloadsOf(drain3)
        assert.lengthOf(A.filter(payloads, ConfigEventPayload.guards.Updated), 1)
        assert.isFalse(A.some(payloads, ConfigEventPayload.guards.Written))
        assert.isFalse(
          A.some(payloads, ConfigEventPayload.guards.Saved),
          "update drives the internal write path, not the public save"
        )
      })
    )
  })

  it.layer(writeLayer(recordingFs({ "/app/.apprc": `{"port":1}` })), { timeout: "30 seconds" })((it) => {
    it.effect(
      "Updated names the path that was written",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | AppConfig | Scope.Scope> {
        const svc = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(svc.events)
        const cfg = yield* AppConfig
        yield* cfg.update((current) => AppShape.make({ port: current.port + 1 }))

        const drain4 = yield* drain(sub)
        const updated = yield* A.findFirst(payloadsOf(drain4), ConfigEventPayload.guards.Updated).pipe(
          Effect.fromOption
        )
        assert.strictEqual(updated.path, "/app/.apprc")
      })
    )
  })
})

describe("ConfigEvent failure variants carry structured errors", () => {
  it.layer(readLayer({ files: { "/app/.apprc": "{ not json" }, resolvers: explicitApp }), { timeout: "30 seconds" })(
    (it) => {
      it.effect(
        "ParseFailed is emitted with a structured ConfigCodecError, never a string",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | AppConfig | Scope.Scope> {
          const svc = yield* ConfigEvents
          const sub = yield* PubSub.subscribe(svc.events)
          const cfg = yield* AppConfig
          yield* Effect.result(cfg.load)

          const collected = yield* drain(sub)
          const parseFailed = yield* A.findFirst(payloadsOf(collected), ConfigEventPayload.guards.ParseFailed).pipe(
            Effect.fromOption
          )

          assert.isNotString(parseFailed.error, "subscribers branch on the structured error, not on error.message")
          assert.isTrue(ConfigCodecError.is(parseFailed.error), "expected a ConfigCodecError")
        })
      )
    }
  )

  it.layer(readLayer({ files: { "/app/.apprc": `{"port":"not-a-number"}` }, resolvers: explicitApp }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "ValidationFailed is emitted with a structured ConfigValidationError, never a string",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | AppConfig | Scope.Scope> {
        const svc = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(svc.events)
        const cfg = yield* AppConfig
        yield* Effect.result(cfg.load)

        const collected = yield* drain(sub)
        const validationFailed = yield* A.findFirst(
          payloadsOf(collected),
          ConfigEventPayload.guards.ValidationFailed
        ).pipe(Effect.fromOption)

        assert.isNotString(validationFailed.error)
        assert.isTrue(
          ConfigValidationError.is(validationFailed.error),
          "decode, not the codec, rejects the string port"
        )
      })
    )
  })
})

const explodingEventsLayer = Layer.sync(ConfigEvents, () => {
  const events: ConfigEventsShape["events"] = deliberatelyInvalid<PubSub.PubSub<ConfigEvent>>({
    publish: () => {
      throwInTest(TestFailure.make({ message: "subscriber exploded" }))
    }
  })
  return ConfigEvents.of({ events })
})

describe("ConfigEvents opt-in", () => {
  const noEventsLayer = ConfigFile.layer(AppConfig, {
    schema: AppShape,
    codec: JsonCodec,
    resolvers: [ConfigResolver.explicitPath("/app/.apprc")],
    strategy: MergeStrategy.firstMatch<AppShape>()
  }).pipe(Layer.provide(Layer.mergeAll(MemoryFileSystem.layerWith({ "/app/.apprc": `{"port":8080}` }), Path.layer)))

  it.layer(noEventsLayer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "a layer built without `events` loads with no ConfigEvents in context",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const serviceOption5 = yield* Effect.serviceOption(ConfigEvents)
        assertNone(serviceOption5)

        const cfg = yield* AppConfig
        const value = yield* cfg.load
        assert.strictEqual(value.port, 8080, "emit short-circuits, so the layer builds with no ConfigEvents provided")
      })
    )
  })

  it.layer(Layer.mergeAll(sharedEventsLayer, noEventsLayer), { timeout: "30 seconds" })((it) => {
    it.effect(
      "publishes nothing when `events` is omitted, even if ConfigEvents is in context",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConfigEvents | AppConfig | Scope.Scope> {
        const svc = yield* ConfigEvents
        const sub = yield* PubSub.subscribe(svc.events)
        const cfg = yield* AppConfig
        yield* cfg.load

        const drain6 = yield* drain(sub)
        assert.lengthOf(drain6, 0, "emit is gated on options.events and never looks the service up")
      })
    )
  })

  it.layer(
    Layer.mergeAll(
      explodingEventsLayer,
      ConfigFile.layer(AppConfig, {
        schema: AppShape,
        codec: JsonCodec,
        resolvers: [ConfigResolver.explicitPath("/app/.apprc")],
        strategy: MergeStrategy.firstMatch<AppShape>(),
        events: ConfigEvents
      }).pipe(Layer.provide(Layer.mergeAll(MemoryFileSystem.layerWith({ "/app/.apprc": `{"port":8080}` }), Path.layer)))
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "a structurally invalid consumer-supplied hub never fails a config load",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, AppConfig> {
        const cfg = yield* AppConfig
        const value = yield* cfg.load
        assert.strictEqual(value.port, 8080, "PubSub.publish throws reading the fake hub, and catchDefect absorbs it")
      })
    )
  })
})
