/**
 * Property tests for shared internal schemas and pure lockfile parsing helpers.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { ImporterDependency } from "@beep/lockfiles/ImporterDependency"
import { LockfileImporter } from "@beep/lockfiles/LockfileImporter"
import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
import { withStatics } from "@beep/schema/SchemaUtils"

import {
  ContentFailure,
  extractWorkspaceDeps,
  FramingFailure,
  FramingReason,
  importerDependencies,
  LockfileFields,
  ParseFailure,
  PeerDeclarations,
  peerDeclarations,
  splitNameVersion,
  splitPeerSuffix,
  WorkspaceEntry
} from "../../src/internal/shared.ts"
import { defaultRuns, roundTrips } from "../support/fcRuns.ts"

roundTrips("PeerDeclarations", PeerDeclarations)
roundTrips("FramingReason", FramingReason)
roundTrips("ContentFailure", ContentFailure)
roundTrips("FramingFailure", FramingFailure)
roundTrips("ParseFailure", ParseFailure)
roundTrips("WorkspaceEntry", WorkspaceEntry)

const reclassifyDependency = (dep: ImporterDependency): ImporterDependency =>
  ImporterDependency.make({
    name: dep.name,
    specifier: Result.getOrThrowWith(
      DependencySpecifier.FromString.decodeResult(dep.specifier.raw).pipe(
        Result.orElse(() => DependencySpecifier.FromString.decodeResult("*"))
      ),
      (error) => error
    ),
    ...O.getSomesStruct({
      version: O.fromUndefinedOr(dep.version),
      peerSuffix: O.fromUndefinedOr(dep.peerSuffix)
    }),
    depType: dep.depType
  })

const reclassifyImporter = (importer: LockfileImporter): LockfileImporter =>
  LockfileImporter.make({
    path: importer.path,
    dependencies: A.map(importer.dependencies, reclassifyDependency),
    ...O.getSomesStruct({
      name: O.fromUndefinedOr(importer.name),
      version: O.fromUndefinedOr(importer.version)
    })
  })

const withSpecifiersReclassified = (value: LockfileFields): LockfileFields =>
  LockfileFields.make({
    lockfileVersion: value.lockfileVersion,
    packages: value.packages,
    workspaceDependencies: value.workspaceDependencies,
    importers: A.map(value.importers, reclassifyImporter),
    ...O.getSomesStruct({
      extension: O.fromUndefinedOr(value.extension)
    })
  })

it.effect.prop(
  "LockfileFields with specifiers reclassified from their raw text round-trip and preserve the normalized bundle",
  [Arbitrary.schema(LockfileFields).pipe(Arbitrary.map(withSpecifiersReclassified))],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* LockfileFields.encodeEffect(value)
    const decoded = yield* LockfileFields.decodeEffect(encoded)
    assertTrue(
      LockfileFields.equivalence(decoded, value),
      "the native ClassifiedSpecifier arbitrary pairs a tag with an unrelated raw, so the raw is reclassified first"
    )
    const reencoded = yield* LockfileFields.encodeEffect(decoded)
    assert.deepStrictEqual(reencoded, encoded)
  }),
  defaultRuns
)

it.effect.prop(
  "peer suffix splitting is lossless and its plain projection is idempotent",
  [Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([text]): Effect.fn.Return<void> {
    const parsed = splitPeerSuffix(text)
    const joined = O.match(O.fromUndefinedOr(parsed.peerSuffix), {
      onNone: () => parsed.plain,
      onSome: (suffix) => `${parsed.plain}${suffix}`
    })
    assert.strictEqual(joined, text)
    assert.deepStrictEqual(splitPeerSuffix(joined), parsed)
    assert.deepStrictEqual(splitPeerSuffix(parsed.plain), { plain: parsed.plain })
  }),
  defaultRuns
)

it.effect.prop(
  "name-version splitting preserves every recorded character and reparses identically",
  [
    Arbitrary.schema(
      S.Struct({
        // literal-case: npm package names are lowercase by registry convention.
        name: S.Literals(["effect", "@scope/lib"]),
        version: S.String
      })
    )
  ],
  Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void> {
    const text = `${sample.name}@${sample.version}`
    const parsed = splitNameVersion(text)
    assert.deepStrictEqual(parsed, O.some(sample))
    assert.deepStrictEqual(
      O.flatMap(parsed, (split) => splitNameVersion(`${split.name}@${split.version}`)),
      parsed
    )
  }),
  defaultRuns
)

const sectionsArbitrary = Arbitrary.schema(
  S.Struct({
    dependencies: S.Record(
      // literal-case: npm package names are lowercase by registry convention.
      S.Literals(["lib", "external"]),
      // literal-case: npm package.json dependency specifier strings.
      S.Literals(["workspace:*", "^1.0.0", "link:../lib"])
    )
  })
)

const SectionsJson = S.fromJsonString(
  S.Struct({
    dependencies: S.Record(
      // literal-case: npm package names are lowercase by registry convention.
      S.Literals(["lib", "external"]),
      // literal-case: npm package.json dependency specifier strings.
      S.Literals(["workspace:*", "^1.0.0", "link:../lib"])
    )
  })
).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

it.effect.prop(
  "importer and workspace-edge extraction retain section, name and specifier through serialization",
  [sectionsArbitrary],
  Effect.fnUntraced(function* ([sections]): Effect.fn.Return<void, S.SchemaError> {
    const text = yield* SectionsJson.encodeEffect(sections)
    const read = yield* SectionsJson.decodeEffect(text)
    const reencoded = yield* SectionsJson.encodeEffect(read)
    assert.strictEqual(reencoded, text)
    const dependencies = importerDependencies(sections, (specifier) => ({ specifier }))
    assert.deepStrictEqual(
      importerDependencies(read, (specifier) => ({ specifier })),
      dependencies
    )
    assert.deepStrictEqual(
      A.map(dependencies, (dep) => [dep.name, dep.specifier.raw, dep.depType]),
      A.map(R.toEntries(sections.dependencies), ([name, specifier]) => [name, specifier, "dependencies"])
    )
    const names = HashSet.fromIterable(["app", "lib"])
    const extract = (entry: WorkspaceEntry.Encoded) =>
      extractWorkspaceDeps(MutableHashMap.fromIterable([["app", entry]]), names)
    assert.deepStrictEqual(extract(read), extract(sections))
    assert.deepStrictEqual(
      A.map(extract(read), (edge) => [edge.from, edge.to, edge.constraint]),
      A.map(
        A.filter(R.toEntries(sections.dependencies), ([name]) => name === "lib"),
        ([name, specifier]) => ["app", name, specifier]
      )
    )
  }),
  defaultRuns
)

it.effect.prop(
  "peer declaration normalization is idempotent and retains declarations and optional flags",
  [Arbitrary.schema(PeerDeclarations)],
  Effect.fnUntraced(function* ([peers]): Effect.fn.Return<void> {
    const normalized = peerDeclarations(peers.peerDependencies, peers.peerDependenciesMeta, undefined)
    assert.deepStrictEqual(normalized, peers)
    assert.deepStrictEqual(
      peerDeclarations(normalized.peerDependencies, normalized.peerDependenciesMeta, undefined),
      normalized
    )
  }),
  defaultRuns
)
