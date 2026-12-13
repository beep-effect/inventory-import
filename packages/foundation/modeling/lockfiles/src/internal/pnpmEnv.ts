/**
 * Internal readers for the env preamble document pnpm writes ahead of a `pnpm-lock.yaml`: pinned package manager and
 * config dependency integrities.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
import { withStatics } from "@beep/schema/SchemaUtils"

import { ConfigDependencyLock } from "../ConfigDependencyLock.schema.ts"
import { PackageManagerLock } from "../PackageManagerLock.schema.ts"
import { splitPnpmStream } from "./documents.ts"
import { $I } from "./identity.ts"
import type { ParseFailure } from "./shared.ts"
import { PackageResolution, gatePnpmVersion, validationFailure } from "./shared.ts"

class PnpmEnvPreambleError extends S.TaggedError<PnpmEnvPreambleError, { readonly brand: unique symbol }>(
  $I.id("PnpmEnvPreambleError")
)(
  "PnpmEnvPreambleError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "The env preamble's unaccounted dependency or integrity claim."
      })
    )
  },
  {
    description:
      "A located, well-formed env preamble whose recorded dependency its packages section cannot account for; a validation failure, not a framing one."
  }
) {}

const PnpmEnvImporterDeps = S.optionalKey(
  S.Record(
    S.String,
    S.Struct({
      specifier: S.String.pipe(
        S.annotateKey({
          description: "The dependency specifier recorded verbatim by pnpm."
        })
      ),
      version: S.String.pipe(
        S.annotateKey({
          description: "The resolved version used to locate the dependency's package entry."
        })
      )
    })
  )
).pipe(
  $I.annotate("PnpmEnvImporterDeps", {
    description: "Optional env importer dependencies keyed by package name, preserving pnpm's raw declarations."
  })
)

class PnpmEnvRaw extends S.Opaque<PnpmEnvRaw, { readonly brand: unique symbol }>()(
  S.Struct({
    importers: S.optionalKey(
      S.Record(
        S.String,
        S.Struct({
          packageManagerDependencies: PnpmEnvImporterDeps.pipe(
            S.annotateKey({
              description: "Package managers pinned by this importer."
            })
          ),
          configDependencies: PnpmEnvImporterDeps.pipe(
            S.annotateKey({
              description: "Configuration dependencies recorded by this importer."
            })
          )
        })
      )
    ).pipe(
      S.annotateKey({
        description: "Env importers keyed by workspace-relative path; the root importer is '.'."
      })
    ),
    packages: S.optionalKey(
      S.Record(
        S.String,
        S.Struct({
          resolution: S.optionalKey(PackageResolution).pipe(
            S.annotateKey({
              description: "The package resolution metadata recorded by pnpm."
            })
          )
        })
      )
    ).pipe(
      S.annotateKey({
        description: "Env package entries keyed by package name and resolved version."
      })
    ),
    snapshots: S.optionalKey(
      S.Record(
        S.String,
        S.Struct({
          optionalDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
            S.annotateKey({
              description: "Optional dependency versions keyed by name, including pnpm's native platform packages."
            })
          )
        })
      )
    ).pipe(
      S.annotateKey({
        description: "Env dependency snapshots keyed by package name and resolved version."
      })
    )
  }).pipe(
    $I.annotate("PnpmEnvRaw", {
      description:
        "The permissive env preamble boundary shape shared by the pnpm package-manager and config-dependency readers."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(PnpmEnvRaw)
}

const PNPM = "pnpm"
const ROOT_IMPORTER = "."

const PnpmEnvJsonString = S.fromJsonString(S.String).pipe(
  $I.annotate("PnpmEnvJsonString", {
    description: "A JSON-quoted string used to name env preamble keys exactly in validation messages."
  }),
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

const own = <V>(input: {
  readonly record: Readonly<Record<string, V>> | undefined
  readonly key: string
}): O.Option<V> => O.flatMap(O.fromUndefinedOr(input.record), R.get(input.key))

const quoted = (key: string): Effect.Effect<string, ParseFailure> =>
  PnpmEnvJsonString.encodeEffect(key).pipe(Effect.mapError(validationFailure))

const unaccounted = (message: string): ParseFailure =>
  validationFailure(PnpmEnvPreambleError.make({ message: `pnpm-lock.yaml env preamble: ${message}` }))

const integrityOf = Effect.fnUntraced(function* (input: {
  readonly raw: PnpmEnvRaw
  readonly key: string
}): Effect.fn.Return<string, ParseFailure> {
  const integrityOption = O.flatMap(own({ record: input.raw.packages, key: input.key }), (pkg) =>
    O.fromUndefinedOr(pkg.resolution?.integrity)
  )
  if (O.isNone(integrityOption)) {
    return yield* Effect.fail(unaccounted(`packages[${yield* quoted(input.key)}] records no resolution.integrity`))
  }
  const integrity = integrityOption.value
  if (!IntegrityHash.isSri(integrity)) {
    return yield* Effect.fail(
      unaccounted(`packages[${yield* quoted(input.key)}].resolution.integrity is not an SRI integrity string`)
    )
  }
  return integrity
})

const recordedIntegrity = (input: {
  readonly raw: PnpmEnvRaw
  readonly subject: string
  readonly name: string
  readonly version: string
}): Effect.Effect<string, ParseFailure> =>
  Str.isEmpty(input.version)
    ? Effect.fail(unaccounted(`${input.subject} is recorded with an empty version`))
    : integrityOf({ raw: input.raw, key: `${input.name}@${input.version}` })

const decodePreamble = Effect.fn("PnpmEnvLockfile.decodePreamble")(function* (
  content: string
): Effect.fn.Return<O.Option<PnpmEnvRaw>, ParseFailure> {
  const { preamble } = yield* splitPnpmStream(content)
  if (P.isUndefined(preamble)) return O.none()
  yield* gatePnpmVersion(preamble)
  const decoded = yield* PnpmEnvRaw.decodeUnknownEffect(preamble).pipe(Effect.mapError(validationFailure))
  return O.some(decoded)
})

interface EnvDependency {
  readonly specifier: string
  readonly version: string
}

const rootDeclarations = (input: {
  readonly raw: PnpmEnvRaw
  readonly section: "packageManagerDependencies" | "configDependencies"
}): O.Option<Readonly<Record<string, EnvDependency>>> =>
  O.flatMap(own({ record: input.raw.importers, key: ROOT_IMPORTER }), (importer) =>
    O.fromUndefinedOr(importer[input.section])
  )

/**
 * Read the package manager pinned by a `pnpm-lock.yaml`'s env preamble.
 *
 * **Details**
 *
 * `Option.none()` means the lockfile records no package manager. Every recorded claim that cannot be backed by a
 * `packages` entry, snapshot, and SRI integrity fails typed at validation.
 *
 * **Example** (Read a stream without a manager preamble)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { readPnpmPackageManager } from "./pnpmEnv.ts"
 *
 * readPnpmPackageManager("lockfileVersion: 9\nimporters:\n  .: {}").pipe(Effect.runSync, O.isNone) // => true
 * ```
 *
 * @category converting
 */
