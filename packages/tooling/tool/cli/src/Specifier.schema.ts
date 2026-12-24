/**
 * Classifies module imports and dependency specifications. An import can name a relative path, a built-in,
 * an alias or a package subpath. A dependency can name a workspace, catalog entry, version, local package
 * or remote address. Each union keeps the original spelling so callers can round-trip either form.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const written = S.String.pipe(S.annotateKey({ description: "The text as it is written" }))

/**
 * What a module specifier names
 *
 * **Details**
 *
 * The kinds of module specifier.
 *
 * @see {@link ModuleSpecifierKind.Encoded} for the input alternatives including `"Relative"` and `"Builtin"`
 * @category models
 */
export const ModuleSpecifierKind = LiteralKit(["Relative", "Builtin", "Alias", "Package", "Absolute"]).pipe(
  $I.annotate("ModuleSpecifierKind", { description: "What a module specifier names" })
)

export type ModuleSpecifierKind = typeof ModuleSpecifierKind.Type

export declare namespace ModuleSpecifierKind {
  /**
   * The encoded value of `ModuleSpecifierKind`, written out.
   *
   * @see {@link ModuleSpecifierKind} for the schema that distinguishes the cases including `"Relative"` and `"Builtin"`
   * @category models
   */
  export type Encoded = "Relative" | "Builtin" | "Alias" | "Package" | "Absolute"
}

/**
 * The scheme of a runtime's built-in module
 *
 * **Details**
 *
 * The runtimes whose built-in modules a specifier names by a scheme.
 *
 * @see {@link BuiltinScheme.Encoded} for the input alternatives including `"node"` and `"bun"`
 * @category models
 */
// literal-case: the scheme of an import specifier as Node, Bun, Vite and Cloudflare write it (`node:fs`, `bun:test`)
export const BuiltinScheme = LiteralKit(["node", "bun", "virtual", "cloudflare"]).pipe(
  $I.annotate("BuiltinScheme", { description: "The scheme of a runtime's built-in module" })
)

export type BuiltinScheme = typeof BuiltinScheme.Type

export declare namespace BuiltinScheme {
  /**
   * `BuiltinScheme` encodes as `"node"`, `"bun"`, `"virtual"`, or `"cloudflare"`.
   *
   * @see {@link BuiltinScheme} for the schema that distinguishes the cases including `"node"` and `"bun"`
   * @category models
   */
  export type Encoded = "node" | "bun" | "virtual" | "cloudflare"
}

/**
 * A path from the importing file
 *
 * **Details**
 *
 * Resolves from the importing file’s directory. Leading dot segments can select the current or parent directory.
 *
 * @see {@link RelativeSpecifier.Encoded} for fields such as `kind` and `written`
 * @category models
 */
export class RelativeSpecifier extends S.Opaque<RelativeSpecifier, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Relative"),
    written,
    path: S.String.pipe(S.annotateKey({ description: "The path, without a leading !, a ?query or a #fragment" }))
  }).pipe($I.annotate("RelativeSpecifier", { description: "A path from the importing file" }))
) {}

export declare namespace RelativeSpecifier {
  /**
   * The encoded value of `RelativeSpecifier`, written out.
   *
   * @see {@link RelativeSpecifier} for the schema that checks fields such as `kind` and `written`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Relative"
    readonly written: string
    readonly path: string
  }
}

/**
 * A runtime's built-in module
 *
 * **Details**
 *
 * A runtime's built-in module: `node:fs`, `cloudflare:workers`.
 *
 * @see {@link BuiltinSpecifier.Encoded} for fields such as `kind` and `written`
 * @see {@link BuiltinScheme} for the supported runtime prefixes
 * @category models
 */
export class BuiltinSpecifier extends S.Opaque<BuiltinSpecifier, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Builtin"),
    written,
    scheme: BuiltinScheme.pipe(S.annotateKey({ description: "The runtime's scheme" })),
    name: S.String.pipe(S.annotateKey({ description: "The module's name after the scheme" }))
  }).pipe($I.annotate("BuiltinSpecifier", { description: "A runtime's built-in module" }))
) {}

