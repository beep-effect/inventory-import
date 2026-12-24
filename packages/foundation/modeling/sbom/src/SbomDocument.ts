/**
 * The CycloneDX 1.6 model, owned.
 *
 * **Details**
 *
 * A general-purpose CycloneDX library carries XML serialization, schema validation and SPDX expression parsing, which
 * an emitter never calls. What an emitter needs is an object model and a JSON normalizer, which is what this module is.
 *
 * 1.6 only. There is no 1.5 path, no dual-emission branch and no version option.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { License } from "@beep/spdx/License"
import { isValidExpression } from "@beep/spdx/SpdxExpression"

import { $I } from "./internal/identity.ts"
import { codecEffectStatics } from "./internal/statics.ts"

/**
 * The BOM format discriminator. CycloneDX requires this exact string.
 *
 * **Example** (Inspect the BOM format)
 *
 * ```ts
 * import { BOM_FORMAT } from "@beep/sbom/SbomDocument"
 *
 * BOM_FORMAT // => "CycloneDX"
 * ```
 *
 * @category constants
 */
export const BOM_FORMAT = "CycloneDX" as const

/**
 * The only specification version this package emits.
 *
 * **Example** (Inspect the emitted specification version)
 *
 * ```ts
 * import { SPEC_VERSION } from "@beep/sbom/SbomDocument"
 *
 * SPEC_VERSION // => "1.6"
 * ```
 *
 * @category constants
 */
export const SPEC_VERSION = "1.6" as const

/**
 * The CycloneDX component types this package emits.
 *
 * **Details**
 *
 * A deliberate subset of the specification's fourteen: an npm SBOM describes libraries and applications. The full enum
 * is available in the schema; adding a member here is a one-line change when something needs one.
 *
 * **Example** (Validate a library component type)
 *
 * ```ts
 * import { ComponentType } from "@beep/sbom/SbomDocument"
 *
 * ComponentType.is("library") // => true
 * ```
 *
 * @see {@link ComponentType.Encoded} for the input alternatives including `"library"` and `"application"`
 * @category models
 */
// literal-case: CycloneDX 1.6 component.type enum values
export const ComponentType = LiteralKit(["library", "application", "framework"]).pipe(
  $I.annotate("ComponentType", { description: "The CycloneDX component types this package emits." }),
  withStatics(codecEffectStatics)
)

export type ComponentType = typeof ComponentType.Type

export declare namespace ComponentType {
  /**
   * `ComponentType` as it is encoded.
   *
   * @see {@link ComponentType} for the schema that distinguishes the cases including `"library"` and `"application"`
   * @category models
   */
  export type Encoded = "library" | "application" | "framework"
}

/**
 * An external reference's kind.
 *
 * **Details**
 *
 * The four the manifest mapping produces, out of the specification's 43. Each corresponds to a `package.json` field:
 * `vcs` from `repository`, `issue-tracker` from `bugs`, `website` and `documentation` from `homepage`.
 *
 * **Example** (Validate a source repository reference kind)
 *
 * ```ts
 * import { ExternalReferenceType } from "@beep/sbom/SbomDocument"
 *
 * ExternalReferenceType.is("vcs") // => true
 * ```
 *
 * @see {@link ExternalReferenceType.Encoded} for the input alternatives including `"vcs"` and `"issue-tracker"`
 * @category models
 */
// literal-case: CycloneDX 1.6 externalReference.type enum values
export const ExternalReferenceType = LiteralKit(["vcs", "issue-tracker", "website", "documentation"]).pipe(
  $I.annotate("ExternalReferenceType", { description: "An external reference's kind." }),
  withStatics(codecEffectStatics)
)

export type ExternalReferenceType = typeof ExternalReferenceType.Type

export declare namespace ExternalReferenceType {
  /**
   * `ExternalReferenceType` as it is encoded.
   *
   * @see {@link ExternalReferenceType} for the schema that distinguishes the cases including `"vcs"` and `"issue-tracker"`
   * @category models
   */
  export type Encoded = "vcs" | "issue-tracker" | "website" | "documentation"
}

