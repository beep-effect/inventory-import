/**
 * Portable identity for one exact extracted source-text manifestation.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { PosixPath } from "@beep/schema/PosixPath"
import { withStatics } from "@beep/schema/SchemaUtils"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"
import { WellFormedText } from "@beep/schema/WellFormedText"

import { $I } from "./internal/identity.ts"

/**
 * A canonical SHA-256 digest using the sha256:<lowercase hex> representation.
 *
 * **Example** (Make empty SHA-256 digest)
 *
 * ```ts
 * import { SourceTextDigest } from "@beep/text/SourceTextIdentity"
 *
 * const digest = SourceTextDigest.make(
 *   "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * )
 * digest // => "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * ```
 *
 * @see {@link SourceTextDigest.Encoded} for the digest string with its `sha256:` prefix
 * @category models
 */
export const SourceTextDigest = Sha256PrefixedDigest.pipe(
  S.brand("SourceTextDigest"),
  $I.annotate("SourceTextDigest", {
    description: "A canonical SHA-256 digest using the sha256:<lowercase hex> representation."
  })
)

export type SourceTextDigest = typeof SourceTextDigest.Type

export declare namespace SourceTextDigest {
  /**
   * Wire shape of a {@link SourceTextDigest}.
   *
   * @see {@link SourceTextDigest} for the schema that checks the digest string with its `sha256:` prefix
   * @category models
   */
  export type Encoded = `sha256:${string}`
}

/**
 * A POSIX locator of one source inside its scope, with no lone UTF-16 surrogate.
 *
 * **Details**
 *
 * The string uses `/` as its separator. The underlying `PosixPath` schema from `@beep/schema/PosixPath`
 * rejects backslashes. {@link SourceTextIdentity} uses this locator to distinguish sources within a scope. A
 * locator with a lone surrogate cannot be written as canonical JSON, so it is
 * refused on construction and on decode.
 *
 * **Example** (Refuse an ill-formed locator)
 *
 * ```ts
 * import { SourceTextLocator } from "@beep/text/SourceTextIdentity"
 *
 * SourceTextLocator.is("documents/source.pdf") // => true
 * SourceTextLocator.is("documents/\uD800.pdf") // => false
 * ```
 *
 * @see {@link SourceTextLocator.Encoded} for the source text locator supplied as a string
 * @category models
 */