export declare namespace BuiltinSpecifier {
  /**
   * The encoded value of `BuiltinSpecifier`, written out.
   *
   * @see {@link BuiltinSpecifier} for the schema that checks fields such as `kind` and `written`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Builtin"
    readonly written: string
    readonly scheme: BuiltinScheme.Encoded
    readonly name: string
  }
}

/**
 * A name the build maps to a path
 *
 * **Details**
 *
 * Covers package import-map keys starting with a hash and the app’s at-sign and tilde path prefixes.
 *
 * @see {@link AliasSpecifier.Encoded} for fields such as `kind` and `written`
 * @category models
 */
export class AliasSpecifier extends S.Opaque<AliasSpecifier, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Alias"),
    written,
    path: S.String.pipe(
      S.annotateKey({ description: "The aliased path, without a leading !, a ?query or a #fragment" })
    )
  }).pipe($I.annotate("AliasSpecifier", { description: "A name the build maps to a path" }))
) {}

export declare namespace AliasSpecifier {
  /**
   * The encoded value of `AliasSpecifier`, written out.
   *
   * @see {@link AliasSpecifier} for the schema that checks fields such as `kind` and `written`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Alias"
    readonly written: string
    readonly path: string
  }
}

/**
 * A package and a path inside it
 *
 * **Details**
 *
 * A package to install, with or without a scope and a path inside it: `effect/Schema`, `@beep/schema/LiteralKit`.
 *
 * @see {@link PackageSpecifier.Encoded} for fields such as `kind` and `written`
 * @category models
 */
export class PackageSpecifier extends S.Opaque<PackageSpecifier, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Package"),
    written,
    name: S.String.pipe(S.annotateKey({ description: "The package's name, with its scope" })),
    subpath: S.Option(S.String).pipe(
      S.annotateKey({ description: "The path inside the package, without its leading slash" })
    )
  }).pipe($I.annotate("PackageSpecifier", { description: "A package and a path inside it" }))
) {}

export declare namespace PackageSpecifier {
  /**
   * The encoded value of `PackageSpecifier`, written out.
   *
   * @see {@link PackageSpecifier} for the schema that checks fields such as `kind` and `written`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Package"
    readonly written: string
    readonly name: string
    readonly subpath: O.Option<string>
  }
}

/**
 * A specifier that is no path, built-in, alias or package
 *
 * **Details**
 *
 * Anything else a specifier may name: an absolute path, an address.
 *
 * @see {@link AbsoluteSpecifier.Encoded} for fields such as `kind` and `written`
 * @category models
 */
export class AbsoluteSpecifier extends S.Opaque<AbsoluteSpecifier, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Absolute"),
    written,
    path: S.String.pipe(S.annotateKey({ description: "The text, without a leading !, a ?query or a #fragment" }))
  }).pipe($I.annotate("AbsoluteSpecifier", { description: "A specifier that is no path, built-in, alias or package" }))
) {}