/**
 * A link from a component to something outside the BOM.
 *
 * **Example** (Preserve an external reference URL)
 *
 * ```ts
 * import { ExternalReference } from "@beep/sbom/SbomDocument"
 *
 * const reference = ExternalReference.make({
 *   type: "vcs",
 *   url: "https://example.com/source"
 * })
 * reference.url // => "https://example.com/source"
 * ```
 *
 * @see {@link ExternalReference.Encoded} for the `type` and `url` fields
 * @category models
 */
export class ExternalReference extends S.Opaque<ExternalReference, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The reference kind. */
    type: ExternalReferenceType.pipe(S.annotateKey({ description: "The reference kind." })),
    /** The URL it points at, passed through exactly as supplied. */
    url: S.String.pipe(
      S.annotateKey({
        description: "The URL it points at, passed through exactly as supplied."
      })
    )
  }).pipe($I.annotate("ExternalReference", { description: "A link from a component to something outside the BOM." }))
) {
  static readonly is = S.is(ExternalReference)
  static readonly decodeEffect = S.decodeEffect(ExternalReference)
  static readonly encodeEffect = S.encodeEffect(ExternalReference)
  static readonly equivalence = S.toEquivalence(ExternalReference)
}

export declare namespace ExternalReference {
  /**
   * `ExternalReference` as it is encoded.
   *
   * @see {@link ExternalReference} for the schema that checks the `type` and `url` fields
   * @category models
   */
  export interface Encoded {
    readonly type: ExternalReferenceType.Encoded
    readonly url: string
  }
}

const ContactEmail = S.String.pipe(
  $I.annotate("ContactEmail", {
    description:
      "A CycloneDX contact email: an external-protocol string passed through verbatim. npm never validates a manifest author's email, so the 1.6 schema's idn-email format is not enforced."
  })
)

/**
 * A point of contact — a person at a supplier, or an author of the BOM.
 *
 * **Example** (Construct an author contact)
 *
 * ```ts
 * import { Contact } from "@beep/sbom/SbomDocument"
 *
 * const author = Contact.make({ name: "Ada", email: "ada@example.com" })
 * author.name // => "Ada"
 * ```
 *
 * @see {@link Contact.Encoded} for fields such as `name` and `email`
 * @category models
 */
export class Contact extends S.Opaque<Contact, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The contact's name. */
    name: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The contact's name." })),
    /** Their email address. */
    email: S.optionalKey(ContactEmail).pipe(S.annotateKey({ description: "Their email address." })),
    /** Their telephone number. */
    phone: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Their telephone number." }))
  }).pipe(
    $I.annotate("Contact", { description: "A point of contact — a person at a supplier, or an author of the BOM." })
  )
) {
  static readonly is = S.is(Contact)
  static readonly decodeEffect = S.decodeEffect(Contact)
  static readonly encodeEffect = S.encodeEffect(Contact)
  static readonly equivalence = S.toEquivalence(Contact)
}

export declare namespace Contact {
  /**
   * `Contact` as it is encoded.
   *
   * @see {@link Contact} for the schema that checks fields such as `name` and `email`
   * @category models
   */
  export interface Encoded {
    readonly name?: string
    readonly email?: string
    readonly phone?: string
  }
}

/**
 * The organization that supplied a component.
 *
 * **Details**
 *
 * `name` is required because `metadata.supplier.name` is **NTIA minimum element 1**; a supplier without one satisfies
 * nothing.
 *
 * **Example** (Identify the supplying organization)
 *
 * ```ts
 * import { Supplier } from "@beep/sbom/SbomDocument"
 *
 * const supplier = Supplier.make({ name: "Example Corp" })
 * supplier.name // => "Example Corp"
 * ```
 *
 * @see {@link Supplier.Encoded} for fields such as `name` and `url`
 * @category models
 */
export class Supplier extends S.Opaque<Supplier, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The supplier organization's name. */
    name: S.String.pipe(S.annotateKey({ description: "The supplier organization's name." })),
    /** Its URLs. */
    url: S.String.pipe(S.Array, S.optionalKey, S.annotateKey({ description: "Its URLs." })),
    /** Its points of contact. */
    contact: Contact.pipe(S.Array, S.optionalKey, S.annotateKey({ description: "Its points of contact." }))
  }).pipe($I.annotate("Supplier", { description: "The organization that supplied a component." }))
) {
  static readonly is = S.is(Supplier)
  static readonly decodeEffect = S.decodeEffect(Supplier)
  static readonly encodeEffect = S.encodeEffect(Supplier)
  static readonly equivalence = S.toEquivalence(Supplier)
}

