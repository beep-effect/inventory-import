/**
 * The core `Package` model: a rich `Schema.Class` for a `package.json` document with computed getters, dual-signature
 * immutable-mutation statics, a derived-patch `copyWith`, the `rest` catch-all with its wire transform and `.extend()`
 * support (`Package.schema`, `Package.wireFor`), the pure `Package.toJsonString` serializer, and `Package.resolve`
 * over the `@beep/npm-spec` resolver contracts.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as F from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Pipeable from "effect/Pipeable"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Struct from "effect/Struct"

import type { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
import { CatalogResolver } from "@beep/npm-spec/CatalogResolver"
import { DependencyKind } from "@beep/npm-spec/DependencySection"
import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
import type { DependencyResolutionError } from "@beep/npm-spec/WorkspaceResolver"
import { WorkspaceResolver } from "@beep/npm-spec/WorkspaceResolver"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import type { InvalidVersionError } from "@beep/semver/SemVer"
import { SemVer } from "@beep/semver/SemVer"
import { defect } from "@beep/utils/Defect"

import { Dependency } from "./Dependency.ts"
import { DevEnginesSchema } from "./DevEngines.schema.ts"
import { Funding } from "./Funding.schema.ts"
import { InvalidSpdxLicenseError, SpdxLicense } from "./License.ts"
import {
  BooleanOrStringListField,
  BrowserField,
  ManField,
  OpenRecordField,
  OverridesField,
  StringListField,
  StringRecordField,
  TypesVersionsField,
  WorkspacesField
} from "./ManifestFields.schema.ts"
import { PackageManager } from "./PackageManager.schema.ts"
import { InvalidPackageNameError, PackageName } from "./PackageName.ts"
import { Person } from "./Person.schema.ts"
import { Bugs, Repository } from "./Repository.schema.ts"
import { renderJson, resolveFormatOptions } from "./internal/format.ts"
import { $I } from "./internal/identity.ts"
import { fieldValueStatics, makeWire, mapFieldStatics } from "./internal/wire.ts"

const toHashMap = SchemaTransformation.transform({
  decode: (record: R.ReadonlyRecord<string, string>) => HashMap.fromIterable(R.toEntries(record)),
  encode: (map: HashMap.HashMap<string, string>) => map.pipe(HashMap.toEntries, R.fromEntries)
})

/**
 * A string-to-string map decoded to a HashMap, defaulting to an empty map when absent.
 *
 * **Details**
 *
 * Backs the four dependency maps and `scripts`.
 *
 * **Example** (Decode a dependency map)
 *
 * ```ts
 * import { DependencyMapField } from "@beep/package-json/Package"
 *
 * void DependencyMapField.decodeEffect({ effect: "^4.0.0" })
 * ```
 *
 * @see {@link DependencyMapField.Encoded} for the package names and their dependency specifiers
 * @category models
 */
export const DependencyMapField = S.Record(S.String, S.String).pipe(
  S.withDecodingDefaultKey(Effect.succeed<R.ReadonlyRecord<string, string>>(R.empty<string, string>())),
  S.decodeTo(S.HashMap(S.String, S.String), toHashMap),
  $I.annotate("DependencyMapField", {
    description: "A string-to-string map decoded to a HashMap, defaulting to an empty map when absent."
  }),
  withStatics(mapFieldStatics)
)

export type DependencyMapField = typeof DependencyMapField.Type

export declare namespace DependencyMapField {
  /**
   * `DependencyMapField` as it is encoded.
   *
   * @see {@link DependencyMapField} for the schema that checks the package names and their dependency specifiers
   * @category models
   */
  export type Encoded = { readonly [x: string]: string }
}

/**
 * A string-to-string map decoded to a HashMap, with no default for an absent key.
 *
 * **Details**
 *
 * Backs `engines` and object-form `bin`.
 *
 * **Example** (Decode engine constraints)
 *
 * ```ts
 * import { StringMapField } from "@beep/package-json/Package"
 *
 * void StringMapField.decodeEffect({ node: ">=22" })
 * ```
 *
 * @see {@link StringMapField.Encoded} for the mapping from string keys to string values
 * @see {@link BinField} for how the package maps executable names to paths
 * @category models
 */
export const StringMapField = S.Record(S.String, S.String).pipe(
  S.decodeTo(S.HashMap(S.String, S.String), toHashMap),
  $I.annotate("StringMapField", {
    description: "A string-to-string map decoded to a HashMap, with no default for an absent key."
  }),
  withStatics(mapFieldStatics)
)

export type StringMapField = typeof StringMapField.Type

export declare namespace StringMapField {
  /**
   * `StringMapField` as it is encoded.
   *
   * @see {@link StringMapField} for the schema that checks the mapping from string keys to string values
   * @category models
   */
  export type Encoded = { readonly [x: string]: string }
}

/**
 * The `bin` field: a single string path or a name-to-path map.
 *
 * **Example** (Validate a single executable path)
 *
 * ```ts
 * import { BinField } from "@beep/package-json/Package"
 *
 * BinField.is("./cli.js") // => true
 * ```
 *
 * @see {@link BinField.Encoded} for the input alternatives `string` and {@link StringMapField.Encoded}
 * @see {@link StringMapField} for the object form for multiple executables
 * @category models
 */
export const BinField = S.Union([S.String, StringMapField]).pipe(
  $I.annotate("BinField", {
    description: "The `bin` field: a single string path or a name-to-path map."
  }),
  withStatics(fieldValueStatics)
)

export type BinField = typeof BinField.Type

export declare namespace BinField {
  /**
   * `BinField` as it is encoded.
   *
   * @see {@link BinField} for the schema that distinguishes the cases `string` and {@link StringMapField.Encoded}
   * @category models
   */
  export type Encoded = string | StringMapField.Encoded
}

/**
 * The `exports` field: a single string entry point or an open object of conditional exports.
 *
 * **Example** (Validate a root entry point)
 *
 * ```ts
 * import { ExportsField } from "@beep/package-json/Package"
 *
 * ExportsField.is("./index.js") // => true
 * ```
 *
 * @see {@link ExportsField.Encoded} for an export path or a keyed exports object
 * @category models
 */
export const ExportsField = S.Union([S.String, S.Record(S.String, S.Unknown)]).pipe(
  $I.annotate("ExportsField", {
    description: "The `exports` field: a single string entry point or an open object of conditional exports."
  }),
  withStatics(fieldValueStatics)
)

export type ExportsField = typeof ExportsField.Type

export declare namespace ExportsField {
  /**
   * `ExportsField` as it is encoded.
   *
   * @see {@link ExportsField} for the schema that checks an export path or a keyed exports object
   * @category models
   */
  export type Encoded = string | { readonly [x: string]: unknown }
}

