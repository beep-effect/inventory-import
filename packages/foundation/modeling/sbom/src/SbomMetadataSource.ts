/**
 * Manifest to CycloneDX derivation.
 *
 * **Details**
 *
 * Author parsing and repository-URL normalization are not done here: they are `@beep/package-json`'s
 * `Person.FromValue` and `Repository.browseUrl`, which serve consumers with no SBOM interest at all. What lives here is
 * the part that is genuinely CycloneDX vocabulary: which manifest field becomes which external-reference type, how a
 * supplier and publisher resolve, and what a purl looks like.
 *
 * Layering an explicit config file over inferred values is not here. Precedence is release policy and the config file
 * is the consumer's; this module offers derivation and `merge`, and which side wins is the caller's call.
 *
 * Everything is total. Nothing reads an ambient clock or environment: a timestamp is an argument, and so is the
 * copyright year.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Package } from "@beep/package-json/Package"
import type { Person } from "@beep/package-json/Person"
import * as O from "@beep/utils/Option"

import type { ExternalReferenceType } from "./SbomDocument.ts"
import { Component, ComponentType, Contact, ExternalReference, SbomMetadata, Supplier } from "./SbomDocument.ts"
import { $I } from "./internal/identity.ts"

const purlSegments = (name: string): string =>
  pipe(
    Str.lastIndexOf("/")(name),
    O.filter((separator) => Str.startsWith("@")(name) && separator > 0),
    O.match({
      onNone: () => encodeURIComponent(name),
      onSome: (separator) =>
        `${encodeURIComponent(Str.slice(0, separator)(name))}/${encodeURIComponent(Str.slice(separator + 1)(name))}`
    })
  )

// Dispatch data-first calls by the manifest's required `name` field.
const isPackageFirst = (args: IArguments): boolean => P.hasProperty(args[0], "name")

const npmPurlOf = ({ name, version }: { readonly name: string; readonly version: string | undefined }): string => {
  const path = purlSegments(name)
  return P.isUndefined(version) ? `pkg:npm/${path}` : `pkg:npm/${path}@${version}`
}

/**
 * What a manifest cannot supply, and the two places an explicit value wins.
 *
 * **Gotchas**
 *
 * A `package.json` says who wrote the software. It never says which organization supplied it, who assembled the BOM, or
 * when — so `supplier`, `authors` and `timestamp` are explicit-only. Deriving them would fabricate three of the seven
 * NTIA minimum elements.
 *
 * **Example** (Validate explicit assembly metadata)
 *
 * ```ts
 * import { SbomMetadataOptions } from "@beep/sbom/SbomMetadataSource"
 *
 * SbomMetadataOptions.is({ timestamp: "2026-01-01T00:00:00Z" }) // => true
 * ```
 *
 * @see {@link SbomMetadataOptions.Encoded} for fields such as `supplier` and `authors`
 * @category models
 */
export class SbomMetadataOptions extends S.Opaque<SbomMetadataOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The supplying organization — NTIA minimum element 1. */
    supplier: S.optionalKey(Supplier).pipe(
      S.annotateKey({
        description: "The supplying organization — NTIA minimum element 1."
      })
    ),
    /** Who assembled the BOM — NTIA minimum element 6. */
    authors: Contact.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "Who assembled the BOM — NTIA minimum element 6." })
    ),
    /** When it was assembled — NTIA minimum element 7, as an ISO 8601 string. */
    timestamp: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "When it was assembled — NTIA minimum element 7, as an ISO 8601 string."
      })
    ),
    /** The publishing entity. Falls back to the supplier, then the manifest's author. */
    publisher: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The publishing entity. Falls back to the supplier, then the manifest's author."
      })
    ),
    /** A copyright statement; `SbomMetadataSource.formatCopyright` builds one. */
    copyright: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "A copyright statement; SbomMetadataSource.formatCopyright builds one."
      })
    ),
    /** The documentation URL, winning over the manifest's `homepage`. */
    documentationUrl: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The documentation URL, winning over the manifest's homepage."
      })
    ),
    /** The root component's type. Defaults to `library`. */
    type: S.optionalKey(ComponentType).pipe(
      S.annotateKey({ description: "The root component's type. Defaults to library." })
    )
  }).pipe(
    $I.annotate("SbomMetadataOptions", {
      description: "What a manifest cannot supply, and the two places an explicit value wins."
    })
  )
) {
  static readonly is = S.is(SbomMetadataOptions)
  static readonly decodeEffect = S.decodeEffect(SbomMetadataOptions)
  static readonly encodeEffect = S.encodeEffect(SbomMetadataOptions)
  static readonly equivalence = S.toEquivalence(SbomMetadataOptions)
}