export declare namespace Supplier {
  /**
   * `Supplier` as it is encoded.
   *
   * @see {@link Supplier} for the schema that checks fields such as `name` and `url`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly url?: ReadonlyArray<string>
    readonly contact?: ReadonlyArray<Contact.Encoded>
  }
}

/**
 * One component in the BOM — the root, or a dependency.
 *
 * **Gotchas**
 *
 * `bomRef` is spelled **`bom-ref`** in the emitted JSON; the rename happens in `Sbom.toJson`. Emitting `bomRef`
 * produces a document that looks correct and validates wrong.
 *
 * **Example** (Identify a library component)
 *
 * ```ts
 * import { Component } from "@beep/sbom/SbomDocument"
 *
 * const component = Component.make({
 *   type: "library",
 *   name: "example-library",
 *   bomRef: "pkg:npm/example-library@1.0.0"
 * })
 * component.bomRef // => "pkg:npm/example-library@1.0.0"
 * ```
 *
 * @see {@link Component.Encoded} for fields such as `type` and `name`
 * @category models
 */
export class Component extends S.Opaque<Component, { readonly brand: unique symbol }>()(
  S.Struct({
    /** What kind of component this is. */
    type: ComponentType.pipe(S.annotateKey({ description: "What kind of component this is." })),
    /** The component's name — NTIA minimum element 2. */
    name: S.String.pipe(S.annotateKey({ description: "The component's name — NTIA minimum element 2." })),
    /** Its version — NTIA minimum element 3. */
    version: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Its version — NTIA minimum element 3." })),
    /** The package URL uniquely identifying it — NTIA minimum element 4. */
    purl: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The package URL uniquely identifying it — NTIA minimum element 4."
      })
    ),
    /**
     * The identifier other parts of the document reference it by. Non-empty: the CycloneDX 1.6 `refType` has
     * `minLength: 1`, so an empty one would emit a document that fails the specification.
     */
    bomRef: S.optionalKey(S.NonEmptyString).pipe(
      S.annotateKey({
        description: "The non-empty identifier other parts of the document reference it by."
      })
    ),
    /** A short description. */
    description: S.optionalKey(S.String).pipe(S.annotateKey({ description: "A short description." })),
    /** SPDX license identifiers or expressions. */
    licenses: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "SPDX license identifiers or expressions." })
    ),
    /** Links out of the BOM. */
    externalReferences: ExternalReference.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "Links out of the BOM." })
    ),
    /** Discovery keywords — CycloneDX 1.6's `tags`, from the manifest's `keywords`. */
    tags: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "Discovery keywords — CycloneDX 1.6's `tags`, from the manifest's `keywords`."
      })
    ),
    /** The component's authors. */
    authors: Contact.pipe(S.Array, S.optionalKey, S.annotateKey({ description: "The component's authors." })),
    /** The entity that published it. */
    publisher: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The entity that published it." })),
    /** A copyright statement. */
    copyright: S.optionalKey(S.String).pipe(S.annotateKey({ description: "A copyright statement." }))
  }).pipe($I.annotate("Component", { description: "One component in the BOM — the root, or a dependency." }))
) {
  static readonly is = S.is(Component)
  static readonly decodeEffect = S.decodeEffect(Component)
  static readonly encodeEffect = S.encodeEffect(Component)
  static readonly equivalence = S.toEquivalence(Component)
}

export declare namespace Component {
  /**
   * `Component` as it is encoded.
   *
   * @see {@link Component} for the schema that checks fields such as `type` and `name`
   * @category models
   */
  export interface Encoded {
    readonly type: ComponentType.Encoded
    readonly name: string
    readonly version?: string
    readonly purl?: string
    readonly bomRef?: string
    readonly description?: string
    readonly licenses?: ReadonlyArray<string>
    readonly externalReferences?: ReadonlyArray<ExternalReference.Encoded>
    readonly tags?: ReadonlyArray<string>
    readonly authors?: ReadonlyArray<Contact.Encoded>
    readonly publisher?: string
    readonly copyright?: string
  }
}

