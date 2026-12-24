/**
 * Versioned, forward-only migrations for config documents: `ConfigMigration.make` wraps a codec so `parse` reads the
 * document version and applies every newer step in order.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { ConfigCodec, ConfigCodecError } from "./ConfigCodec.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * Which stage of a migration step failed.
 *
 * **Details**
 *
 * Reading the current version, applying a step, or writing the new version back.
 *
 * @see {@link ConfigMigrationPhase.Encoded} for the input alternatives including `"ReadVersion"` and `"Apply"`
 * @category models
 */
export const ConfigMigrationPhase = LiteralKit(["ReadVersion", "Apply", "WriteVersion"]).pipe(
  $I.annotate("ConfigMigrationPhase", { description: "Which stage of a migration step failed." })
)

export type ConfigMigrationPhase = typeof ConfigMigrationPhase.Type

export declare namespace ConfigMigrationPhase {
  /**
   * `ConfigMigrationPhase` as it is encoded.
   *
   * @see {@link ConfigMigrationPhase} for the schema that distinguishes the cases including `"ReadVersion"` and `"Apply"`
   * @category models
   */
  export type Encoded = "ReadVersion" | "Apply" | "WriteVersion"
}

const phaseWords = ConfigMigrationPhase.match({
  ReadVersion: () => "read-version",
  Apply: () => "apply",
  WriteVersion: () => "write-version"
})

/**
 * Indicates that a versioned config migration failed.
 *
 * **Details**
 *
 * `phase` says where: reading the current version, applying a step, or writing the new version back. `version` is the
 * target version of the step that failed (`0` when reading the version failed) and `migration` its name (empty when
 * reading the version failed). `cause` preserves the underlying failure by identity when the failing step signals
 * recoverable failure with `Effect.fail`.
 *
 * **Example** (Inspect the failed migration phase)
 *
 * ```ts
 * import { ConfigMigrationError } from "@beep/config-file/ConfigMigration"
 *
 * const error = ConfigMigrationError.make({
 *   version: 2,
 *   migration: "rename-host",
 *   phase: "Apply",
 *   cause: "Invalid config"
 * })
 * error.message // => 'Migration "rename-host" (v2) failed during apply'
 * ConfigMigrationError.make({ version: 0, migration: "", phase: "ReadVersion", cause: "no version" }).message
 * // => "Failed to read the config version"
 * ```
 *
 * @see {@link ConfigMigrationError.Encoded} for fields such as `_tag` and `version`
 * @see {@link ConfigMigrationPhase} for the stages at which a migration can fail
 * @category errors
 */
export class ConfigMigrationError extends S.TaggedError<ConfigMigrationError, { readonly brand: unique symbol }>(
  $I.id("ConfigMigrationError")
)(
  "ConfigMigrationError",
  {
    version: S.declare(P.isNumber)
      .annotate({
        toCodecArbitrary: () => new SchemaAST.Link(S.Finite.ast, SchemaTransformation.passthrough())
      })
      .pipe(
        S.annotateKey({
          description: "The target version of the step that failed. `0` when reading the version failed."
        })
      ),
    migration: S.String.pipe(
      S.annotateKey({ description: "The name of the step that failed; empty when reading the version failed." })
    ),
    phase: ConfigMigrationPhase.pipe(S.annotateKey({ description: "Which stage of a migration step failed." })),
    cause: S.Defect().pipe(S.annotateKey({ description: "The underlying failure, preserved structurally." }))
  },
  { description: "Indicates that a versioned config migration failed." }
) {
  static readonly is = S.is(ConfigMigrationError)
  static readonly decodeEffect = S.decodeEffect(ConfigMigrationError)
  static readonly encodeEffect = S.encodeEffect(ConfigMigrationError)
  static readonly equivalence = S.toEquivalence(ConfigMigrationError)

  /**
   * Describes a version-read failure or identifies the step and phase that failed.
   *
   * @category formatting
   */
  override get message(): string {
    return ConfigMigrationPhase.is.ReadVersion(this.phase)
      ? "Failed to read the config version"
      : `Migration "${this.migration}" (v${this.version}) failed during ${phaseWords(this.phase)}`
  }
}