/**
 * An open publishConfig record preserving npm keys and extensions.
 *
 * **Example** (Validate a publication setting)
 *
 * ```ts
 * import { PublishConfigField } from "@beep/package-json/Package"
 *
 * PublishConfigField.is({ access: "public" }) // => true
 * ```
 *
 * @see {@link PublishConfigField.Encoded} for the publishing options indexed by name
 * @category models
 */
export const PublishConfigField = S.Record(S.String, S.Unknown).pipe(
  $I.annotate("PublishConfigField", {
    description: "An open publishConfig record preserving npm keys and extensions."
  }),
  withStatics(fieldValueStatics)
)

export type PublishConfigField = typeof PublishConfigField.Type

export declare namespace PublishConfigField {
  /**
   * `PublishConfigField` as it is encoded.
   *
   * @see {@link PublishConfigField} for the schema that checks the publishing options indexed by name
   * @category models
   */
  export type Encoded = { readonly [x: string]: unknown }
}

/**
 * One `peerDependenciesMeta` entry: metadata for a single peer dependency.
 *
 * **Example** (Construct optional peer metadata)
 *
 * ```ts
 * import { PeerDependencyMeta } from "@beep/package-json/Package"
 *
 * const meta = PeerDependencyMeta.make({ optional: true })
 * meta.optional // => true
 * ```
 *
 * @see {@link PeerDependencyMeta.Encoded} for the `optional` field
 * @category models
 */
export class PeerDependencyMeta extends S.Opaque<PeerDependencyMeta, { readonly brand: unique symbol }>()(
  S.Struct({
    optional: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether the peer dependency is optional: an absent peer is then not reported as missing."
      })
    )
  }).pipe(
    $I.annotate("PeerDependencyMeta", {
      description: "One `peerDependenciesMeta` entry: metadata for a single peer dependency."
    })
  )
) {
  static readonly is = S.is(PeerDependencyMeta)
  static readonly decodeEffect = S.decodeEffect(PeerDependencyMeta)
  static readonly encodeEffect = S.encodeEffect(PeerDependencyMeta)
  static readonly equivalence = S.toEquivalence(PeerDependencyMeta)
}

export declare namespace PeerDependencyMeta {
  /**
   * `PeerDependencyMeta` as it is encoded.
   *
   * @see {@link PeerDependencyMeta} for the schema that checks the `optional` field
   * @category models
   */
  export interface Encoded {
    readonly optional?: boolean
  }
}

/**
 * A map of peer dependency names to metadata with an optional boolean flag.
 *
 * **Example** (Decode optional peer metadata)
 *
 * ```ts
 * import { PeerDependenciesMetaField } from "@beep/package-json/Package"
 *
 * void PeerDependenciesMetaField.decodeEffect({ effect: { optional: true } })
 * ```
 *
 * @see {@link PeerDependenciesMetaField.Encoded} for peer metadata indexed by package name
 * @category models
 */
export const PeerDependenciesMetaField = S.Record(S.String, PeerDependencyMeta).pipe(
  $I.annotate("PeerDependenciesMetaField", {
    description: "A map of peer dependency names to metadata with an optional boolean flag."
  }),
  withStatics(mapFieldStatics)
)

export type PeerDependenciesMetaField = typeof PeerDependenciesMetaField.Type

export declare namespace PeerDependenciesMetaField {
  /**
   * `PeerDependenciesMetaField` as it is encoded.
   *
   * @see {@link PeerDependenciesMetaField} for the schema that checks peer metadata indexed by package name
   * @category models
   */
  export type Encoded = { readonly [x: string]: PeerDependencyMeta.Encoded }
}

/**
 * Indicates that a JSON value could not be decoded into a valid Package.
 *
 * **Details**
 *
 * Raised by {@link Package.decode}. The underlying `SchemaError` is preserved on the structured `cause` field so
 * callers keep the issue tree for diagnostics.
 *
 * **Example** (Inspect a decode failure)
 *
 * ```ts
 * import { PackageDecodeError } from "@beep/package-json/Package"
 *
 * PackageDecodeError.make({ cause: new Error("Invalid input") }).message // => "Failed to decode package.json"
 * ```
 *
 * @see {@link PackageDecodeError.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class PackageDecodeError extends S.TaggedError<PackageDecodeError, { readonly brand: unique symbol }>(
  $I.id("PackageDecodeError")
)(
  "PackageDecodeError",
  {
    /** The underlying `SchemaError`, preserved structurally rather than stringified. */
    cause: S.Defect().pipe(
      S.annotateKey({
        description: "The underlying `SchemaError`, preserved structurally rather than stringified."
      })
    )
  },
  {
    description: "Indicates that a JSON value could not be decoded into a valid Package."
  }
) {
  static readonly is = S.is(PackageDecodeError)
  static readonly decodeEffect = S.decodeEffect(PackageDecodeError)
  static readonly encodeEffect = S.encodeEffect(PackageDecodeError)
  static readonly equivalence = S.toEquivalence(PackageDecodeError)

  /**
   * Provides the diagnostic summary for a failed `package.json` decode.
   *
   * **Example** (Read the decode error summary)
   *
   * ```ts
   * import { PackageDecodeError } from "@beep/package-json/Package"
   *
   * PackageDecodeError.make({ cause: new Error("Invalid input") }).message // => "Failed to decode package.json"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return "Failed to decode package.json"
  }

  /**
   * Decode an unknown JSON value through a manifest codec, normalizing schema failures to a
   * {@link PackageDecodeError} at the boundary.
   *
   * **Example** (Decode through a manifest codec)
   *
   * ```ts
   * import { Package, PackageDecodeError } from "@beep/package-json/Package"
   *
   * void PackageDecodeError.decodeUnknown(Package.schema)({ name: "my-pkg", version: "1.0.0" })
   * ```
   *
   * @category converting
   */
  static decodeUnknown<A, I>(schema: S.Codec<A, I>): (input: unknown) => Effect.Effect<A, PackageDecodeError> {
    const decode = S.decodeUnknownEffect(schema)
    return (input) => decode(input).pipe(Effect.mapError((cause) => PackageDecodeError.make({ cause })))
  }
}