/**
 * Document-level metadata: who made the BOM, when, and about what.
 *
 * **Example** (Record the BOM assembly time)
 *
 * ```ts
 * import { SbomMetadata } from "@beep/sbom/SbomDocument"
 *
 * const metadata = SbomMetadata.make({ timestamp: "2026-01-01T00:00:00Z" })
 * metadata.timestamp // => "2026-01-01T00:00:00Z"
 * ```
 *
 * @see {@link SbomMetadata.Encoded} for fields such as `timestamp` and `authors`
 * @category models
 */
export class SbomMetadata extends S.Opaque<SbomMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    /** When the BOM was assembled — NTIA minimum element 7. */
    timestamp: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "When the BOM was assembled — NTIA minimum element 7." })
    ),
    /** Who created the BOM — NTIA minimum element 6. */
    authors: Contact.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "Who created the BOM — NTIA minimum element 6." })
    ),
    /** The component the BOM describes. */
    component: S.optionalKey(Component).pipe(S.annotateKey({ description: "The component the BOM describes." })),
    /** Who supplied that component — NTIA minimum element 1. */
    supplier: S.optionalKey(Supplier).pipe(
      S.annotateKey({ description: "Who supplied that component — NTIA minimum element 1." })
    )
  }).pipe(
    $I.annotate("SbomMetadata", {
      description: "Document-level metadata: who made the BOM, when, and about what."
    })
  )
) {
  static readonly is = S.is(SbomMetadata)
  static readonly decodeEffect = S.decodeEffect(SbomMetadata)
  static readonly encodeEffect = S.encodeEffect(SbomMetadata)
  static readonly equivalence = S.toEquivalence(SbomMetadata)
}

export declare namespace SbomMetadata {
  /**
   * `SbomMetadata` as it is encoded.
   *
   * @see {@link SbomMetadata} for the schema that checks fields such as `timestamp` and `authors`
   * @category models
   */
  export interface Encoded {
    readonly timestamp?: string
    readonly authors?: ReadonlyArray<Contact.Encoded>
    readonly component?: Component.Encoded
    readonly supplier?: Supplier.Encoded
  }
}

/**
 * A CycloneDX 1.6 bill of materials.
 *
 * **Details**
 *
 * Constructed by `Sbom.generate` and serialized by `Sbom.toJson`; both are total functions, because an owned model over
 * validated values has nothing to fail at.
 *
 * **Example** (Construct an empty CycloneDX document)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { BOM_FORMAT, SPEC_VERSION, SbomDocument } from "@beep/sbom/SbomDocument"
 *
 * const document = SbomDocument.make({
 *   bomFormat: BOM_FORMAT,
 *   specVersion: SPEC_VERSION,
 *   version: 1,
 *   components: []
 * })
 * A.length(document.components) // => 0
 * ```
 *
 * @see {@link SbomDocument.Encoded} for fields such as `bomFormat` and `specVersion`
 * @category models
 */
export class SbomDocument extends S.Opaque<SbomDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Always `"CycloneDX"`. */
    bomFormat: S.tag(BOM_FORMAT).pipe(S.annotateKey({ description: 'Always `"CycloneDX"`.' })),
    /** Always `"1.6"`. */
    specVersion: S.tag(SPEC_VERSION).pipe(S.annotateKey({ description: 'Always `"1.6"`.' })),
    /** The document revision, `1` for a freshly assembled BOM. */
    version: S.Finite.pipe(S.annotateKey({ description: "The document revision, `1` for a freshly assembled BOM." })),
    /** Document metadata. */
    metadata: S.optionalKey(SbomMetadata).pipe(S.annotateKey({ description: "Document metadata." })),
    /** The components the BOM describes, sorted by name. */
    components: S.Array(Component).pipe(
      S.annotateKey({ description: "The components the BOM describes, sorted by name." })
    )
  }).pipe($I.annotate("SbomDocument", { description: "A CycloneDX 1.6 bill of materials." }))
) {
  static readonly is = S.is(SbomDocument)
  static readonly decodeEffect = S.decodeEffect(SbomDocument)
  static readonly encodeEffect = S.encodeEffect(SbomDocument)
  static readonly equivalence = S.toEquivalence(SbomDocument)
}