export declare namespace ConfigMigrationError {
  /**
   * `ConfigMigrationError` as it is encoded.
   *
   * @see {@link ConfigMigrationError} for the schema that checks fields such as `_tag` and `version`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConfigMigrationError"
    readonly version: number
    readonly migration: string
    readonly phase: ConfigMigrationPhase.Encoded
    readonly cause: S.Json
  }
}

/**
 * A single versioned migration step.
 *
 * **Details**
 *
 * `name` labels the step, and is carried on {@link ConfigMigrationError} when it fails. `version` is the version the
 * step migrates the config to; steps run in ascending order. `up` transforms the parsed config; signal recoverable
 * failure with `Effect.fail`.
 *
 * **Gotchas**
 *
 * Steps are forward-only: there is no reverse migration.
 *
 * A synchronous `throw` from `up`, or from a {@link VersionAccess} accessor, is a programmer bug rather than a data
 * condition. It stays a defect whether it is raised while building the effect or while running it, so a consumer's
 * `catchTag("ConfigMigrationError")` cannot silently swallow it.
 *
 * @category models
 */
export interface ConfigFileMigration<E = unknown> {
  readonly name: string
  readonly up: (raw: unknown) => Effect.Effect<unknown, E>
  readonly version: number
}

export interface VersionAccess<E = unknown> {
  /** Read the current version from the parsed config. */
  readonly get: (raw: unknown) => Effect.Effect<number, E>
  /** Return the config with `version` written back. */
  readonly set: {
    /**
     * Data-first: the parsed config and the version to write.
     *
     * **Example** (Write version 2 back)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { VersionAccess } from "@beep/config-file/ConfigMigration"
     *
     * const access: VersionAccess<Error> = VersionAccess.default
     * Effect.runSync(access.set({ version: 1 }, 2)) // => { version: 2 }
     * ```
     */
    (raw: unknown, version: number): Effect.Effect<unknown, E>
    /**
     * Data-last: the version first, giving a function of the parsed config.
     *
     * **Example** (Write version 2 back in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { VersionAccess } from "@beep/config-file/ConfigMigration"
     *
     * const access: VersionAccess<Error> = VersionAccess.default
     * Effect.runSync(access.set(2)({ version: 1 })) // => { version: 2 }
     * ```
     */
    (version: number): (raw: unknown) => Effect.Effect<unknown, E>
  }
}

/** The default version reader could not read a numeric top-level `version` from the parsed config. */
class VersionAccessError extends S.TaggedError<VersionAccessError, { readonly brand: unique symbol }>(
  $I.id("VersionAccessError")
)(
  "VersionAccessError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description:
          "Why the parsed config cannot supply its current version: it is not an object or lacks a numeric `version`"
      })
    )
  },
  { description: "The default version reader could not read a numeric top-level `version` from the parsed config" }
) {
  override readonly name = "Error"
}

const setDefaultVersion: VersionAccess<VersionAccessError>["set"] = dual(
  2,
  (raw: unknown, version: number): Effect.Effect<unknown> =>
    Effect.succeed({
      ...(P.isObjectKeyword(raw) ? raw : P.isString(raw) && Str.isNonEmpty(raw) ? Str.split(raw, "") : {}),
      version
    })
)

const getDefaultVersion = (raw: unknown): Effect.Effect<number, VersionAccessError> => {
  if (!P.isObjectOrArray(raw)) return Effect.fail(VersionAccessError.make({ message: "config is not an object" }))
  return P.hasProperty(raw, "version") && P.isNumber(raw.version)
    ? Effect.succeed(raw.version)
    : Effect.fail(VersionAccessError.make({ message: "version field is missing or not a number" }))
}

const defaultVersionAccess: VersionAccess<VersionAccessError> = { get: getDefaultVersion, set: setDefaultVersion }

/**
 * The version accessors: `default` reads and writes a top-level `version` field.
 *
 * **Details**
 *
 * A version access says how the version number is read from and written to the parsed config.
 *
 * **Example** (Read the default top-level version)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { VersionAccess } from "@beep/config-file/ConfigMigration"
 *
 * Effect.runSync(VersionAccess.default.get({ version: 2 })) // => 2
 * ```
 *
 * @category constants
 */
export const VersionAccess = { default: defaultVersionAccess } as const