export declare namespace AbsoluteSpecifier {
  /**
   * The encoded value of `AbsoluteSpecifier`, written out.
   *
   * @see {@link AbsoluteSpecifier} for the schema that checks fields such as `kind` and `written`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Absolute"
    readonly written: string
    readonly path: string
  }
}

/**
 * What a module specifier names, with its parts
 *
 * **Details**
 *
 * A module specifier's kinds, each with its parts.
 *
 * @see {@link ModuleSpecifierParts.Encoded} for the input alternatives including `RelativeSpecifier.Encoded` and `BuiltinSpecifier.Encoded`
 * @see {@link BuiltinSpecifier} for how a built-in module is represented
 * @see {@link ModuleSpecifierKind} for the tags that distinguish the decoded cases
 * @category models
 */
export const ModuleSpecifierParts = ModuleSpecifierKind.mapMembers(() =>
  Tuple.make(RelativeSpecifier, BuiltinSpecifier, AliasSpecifier, PackageSpecifier, AbsoluteSpecifier)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("ModuleSpecifierParts", { description: "What a module specifier names, with its parts" })
)

export type ModuleSpecifierParts = typeof ModuleSpecifierParts.Type

export declare namespace ModuleSpecifierParts {
  /**
   * The encoded value of `ModuleSpecifierParts`, written out.
   *
   * @see {@link ModuleSpecifierParts} for the schema that distinguishes the cases including `RelativeSpecifier.Encoded` and `BuiltinSpecifier.Encoded`
   * @category models
   */
  export type Encoded =
    | RelativeSpecifier.Encoded
    | BuiltinSpecifier.Encoded
    | AliasSpecifier.Encoded
    | PackageSpecifier.Encoded
    | AbsoluteSpecifier.Encoded
}

/** A package's name as npm allows it, with or without a scope, and the path inside it (`Boundaries.check.ts`). */
const packageName = /^((?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*)(?:\/([A-Za-z0-9._~@/-]*))?$/

/** A specifier read into its parts, from the text without a leading `!`, a `?query` and a `#fragment`. */
const specifierPartsOf = (text: string): ModuleSpecifierParts.Encoded => {
  // A `#` that leads is an alias's mark; any later `?` or `#` begins a query or a fragment, which name no file.
  const bare = pipe(text, Str.replace(/^!/, ""), Str.replace(/(?!^)[?#].*$/, ""))
  if (Str.startsWith(".")(bare)) return { kind: "Relative", written: text, path: bare }
  if (Str.startsWith("#")(bare) || Str.startsWith("@/")(bare) || Str.startsWith("~/")(bare)) {
    return { kind: "Alias", written: text, path: bare }
  }
  return Match.value(bare).pipe(
    Match.withReturnType<ModuleSpecifierParts.Encoded>(),
    Match.whenFilter(
      Filter.fromPredicateOption((name: string) =>
        O.flatMap(Str.match(/^([a-z]+):(.+)$/)(name), (found) =>
          O.all([O.filter(A.get(found, 1), BuiltinScheme.is), A.get(found, 2)])
        )
      ),
      ([scheme, name]) => ({ kind: "Builtin", written: text, scheme, name })
    ),
    Match.whenFilter(Filter.fromPredicateOption(Str.match(packageName)), (found) => ({
      kind: "Package",
      written: text,
      name: O.getOrElse(A.get(found, 1), () => bare),
      // A group that did not match is undefined in the match array.
      subpath: A.get(found, 2).pipe(O.flatMap(O.fromNullishOr), O.filter(Str.isNonEmpty))
    })),
    Match.orElse((path) => ({ kind: "Absolute", written: text, path }))
  )
}

/**
 * A module specifier, read into what it names
 *
 * **Details**
 *
 * A module specifier read into what it names: a path, a runtime's built-in, an alias, a package and its subpath, or
 * anything else. Encoded, the text as written.
 *
 * @see {@link ModuleSpecifier.Encoded} for the module specifier supplied as a string
 * @see {@link ModuleSpecifierParts} for the cases produced by decoding the text
 * @category models
 */
export const ModuleSpecifier = S.String.pipe(
  S.decodeTo(ModuleSpecifierParts, {
    decode: SchemaGetter.transform(specifierPartsOf),
    encode: SchemaGetter.transform(({ written }: ModuleSpecifierParts.Encoded) => written)
  }),
  $I.annotate("ModuleSpecifier", { description: "A module specifier, read into what it names" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type ModuleSpecifier = typeof ModuleSpecifier.Type

export declare namespace ModuleSpecifier {
  /**
   * The encoded value of `ModuleSpecifier`, written out.
   *
   * @see {@link ModuleSpecifier} for how to classify the written specifier and extract its parts
   * @category models
   */
  export type Encoded = string
}

/**
 * A module specifier read into what it names. The decode never fails: anything that is no path, built-in, alias or
 * package is read as `absolute`.
 *
 * **Example** (Separating a scoped name from its subpath)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { readModuleSpecifier } from "./Specifier.schema.ts"
 *
 * const part = O.getOrThrow(readModuleSpecifier("@beep/schema/LiteralKit"))
 * part.kind === "Package" && [part.name, O.getOrNull(part.subpath)]
 * // => ["@beep/schema", "LiteralKit"]
 * ```
 *
 * @category converting
 */
export const readModuleSpecifier = (text: string): O.Option<ModuleSpecifier> => ModuleSpecifier.decodeOption(text)

/**
 * The package a specifier names, by its name with its scope; none for a path, a built-in, an alias or anything else.
 *
 * **Example** (Reading the package name from a module import)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { packageNameOf } from "./Specifier.schema.ts"
 *
 * O.getOrNull(packageNameOf("effect/Schema"))
 * // => "effect"
 * O.isNone(packageNameOf("./local.ts"))
 * // => true
 * ```
 *
 * @category getters
 */
export const packageNameOf = (text: string): O.Option<string> =>
  O.flatMap(readModuleSpecifier(text), (parts) =>
    ModuleSpecifierParts.guards.Package(parts) ? O.some(parts.name) : O.none()
  )

/**
 * The path a relative specifier names, its `?query` and `#fragment` cut off; none for any other specifier.
 *
 * **Example** (Dropping the query when resolving a relative file)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { relativePathOf } from "./Specifier.schema.ts"
 *
 * O.getOrNull(relativePathOf("./a.csv?raw"))
 * // => "./a.csv"
 * ```
 *
 * @category getters
 */
export const relativePathOf = (text: string): O.Option<string> =>
  O.flatMap(readModuleSpecifier(text), (parts) =>
    ModuleSpecifierParts.guards.Relative(parts) ? O.some(parts.path) : O.none()
  )

/**
 * A slash path with its `.` and empty parts dropped and each `..` taking off the part before it; a `..` with no part
 * before it is dropped too.
 *
 * **Example** (Joining a folder and a relative specifier)
 *
 * ```ts
 * import { normalizedPath } from "./Specifier.schema.ts"
 *
 * normalizedPath("a/b/../c/./d") // => "a/c/d"
 * ```
 *
 * @category converting
 */
export const normalizedPath = (path: string): string =>
  A.reduce(Str.split("/")(path), Chunk.empty<string>(), (so, part) =>
    part === "." || Str.isEmpty(part) ? so : part === ".." ? Chunk.drop(so, 1) : Chunk.prepend(so, part)
  ).pipe(Chunk.reverse, A.join("/"))

/**
 * What a package.json dependency is written as
 *
 * **Details**
 *
 * The kinds of dependency spec.
 *
 * @see {@link DependencySpecKind.Encoded} for the input alternatives including `"Workspace"` and `"Catalog"`
 * @category models
 */
export const DependencySpecKind = LiteralKit(["Workspace", "Catalog", "Version", "Local", "Address", "Other"]).pipe(
  $I.annotate("DependencySpecKind", { description: "What a package.json dependency is written as" })
)

export type DependencySpecKind = typeof DependencySpecKind.Type

export declare namespace DependencySpecKind {
  /**
   * The encoded value of `DependencySpecKind`, written out.
   *
   * @see {@link DependencySpecKind} for the schema that distinguishes the cases including `"Workspace"` and `"Catalog"`
   * @category models
   */
  export type Encoded = "Workspace" | "Catalog" | "Version" | "Local" | "Address" | "Other"
}

/**
 * The range mark before a version
 *
 * **Details**
 *
 * What leads a version: `^` or `~`.
 *
 * @see {@link VersionLead.Encoded} for the caret and tilde prefixes
 * @category models
 */
// literal-case: the range marks of a semver version, as npm writes them
export const VersionLead = LiteralKit(["^", "~"]).pipe(
  $I.annotate("VersionLead", { description: "The range mark before a version" })
)

export type VersionLead = typeof VersionLead.Type

export declare namespace VersionLead {
  /**
   * `VersionLead` encodes as `"^"` or `"~"`.
   *
   * @see {@link VersionLead} for the schema that checks the caret and tilde prefixes
   * @category models
   */
  export type Encoded = "^" | "~"
}

/**
 * A reference to a workspace package
 *
 * **Details**
 *
 * A reference to a workspace package: `workspace:*`, `workspace:^`.
 *
 * @see {@link WorkspaceSpec.Encoded} for fields such as `kind` and `written`
 * @category models
 */
export class WorkspaceSpec extends S.Opaque<WorkspaceSpec, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Workspace"),
    written,
    range: S.String.pipe(S.annotateKey({ description: "What follows workspace:" }))
  }).pipe($I.annotate("WorkspaceSpec", { description: "A reference to a workspace package" }))
) {}

export declare namespace WorkspaceSpec {
  /**
   * The encoded value of `WorkspaceSpec`, written out.
   *
   * @see {@link WorkspaceSpec} for the schema that checks fields such as `kind` and `written`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Workspace"
    readonly written: string
    readonly range: string
  }
}

/**
 * A reference to the catalog
 *
 * **Details**
 *
 * A reference to the catalog: `catalog:`, `catalog:effect`.
 *
 * @see {@link CatalogSpec.Encoded} for fields such as `kind` and `written`
 * @category models
 */
export class CatalogSpec extends S.Opaque<CatalogSpec, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Catalog"),
    written,
    name: S.Option(S.NonEmptyString).pipe(S.annotateKey({ description: "The named catalog, if one is named" }))
  }).pipe($I.annotate("CatalogSpec", { description: "A reference to the catalog" }))
) {}

export declare namespace CatalogSpec {
  /**
   * The encoded value of `CatalogSpec`, written out.
   *
   * @see {@link CatalogSpec} for the schema that checks fields such as `kind` and `written`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Catalog"
    readonly written: string
    readonly name: O.Option<string>
  }
}

/**
 * One version, exact or led by ^ or ~
 *
 * **Details**
 *
 * One version, exact or led by `^` or `~`: `4.1.7`, `^22.1.0`, `~1.2.3-beta.1`.
 *
 * @see {@link VersionSpec.Encoded} for fields such as `kind` and `written`
 * @category models
 */
export class VersionSpec extends S.Opaque<VersionSpec, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Version"),
    written,
    lead: S.Option(VersionLead).pipe(S.annotateKey({ description: "The range mark, none for an exact version" })),
    version: S.String.pipe(S.annotateKey({ description: "The version after its lead" }))
  }).pipe($I.annotate("VersionSpec", { description: "One version, exact or led by ^ or ~" }))
) {}

export declare namespace VersionSpec {
  /**
   * The encoded value of `VersionSpec`, written out.
   *
   * @see {@link VersionSpec} for the schema that checks fields such as `kind` and `written`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Version"
    readonly written: string
    readonly lead: O.Option<VersionLead.Encoded>
    readonly version: string
  }
}

/**
 * A package on disk
 *
 * **Details**
 *
 * Accepts local tarballs, linked folders and relative directory dependencies.
 *
 * @see {@link LocalSpec.Encoded} for fields such as `kind` and `written`
 * @category models
 */
export class LocalSpec extends S.Opaque<LocalSpec, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Local"),
    written,
    path: S.String.pipe(S.annotateKey({ description: "The path, without a file: or link: scheme" }))
  }).pipe($I.annotate("LocalSpec", { description: "A package on disk" }))
) {}