export declare namespace SbomMetadataOptions {
  /**
   * `SbomMetadataOptions` as it is encoded.
   *
   * @see {@link SbomMetadataOptions} for the schema that checks fields such as `supplier` and `authors`
   * @category models
   */
  export interface Encoded {
    readonly supplier?: Supplier.Encoded
    readonly authors?: ReadonlyArray<Contact.Encoded>
    readonly timestamp?: string
    readonly publisher?: string
    readonly copyright?: string
    readonly documentationUrl?: string
    readonly type?: ComponentType.Encoded
  }
}

/**
 * The fields a dependency contributes to its component entry.
 *
 * **Example** (Validate a dependency without a resolved version)
 *
 * ```ts
 * import { ComponentInput } from "@beep/sbom/SbomMetadataSource"
 *
 * ComponentInput.is({ name: "@acme/core" }) // => true
 * ```
 *
 * @see {@link ComponentInput.Encoded} for fields such as `name` and `version`
 * @category models
 */
export class ComponentInput extends S.Opaque<ComponentInput, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The package name, scope included. */
    name: S.String.pipe(S.annotateKey({ description: "The package name, scope included." })),
    /**
     * Its resolved version. Absent produces a component with no version and no purl version segment. A caller with no
     * version omits the key, and a present key holding `undefined` is rejected.
     */
    version: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Its resolved version. Absent produces a component with no version and no purl version segment."
      })
    ),
    /** An SPDX identifier or expression. */
    license: S.optionalKey(S.String).pipe(S.annotateKey({ description: "An SPDX identifier or expression." })),
    /** A short description. */
    description: S.optionalKey(S.String).pipe(S.annotateKey({ description: "A short description." })),
    /** The component type. Defaults to `library`. */
    type: S.optionalKey(ComponentType).pipe(S.annotateKey({ description: "The component type. Defaults to library." }))
  }).pipe($I.annotate("ComponentInput", { description: "The fields a dependency contributes to its component entry." }))
) {
  static readonly is = S.is(ComponentInput)
  static readonly decodeEffect = S.decodeEffect(ComponentInput)
  static readonly encodeEffect = S.encodeEffect(ComponentInput)
  static readonly equivalence = S.toEquivalence(ComponentInput)
}

export declare namespace ComponentInput {
  /**
   * `ComponentInput` as it is encoded.
   *
   * @see {@link ComponentInput} for the schema that checks fields such as `name` and `version`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version?: string
    readonly license?: string
    readonly description?: string
    readonly type?: ComponentType.Encoded
  }
}

/**
 * The years a copyright statement spans.
 *
 * **Example** (Validate an explicit year range)
 *
 * ```ts
 * import { CopyrightYears } from "@beep/sbom/SbomMetadataSource"
 *
 * CopyrightYears.is({ startYear: 2020, year: 2026 }) // => true
 * ```
 *
 * @see {@link CopyrightYears.Encoded} for the `startYear` and `year` fields
 * @category models
 */
export class CopyrightYears extends S.Opaque<CopyrightYears, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The first year of the range. Omit for a single-year statement. */
    startYear: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description: "The first year of the range. Omit for a single-year statement."
      })
    ),
    /** The year the statement is current through, supplied by the caller. */
    year: S.Finite.pipe(
      S.annotateKey({
        description: "The year the statement is current through, supplied by the caller."
      })
    )
  }).pipe($I.annotate("CopyrightYears", { description: "The years a copyright statement spans." }))
) {
  static readonly is = S.is(CopyrightYears)
  static readonly decodeEffect = S.decodeEffect(CopyrightYears)
  static readonly encodeEffect = S.encodeEffect(CopyrightYears)
  static readonly equivalence = S.toEquivalence(CopyrightYears)
}

export declare namespace CopyrightYears {
  /**
   * `CopyrightYears` as it is encoded.
   *
   * @see {@link CopyrightYears} for the schema that checks the `startYear` and `year` fields
   * @category models
   */
  export interface Encoded {
    readonly startYear?: number
    readonly year: number
  }
}

const contactOf = (person: Person): Contact.Encoded =>
  P.isNotUndefined(person.email) ? { name: person.name, email: person.email } : { name: person.name }