export const SourceTextLocator = PosixPath.check(
  S.makeFilter(
    (locator) => (locator.isWellFormed() ? undefined : "Expected a locator without lone UTF-16 surrogates."),
    {
      title: "Well-Formed Locator",
      description: "Checks that a source locator contains only complete UTF-16 scalar sequences."
    }
  )
).pipe(
  $I.annotate("SourceTextLocator", {
    description: "A POSIX locator of one source inside its scope, with no lone UTF-16 surrogate."
  }),
  withStatics((schema) => ({
    is: S.is(schema),
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type SourceTextLocator = typeof SourceTextLocator.Type

export declare namespace SourceTextLocator {
  /**
   * Wire shape of a {@link SourceTextLocator}.
   *
   * @see {@link SourceTextLocator} for the schema that checks the source text locator supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The named and versioned extractor that produced an exact source-text manifestation.
 *
 * **Example** (Create SourceTextExtractor instance)
 *
 * ```ts
 * import { SourceTextExtractor } from "@beep/text/SourceTextIdentity"
 *
 * const extractor = SourceTextExtractor.make({ name: "doc-text", version: "1" })
 * extractor.name // => "doc-text"
 * ```
 *
 * @see {@link SourceTextExtractor.Encoded} for the `name` and `version` fields
 * @category models
 */
export class SourceTextExtractor extends S.Opaque<SourceTextExtractor, { readonly brand: unique symbol }>()(
  S.Struct({
    name: WellFormedText.annotateKey({
      description: "Stable extractor implementation name."
    }),
    version: WellFormedText.annotateKey({
      description: "Pinned extractor implementation version."
    })
  }).pipe(
    $I.annotate("SourceTextExtractor", {
      description: "The named and versioned extractor that produced an exact source-text manifestation."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(SourceTextExtractor)
}

export declare namespace SourceTextExtractor {
  /**
   * Wire shape of a {@link SourceTextExtractor}.
   *
   * @see {@link SourceTextExtractor} for the schema that checks the `name` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: string
  }
}

/**
 * Matter-scoped identity for an exact source artifact and extracted raw-text manifestation, including pinned extractor and normalization versions.
 *
 * **Details**
 *
 * `locator` is interpreted relative to the scope's configured source root.
 * Containment checks, filesystem access, extraction, and digest computation
 * remain responsibilities of the resolving capability.
 *
 * Every text field is well-formed UTF-16 on construction and on decode: RFC 8785
 * canonical JSON has no form for a lone surrogate, so an identity that held one
 * could not be minted.
 *
 * **Example** (Build complete SourceTextIdentity)
 *
 * ```ts
 * import { PosixPath } from "@beep/schema/PosixPath"
 * import {
 *   SourceTextDigest,
 *   SourceTextExtractor,
 *   SourceTextIdentity
 * } from "@beep/text/SourceTextIdentity"
 *
 * const emptyDigest = SourceTextDigest.make(
 *   "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * )
 * const identity = SourceTextIdentity.make({
 *   scopeRef: "matter:example",
 *   sourceRef: "source:example",
 *   locator: PosixPath.make("documents/source.pdf"),
 *   sourceDigest: emptyDigest,
 *   textDigest: emptyDigest,
 *   extractor: SourceTextExtractor.make({ name: "doc-text", version: "1" }),
 *   normalizationVersion: "1"
 * })
 * identity.scopeRef // => "matter:example"
 * ```
 *
 * @see {@link SourceTextIdentity.Encoded} for fields such as `scopeRef` and `sourceRef`
 * @see {@link SourceTextLocator} for the path and Unicode restrictions on `locator`
 * @category models
 */
export class SourceTextIdentity extends S.Opaque<SourceTextIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    scopeRef: WellFormedText.annotateKey({
      description: "Opaque matter or tenant scope reference used by the local resolver."
    }),
    sourceRef: WellFormedText.annotateKey({
      description: "Opaque stable reference for the logical source."
    }),
    locator: SourceTextLocator.annotateKey({
      description: "POSIX locator interpreted relative to the configured root for scopeRef."
    }),
    sourceDigest: SourceTextDigest.annotateKey({
      description: "Digest of the exact source artifact bytes."
    }),
    textDigest: SourceTextDigest.annotateKey({
      description: "Digest of the exact extracted raw source text."
    }),
    extractor: SourceTextExtractor,
    normalizationVersion: WellFormedText.annotateKey({
      description: "Version of the locator-only normalization contract."
    })
  }).pipe(
    $I.annotate("SourceTextIdentity", {
      description:
        "Matter-scoped identity for an exact source artifact and extracted raw-text manifestation, including pinned extractor and normalization versions."
    })
  )
) {
  static readonly is = S.is(SourceTextIdentity)
  static readonly decodeUnknownOption = S.decodeUnknownOption(SourceTextIdentity)
  static readonly encodeResult = S.encodeResult(SourceTextIdentity)
  static readonly FromJson = S.fromJsonString(SourceTextIdentity).pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace SourceTextIdentity {
  /**
   * Wire shape of a {@link SourceTextIdentity}.
   *
   * @see {@link SourceTextIdentity} for the schema that checks fields such as `scopeRef` and `sourceRef`
   * @category models
   */
  export interface Encoded {
    readonly scopeRef: string
    readonly sourceRef: string
    readonly locator: string
    readonly sourceDigest: SourceTextDigest.Encoded
    readonly textDigest: SourceTextDigest.Encoded
    readonly extractor: SourceTextExtractor.Encoded
    readonly normalizationVersion: string
  }
}