export declare namespace LocalSpec {
  /**
   * The encoded value of `LocalSpec`, written out.
   *
   * @see {@link LocalSpec} for the schema that checks fields such as `kind` and `written`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Local"
    readonly written: string
    readonly path: string
  }
}

/**
 * A package fetched from an address
 *
 * **Details**
 *
 * A package fetched from an address: `https://…/x.tgz`, `git+ssh://…`, `github:owner/repo`.
 *
 * @see {@link AddressSpec.Encoded} for the `kind` and `written` fields
 * @category models
 */
export class AddressSpec extends S.Opaque<AddressSpec, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Address"), written }).pipe(
    $I.annotate("AddressSpec", { description: "A package fetched from an address" })
  )
) {}

export declare namespace AddressSpec {
  /**
   * The encoded value of `AddressSpec`, written out.
   *
   * @see {@link AddressSpec} for the schema that checks the `kind` and `written` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Address"
    readonly written: string
  }
}

/**
 * A tag, a range of several parts, or anything else
 *
 * **Details**
 *
 * Anything else: a tag (`latest`), a range of several parts (`>=1 <2`), `*`.
 *
 * @see {@link OtherSpec.Encoded} for the `kind` and `written` fields
 * @category models
 */
export class OtherSpec extends S.Opaque<OtherSpec, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Other"), written }).pipe(
    $I.annotate("OtherSpec", { description: "A tag, a range of several parts, or anything else" })
  )
) {}

