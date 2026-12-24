/**
 * The bridge from a loaded config document to Effect's `ConfigProvider`, so `Config` accessors can read the file
 * beneath the ambient provider.
 *
 * @packageDocumentation
 */

import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { ConfigFileShape, ConfigLoadError } from "./ConfigFile.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Expose a loaded, merged, schema-validated document as a `ConfigProvider`, so it can be read through
 * `Config.String("port")` and layered beneath other providers.
 *
 * **Details**
 *
 * Strictly additive, and in its own module so it never becomes a required import. The schema-validated whole-document
 * `load` remains the primary API: `Config` has no whole-document story, and this function is the bridge, not a
 * replacement.
 *
 * **Gotchas**
 *
 * Three properties, in order of how easy they are to lose:
 *
 * 1. A missing file is a failure, not an empty provider. The `ConfigFileNotFoundError` propagates. Handing back an
 *    empty provider would silently turn every later `Config` read into "not found".
 * 2. Nested keys are structural, not dotted. `fromUnknown` descends one path segment at a time, so `{ db: { host } }` is
 *    reached with `Config.nested(Config.String("host"), "db")`, never `Config.String("db.host")`, which is looked up as
 *    a single literal key and fails.
 * 3. The decoded value is handed over as-is. `fromUnknown` descends by own property, and a `Schema.Class` instance
 *    carries its fields as own properties, so no encoding step is required. Leaves are therefore read in their decoded
 *    form, and a field whose decoded type is not a JSON primitive is exposed structurally. A `Date` has no own
 *    enumerable properties, so it descends as an empty record and reports the same `ConfigError` as a missing key. An
 *    `Option.some` descends as a record carrying Effect's internal `value` property, and an `Option.none` reads as
 *    absent. None of this is a supported way to read such a field: `load` is the API designed to carry it.
 *
 * Descent by own property is also why a prototype getter and `__proto__` are both unreachable through the returned
 * provider.
 *
 * **Example** (Use file configuration as an environment fallback)
 *
 * ```ts
 * import * as ConfigProvider from "effect/ConfigProvider"
 * import * as Effect from "effect/Effect"
 *
 * import { ConfigFile } from "@beep/config-file/ConfigFile"
 * import { asConfigProvider } from "@beep/config-file/ConfigProvider"
 *
 * class AppConfig extends ConfigFile.Service<AppConfig, { readonly port: string }>()("app/Config") {}
 * const program = Effect.flatMap(AppConfig, (config) =>
 *   Effect.map(asConfigProvider(config), (fileProvider) => ConfigProvider.orElse(ConfigProvider.fromEnv(), fileProvider))
 * )
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category converting
 */
export const asConfigProvider = <A>(
  service: ConfigFileShape<A>
): Effect.Effect<ConfigProvider.ConfigProvider, ConfigLoadError> =>
  Effect.map(service.load, (value) => ConfigProvider.fromUnknown(value))

/**
 * Options for `layerConfigProvider`.
 *
 * **Details**
 *
 * `asPrimary` makes the config file the primary source, consulted before the ambient provider rather than after it.
 * Left out, it is `false`, the precedence almost every application wants: an environment variable overrides the file
 * it was deployed with.
 *
 * **Example** (Make the file the primary source)
 *
 * ```ts
 * import { LayerConfigProviderOptions } from "@beep/config-file/ConfigProvider"
 *
 * LayerConfigProviderOptions.make({ asPrimary: true }).asPrimary // => true
 * ```
 *
 * @see {@link LayerConfigProviderOptions.Encoded} for the `asPrimary` field
 * @category models
 */
export class LayerConfigProviderOptions extends S.Opaque<
  LayerConfigProviderOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    asPrimary: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Make the config file the primary source, consulted before the ambient provider."
      })
    )
  }).pipe($I.annotate("LayerConfigProviderOptions", { description: "Options for `layerConfigProvider`." }))
) {
  static readonly is = S.is(LayerConfigProviderOptions)
}

export declare namespace LayerConfigProviderOptions {
  /**
   * `LayerConfigProviderOptions` as it is encoded.
   *
   * @see {@link LayerConfigProviderOptions} for the schema that checks the `asPrimary` field
   * @category models
   */
  export interface Encoded {
    readonly asPrimary?: boolean
  }
}

/**
 * Install a loaded config document as a fallback beneath the ambient `ConfigProvider`, so `Config` accessors read the
 * environment first and the file second.
 *
 * **Details**
 *
 * This layer composes beneath the ambient `ConfigProvider` (a `Context.Reference`), so a consumer supplying
 * `ConfigProvider.layer(...)` controls precedence explicitly: whatever that provider resolves wins, and the config file
 * supplies whatever it lacks. That reference's own default is `ConfigProvider.fromEnv()`.
 *
 * The load happens when the layer is built, and a `ConfigFileNotFoundError` surfaces in the layer's error channel
 * rather than degrading to an empty provider, the same honesty `asConfigProvider` keeps.
 *
 * @category layers
 */
export const layerConfigProvider: {
  /**
   * Data-last: the options first, the service key after.
   *
   * **Example** (Make the file the primary source)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as S from "effect/Schema"
   *
   * import { ConfigFile } from "@beep/config-file/ConfigFile"
   * import { layerConfigProvider } from "@beep/config-file/ConfigProvider"
   * import { JsonCodec } from "@beep/config-file/JsonCodec"
   * import { MergeStrategy } from "@beep/config-file/MergeStrategy"
   *
   * const AppShape = S.Struct({ port: S.String })
   * class AppConfig extends ConfigFile.Service<AppConfig, typeof AppShape.Type>()("app/Config") {}
   * const AppConfigLive = ConfigFile.layer(AppConfig, {
   *   schema: AppShape,
   *   codec: JsonCodec,
   *   resolvers: [],
   *   strategy: MergeStrategy.firstMatch<typeof AppShape.Type>()
   * })
   * const provided = AppConfig.pipe(layerConfigProvider({ asPrimary: true }), Layer.provide(AppConfigLive))
   * Layer.isLayer(provided) // => true
   * ```
   */
  (
    options?: LayerConfigProviderOptions.Encoded
  ): <Self, A>(tag: Context.Key<Self, ConfigFileShape<A>>) => Layer.Layer<never, ConfigLoadError, Self>
  /**
   * Data-first: the service key and the options.
   *
   * **Example** (Provide a config service to the fallback provider layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as S from "effect/Schema"
   *
   * import { ConfigFile } from "@beep/config-file/ConfigFile"
   * import { layerConfigProvider } from "@beep/config-file/ConfigProvider"
   * import { JsonCodec } from "@beep/config-file/JsonCodec"
   * import { MergeStrategy } from "@beep/config-file/MergeStrategy"
   *
   * const AppShape = S.Struct({ port: S.String })
   * class AppConfig extends ConfigFile.Service<AppConfig, typeof AppShape.Type>()("app/Config") {}
   * const AppConfigLive = ConfigFile.layer(AppConfig, {
   *   schema: AppShape,
   *   codec: JsonCodec,
   *   resolvers: [],
   *   strategy: MergeStrategy.firstMatch<typeof AppShape.Type>()
   * })
   * const provided = layerConfigProvider(AppConfig, { asPrimary: false }).pipe(Layer.provide(AppConfigLive))
   * Layer.isLayer(provided) // => true
   * ```
   */
  <Self, A>(
    tag: Context.Key<Self, ConfigFileShape<A>>,
    options?: LayerConfigProviderOptions.Encoded
  ): Layer.Layer<never, ConfigLoadError, Self>
} = dual(
  (args) => Context.isKey(args[0]),
  <Self, A>(
    tag: Context.Key<Self, ConfigFileShape<A>>,
    options?: LayerConfigProviderOptions.Encoded
  ): Layer.Layer<never, ConfigLoadError, Self> => {
    const provider = Effect.flatMap(tag, asConfigProvider)
    const precedence = O.fromUndefinedOr(options).pipe(
      O.flatMapNullishOr((given) => given.asPrimary),
      O.match({ onNone: () => ({}), onSome: (asPrimary) => ({ asPrimary }) })
    )
    return ConfigProvider.layerAdd(provider, precedence)
  }
)