export declare namespace PackageDecodeError {
  /**
   * `PackageDecodeError` as it is encoded.
   *
   * @see {@link PackageDecodeError} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PackageDecodeError"
    readonly cause: S.Json
  }
}

// literal-case: package.json indentation option keywords
const PackageIndentKeyword = LiteralKit(["tab", "preserve"]).pipe(
  $I.annotate("PackageIndentKeyword", {
    description: 'Indentation mode keyword: `"tab"` or `"preserve"`.'
  })
)

/**
 * Indentation for serialized `package.json` output: a spaces count, `"tab"`, or `"preserve"`.
 *
 * **Example** (Validate indentation modes)
 *
 * ```ts
 * import { PackageIndent } from "@beep/package-json/Package"
 *
 * PackageIndent.is("tab") // => true
 * PackageIndent.is(2) // => true
 * ```
 *
 * @see {@link PackageIndent.Encoded} for the input alternatives including `number` and `"tab"`
 * @category models
 */
export const PackageIndent = S.Union([S.Finite, PackageIndentKeyword]).pipe(
  $I.annotate("PackageIndent", {
    description: 'Indentation for serialized `package.json` output: a spaces count, `"tab"`, or `"preserve"`.'
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type PackageIndent = typeof PackageIndent.Type

export declare namespace PackageIndent {
  /**
   * `PackageIndent` as it is encoded.
   *
   * @see {@link PackageIndent} for the schema that distinguishes the cases including `number` and `"tab"`
   * @category models
   */
  export type Encoded = number | "tab" | "preserve"
}

/**
 * Options for Package.toJsonString: indent, newline, sort, sourceText and stripEmpty.
 *
 * **Details**
 *
 * `sourceText` backs `indent: "preserve"`: its indentation (tab vs N spaces, detected from the first indented line) is
 * reused, and it is ignored for other `indent` values.
 *
 * **Example** (Construct formatting options)
 *
 * ```ts
 * import { PackageFormatOptions } from "@beep/package-json/Package"
 *
 * const options = PackageFormatOptions.make({ indent: "tab", sort: false })
 * options.indent // => "tab"
 * ```
 *
 * @see {@link PackageFormatOptions.Encoded} for fields such as `indent` and `newline`
 * @see {@link PackageIndent} for the allowed indentation settings
 * @see {@link Package} for how to write the manifest with `toJsonString`
 * @category models
 */
export class PackageFormatOptions extends S.Opaque<PackageFormatOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    indent: S.optionalKey(PackageIndent).pipe(
      S.annotateKey({
        description: 'Indentation: a spaces count, `"tab"`, or `"preserve"` (default `2`).'
      })
    ),
    newline: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({ description: "Append a trailing newline (default `true`)." })
    ),
    sort: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Order top-level keys canonically and alphabetize dependency maps (default `true`)."
      })
    ),
    sourceText: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: 'The original source text whose indentation `indent: "preserve"` reuses.'
      })
    ),
    stripEmpty: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Strip empty dependency-map keys (default `true`)."
      })
    )
  }).pipe(
    $I.annotate("PackageFormatOptions", {
      description: "Options for Package.toJsonString: indent, newline, sort, sourceText and stripEmpty."
    })
  )
) {}

export declare namespace PackageFormatOptions {
  /**
   * The plain options object the serializers accept: a constructed {@link PackageFormatOptions} or an object literal
   * with the same fields.
   *
   * @see {@link PackageFormatOptions} for the schema that checks fields such as `indent` and `newline`
   * @category models
   */
  export interface Encoded {
    readonly indent?: PackageIndent.Encoded
    readonly newline?: boolean
    readonly sort?: boolean
    readonly sourceText?: string
    readonly stripEmpty?: boolean
  }
}

/**
 * A patch over {@link Package}'s modeled fields — every field optional, derived from the schema so it never drifts
 * from the model.
 *
 * @category models
 */
export type PackagePatch = Partial<{
  readonly [K in keyof (typeof Package)["fields"]]: (typeof Package)["fields"][K]["Type"]
}>

// literal-case: package.json module format values
const PackageModuleType = LiteralKit(["module", "commonjs"]).pipe(
  $I.annotate("PackageModuleType", {
    description: "Module interpretation for JavaScript files in the package: `module` or `commonjs`."
  })
)

// literal-case: package.json string-map field names
const StringMapKey = LiteralKit([
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
  "scripts"
])
type StringMapKey = typeof StringMapKey.Type

const mapEntrySetter = (
  key: StringMapKey
): {
  (name: string, value: string): (pkg: Package) => Package
  (pkg: Package, name: string, value: string): Package
} =>
  F.dual(3, (pkg: Package, name: string, value: string) =>
    pkg.copyWith(R.singleton(key, HashMap.set(pkg[key], name, value)))
  )

const mapEntryRemover = (
  key: StringMapKey
): {
  (name: string): (pkg: Package) => Package
  (pkg: Package, name: string): Package
} => F.dual(2, (pkg: Package, name: string) => pkg.copyWith(R.singleton(key, HashMap.remove(pkg[key], name))))

const orKeep = <T>(input: { readonly next: T | undefined; readonly current: T }): T =>
  P.isUndefined(input.next) ? input.current : input.next

/**
 * A package.json document as a rich `Schema.Class`: typed known fields, a `rest` catch-all preserving unknown top-level fields across a read/edit/write cycle, computed getters, and immutable mutation statics.
 *
 * **Example** (Update a package version in an Effect pipeline)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { Package } from "@beep/package-json/Package"
 *
 * const program = Effect.gen(function* () {
 *   const pkg = yield* Package.decode({ name: "my-pkg", version: "1.0.0" })
 *   const next = yield* Package.setVersion(pkg, "1.1.0")
 *   return next.toJsonString()
 * })
 * void program
 * ```
 *
 * @see {@link Package.Encoded} for fields such as `name` and `version`
 * @category models
 */