export declare namespace SbomDocument {
  /**
   * `SbomDocument` as it is encoded.
   *
   * @see {@link SbomDocument} for the schema that checks fields such as `bomFormat` and `specVersion`
   * @category models
   */
  export interface Encoded {
    readonly bomFormat: "CycloneDX"
    readonly specVersion: "1.6"
    readonly version: number
    readonly metadata?: SbomMetadata.Encoded
    readonly components: ReadonlyArray<Component.Encoded>
  }
}

const compact = (value: R.ReadonlyRecord<string, unknown>): Record<string, unknown> => R.filter(value, P.isNotUndefined)

// Classify licenses through @beep/spdx so CycloneDX receives an expression tuple, catalog id, or fallback name.
const licensesJson = (licenses: ReadonlyArray<string>): ReadonlyArray<Record<string, unknown>> => {
  const [only, ...others] = licenses
  if (P.isNotUndefined(only) && A.isReadonlyArrayEmpty(others) && !License.isKnownId(only) && isValidExpression(only)) {
    return [{ expression: only }]
  }
  return A.map(licenses, (license) =>
    License.isKnownId(license) ? { license: { id: license } } : { license: { name: license } }
  )
}

const optionally: {
  <A, B>(f: (value: A) => B): (value: A | undefined) => B | undefined
  <A, B>(value: A | undefined, f: (value: A) => B): B | undefined
} = dual(2, <A, B>(value: A | undefined, f: (value: A) => B): B | undefined =>
  P.isUndefined(value) ? undefined : f(value)
)

const contactJson = (contact: Contact): Record<string, unknown> =>
  compact({ name: contact.name, email: contact.email, phone: contact.phone })

const contactsJson = (contacts: ReadonlyArray<Contact>): ReadonlyArray<Record<string, unknown>> =>
  A.map(contacts, contactJson)

const referenceJson = (reference: ExternalReference): Record<string, unknown> => ({
  url: reference.url,
  type: reference.type
})

const componentJson = (component: Component): Record<string, unknown> =>
  compact({
    type: component.type,
    "bom-ref": component.bomRef,
    name: component.name,
    version: component.version,
    description: component.description,
    publisher: component.publisher,
    copyright: component.copyright,
    authors: optionally(component.authors, contactsJson),
    licenses: optionally(component.licenses, licensesJson),
    purl: component.purl,
    externalReferences: optionally(component.externalReferences, (references) => A.map(references, referenceJson)),
    tags: component.tags
  })

const supplierJson = (supplier: Supplier): Record<string, unknown> =>
  compact({ name: supplier.name, url: supplier.url, contact: optionally(supplier.contact, contactsJson) })

const metadataJson = (metadata: SbomMetadata): Record<string, unknown> =>
  compact({
    timestamp: metadata.timestamp,
    authors: optionally(metadata.authors, contactsJson),
    component: optionally(metadata.component, componentJson),
    supplier: optionally(metadata.supplier, supplierJson)
  })

/**
 * The document as a plain JSON value, in CycloneDX's key shapes.
 *
 * **Example** (Emit the CycloneDX component reference key)
 *
 * ```ts
 * import { BOM_FORMAT, Component, SPEC_VERSION, SbomDocument, documentJson } from "@beep/sbom/SbomDocument"
 *
 * const document = SbomDocument.make({
 *   bomFormat: BOM_FORMAT,
 *   specVersion: SPEC_VERSION,
 *   version: 1,
 *   components: [
 *     Component.make({
 *       type: "library",
 *       name: "example-library",
 *       bomRef: "pkg:npm/example-library@1.0.0"
 *     })
 *   ]
 * })
 * documentJson(document)["specVersion"] // => "1.6"
 * ```
 *
 * @category converting
 */
export const documentJson = (document: SbomDocument): Record<string, unknown> =>
  compact({
    bomFormat: document.bomFormat,
    specVersion: document.specVersion,
    version: document.version,
    metadata: optionally(document.metadata, metadataJson),
    components: A.map(document.components, componentJson)
  })