export declare namespace OtherSpec {
  /**
   * The encoded value of `OtherSpec`, written out.
   *
   * @see {@link OtherSpec} for the schema that checks the `kind` and `written` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Other"
    readonly written: string
  }
}

/**
 * What a dependency spec is, with its parts
 *
 * **Details**
 *
 * A dependency spec's kinds, each with its parts.
 *
 * @see {@link DependencySpecParts.Encoded} for the input alternatives including `WorkspaceSpec.Encoded` and `CatalogSpec.Encoded`
 * @category models
 */
export const DependencySpecParts = DependencySpecKind.mapMembers(() =>
  Tuple.make(WorkspaceSpec, CatalogSpec, VersionSpec, LocalSpec, AddressSpec, OtherSpec)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("DependencySpecParts", { description: "What a dependency spec is, with its parts" })
)

export type DependencySpecParts = typeof DependencySpecParts.Type

export declare namespace DependencySpecParts {
  /**
   * The encoded value of `DependencySpecParts`, written out.
   *
   * @see {@link DependencySpecParts} for the schema that distinguishes the cases including `WorkspaceSpec.Encoded` and `CatalogSpec.Encoded`
   * @category models
   */
  export type Encoded =
    | WorkspaceSpec.Encoded
    | CatalogSpec.Encoded
    | VersionSpec.Encoded
    | LocalSpec.Encoded
    | AddressSpec.Encoded
    | OtherSpec.Encoded
}

/** One version as the dependency commands read it: three numbers, maybe a prerelease and a build. */
const versionText = /^(\^|~)?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/

/** A spec read into its parts. */
const specPartsOf = (text: string): DependencySpecParts.Encoded => {
  if (Str.startsWith("workspace:")(text)) return { kind: "Workspace", written: text, range: Str.slice(10)(text) }
  if (Str.startsWith("catalog:")(text)) {
    return { kind: "Catalog", written: text, name: O.filter(O.some(Str.slice(8)(text)), Str.isNonEmpty) }
  }
  const version = pipe(
    Str.match(versionText)(text),
    O.flatMap((found) =>
      O.map(A.get(found, 2), (number) => ({ lead: O.filter(A.get(found, 1), VersionLead.is), number }))
    )
  )
  if (O.isSome(version)) {
    return { kind: "Version", written: text, lead: version.value.lead, version: version.value.number }
  }
  const local = O.some(text).pipe(
    O.filter(Str.startsWith("file:")),
    O.map(Str.slice(5)),
    O.orElse(() =>
      O.some(text).pipe(
        O.filter(Str.startsWith("link:")),
        O.map(Str.slice(5)),
        O.orElse(() => O.filter(O.some(text), Str.startsWith(".")))
      )
    )
  )
  if (O.isSome(local)) return { kind: "Local", written: text, path: local.value }
  return /^[a-z][a-z0-9+.-]*:/i.test(text) ? { kind: "Address", written: text } : { kind: "Other", written: text }
}

/**
 * A package.json dependency spec, read into what it is
 *
 * **Details**
 *
 * A `package.json` dependency spec read into what it is: a workspace or catalog reference, one version, a package on
 * disk, an address, or anything else. Encoded, the text as written.
 *
 * @see {@link DependencySpec.Encoded} for the dependency spec supplied as a string
 * @see {@link DependencySpecParts} for the decoded dependency fields
 * @category models
 */
export const DependencySpec = S.String.pipe(
  S.decodeTo(DependencySpecParts, {
    decode: SchemaGetter.transform(specPartsOf),
    encode: SchemaGetter.transform(({ written }: DependencySpecParts.Encoded) => written)
  }),
  $I.annotate("DependencySpec", { description: "A package.json dependency spec, read into what it is" })
)

export type DependencySpec = typeof DependencySpec.Type

export declare namespace DependencySpec {
  /**
   * The encoded value of `DependencySpec`, written out.
   *
   * @see {@link DependencySpec} for the schema that checks the dependency spec supplied as a string
   * @category models
   */
  export type Encoded = string
}