const authorsOf = (pkg: Package): O.Option<ReadonlyArray<Contact.Encoded>> =>
  pipe(
    O.fromUndefinedOr(pkg.maintainers),
    O.filter(A.isReadonlyArrayNonEmpty),
    O.map(A.map(contactOf)),
    O.orElse(() => O.fromUndefinedOr(pkg.author).pipe(O.map((author) => A.of(contactOf(author)))))
  )

const referenceTo =
  (type: ExternalReferenceType) =>
  (url: string): ExternalReference.Encoded => ({ type, url })

const referenceRecords = ({
  pkg,
  options
}: {
  readonly pkg: Package
  readonly options: SbomMetadataOptions.Encoded | undefined
}): ReadonlyArray<ExternalReference.Encoded> => {
  const documentation = O.fromUndefinedOr(options?.documentationUrl).pipe(
    O.orElse(() => O.fromUndefinedOr(pkg.homepage))
  )
  return A.getSomes([
    O.fromUndefinedOr(pkg.repository).pipe(
      O.flatMap((repository) => repository.browseUrl),
      O.map(referenceTo("vcs"))
    ),
    O.fromUndefinedOr(pkg.bugs?.url).pipe(O.map(referenceTo("issue-tracker"))),
    O.map(documentation, referenceTo("documentation")),
    pipe(
      O.fromUndefinedOr(options?.supplier?.url),
      O.flatMap(A.head),
      O.filter((website) => !O.exists(documentation, (url) => url === website)),
      O.map(referenceTo("website"))
    )
  ])
}

const manifestFields = (pkg: Package) => ({
  ...(P.isNotUndefined(pkg.description) ? { description: pkg.description } : {}),
  ...(P.isNotUndefined(pkg.license) ? { licenses: A.of(pkg.license) } : {}),
  ...(P.isNotUndefined(pkg.keywords) && A.isReadonlyArrayNonEmpty(pkg.keywords) ? { tags: pkg.keywords } : {})
})

const publisherOf = ({
  pkg,
  options
}: {
  readonly pkg: Package
  readonly options: SbomMetadataOptions.Encoded | undefined
}): O.Option<string> =>
  O.fromUndefinedOr(options?.publisher).pipe(
    O.orElse(() => O.fromUndefinedOr(options?.supplier?.name)),
    O.orElse(() => O.fromUndefinedOr(pkg.author?.name))
  )

const attributionFields = ({
  pkg,
  options
}: {
  readonly pkg: Package
  readonly options: SbomMetadataOptions.Encoded | undefined
}) => {
  const references = referenceRecords({ pkg, options })
  const authors = authorsOf(pkg)
  const publisher = publisherOf({ pkg, options })
  return {
    ...(A.isReadonlyArrayNonEmpty(references) ? { externalReferences: references } : {}),
    ...O.match(authors, { onNone: () => ({}), onSome: (value) => ({ authors: value }) }),
    ...O.match(publisher, { onNone: () => ({}), onSome: (value) => ({ publisher: value }) }),
    ...(P.isNotUndefined(options?.copyright) ? { copyright: options.copyright } : {})
  }
}

const supplierRecord = ({
  supplier,
  pkg
}: {
  readonly supplier: Supplier.Encoded
  readonly pkg: Package
}): Supplier.Encoded => {
  const contact = O.fromUndefinedOr(supplier.contact).pipe(O.orElse(() => authorsOf(pkg)))
  return {
    name: supplier.name,
    ...(P.isNotUndefined(supplier.url) ? { url: supplier.url } : {}),
    ...O.match(contact, { onNone: () => ({}), onSome: (value) => ({ contact: value }) })
  }
}

/**
 * Derivation of CycloneDX metadata from a `package.json` manifest.
 *
 * **Example** (Generate an SBOM from package metadata and an explicit supplier)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Package } from "@beep/package-json/Package"
 * import { Sbom } from "@beep/sbom/Sbom"
 * import { Supplier } from "@beep/sbom/SbomDocument"
 * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
 *
 * const program = Effect.gen(function* () {
 *   const pkg = yield* Package.decode({ name: "@acme/app", version: "1.0.0", license: "MIT" })
 *   const supplier = Supplier.make({ name: "Acme Inc." })
 *   const root = SbomMetadataSource.rootComponent(pkg, { supplier })
 *   const metadata = SbomMetadataSource.fromPackage(pkg, { supplier, timestamp: "2026-01-01T00:00:00Z" })
 *   return Sbom.generate({ root, components: [], metadata })
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category models
 */
