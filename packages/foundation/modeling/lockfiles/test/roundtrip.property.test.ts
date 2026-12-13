/**
 * Property tests verifying encode/decode round-trip identity across all lockfile domain models.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ImporterDependency } from "@beep/lockfiles/ImporterDependency"
import { Lockfile } from "@beep/lockfiles/Lockfile"
import { LockfileImporter } from "@beep/lockfiles/LockfileImporter"
import { LockfileIntegrity } from "@beep/lockfiles/LockfileIntegrity"
import { ResolvedPackage } from "@beep/lockfiles/ResolvedPackage"
import { WorkspaceDependency } from "@beep/lockfiles/WorkspaceDependency"
import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
import * as O from "@beep/utils/Option"

const roundTrip = Effect.fnUntraced(function* <SchemaType extends S.Codec<unknown, unknown>>(input: {
  readonly schema: SchemaType
  readonly value: SchemaType["Type"]
}): Effect.fn.Return<void, S.SchemaError> {
  const encoded = yield* S.encodeUnknownEffect(input.schema)(input.value)
  const decoded = yield* S.decodeUnknownEffect(input.schema)(encoded)
  assert.deepStrictEqual(decoded, input.value)
})

const dictionary = <V extends S.Top>(input: {
  readonly keys: ReadonlyArray<string>
  readonly value: V
}): Arbitrary.Arbitrary<Record<string, V["Type"]>> =>
  Arbitrary.schema(
    S.Struct(R.fromEntries(A.map(input.keys, (key) => [key, S.optionalKey(input.value)] as const)))
  ).pipe(
    Arbitrary.map((entries) => {
      assertTrue(S.is(S.Record(S.String, S.toType(input.value)))(entries))
      return Struct.assign({}, entries)
    })
  )

const optional = <SchemaType extends S.Top>(schema: SchemaType): Arbitrary.Arbitrary<O.Option<SchemaType["Type"]>> =>
  Arbitrary.schema(S.Struct({ value: S.optionalKey(schema) })).pipe(
    Arbitrary.map((entries: { readonly value?: SchemaType["Type"] }) => O.fromUndefinedOr(entries.value))
  )

const arrayOf = <Item>(input: {
  readonly item: Arbitrary.Arbitrary<Item>
  readonly maxLength: number
}): Arbitrary.Arbitrary<ReadonlyArray<Item>> =>
  Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: input.maxLength }))).pipe(
    Arbitrary.flatMap((length) => Arbitrary.all(A.makeBy(length, () => input.item)))
  )

// literal-case: SRI, Corepack, and Yarn Berry integrity hash strings.
const Integrity = S.Literals([
  "sha512-LgVTMpQtIopCi79SJeDiP0TfWi5CNEc/L/aRdTh3yIvmZXTnheWpKjSZhnvMl8iXbC1tFg9gdHHDMLoV7CnG+w==",
  "sha1-Zm9vYmFy",
  "sha256-YWJjZGVmZ2g=",
  "sha512.deadbeefcafe",
  "10c0/99a4b0f0e7991796b1e7e3f52dceb9137cae2a9dfc8fc0784a550dc4c558e15a"
])

const specifierArb = Arbitrary.schema(
  // literal-case: npm package.json dependency specifier strings.
  S.Literals([
    "catalog:",
    "catalog:react18",
    "workspace:*",
    "workspace:^1.2.3",
    "^1.0.0",
    "1.2.3",
    "latest",
    "file:../local",
    "npm:lodash@^4.0.0"
  ])
).pipe(Arbitrary.map((s) => Result.getOrThrowWith(DependencySpecifier.FromString.decodeResult(s), (error) => error)))

// literal-case: package.json dependency section names are lowercase camelCase.
const DepField = S.Literals(["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"])

const importerDependencyArb: Arbitrary.Arbitrary<ImporterDependency> = Arbitrary.all({
  // literal-case: npm package names are lowercase by registry convention.
  name: Arbitrary.schema(S.Literals(["lodash", "chalk", "@scope/x", "typescript"])),
  specifier: specifierArb,
  depType: Arbitrary.schema(DepField),
  resolution: optional(
    S.Struct({
      // literal-case: semantic version strings.
      version: S.Literals(["1.0.0", "5.9.3"]),
      peerSuffix: S.optionalKey(
        // literal-case: pnpm peer-dependency key suffixes.
        S.Literals(["(effect@4.0.0-beta.101)", "(ioredis@5.11.1(supports-color@8.1.1))"])
      )
    })
  )
}).pipe(
  Arbitrary.map(({ name, specifier, depType, resolution }) =>
    ImporterDependency.make({
      name,
      specifier,
      depType,
      ...O.getSomesStruct({
        version: O.map(resolution, (r) => r.version),
        peerSuffix: O.flatMap(resolution, (r) => O.fromUndefinedOr(r.peerSuffix))
      })
    })
  )
)

const lockfileImporterArb: Arbitrary.Arbitrary<LockfileImporter> = Arbitrary.all({
  // literal-case: workspace relative POSIX paths.
  path: Arbitrary.schema(S.Literals([".", "packages/core", "packages/utils"])),
  dependencies: arrayOf({ item: importerDependencyArb, maxLength: 3 })
}).pipe(Arbitrary.map((r) => LockfileImporter.make(r)))

const resolvedPackageArb: Arbitrary.Arbitrary<ResolvedPackage> = Arbitrary.all({
  // literal-case: npm package names and workspace relative paths.
  name: Arbitrary.schema(S.Literals(["lodash", "chalk", "packages/core", "@scope/x"])),
  // literal-case: semantic version strings.
  version: Arbitrary.schema(S.Literals(["1.0.0", "0.0.0", "5.6.2"])),
  integrity: optional(Integrity).pipe(Arbitrary.map(O.map((s) => Effect.runSync(IntegrityHash.decodeEffect(s))))),
  isWorkspace: Arbitrary.schema(S.Boolean),
  // literal-case: workspace relative POSIX paths.
  relativePath: optional(S.Literals(["packages/core", "packages/utils"])),
  // literal-case: npm semver range strings.
  dependencies: dictionary({ keys: ["a", "b"], value: S.Literals(["^1.0.0", "2.x"]) }),
  // literal-case: npm semver range strings.
  peerDependencies: dictionary({ keys: ["react", "b"], value: S.Literals(["^18.0.0", "2.x"]) }),
  peerDependenciesMeta: dictionary({ keys: ["react", "b"], value: S.Struct({ optional: S.Boolean }) }),
  // literal-case: resolved lockfile package instance identifiers.
  resolved: dictionary({ keys: ["a", "b"], value: S.Literals(["a@1.0.0", "b@2.0.0"]) }),
  // literal-case: lowercase npm package names.
  unresolvedEdges: Arbitrary.schema(S.Array(S.Literals(["c", "d"])).check(S.isMaxLength(2)))
}).pipe(
  Arbitrary.map((r) =>
    ResolvedPackage.make({
      name: r.name,
      version: r.version,
      instanceId: `${r.name}@${r.version}`,
      isWorkspace: r.isWorkspace,
      dependencies: r.dependencies,
      peerDependencies: r.peerDependencies,
      peerDependenciesMeta: r.peerDependenciesMeta,
      resolved: r.resolved,
      unresolvedEdges: r.unresolvedEdges,
      ...O.getSomesStruct({
        integrity: r.integrity,
        relativePath: r.relativePath
      })
    })
  )
)

const lockfileArb: Arbitrary.Arbitrary<Lockfile> = Arbitrary.all({
  // literal-case: package manager lockfile format identifiers.
  format: Arbitrary.schema(S.Literals(["bun", "npm", "pnpm", "yarn"])),
  // literal-case: numeric lockfile format versions.
  lockfileVersion: Arbitrary.schema(S.Literals(["9.0", "6.0", "3"])),
  packages: arrayOf({ item: resolvedPackageArb, maxLength: 4 }),
  workspaceDependencies: Arbitrary.schema(S.Array(WorkspaceDependency).check(S.isMaxLength(3))),
  importers: arrayOf({ item: lockfileImporterArb, maxLength: 3 })
}).pipe(Arbitrary.map((r) => Lockfile.make(r)))

describe("codec round-trips: encode ∘ decode identity is contract for serialization consumers", () => {
  it.effect.prop(
    "ResolvedPackage: decode ∘ encode is identity",
    [resolvedPackageArb],
    Effect.fnUntraced(function* ([pkg]): Effect.fn.Return<void, S.SchemaError> {
      yield* roundTrip({ schema: ResolvedPackage, value: pkg })
    })
  )

  it.effect.prop(
    "WorkspaceDependency: decode ∘ encode is identity",
    [WorkspaceDependency],
    Effect.fnUntraced(function* ([dep]): Effect.fn.Return<void, S.SchemaError> {
      yield* roundTrip({ schema: WorkspaceDependency, value: dep })
    })
  )

  it.effect.prop(
    "ImporterDependency: decode ∘ encode is identity",
    [importerDependencyArb],
    Effect.fnUntraced(function* ([dep]): Effect.fn.Return<void, S.SchemaError> {
      yield* roundTrip({ schema: ImporterDependency, value: dep })
    })
  )

  it.effect.prop(
    "LockfileImporter: decode ∘ encode is identity",
    [lockfileImporterArb],
    Effect.fnUntraced(function* ([importer]): Effect.fn.Return<void, S.SchemaError> {
      yield* roundTrip({ schema: LockfileImporter, value: importer })
    })
  )

  it.effect.prop(
    "Lockfile (with importers): decode ∘ encode is identity",
    [lockfileArb],
    Effect.fnUntraced(function* ([lockfile]): Effect.fn.Return<void, S.SchemaError> {
      yield* roundTrip({ schema: Lockfile, value: lockfile })
    })
  )

  it.effect.prop(
    "LockfileIntegrity: decode ∘ encode is identity",
    [LockfileIntegrity],
    Effect.fnUntraced(function* ([report]): Effect.fn.Return<void, S.SchemaError> {
      yield* roundTrip({ schema: LockfileIntegrity, value: LockfileIntegrity.make(report) })
    })
  )

  it.effect(
    "a parsed fixture-shaped lockfile survives encode ∘ decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const lockfile = Lockfile.make({
        format: "pnpm",
        lockfileVersion: "9.0",
        packages: [
          ResolvedPackage.make({
            name: "packages/core",
            version: "0.0.0",
            instanceId: "packages/core",
            isWorkspace: true,
            relativePath: "packages/core"
          }),
          ResolvedPackage.make({
            name: "chalk",
            version: "5.6.2",
            instanceId: "chalk@5.6.2",
            integrity: yield* IntegrityHash.decode("sha512-abc"),
            isWorkspace: false,
            dependencies: { "supports-color": "^9.0.0" },
            peerDependencies: { "supports-color": "^9.0.0" },
            peerDependenciesMeta: { "supports-color": { optional: true } },
            resolved: { "supports-color": "supports-color@9.0.0" },
            unresolvedEdges: ["ghost-dep"]
          })
        ],
        workspaceDependencies: [
          WorkspaceDependency.make({
            from: "packages/core",
            to: "@acme/utils",
            depType: "dependencies",
            constraint: "workspace:*"
          })
        ],
        importers: [
          LockfileImporter.make({
            path: "packages/core",
            dependencies: [
              ImporterDependency.make({
                name: "lodash",
                specifier: yield* DependencySpecifier.FromString.decodeEffect("catalog:"),
                version: "4.17.23",
                depType: "dependencies"
              })
            ]
          })
        ]
      })
      yield* roundTrip({ schema: Lockfile, value: lockfile })
    })
  )
})