/**
 * Options for `ConfigMigration.make`.
 *
 * **Details**
 *
 * `codec` is the codec being wrapped, `migrations` the steps (they run in ascending `version` order), and
 * `versionAccess` how the version is read and written: `VersionAccess.default`, a top-level `version` field, when left
 * out.
 *
 * @category models
 */
export interface ConfigMigrationOptions<EM = unknown, EV = unknown> {
  readonly codec: ConfigCodec
  readonly migrations: ReadonlyArray<ConfigFileMigration<EM>>
  readonly versionAccess?: VersionAccess<EV>
}

/** One phase of a migration, and the step it belongs to. */
interface PhaseRun<A, E> {
  readonly phase: ConfigMigrationPhase
  readonly version: number
  readonly name: string
  readonly run: () => Effect.Effect<A, E>
}

/** Runs one phase, a throw while building its effect staying a defect, and names its failure. */
const runPhase = <A, E>(step: PhaseRun<A, E>): Effect.Effect<A, ConfigMigrationError> =>
  Effect.suspend(step.run).pipe(
    Effect.mapError((cause) =>
      ConfigMigrationError.make({ version: step.version, migration: step.name, phase: step.phase, cause })
    )
  )

const make: (options: ConfigMigrationOptions) => ConfigCodec<ConfigCodecError | ConfigMigrationError> = <EM, EV>(
  options: ConfigMigrationOptions<EM, EV>
): ConfigCodec<ConfigCodecError | ConfigMigrationError> => {
  const given = O.fromUndefinedOr(options.versionAccess)
  const access: VersionAccess<EV | VersionAccessError> = O.isSome(given) ? given.value : VersionAccess.default
  const sorted = A.sort(
    options.migrations,
    Order.mapInput(Order.Number, (migration: ConfigFileMigration<EM>) => migration.version)
  )

  const migrateStep =
    (migration: ConfigFileMigration<EM>) =>
    (parsed: unknown): Effect.Effect<unknown, ConfigMigrationError> =>
      runPhase({
        phase: "Apply",
        version: migration.version,
        name: migration.name,
        run: () => migration.up(parsed)
      }).pipe(
        Effect.flatMap((applied) =>
          runPhase({
            phase: "WriteVersion",
            version: migration.version,
            name: migration.name,
            run: () => access.set(applied, migration.version)
          })
        )
      )

  return {
    name: options.codec.name,
    stringify: options.codec.stringify,
    parse: Effect.fn("ConfigMigration.parse")(function* (
      raw: string
    ): Effect.fn.Return<unknown, ConfigCodecError | ConfigMigrationError> {
      const parsed = yield* options.codec.parse(raw)
      if (A.isReadonlyArrayEmpty(sorted)) return parsed

      const current = yield* runPhase({ phase: "ReadVersion", version: 0, name: "", run: () => access.get(parsed) })

      return yield* Effect.reduce(
        A.filter(sorted, (migration) => migration.version > current),
        () => parsed,
        (migrated, migration) => migrateStep(migration)(migrated)
      )
    })
  }
}

/**
 * Versioned migration support for config codecs: `make` wraps a codec so that parsed content is brought up to the
 * latest version.
 *
 * **Details**
 *
 * The returned codec's error channel widens to include {@link ConfigMigrationError} rather than flattening migration
 * failures into the inner codec's error: the reason the `ConfigCodec` seam is generic in its error type.
 *
 * **Example** (Migrate a hostname field)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * import { ConfigMigration } from "@beep/config-file/ConfigMigration"
 * import { JsonCodec } from "@beep/config-file/JsonCodec"
 *
 * const codec = ConfigMigration.make({
 *   codec: JsonCodec,
 *   migrations: [
 *     {
 *       version: 2,
 *       name: "rename-host",
 *       up: (raw) =>
 *         S.decodeUnknownEffect(S.Record(S.String, S.Unknown))(raw).pipe(
 *           Effect.map((doc) => ({ ...doc, host: doc.hostname }))
 *         )
 *     }
 *   ]
 * })
 * Effect.runSync(codec.parse('{"version":1,"hostname":"localhost"}'))
 * // => { version: 2, hostname: "localhost", host: "localhost" }
 * ```
 *
 * @category constructors
 */
export const ConfigMigration = { make } as const