export class SbomMetadataSource {
  private constructor() {}

  /**
   * The canonical npm package URL for a name and optional version.
   *
   * **Details**
   *
   * The NTIA's "unique identifier" element, and the identifier an in-toto subject names. Exposed because a caller
   * assembling its own components — or a statement subject — needs the same encoding this module applies.
   *
   * **Gotchas**
   *
   * For npm, an `@scope` is the purl namespace, not part of the name. The canonical form is
   * `pkg:npm/%40angular/animation@12.3.1`: the `@` percent-encoded, the separating slash kept literal, matching the
   * package-url specification's npm type definition. Encoding the whole name with `encodeURIComponent` would collapse
   * that slash to `%2F`, which parses back as a namespace-less name and is not a canonical purl.
   *
   * Versions pass through verbatim: every character semver permits (`0-9A-Za-z.+-`) is a legal RFC 3986 path character
   * (`+` is a sub-delim), so encoding them would produce a longer string meaning the same thing and matching no
   * published example.
   *
   * **Example** (Encode a scoped npm identifier)
   *
   * ```ts
   * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
   *
   * SbomMetadataSource.npmPurl("@acme/core", "1.2.3") // => "pkg:npm/%40acme/core@1.2.3"
   * ```
   *
   * @category converting
   */
  static readonly npmPurl: {
    (name: string): string
    (name: string, version: string | undefined): string
  } = (name: string, version?: string): string => npmPurlOf({ name, version })

  /**
   * A component entry for one resolved dependency.
   *
   * **Details**
   *
   * The caller assembles the component list — the kit has no second merge rule for sibling packages released in the
   * same wave, because which versions are in flight is release planning. This is the mapping that would otherwise be
   * re-derived at every call site.
   *
   * **Gotchas**
   *
   * A nameless, unversioned input gets no `bomRef` rather than failing the admission: `bomRef` is non-empty by schema
   * (CycloneDX `refType`).
   *
   * **Example** (Derive an unversioned dependency component)
   *
   * ```ts
   * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
   *
   * const component = SbomMetadataSource.componentFor({ name: "@acme/core" })
   * component.purl // => "pkg:npm/%40acme/core"
   * ```
   *
   * @category constructors
   */
  static readonly componentFor = (input: ComponentInput.Encoded): Component => {
    const bomRef = P.isUndefined(input.version) ? input.name : `${input.name}@${input.version}`
    return Component.make({
      type: P.isNotUndefined(input.type) ? input.type : "library",
      name: input.name,
      ...(P.isNotUndefined(input.version) ? { version: input.version } : {}),
      purl: npmPurlOf({ name: input.name, version: input.version }),
      ...(Str.isNonEmpty(bomRef) ? { bomRef } : {}),
      ...(P.isNotUndefined(input.description) ? { description: input.description } : {}),
      ...(P.isNotUndefined(input.license) ? { licenses: [input.license] } : {})
    })
  }

  /**
   * The root component the BOM is about, derived from its own manifest.
   *
   * **Details**
   *
   * `publisher` resolves explicit, then supplier name, then the manifest's author, which is what lets NTIA element 6 be
   * satisfied from a manifest alone.
   *
   * @category constructors
   */
  static readonly rootComponent: {
    /**
     * Data-first: pass the decoded package manifest and optional metadata overrides.
     *
     * **Example** (Derive the root package identifier)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { Package } from "@beep/package-json/Package"
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * const pkg = await Effect.runPromise(
     *   Package.decode({ name: "@acme/app", version: "1.0.0", license: "MIT", homepage: "https://example.com/docs" })
     * )
     * SbomMetadataSource.rootComponent(pkg, { type: "library" }).bomRef // => "@acme/app@1.0.0"
     * ```
     */
    (pkg: Package, options?: SbomMetadataOptions.Encoded): Component
    /**
     * Data-last: fix optional metadata overrides for a pipe.
     *
     * **Example** (Pipe a decoded package into its root component)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import { Package } from "@beep/package-json/Package"
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * const pkg = await Effect.runPromise(
     *   Package.decode({ name: "@acme/app", version: "1.0.0", license: "MIT", homepage: "https://example.com/docs" })
     * )
     * pipe(pkg, SbomMetadataSource.rootComponent({ type: "library" })).bomRef // => "@acme/app@1.0.0"
     * ```
     */
    (options?: SbomMetadataOptions.Encoded): (pkg: Package) => Component
  } = dual(isPackageFirst, (pkg: Package, options?: SbomMetadataOptions.Encoded): Component => {
    const version = pkg.version.toString()
    return Component.make({
      type: P.isNotUndefined(options?.type) ? options.type : "library",
      name: pkg.name,
      version,
      purl: npmPurlOf({ name: pkg.name, version }),
      bomRef: `${pkg.name}@${version}`,
      ...manifestFields(pkg),
      ...attributionFields({ pkg, options })
    })
  })