export class Package extends S.Class<Package, { readonly brand: unique symbol }>($I.id("Package"))(
  {
    name: PackageName.pipe(
      S.annotateKey({
        description: "Package identifier satisfying npm naming rules, with an optional `@scope/` prefix"
      })
    ),
    version: SemVer.FromString.pipe(
      S.annotateKey({
        description: "Package release version validated against strict semantic versioning"
      })
    ),
    description: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Human-readable summary of the package's purpose" })
    ),
    private: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether the manifest marks the package as private, treated as false when absent"
      })
    ),
    type: S.optionalKey(PackageModuleType).pipe(
      S.annotateKey({
        description: "Module interpretation for JavaScript files in the package: `module` or `commonjs`"
      })
    ),
    main: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Legacy root entry-point path, consulted by the resolver only when `exports` is absent"
      })
    ),
    license: S.optionalKey(SpdxLicense).pipe(
      S.annotateKey({
        description:
          "Package licensing declaration: an SPDX identifier or expression, `UNLICENSED`, or `SEE LICENSE IN <file>`"
      })
    ),
    author: S.optionalKey(Person.FromValue).pipe(
      S.annotateKey({
        description: "Primary author information decoded from a person object or `Name <email> (url)` shorthand"
      })
    ),
    contributors: Person.FromValue.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "People credited with contributions, decoded from person objects or shorthand strings"
      })
    ),
    maintainers: Person.FromValue.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "People listed as package maintainers, decoded from person objects or shorthand strings"
      })
    ),
    keywords: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "Terms describing the package for discovery and search" })
    ),
    repository: S.optionalKey(Repository.FromValue).pipe(
      S.annotateKey({
        description:
          "Source repository reference, preserving its original shorthand or object form and any monorepo subdirectory"
      })
    ),
    bugs: S.optionalKey(Bugs.FromValue).pipe(
      S.annotateKey({
        description: "Issue-reporting destination, carrying an issue-tracker URL, contact email, or both"
      })
    ),
    funding: S.optionalKey(Funding.FromField).pipe(
      S.annotateKey({
        description:
          "Financial support destinations, decoded to an array while preserving the original field and entry forms on encode"
      })
    ),
    homepage: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Address of the package's homepage" })),
    dependencies: DependencyMapField.pipe(
      S.annotateKey({
        description: "Production dependency specifiers keyed by package name, defaulting to an empty map"
      })
    ),
    devDependencies: DependencyMapField.pipe(
      S.annotateKey({
        description: "Development dependency specifiers keyed by package name, defaulting to an empty map"
      })
    ),
    peerDependencies: DependencyMapField.pipe(
      S.annotateKey({
        description: "Peer dependency specifiers keyed by package name, defaulting to an empty map"
      })
    ),
    optionalDependencies: DependencyMapField.pipe(
      S.annotateKey({
        description: "Optional dependency specifiers keyed by package name, defaulting to an empty map"
      })
    ),
    peerDependenciesMeta: S.optionalKey(PeerDependenciesMetaField).pipe(
      S.annotateKey({
        description:
          "Per-package peer dependency metadata whose `optional` flag determines whether a decoded peer dependency is optional"
      })
    ),
    scripts: DependencyMapField.pipe(
      S.annotateKey({ description: "Commands keyed by script name, defaulting to an empty map" })
    ),
    bin: S.optionalKey(BinField).pipe(
      S.annotateKey({
        description: "Executable entry-point path, either a single path or command names mapped to paths"
      })
    ),
    engines: S.optionalKey(StringMapField).pipe(
      S.annotateKey({
        description: "Supported runtime and tool version constraints keyed by engine name"
      })
    ),
    exports: S.optionalKey(ExportsField).pipe(
      S.annotateKey({
        description: "Public package entry points expressed as a single path or an object of subpaths and conditions"
      })
    ),
    publishConfig: S.optionalKey(PublishConfigField).pipe(
      S.annotateKey({
        description:
          "Publication settings preserving npm keys such as `access` and `directory` alongside extension keys"
      })
    ),
    packageManager: S.optionalKey(PackageManager.FromString).pipe(
      S.annotateKey({
        description:
          "Package-manager pin carrying a lowercase manager name, exact version without build metadata, and optional Corepack integrity hash"
      })
    ),
    devEngines: S.optionalKey(DevEnginesSchema).pipe(
      S.annotateKey({
        description:
          "Development environment constraints for package manager, runtime, operating system, CPU, and libc, with optional failure policies"
      })
    ),
    files: S.optionalKey(StringListField).pipe(
      S.annotateKey({
        description: "File globs included when the package is packed, alongside the files npm always includes"
      })
    ),
    imports: S.optionalKey(OpenRecordField).pipe(
      S.annotateKey({
        description: "Node subpath imports keyed by `#` specifiers, kept as an open object like `exports`"
      })
    ),
    module: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Bundler ESM entry-point path, read by bundlers that predate `exports`"
      })
    ),
    browser: S.optionalKey(BrowserField).pipe(
      S.annotateKey({
        description: "Browser entry-point path, or a map of module replacements where `false` blocks a module"
      })
    ),
    man: S.optionalKey(ManField).pipe(
      S.annotateKey({
        description: "One man page path or a list of man page paths installed with the package"
      })
    ),
    directories: S.optionalKey(StringRecordField).pipe(
      S.annotateKey({
        description: "Package layout hints such as `bin`, `man`, `doc`, `lib`, `example` and `test` directories"
      })
    ),
    config: S.optionalKey(OpenRecordField).pipe(
      S.annotateKey({
        description: "Configuration values exposed to package scripts as `npm_package_config_*` environment variables"
      })
    ),
    bundleDependencies: S.optionalKey(BooleanOrStringListField).pipe(
      S.annotateKey({
        description: "Dependency names bundled into the packed tarball, or `true` to bundle every dependency"
      })
    ),
    bundledDependencies: S.optionalKey(BooleanOrStringListField).pipe(
      S.annotateKey({
        description: "The `bundledDependencies` alias npm also accepts for `bundleDependencies`"
      })
    ),
    overrides: S.optionalKey(OverridesField).pipe(
      S.annotateKey({
        description: "npm dependency overrides: replacement specifiers or nested objects of scoped overrides"
      })
    ),
    engineStrict: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "The deprecated npm flag that made `engines` mismatches fatal"
      })
    ),
    os: S.optionalKey(StringListField).pipe(
      S.annotateKey({
        description: "Operating systems the package runs on, with `!`-prefixed entries excluding a system"
      })
    ),
    cpu: S.optionalKey(StringListField).pipe(
      S.annotateKey({
        description: "CPU architectures the package runs on, with `!`-prefixed entries excluding an architecture"
      })
    ),
    libc: S.optionalKey(StringListField).pipe(
      S.annotateKey({
        description: "C standard libraries the package runs against, such as `glibc` or `musl`"
      })
    ),
    preferGlobal: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "The deprecated npm hint that the package is meant to be installed globally"
      })
    ),
    workspaces: S.optionalKey(WorkspacesField).pipe(
      S.annotateKey({
        description: "Workspace package globs, as a list or as an object with packages, nohoist and other keys"
      })
    ),
    sideEffects: S.optionalKey(BooleanOrStringListField).pipe(
      S.annotateKey({
        description: "Bundler side-effect declaration: a flag, or the file globs that do have side effects"
      })
    ),
    types: S.optionalKey(S.String).pipe(S.annotateKey({ description: "TypeScript declaration entry-point path" })),
    typings: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The `typings` alias TypeScript also accepts for `types`" })
    ),
    typesVersions: S.optionalKey(TypesVersionsField).pipe(
      S.annotateKey({
        description: "TypeScript version ranges mapped to path patterns and their declaration redirects"
      })
    ),
    resolutions: S.optionalKey(StringRecordField).pipe(
      S.annotateKey({
        description: "Yarn and Bun dependency resolutions: package patterns mapped to forced specifiers"
      })
    ),
    patchedDependencies: S.optionalKey(StringRecordField).pipe(
      S.annotateKey({
        description: "Bun patches: package specifiers mapped to the patch file applied at install"
      })
    ),
    trustedDependencies: S.optionalKey(StringListField).pipe(
      S.annotateKey({
        description: "Bun packages allowed to run their lifecycle scripts at install"
      })
    ),
    catalog: S.optionalKey(StringRecordField).pipe(
      S.annotateKey({
        description: "Bun default catalog: package names mapped to the specifiers `catalog:` resolves to"
      })
    ),
    readme: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "README text as the registry stores it in the published manifest" })
    ),
    rest: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({
        description:
          "Unknown top-level manifest fields preserved on decode and flattened back into the document on encode"
      })
    )
  },
  {
    description:
      "A package.json document as a rich `Schema.Class`: typed known fields, a `rest` catch-all preserving unknown top-level fields across a read/edit/write cycle, computed getters, and immutable mutation statics."
  }
) {
  static readonly is = S.is(Package)
  static readonly decodeEffect = S.decodeEffect(Package)
  static readonly encodeEffect = S.encodeEffect(Package)
  static readonly equivalence = S.toEquivalence(Package)

  /**
   * Passes this package through transformations, including curried immutable mutation statics.
   *
   * **Details**
   *
   * `Schema.Class` instances are not `Pipeable`, so `Package` declares this overload block itself.
   *
   * **Example** (Pipe a package through a dependency update)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * const program = Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
   *   pkg.pipe(Package.addDependency("effect", "^4.0.0"))
   * )
   * void program
   * ```
   *
   * @category combinators
   */
  get pipe(): Pipeable.Pipeable["pipe"] {
    return Pipeable.Prototype.pipe
  }

  /**
   * The default wire codec: an open JSON object to a {@link Package} instance, partitioning unknown keys into `rest`
   * and flattening them back on encode.
   *
   * **Example** (Decode an unknown manifest field)
   *
   * ```ts
   * import { Package } from "@beep/package-json/Package"
   *
   * void Package.schema.decodeUnknownEffect({ name: "my-pkg", version: "1.0.0", custom: true })
   * ```
   *
   * @category converting
   */
  static readonly schema = makeWire(Package).pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      decodeResult: S.decodeResult(schema),
      decodeUnknownResult: S.decodeUnknownResult(schema),
      encodeEffect: S.encodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema),
      encodeResult: S.encodeResult(schema),
      encodeUnknownResult: S.encodeUnknownResult(schema),
      equivalence: S.toEquivalence(schema)
    }))
  )

  /**
   * Build the wire codec for a `.extend()`ed subclass, so its custom fields decode as typed members and are excluded
   * from `rest`.
   *
   * **Example** (Build a wire codec for an extended manifest)
   *
   * ```ts
   * import * as S from "effect/Schema"
   * import { Package } from "@beep/package-json/Package"
   *
   * class ExtendedPackage extends Package.extend<ExtendedPackage>("ExtendedPackage")({ custom: S.String }) {}
   * const codec = Package.wireFor(ExtendedPackage)
   * void codec
   * ```
   *
   * @category constructors
   */
  static wireFor<Self extends Package, RD = never, RE = never>(
    Class: S.Codec<Self, unknown, RD, RE> & { readonly fields: R.ReadonlyRecord<string, unknown> }
  ): S.Codec<Self, { readonly [k: string]: unknown }, RD, RE> {
    return makeWire(Class)
  }

  /**
   * Decode an unknown JSON value into a {@link Package}, normalizing schema failures to a typed
   * {@link PackageDecodeError} at the boundary.
   *
   * **Example** (Decode a manifest)
   *
   * ```ts
   * import { Package } from "@beep/package-json/Package"
   *
   * void Package.decode({ name: "my-pkg", version: "1.0.0" })
   * ```
   *
   * @category converting
   */
  static readonly decode = Effect.fn("Package.decode")(function* (
    input: unknown
  ): Effect.fn.Return<Package, PackageDecodeError> {
    return yield* PackageDecodeError.decodeUnknown(Package.schema)(input)
  })

  /**
   * Whether the package is marked private.
   *
   * **Example** (Inspect privacy on a decoded package)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) => pkg.isPrivate)
   * ```
   *
   * @category predicates
   */
  get isPrivate(): boolean {
    return this.private === true
  }

  /**
   * Whether the package name is scoped (`@scope/name`).
   *
   * **Example** (Inspect scope on a decoded package)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) => pkg.isScoped)
   * ```
   *
   * @category predicates
   */
  get isScoped(): boolean {
    return PackageName.isScoped(this.name)
  }

  /**
   * Whether the package is ESM (`"type": "module"`).
   *
   * **Example** (Inspect module type on a decoded package)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) => pkg.isESM)
   * ```
   *
   * @category predicates
   */
  get isESM(): boolean {
    return PackageModuleType.is.module(this.type)
  }

  /**
   * Whether any dependency map contains `name`.
   *
   * **Example** (Check whether a dependency is declared)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) => pkg.hasDependency("effect"))
   * ```
   *
   * @category predicates
   */
  hasDependency(name: string): boolean {
    return (
      HashMap.has(this.dependencies, name) ||
      HashMap.has(this.devDependencies, name) ||
      HashMap.has(this.peerDependencies, name) ||
      HashMap.has(this.optionalDependencies, name)
    )
  }

  /**
   * The `dependencies` map as {@link Dependency} instances (`kind: "Prod"`).
   *
   * **Example** (Read production dependency entries)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(
   *   Package.decode({ name: "my-pkg", version: "1.0.0", dependencies: { effect: "^4.0.0" } }),
   *   (pkg) => pkg.getDependencies()
   * )
   * ```
   *
   * @category getters
   */
  getDependencies(): HashMap.HashMap<string, Dependency> {
    return HashMap.map(this.dependencies, (specifier, name) =>
      Dependency.make({ name, specifier, kind: DependencyKind.Enum.Prod })
    )
  }

  /**
   * The `devDependencies` map as {@link Dependency} instances (`kind: "Dev"`).
   *
   * **Example** (Read development dependency entries)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(
   *   Package.decode({ name: "my-pkg", version: "1.0.0", devDependencies: { effect: "^4.0.0" } }),
   *   (pkg) => pkg.getDevDependencies()
   * )
   * ```
   *
   * @category getters
   */
  getDevDependencies(): HashMap.HashMap<string, Dependency> {
    return HashMap.map(this.devDependencies, (specifier, name) =>
      Dependency.make({ name, specifier, kind: DependencyKind.Enum.Dev })
    )
  }

  /**
   * The `peerDependencies` map as {@link Dependency} instances (`kind: "Peer"`), carrying `isOptional` from
   * `peerDependenciesMeta`.
   *
   * **Example** (Read peer dependency entries)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(
   *   Package.decode({ name: "my-pkg", version: "1.0.0", peerDependencies: { effect: "^4.0.0" } }),
   *   (pkg) => pkg.getPeerDependencies()
   * )
   * ```
   *
   * @category getters
   */
  getPeerDependencies(): HashMap.HashMap<string, Dependency> {
    const meta = this.peerDependenciesMeta
    return HashMap.map(this.peerDependencies, (specifier, name) =>
      Dependency.make({
        name,
        specifier,
        kind: DependencyKind.Enum.Peer,
        isOptional: P.isNotUndefined(meta) && O.exists(R.get(meta, name), (entry) => entry.optional === true)
      })
    )
  }

  /**
   * The `optionalDependencies` map as {@link Dependency} instances (`kind: "Optional"`).
   *
   * **Example** (Read optional dependency entries)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(
   *   Package.decode({ name: "my-pkg", version: "1.0.0", optionalDependencies: { effect: "^4.0.0" } }),
   *   (pkg) => pkg.getOptionalDependencies()
   * )
   * ```
   *
   * @category getters
   */
  getOptionalDependencies(): HashMap.HashMap<string, Dependency> {
    return HashMap.map(this.optionalDependencies, (specifier, name) =>
      Dependency.make({ name, specifier, kind: DependencyKind.Enum.Optional })
    )
  }

  /**
   * Return a new {@link Package} with the given fields replaced.
   *
   * **Example** (Copy a package with a description)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
   *   pkg.copyWith({ description: "Updated" })
   * )
   * ```
   *
   * @category combinators
   */
  copyWith(patch: PackagePatch): Package {
    return this.pipe(
      Struct.assign(patch),
      Struct.assign({
        name: orKeep({ next: patch.name, current: this.name }),
        version: orKeep({ next: patch.version, current: this.version }),
        dependencies: orKeep({ next: patch.dependencies, current: this.dependencies }),
        devDependencies: orKeep({ next: patch.devDependencies, current: this.devDependencies }),
        peerDependencies: orKeep({ next: patch.peerDependencies, current: this.peerDependencies }),
        optionalDependencies: orKeep({ next: patch.optionalDependencies, current: this.optionalDependencies }),
        scripts: orKeep({ next: patch.scripts, current: this.scripts })
      }),
      (fields) => Package.make(fields)
    )
  }

  /**
   * Set the version from a string. Fails with `InvalidVersionError`.
   *
   * @category combinators
   */
  static readonly setVersion: {
    /**
     * Data-last: fix `version` and return a setter over a package.
     *
     * **Example** (Update version in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.flatMap(Package.decode({ name: "my-pkg", version: "1.0.0" }), Package.setVersion("1.1.0"))
     * ```
     */
    (version: string): (pkg: Package) => Effect.Effect<Package, InvalidVersionError>
    /**
     * Data-first: set `version` on `pkg`.
     *
     * **Example** (Update version directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.flatMap(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.setVersion(pkg, "1.1.0")
     * )
     * ```
     */
    (pkg: Package, version: string): Effect.Effect<Package, InvalidVersionError>
  } = F.dual(
    2,
    Effect.fn("Package.setVersion")(function* (
      pkg: Package,
      version: string
    ): Effect.fn.Return<Package, InvalidVersionError> {
      const semver = yield* SemVer.parse(version)
      return pkg.copyWith({ version: semver })
    })
  )

  /**
   * Set the package name. Fails with `InvalidPackageNameError`.
   *
   * @category combinators
   */
  static readonly setName: {
    /**
     * Data-last: fix `name` and return a setter over a package.
     *
     * **Example** (Update name in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.flatMap(Package.decode({ name: "my-pkg", version: "1.0.0" }), Package.setName("new-name"))
     * ```
     */
    (name: string): (pkg: Package) => Effect.Effect<Package, InvalidPackageNameError>
    /**
     * Data-first: set `name` on `pkg`.
     *
     * **Example** (Update name directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.flatMap(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.setName(pkg, "new-name")
     * )
     * ```
     */
    (pkg: Package, name: string): Effect.Effect<Package, InvalidPackageNameError>
  } = F.dual(
    2,
    Effect.fn("Package.setName")(function* (
      pkg: Package,
      name: string
    ): Effect.fn.Return<Package, InvalidPackageNameError> {
      if (!PackageName.is(name)) {
        return yield* InvalidPackageNameError.make({ input: name })
      }
      return pkg.copyWith({ name })
    })
  )

  /**
   * Set the license from an SPDX string. Fails with `InvalidSpdxLicenseError`.
   *
   * @category combinators
   */
  static readonly setLicense: {
    /**
     * Data-last: fix `license` and return a setter over a package.
     *
     * **Example** (Update license in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.flatMap(Package.decode({ name: "my-pkg", version: "1.0.0" }), Package.setLicense("MIT"))
     * ```
     */
    (license: string): (pkg: Package) => Effect.Effect<Package, InvalidSpdxLicenseError>
    /**
     * Data-first: set `license` on `pkg`.
     *
     * **Example** (Update license directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.flatMap(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.setLicense(pkg, "MIT")
     * )
     * ```
     */
    (pkg: Package, license: string): Effect.Effect<Package, InvalidSpdxLicenseError>
  } = F.dual(
    2,
    Effect.fn("Package.setLicense")(function* (
      pkg: Package,
      license: string
    ): Effect.fn.Return<Package, InvalidSpdxLicenseError> {
      if (!SpdxLicense.is(license)) {
        return yield* InvalidSpdxLicenseError.make({ input: license })
      }
      return pkg.copyWith({ license })
    })
  )

  /**
   * Add or replace a `dependencies` entry.
   *
   * @category combinators
   */
  static readonly addDependency: {
    /**
     * Data-last: fix `name` and `specifier` and return an updater over a package.
     *
     * **Example** (Add a dependency in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), Package.addDependency("effect", "^4.0.0"))
     * ```
     */
    (name: string, specifier: string): (pkg: Package) => Package
    /**
     * Data-first: add `name` with `specifier` to `pkg`.
     *
     * **Example** (Add a dependency directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.addDependency(pkg, "effect", "^4.0.0")
     * )
     * ```
     */
    (pkg: Package, name: string, specifier: string): Package
  } = mapEntrySetter("dependencies")

  /**
   * Remove a `dependencies` entry.
   *
   * @category combinators
   */
  static readonly removeDependency: {
    /**
     * Data-last: fix `name` and return a remover over a package.
     *
     * **Example** (Remove a dependency in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), Package.removeDependency("effect"))
     * ```
     */
    (name: string): (pkg: Package) => Package
    /**
     * Data-first: remove `name` from `pkg.dependencies`.
     *
     * **Example** (Remove a dependency directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.removeDependency(pkg, "effect")
     * )
     * ```
     */
    (pkg: Package, name: string): Package
  } = mapEntryRemover("dependencies")

  /**
   * Add or replace a `devDependencies` entry.
   *
   * @category combinators
   */
  static readonly addDevDependency: {
    /**
     * Data-last: fix `name` and `specifier` and return an updater over a package.
     *
     * **Example** (Add a dev dependency in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(
     *   Package.decode({ name: "my-pkg", version: "1.0.0" }),
     *   Package.addDevDependency("effect", "^4.0.0")
     * )
     * ```
     */
    (name: string, specifier: string): (pkg: Package) => Package
    /**
     * Data-first: add `name` with `specifier` to `pkg.devDependencies`.
     *
     * **Example** (Add a dev dependency directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.addDevDependency(pkg, "effect", "^4.0.0")
     * )
     * ```
     */
    (pkg: Package, name: string, specifier: string): Package
  } = mapEntrySetter("devDependencies")

  /**
   * Remove a `devDependencies` entry.
   *
   * @category combinators
   */
  static readonly removeDevDependency: {
    /**
     * Data-last: fix `name` and return a remover over a package.
     *
     * **Example** (Remove a dev dependency in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), Package.removeDevDependency("effect"))
     * ```
     */
    (name: string): (pkg: Package) => Package
    /**
     * Data-first: remove `name` from `pkg.devDependencies`.
     *
     * **Example** (Remove a dev dependency directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.removeDevDependency(pkg, "effect")
     * )
     * ```
     */
    (pkg: Package, name: string): Package
  } = mapEntryRemover("devDependencies")

  /**
   * Add or replace a `peerDependencies` entry.
   *
   * @category combinators
   */
  static readonly addPeerDependency: {
    /**
     * Data-last: fix `name` and `specifier` and return an updater over a package.
     *
     * **Example** (Add a peer dependency in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(
     *   Package.decode({ name: "my-pkg", version: "1.0.0" }),
     *   Package.addPeerDependency("effect", "^4.0.0")
     * )
     * ```
     */
    (name: string, specifier: string): (pkg: Package) => Package
    /**
     * Data-first: add `name` with `specifier` to `pkg.peerDependencies`.
     *
     * **Example** (Add a peer dependency directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.addPeerDependency(pkg, "effect", "^4.0.0")
     * )
     * ```
     */
    (pkg: Package, name: string, specifier: string): Package
  } = mapEntrySetter("peerDependencies")

  /**
   * Remove a `peerDependencies` entry.
   *
   * @category combinators
   */
  static readonly removePeerDependency: {
    /**
     * Data-last: fix `name` and return a remover over a package.
     *
     * **Example** (Remove a peer dependency in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), Package.removePeerDependency("effect"))
     * ```
     */
    (name: string): (pkg: Package) => Package
    /**
     * Data-first: remove `name` from `pkg.peerDependencies`.
     *
     * **Example** (Remove a peer dependency directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.removePeerDependency(pkg, "effect")
     * )
     * ```
     */
    (pkg: Package, name: string): Package
  } = mapEntryRemover("peerDependencies")

  /**
   * Add or replace an `optionalDependencies` entry.
   *
   * @category combinators
   */
  static readonly addOptionalDependency: {
    /**
     * Data-last: fix `name` and `specifier` and return an updater over a package.
     *
     * **Example** (Add an optional dependency in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(
     *   Package.decode({ name: "my-pkg", version: "1.0.0" }),
     *   Package.addOptionalDependency("effect", "^4.0.0")
     * )
     * ```
     */
    (name: string, specifier: string): (pkg: Package) => Package
    /**
     * Data-first: add `name` with `specifier` to `pkg.optionalDependencies`.
     *
     * **Example** (Add an optional dependency directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.addOptionalDependency(pkg, "effect", "^4.0.0")
     * )
     * ```
     */
    (pkg: Package, name: string, specifier: string): Package
  } = mapEntrySetter("optionalDependencies")

  /**
   * Remove an `optionalDependencies` entry.
   *
   * @category combinators
   */
  static readonly removeOptionalDependency: {
    /**
     * Data-last: fix `name` and return a remover over a package.
     *
     * **Example** (Remove an optional dependency in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(
     *   Package.decode({ name: "my-pkg", version: "1.0.0" }),
     *   Package.removeOptionalDependency("effect")
     * )
     * ```
     */
    (name: string): (pkg: Package) => Package
    /**
     * Data-first: remove `name` from `pkg.optionalDependencies`.
     *
     * **Example** (Remove an optional dependency directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.removeOptionalDependency(pkg, "effect")
     * )
     * ```
     */
    (pkg: Package, name: string): Package
  } = mapEntryRemover("optionalDependencies")

  /**
   * Add or replace a `scripts` entry.
   *
   * @category combinators
   */
  static readonly setScript: {
    /**
     * Data-last: fix `name` and `command` and return an updater over a package.
     *
     * **Example** (Set a script in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), Package.setScript("test", "vitest run"))
     * ```
     */
    (name: string, command: string): (pkg: Package) => Package
    /**
     * Data-first: set script `name` to `command` on `pkg`.
     *
     * **Example** (Set a script directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.setScript(pkg, "test", "vitest run")
     * )
     * ```
     */
    (pkg: Package, name: string, command: string): Package
  } = mapEntrySetter("scripts")

  /**
   * Remove a `scripts` entry.
   *
   * @category combinators
   */
  static readonly removeScript: {
    /**
     * Data-last: fix `name` and return a remover over a package.
     *
     * **Example** (Remove a script in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), Package.removeScript("test"))
     * ```
     */
    (name: string): (pkg: Package) => Package
    /**
     * Data-first: remove script `name` from `pkg`.
     *
     * **Example** (Remove a script directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Package } from "@beep/package-json/Package"
     *
     * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) =>
     *   Package.removeScript(pkg, "test")
     * )
     * ```
     */
    (pkg: Package, name: string): Package
  } = mapEntryRemover("scripts")

  /**
   * Resolve `catalog:` and `workspace:` specifiers across all four dependency maps using the `CatalogResolver` and
   * `WorkspaceResolver` from context, returning a new `Package`.
   *
   * **Details**
   *
   * Classification and projection go through `@beep/npm-spec`'s `DependencySpecifier` statics. Specifiers the
   * resolvers answer `Option.none()` for are left unchanged. Fails with `CatalogAssemblyError` or
   * `DependencyResolutionError`.
   *
   * **Example** (Resolve catalog dependencies with no-op resolvers)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * const program = Effect.gen(function* () {
   *   const pkg = yield* Package.decode({
   *     name: "my-pkg",
   *     version: "1.0.0",
   *     dependencies: { effect: "catalog:" }
   *   })
   *   return yield* Package.resolve(pkg)
   * })
   * void program
   * ```
   *
   * @category programs
   */
  static readonly resolve = Effect.fn("Package.resolve")(function* (
    pkg: Package
  ): Effect.fn.Return<Package, CatalogAssemblyError | DependencyResolutionError, CatalogResolver | WorkspaceResolver> {
    const workspace = yield* WorkspaceResolver
    const catalog = yield* CatalogResolver

    const resolveSpecifier = Effect.fnUntraced(function* (entry: {
      readonly name: string
      readonly specifier: string
    }): Effect.fn.Return<O.Option<string>, CatalogAssemblyError | DependencyResolutionError> {
      if (DependencySpecifier.isWorkspace(entry.specifier)) {
        const version = yield* O.match(DependencySpecifier.workspaceTargetOf(entry.specifier), {
          onNone: () => workspace.versionOf(entry.name),
          onSome: (resolvedTarget) => workspace.versionOf(resolvedTarget)
        })
        return O.map(version, (resolved) => DependencySpecifier.resolveWorkspace(entry.specifier, resolved))
      }
      if (DependencySpecifier.isCatalog(entry.specifier)) {
        return yield* catalog.rangeOf(entry.name, DependencySpecifier.catalogNameOf(entry.specifier))
      }
      return O.none<string>()
    })

    const resolveMap = Effect.fn("Package.resolveMap")(function* (
      map: HashMap.HashMap<string, string>
    ): Effect.fn.Return<HashMap.HashMap<string, string>, CatalogAssemblyError | DependencyResolutionError> {
      let next = map
      for (const [name, specifier] of HashMap.entries(map)) {
        const resolved = yield* resolveSpecifier({ name, specifier })
        next = O.match(resolved, {
          onNone: () => next,
          onSome: (value) => HashMap.set(next, name, value)
        })
      }
      return next
    })

    return pkg.copyWith({
      dependencies: yield* resolveMap(pkg.dependencies),
      devDependencies: yield* resolveMap(pkg.devDependencies),
      peerDependencies: yield* resolveMap(pkg.peerDependencies),
      optionalDependencies: yield* resolveMap(pkg.optionalDependencies)
    })
  })

  /**
   * Serialize to a formatted `package.json` string: encode through the wire codec (flattening `rest`), then apply the
   * canonical key order, dependency sorting and empty-map stripping unless the options opt out.
   *
   * **Example** (Serialize a decoded package)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Package } from "@beep/package-json/Package"
   *
   * void Effect.map(Package.decode({ name: "my-pkg", version: "1.0.0" }), (pkg) => pkg.toJsonString())
   * ```
   *
   * @category formatting
   */
  toJsonString(options?: PackageFormatOptions.Encoded): string {
    const raw = Result.match(Package.schema.encodeUnknownResult(this), {
      onSuccess: (encoded) => encoded,
      onFailure: defect
    })
    return renderJson(raw, resolveFormatOptions(options))
  }
}

