/**
 * What an import names and what a `package.json` dependency is written as, each read once by its schema into a union
 * (goals/schema-and-unions, step 7: clusters C05 and C07). The laws took a module specifier apart by hand (a path, a
 * runtime's built-in, an alias, a package and its subpath) and the dependency commands told a spec's kind by its
 * prefix (a workspace or catalog reference, a version, a local path, an address). Each is a union here, told apart
 * with its `.match` and `.guards`.
 *
 * The one thing not to break: each member keeps the text as written, and encoding gives that text back, so a caller
 * that rewrites a specifier or a spec writes exactly what it read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

const written = S.String.pipe(S.annotateKey({ description: "The text as it is written" }))

/**
 * What a module specifier names
 *
 * **Details**
 *
 * The kinds of module specifier.
 *
 * @category models
 */
export const ModuleSpecifierKind = LiteralKit(["Relative", "Builtin", "Alias", "Package", "Absolute"]).pipe(
  $I.annotate("ModuleSpecifierKind", { description: "What a module specifier names" })
)

/** The decoded value of `ModuleSpecifierKind`. */
export type ModuleSpecifierKind = typeof ModuleSpecifierKind.Type

/** The encoded value of `ModuleSpecifierKind`, written out. */
export declare namespace ModuleSpecifierKind {
  export type Encoded = "Relative" | "Builtin" | "Alias" | "Package" | "Absolute"
}

/**
 * The scheme of a runtime's built-in module
 *
 * **Details**
 *
 * The runtimes whose built-in modules a specifier names by a scheme.
 *
 * @category models
 */
// literal-case: the scheme of an import specifier as Node, Bun, Vite and Cloudflare write it (`node:fs`, `bun:test`)
export const BuiltinScheme = LiteralKit(["node", "bun", "virtual", "cloudflare"]).pipe(
  $I.annotate("BuiltinScheme", { description: "The scheme of a runtime's built-in module" })
)

/** The decoded value of `BuiltinScheme`. */
export type BuiltinScheme = typeof BuiltinScheme.Type

/** The encoded value of `BuiltinScheme`, written out. */
export declare namespace BuiltinScheme {
  export type Encoded = "node" | "bun" | "virtual" | "cloudflare"
}

/**
 * A path from the importing file
 *
 * **Details**
 *
 * A path from the importing file: `./a`, `../b`.
 *
 * @category models
 */
export class RelativeSpecifier extends S.Opaque<RelativeSpecifier, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Relative"),
    written,
    path: S.String.pipe(S.annotateKey({ description: "The path, without a leading !, a ?query or a #fragment" }))
  }).pipe($I.annotate("RelativeSpecifier", { description: "A path from the importing file" }))
) {}

/** The encoded value of `RelativeSpecifier`, written out. */
export declare namespace RelativeSpecifier {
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

/** The encoded value of `BuiltinSpecifier`, written out. */
export declare namespace BuiltinSpecifier {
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
 * A name the build maps to a path: a package's `#imports` (`#src/a`), the app's `@/`, `~/`.
 *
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

/** The encoded value of `AliasSpecifier`, written out. */
export declare namespace AliasSpecifier {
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

/** The encoded value of `PackageSpecifier`, written out. */
export declare namespace PackageSpecifier {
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
 * @category models
 */
export class AbsoluteSpecifier extends S.Opaque<AbsoluteSpecifier, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Absolute"),
    written,
    path: S.String.pipe(S.annotateKey({ description: "The text, without a leading !, a ?query or a #fragment" }))
  }).pipe($I.annotate("AbsoluteSpecifier", { description: "A specifier that is no path, built-in, alias or package" }))
) {}

/** The encoded value of `AbsoluteSpecifier`, written out. */
export declare namespace AbsoluteSpecifier {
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
 * @category models
 */
export const ModuleSpecifierParts = ModuleSpecifierKind.mapMembers(() =>
  Tuple.make(RelativeSpecifier, BuiltinSpecifier, AliasSpecifier, PackageSpecifier, AbsoluteSpecifier)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("ModuleSpecifierParts", { description: "What a module specifier names, with its parts" })
)

/** The decoded value of `ModuleSpecifierParts`. */
export type ModuleSpecifierParts = typeof ModuleSpecifierParts.Type

/** The encoded value of `ModuleSpecifierParts`, written out. */
export declare namespace ModuleSpecifierParts {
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
          O.all([O.filter(A.get(found, 1), S.is(BuiltinScheme)), A.get(found, 2)])
        )
      ),
      ([scheme, name]) => ({ kind: "Builtin", written: text, scheme, name })
    ),
    Match.whenFilter(Filter.fromPredicateOption(Str.match(packageName)), (found) => ({
      kind: "Package",
      written: text,
      name: O.getOrElse(A.get(found, 1), () => bare),
      // A group that did not match is undefined in the match array.
      subpath: O.filter(O.flatMap(A.get(found, 2), O.fromNullishOr), Str.isNonEmpty)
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
 * @category models
 */
export const ModuleSpecifier = S.String.pipe(
  S.decodeTo(ModuleSpecifierParts, {
    decode: SchemaGetter.transform(specifierPartsOf),
    encode: SchemaGetter.transform(({ written }: ModuleSpecifierParts.Encoded) => written)
  }),
  $I.annotate("ModuleSpecifier", { description: "A module specifier, read into what it names" })
)

/** The decoded value of `ModuleSpecifier`. */
export type ModuleSpecifier = typeof ModuleSpecifier.Type

/** The encoded value of `ModuleSpecifier`, written out. */
export declare namespace ModuleSpecifier {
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
 */
export const readModuleSpecifier = (text: string): O.Option<ModuleSpecifier> => S.decodeOption(ModuleSpecifier)(text)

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
 */
export const relativePathOf = (text: string): O.Option<string> =>
  O.flatMap(readModuleSpecifier(text), (parts) =>
    ModuleSpecifierParts.guards.Relative(parts) ? O.some(parts.path) : O.none()
  )

/**
 * What a package.json dependency is written as
 *
 * **Details**
 *
 * The kinds of dependency spec.
 *
 * @category models
 */
export const DependencySpecKind = LiteralKit(["Workspace", "Catalog", "Version", "Local", "Address", "Other"]).pipe(
  $I.annotate("DependencySpecKind", { description: "What a package.json dependency is written as" })
)

/** The decoded value of `DependencySpecKind`. */
export type DependencySpecKind = typeof DependencySpecKind.Type

/** The encoded value of `DependencySpecKind`, written out. */
export declare namespace DependencySpecKind {
  export type Encoded = "Workspace" | "Catalog" | "Version" | "Local" | "Address" | "Other"
}

/**
 * The range mark before a version
 *
 * **Details**
 *
 * What leads a version: `^` or `~`.
 *
 * @category models
 */
// literal-case: the range marks of a semver version, as npm writes them
export const VersionLead = LiteralKit(["^", "~"]).pipe(
  $I.annotate("VersionLead", { description: "The range mark before a version" })
)

/** The decoded value of `VersionLead`. */
export type VersionLead = typeof VersionLead.Type

/** The encoded value of `VersionLead`, written out. */
export declare namespace VersionLead {
  export type Encoded = "^" | "~"
}

/**
 * A reference to a workspace package
 *
 * **Details**
 *
 * A reference to a workspace package: `workspace:*`, `workspace:^`.
 *
 * @category models
 */
export class WorkspaceSpec extends S.Opaque<WorkspaceSpec, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Workspace"),
    written,
    range: S.String.pipe(S.annotateKey({ description: "What follows workspace:" }))
  }).pipe($I.annotate("WorkspaceSpec", { description: "A reference to a workspace package" }))
) {}

/** The encoded value of `WorkspaceSpec`, written out. */
export declare namespace WorkspaceSpec {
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
 * @category models
 */
export class CatalogSpec extends S.Opaque<CatalogSpec, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Catalog"),
    written,
    name: S.Option(S.NonEmptyString).pipe(S.annotateKey({ description: "The named catalog, if one is named" }))
  }).pipe($I.annotate("CatalogSpec", { description: "A reference to the catalog" }))
) {}