  /**
   * The manifest's outward links, as CycloneDX external references.
   *
   * **Details**
   *
   * Four of the specification's 43 types, one per manifest field, in this order: `vcs` from `repository`,
   * `issue-tracker` from `bugs`, `documentation` from `homepage`, `website` from the supplier's first URL. An
   * email-only `bugs` entry is legal npm and yields no `issue-tracker`; a supplier URL equal to the documentation link
   * yields no `website`.
   *
   * A `repository` value the package-json model cannot interpret produces **no** reference rather than a passed-through
   * string: CycloneDX's `externalReference.url` is a URL, and emitting `owner/name` there is a document that validates
   * and misleads.
   *
   * @category getters
   */
  static readonly externalReferences: {
    /**
     * Data-first: pass the decoded package manifest and optional metadata overrides.
     *
     * **Example** (Map a homepage to a documentation reference)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { Package } from "@beep/package-json/Package"
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * const pkg = await Effect.runPromise(
     *   Package.decode({ name: "@acme/app", version: "1.0.0", license: "MIT", homepage: "https://example.com/docs" })
     * )
     * SbomMetadataSource.externalReferences(pkg, {})[0]?.type // => "documentation"
     * ```
     */
    (pkg: Package, options?: SbomMetadataOptions.Encoded): ReadonlyArray<ExternalReference>
    /**
     * Data-last: fix optional metadata overrides for a pipe.
     *
     * **Example** (Pipe a decoded package into its external references)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import { Package } from "@beep/package-json/Package"
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * const pkg = await Effect.runPromise(
     *   Package.decode({ name: "@acme/app", version: "1.0.0", license: "MIT", homepage: "https://example.com/docs" })
     * )
     * pipe(pkg, SbomMetadataSource.externalReferences({}))[0]?.type // => "documentation"
     * ```
     */
    (options?: SbomMetadataOptions.Encoded): (pkg: Package) => ReadonlyArray<ExternalReference>
  } = dual(isPackageFirst, (pkg: Package, options?: SbomMetadataOptions.Encoded): ReadonlyArray<ExternalReference> =>
    A.map(referenceRecords({ pkg, options }), (reference) => ExternalReference.make(reference))
  )

  /**
   * Document-level metadata for a manifest.
   *
   * **Details**
   *
   * The root component is **not** on the returned value: `Sbom.generate` threads its `root` argument onto the metadata
   * itself, so setting it here would only be overwritten. Build the root with `SbomMetadataSource.rootComponent` and
   * pass both.
   *
   * When the caller supplies a supplier with no contacts, the manifest's maintainers fill them — the one derivation
   * that crosses from manifest vocabulary into supplier vocabulary, and only where the caller left a hole.
   *
   * `pkg` is a `@beep/package-json` `Package`; callers import the type from `@beep/package-json/Package` directly.
   *
   * @category constructors
   */
  static readonly fromPackage: {
    /**
     * Data-first: pass the decoded package manifest and optional assembly metadata.
     *
     * **Example** (Keep assembly time explicit)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { Package } from "@beep/package-json/Package"
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * const pkg = await Effect.runPromise(
     *   Package.decode({ name: "@acme/app", version: "1.0.0", license: "MIT", homepage: "https://example.com/docs" })
     * )
     * const metadata = SbomMetadataSource.fromPackage(pkg, { timestamp: "2026-01-01T00:00:00Z" })
     * metadata.timestamp // => "2026-01-01T00:00:00Z"
     * ```
     */
    (pkg: Package, options?: SbomMetadataOptions.Encoded): SbomMetadata
    /**
     * Data-last: fix optional assembly metadata for a pipe.
     *
     * **Example** (Pipe a decoded package into document metadata)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import { Package } from "@beep/package-json/Package"
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * const pkg = await Effect.runPromise(
     *   Package.decode({ name: "@acme/app", version: "1.0.0", license: "MIT", homepage: "https://example.com/docs" })
     * )
     * const metadata = pipe(pkg, SbomMetadataSource.fromPackage({ timestamp: "2026-01-01T00:00:00Z" }))
     * metadata.timestamp // => "2026-01-01T00:00:00Z"
     * ```
     */
    (options?: SbomMetadataOptions.Encoded): (pkg: Package) => SbomMetadata
  } = dual(isPackageFirst, (pkg: Package, options?: SbomMetadataOptions.Encoded): SbomMetadata =>
    SbomMetadata.make({
      ...(P.isNotUndefined(options?.timestamp) ? { timestamp: options.timestamp } : {}),
      ...(P.isNotUndefined(options?.authors) ? { authors: options.authors } : {}),
      ...(P.isNotUndefined(options?.supplier) ? { supplier: supplierRecord({ supplier: options.supplier, pkg }) } : {})
    })
  )