export const readPnpmPackageManager = Effect.fn("PnpmEnvLockfile.readPackageManager")(function* (
  content: string
): Effect.fn.Return<O.Option<PackageManagerLock>, ParseFailure> {
  const raw = yield* decodePreamble(content)
  return yield* raw.pipe(
    O.flatMap((preamble) =>
      rootDeclarations({ raw: preamble, section: "packageManagerDependencies" }).pipe(
        O.flatMap((record) => own({ record, key: PNPM })),
        O.map((declared) => packageManagerLock({ raw: preamble, declared }))
      )
    ),
    Effect.transposeOption
  )
})

const packageManagerLock = Effect.fnUntraced(function* (input: {
  readonly raw: PnpmEnvRaw
  readonly declared: EnvDependency
}): Effect.fn.Return<PackageManagerLock, ParseFailure> {
  const integrity = yield* recordedIntegrity({
    raw: input.raw,
    subject: PNPM,
    name: PNPM,
    version: input.declared.version
  })
  const key = `${PNPM}@${input.declared.version}`
  const snapshot = own({ record: input.raw.snapshots, key })
  if (O.isNone(snapshot)) return yield* Effect.fail(unaccounted(`snapshots[${yield* quoted(key)}] is missing`))
  const optionalDeps = snapshot.value.optionalDependencies
  const nativeEntries = P.isUndefined(optionalDeps) ? [] : R.toEntries(optionalDeps)
  const natives = yield* Effect.forEach(
    nativeEntries,
    ([name, version]) =>
      Effect.map(integrityOf({ raw: input.raw, key: `${name}@${version}` }), (sri) => [name, sri] as const),
    { concurrency: 1 }
  )
  return PackageManagerLock.make({
    name: PNPM,
    specifier: input.declared.specifier,
    version: input.declared.version,
    integrity,
    nativeIntegrity: R.fromEntries(natives)
  })
})

/**
 * Read the config dependencies recorded by a `pnpm-lock.yaml`'s env preamble, keyed by name, each with the integrity
 * pnpm recorded for it.
 *
 * **Details**
 *
 * Returns an empty `HashMap` when no preamble or no `configDependencies` are recorded. Unaccounted entries fail typed
 * at validation.
 *
 * **Example** (Read a stream without config dependencies)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as HashMap from "effect/HashMap"
 * import { readPnpmConfigDependencies } from "./pnpmEnv.ts"
 *
 * readPnpmConfigDependencies("lockfileVersion: 9\nimporters:\n  .: {}").pipe(Effect.runSync, HashMap.size) // => 0
 * ```
 *
 * @category converting
 */
export const readPnpmConfigDependencies = Effect.fn("PnpmEnvLockfile.readConfigDependencies")(function* (
  content: string
): Effect.fn.Return<HashMap.HashMap<string, ConfigDependencyLock>, ParseFailure> {
  const raw = yield* decodePreamble(content)
  const declared = O.flatMap(raw, (preamble) =>
    O.map(rootDeclarations({ raw: preamble, section: "configDependencies" }), (entries) => [preamble, entries] as const)
  )
  if (O.isNone(declared)) return HashMap.empty()
  const [preamble, entries] = declared.value
  const locks = yield* Effect.forEach(
    R.toEntries(entries),
    ([name, entry]) =>
      Effect.flatMap(quoted(name), (quotedName) =>
        Effect.map(
          recordedIntegrity({
            raw: preamble,
            subject: `config dependency ${quotedName}`,
            name,
            version: entry.version
          }),
          (integrity) =>
            [
              name,
              ConfigDependencyLock.make({ name, specifier: entry.specifier, version: entry.version, integrity })
            ] as const
        )
      ),
    { concurrency: 1 }
  )
  return HashMap.fromIterable(locks)
})