/** The encoded value of `CatalogSpec`, written out. */
export declare namespace CatalogSpec {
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

/** The encoded value of `VersionSpec`, written out. */
export declare namespace VersionSpec {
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
 * A package on disk: `file:../x.tgz`, `link:../y`, `./vendor/z`.
 *
 * @category models
 */
export class LocalSpec extends S.Opaque<LocalSpec, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Local"),
    written,
    path: S.String.pipe(S.annotateKey({ description: "The path, without a file: or link: scheme" }))
  }).pipe($I.annotate("LocalSpec", { description: "A package on disk" }))
) {}

/** The encoded value of `LocalSpec`, written out. */
export declare namespace LocalSpec {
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
 * @category models
 */
export class AddressSpec extends S.Opaque<AddressSpec, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Address"), written }).pipe(
    $I.annotate("AddressSpec", { description: "A package fetched from an address" })
  )
) {}

/** The encoded value of `AddressSpec`, written out. */
export declare namespace AddressSpec {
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
 * @category models
 */
export class OtherSpec extends S.Opaque<OtherSpec, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Other"), written }).pipe(
    $I.annotate("OtherSpec", { description: "A tag, a range of several parts, or anything else" })
  )
) {}

/** The encoded value of `OtherSpec`, written out. */
export declare namespace OtherSpec {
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
 * @category models
 */
export const DependencySpecParts = DependencySpecKind.mapMembers(() =>
  Tuple.make(WorkspaceSpec, CatalogSpec, VersionSpec, LocalSpec, AddressSpec, OtherSpec)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("DependencySpecParts", { description: "What a dependency spec is, with its parts" })
)

/** The decoded value of `DependencySpecParts`. */
export type DependencySpecParts = typeof DependencySpecParts.Type

/** The encoded value of `DependencySpecParts`, written out. */
export declare namespace DependencySpecParts {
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
      O.map(A.get(found, 2), (number) => ({ lead: O.filter(A.get(found, 1), S.is(VersionLead)), number }))
    )
  )
  if (O.isSome(version)) {
    return { kind: "Version", written: text, lead: version.value.lead, version: version.value.number }
  }
  const local = O.orElse(O.map(O.filter(O.some(text), Str.startsWith("file:")), Str.slice(5)), () =>
    O.orElse(O.map(O.filter(O.some(text), Str.startsWith("link:")), Str.slice(5)), () =>
      O.filter(O.some(text), Str.startsWith("."))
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
 * @category models
 */
export const DependencySpec = S.String.pipe(
  S.decodeTo(DependencySpecParts, {
    decode: SchemaGetter.transform(specPartsOf),
    encode: SchemaGetter.transform(({ written }: DependencySpecParts.Encoded) => written)
  }),
  $I.annotate("DependencySpec", { description: "A package.json dependency spec, read into what it is" })
)

/** The decoded value of `DependencySpec`. */
export type DependencySpec = typeof DependencySpec.Type

/** The encoded value of `DependencySpec`, written out. */
export declare namespace DependencySpec {
  export type Encoded = string
}