export declare namespace Package {
  /**
   * `Package` as it is encoded.
   *
   * @see {@link Package} for the schema that checks fields such as `name` and `version`
   * @category models
   */
  export interface Encoded {
    readonly name: PackageName.Encoded
    readonly version: string
    readonly description?: string
    readonly private?: boolean
    readonly type?: "module" | "commonjs"
    readonly main?: string
    readonly license?: SpdxLicense.Encoded
    readonly author?: string | { readonly [x: string]: unknown }
    readonly contributors?: ReadonlyArray<string | { readonly [x: string]: unknown }>
    readonly maintainers?: ReadonlyArray<string | { readonly [x: string]: unknown }>
    readonly keywords?: ReadonlyArray<string>
    readonly repository?: string | { readonly [x: string]: unknown }
    readonly bugs?: string | { readonly [x: string]: unknown }
    readonly funding?:
      | string
      | { readonly [x: string]: unknown }
      | ReadonlyArray<string | { readonly [x: string]: unknown }>
    readonly homepage?: string
    readonly dependencies?: DependencyMapField.Encoded
    readonly devDependencies?: DependencyMapField.Encoded
    readonly peerDependencies?: DependencyMapField.Encoded
    readonly optionalDependencies?: DependencyMapField.Encoded
    readonly peerDependenciesMeta?: PeerDependenciesMetaField.Encoded
    readonly scripts?: DependencyMapField.Encoded
    readonly bin?: BinField.Encoded
    readonly engines?: StringMapField.Encoded
    readonly exports?: ExportsField.Encoded
    readonly publishConfig?: PublishConfigField.Encoded
    readonly packageManager?: string
    readonly devEngines?: DevEnginesSchema.Encoded
    readonly files?: StringListField.Encoded
    readonly imports?: OpenRecordField.Encoded
    readonly module?: string
    readonly browser?: BrowserField.Encoded
    readonly man?: ManField.Encoded
    readonly directories?: StringRecordField.Encoded
    readonly config?: OpenRecordField.Encoded
    readonly bundleDependencies?: BooleanOrStringListField.Encoded
    readonly bundledDependencies?: BooleanOrStringListField.Encoded
    readonly overrides?: OverridesField.Encoded
    readonly engineStrict?: boolean
    readonly os?: StringListField.Encoded
    readonly cpu?: StringListField.Encoded
    readonly libc?: StringListField.Encoded
    readonly preferGlobal?: boolean
    readonly workspaces?: WorkspacesField.Encoded
    readonly sideEffects?: BooleanOrStringListField.Encoded
    readonly types?: string
    readonly typings?: string
    readonly typesVersions?: TypesVersionsField.Encoded
    readonly resolutions?: StringRecordField.Encoded
    readonly patchedDependencies?: StringRecordField.Encoded
    readonly trustedDependencies?: StringListField.Encoded
    readonly catalog?: StringRecordField.Encoded
    readonly readme?: string
    readonly rest?: { readonly [x: string]: unknown }
  }
}
