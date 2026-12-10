/**
 * Property tests for {@link Lockfile}, its error schemas, and dialect rendering idempotency.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { BunExtension } from "@beep/lockfiles/BunExtension"
import { ImporterDependency } from "@beep/lockfiles/ImporterDependency"
import { Lockfile, LockfileFramingError, LockfileParseError } from "@beep/lockfiles/Lockfile"
import { LockfileFormat } from "@beep/lockfiles/LockfileFormat"
import { LockfileImporter } from "@beep/lockfiles/LockfileImporter"
import { PnpmExtension } from "@beep/lockfiles/PnpmExtension"
import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
import { withStatics } from "@beep/schema/SchemaUtils"
import { Yaml } from "@beep/yaml/Yaml"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

const withSpecifierReclassified = (dependency: ImporterDependency): ImporterDependency =>
  ImporterDependency.make({
    name: dependency.name,
    specifier: Result.getOrThrowWith(
      DependencySpecifier.FromString.decodeResult(dependency.specifier.raw).pipe(
        Result.orElse(() => DependencySpecifier.FromString.decodeResult("^1.0.0"))
      ),
      (error) => error
    ),
    ...O.getSomesStruct({
      version: O.fromUndefinedOr(dependency.version),
      peerSuffix: O.fromUndefinedOr(dependency.peerSuffix)
    }),
    depType: dependency.depType
  })

const canonicalImporter = (importer: LockfileImporter): LockfileImporter =>
  LockfileImporter.make({
    path: importer.path,
    dependencies: A.map(importer.dependencies, withSpecifierReclassified),
    ...O.getSomesStruct({
      name: O.fromUndefinedOr(importer.name),
      version: O.fromUndefinedOr(importer.version)
    })
  })

const canonicalLockfile = (value: Lockfile): Lockfile =>
  Lockfile.make({
    format: value.format,
    lockfileVersion: value.lockfileVersion,
    packages: value.packages,
    workspaceDependencies: value.workspaceDependencies,
    importers: A.map(value.importers, canonicalImporter),
    ...O.getSomesStruct({
      extension: O.fromUndefinedOr(value.extension)
    })
  })

it.effect.prop(
  "Lockfile: values with specifiers reclassified from their raw text round-trip and preserve the model",
  [Arbitrary.schema(Lockfile).pipe(Arbitrary.map(canonicalLockfile))],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* Lockfile.encodeEffect(value)
    const decoded = yield* Lockfile.decodeEffect(encoded)
    assertTrue(
      Lockfile.equivalence(decoded, value),
      "schema derivation pairs a specifier tag with an unrelated raw, so the raw is reclassified first"
    )
    const reencoded = yield* Lockfile.encodeEffect(decoded)
    assert.deepStrictEqual(reencoded, encoded)
  }),
  defaultRuns
)

roundTrips("LockfileParseError", LockfileParseError)
roundTrips("LockfileFramingError", LockfileFramingError)

// literal-case: semantic versions are numeric strings rather than PascalCase identifiers.
const Version = S.Literals(["1.0.0", "2.3.4", "4.0.0-beta.1"])
const parserSampleArbitrary = Arbitrary.schema(
  S.Struct({
    version: Version,
    // literal-case: npm package names are lowercase by registry convention.
    trusted: S.Array(S.Literals(["effect", "typescript"])),
    override: Version
  })
)

const JsonText = S.fromJsonString(S.Unknown).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

const buildSampleDocument = (input: {
  readonly format: LockfileFormat
  readonly sample: { readonly version: string; readonly trusted: ReadonlyArray<string>; readonly override: string }
}): unknown => {
  const documents: Record<LockfileFormat, unknown> = {
    npm: { lockfileVersion: 3, packages: { "node_modules/effect": { version: input.sample.version } } },
    bun: {
      lockfileVersion: 1,
      workspaces: {},
      packages: { effect: [`effect@${input.sample.version}`, "", {}] },
      trustedDependencies: input.sample.trusted,
      overrides: { effect: input.sample.override }
    },
    pnpm: {
      lockfileVersion: "9.0",
      importers: { ".": {} },
      packages: { [`effect@${input.sample.version}`]: {} },
      snapshots: { [`effect@${input.sample.version}`]: {} },
      overrides: { effect: input.sample.override }
    },
    yarn: {
      __metadata: { version: 8 },
      [`effect@npm:${input.sample.version}`]: {
        version: input.sample.version,
        resolution: `effect@npm:${input.sample.version}`
      }
    }
  }
  return documents[input.format]
}

const assertFormatExtension = (input: {
  readonly format: LockfileFormat
  readonly parsed: Lockfile
  readonly sample: { readonly trusted: ReadonlyArray<string>; readonly override: string }
}): void => {
  if (input.format === "bun") {
    assert.deepStrictEqual(
      input.parsed.extension,
      BunExtension.make({ trustedDependencies: input.sample.trusted, overrides: { effect: input.sample.override } })
    )
    return
  }
  if (input.format === "pnpm") {
    assert.deepStrictEqual(input.parsed.extension, PnpmExtension.make({ overrides: { effect: input.sample.override } }))
  }
}

for (const format of LockfileFormat.literals) {
  const isJsonDialect = format === "npm" || format === "bun"
  it.effect.prop(
    `${format}: document rendering is idempotent and reparsing preserves packages and extensions`,
    [parserSampleArbitrary],
    Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, unknown> {
      const document = buildSampleDocument({ format, sample })
      const renderDialect = isJsonDialect ? JsonText.encodeEffect : Yaml.stringify
      const readDialect = isJsonDialect ? JsonText.decodeEffect : Yaml.parse
      const text = yield* renderDialect(document)
      const parsed = yield* Lockfile.parse(text, { format })
      const reread = yield* readDialect(text)
      const canonical = yield* renderDialect(reread)
      const rereadCanonical = yield* readDialect(canonical)
      const rerendered = yield* renderDialect(rereadCanonical)
      assert.strictEqual(
        rerendered,
        canonical,
        "no lockfile formatter exists, so the dialect codec re-renders the raw document"
      )
      const reparsed = yield* Lockfile.parse(canonical, { format })
      assertTrue(
        Lockfile.equivalence(reparsed, parsed),
        "the re-rendered dialect document keeps its own framing and reparses to the same model"
      )
      assert.deepStrictEqual(
        A.map(parsed.packagesNamed("effect"), (pkg) => pkg.version),
        [sample.version]
      )
      assertFormatExtension({ format, parsed, sample })
    }),
    defaultRuns
  )
}