  /**
   * A copyright statement for a holder and a year, or a span of years.
   *
   * **Details**
   *
   * The year is an **argument**: nothing here reads the clock, so the output is deterministic. Read the ambient year at
   * the caller's edge.
   *
   * @category formatting
   */
  static readonly formatCopyright: {
    /**
     * Data-first: pass the copyright holder and year range.
     *
     * **Example** (Format a caller-supplied year range)
     *
     * ```ts
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * SbomMetadataSource.formatCopyright("Acme Inc.", { startYear: 2020, year: 2026 }) // => "Copyright 2020-2026 Acme Inc."
     * ```
     */
    (holder: string, years: CopyrightYears.Encoded): string
    /**
     * Data-last: fix the year range for a pipe.
     *
     * **Example** (Pipe a copyright holder into a year range)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * pipe("Acme Inc.", SbomMetadataSource.formatCopyright({ startYear: 2020, year: 2026 })) // => "Copyright 2020-2026 Acme Inc."
     * ```
     */
    (years: CopyrightYears.Encoded): (holder: string) => string
  } = dual(2, (holder: string, years: CopyrightYears.Encoded): string =>
    P.isUndefined(years.startYear) || years.startYear === years.year
      ? `Copyright ${years.year} ${holder}`
      : `Copyright ${years.startYear}-${years.year} ${holder}`
  )

  /**
   * Field-wise metadata merge: every field the override carries wins.
   *
   * **Details**
   *
   * A helper, not a policy. Which side is the override — a config file over inferred values, or the reverse — is the
   * consumer's precedence rule, and a library that decided it would be encoding one repository's release policy.
   *
   * @category combinators
   */
  static readonly merge: {
    /**
     * Data-first: pass the base metadata and the overriding metadata.
     *
     * **Example** (Override the assembly timestamp)
     *
     * ```ts
     * import { SbomMetadata } from "@beep/sbom/SbomDocument"
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * const base = SbomMetadata.make({ timestamp: "2025-01-01T00:00:00Z" })
     * const override = SbomMetadata.make({ timestamp: "2026-01-01T00:00:00Z" })
     * SbomMetadataSource.merge(base, override).timestamp // => "2026-01-01T00:00:00Z"
     * ```
     */
    (base: SbomMetadata, override: SbomMetadata): SbomMetadata
    /**
     * Data-last: fix the overriding metadata for a pipe.
     *
     * **Example** (Pipe base metadata through an override)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { SbomMetadata } from "@beep/sbom/SbomDocument"
     * import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"
     *
     * const base = SbomMetadata.make({ timestamp: "2025-01-01T00:00:00Z" })
     * const override = SbomMetadata.make({ timestamp: "2026-01-01T00:00:00Z" })
     * pipe(base, SbomMetadataSource.merge(override)).timestamp // => "2026-01-01T00:00:00Z"
     * ```
     */
    (override: SbomMetadata): (base: SbomMetadata) => SbomMetadata
  } = dual(2, (base: SbomMetadata, override: SbomMetadata): SbomMetadata => {
    const pick = <T>(input: { readonly next: T | undefined; readonly current: T | undefined }): O.Option<T> =>
      O.fromUndefinedOr(input.next).pipe(O.orElse(() => O.fromUndefinedOr(input.current)))
    return SbomMetadata.make(
      O.getSomesStruct({
        timestamp: pick({ next: override.timestamp, current: base.timestamp }),
        authors: pick({ next: override.authors, current: base.authors }),
        component: pick({ next: override.component, current: base.component }),
        supplier: pick({ next: override.supplier, current: base.supplier })
      })
    )
  })
}
