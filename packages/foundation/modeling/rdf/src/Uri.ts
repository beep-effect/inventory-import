/**
 * RFC 3986-oriented URI schemas and normalization helpers.
 *
 * @packageDocumentation
 */

import { dual, pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { replaceWith } from "@beep/utils/Str"

import { makeSemanticSchemaMetadata } from "./SemanticSchemaMetadata.ts"
import { toAsciiLower, toAsciiUpperHex } from "./internal/asciiCase.ts"
import { $I } from "./internal/identity.ts"

const SCHEME_PREFIX = /^[A-Za-z][A-Za-z0-9+.-]*:/
const UNRESERVED = /^[A-Za-z0-9._~-]$/

const uriReferenceMetadata = makeSemanticSchemaMetadata({
  kind: "Identifier",
  canonicalName: "URIReference",
  overview: "RFC 3986 URI reference syntax, including absolute and relative forms.",
  status: "Stable",
  specifications: [{ name: "RFC 3986", section: "4.1", disposition: "Normative" }],
  equivalenceBasis: "String equality after URI-family normalization when callers opt into normalization helpers.",
  canonicalizationRequired: true,
  representations: [{ kind: "JSON-LD", note: "Used as a transport-oriented identifier companion to IRI values." }]
})

const relativeUriReferenceMetadata = makeSemanticSchemaMetadata({
  kind: "Identifier",
  canonicalName: "RelativeURIReference",
  overview: "RFC 3986 relative URI reference syntax.",
  status: "Stable",
  specifications: [{ name: "RFC 3986", section: "4.2", disposition: "Normative" }],
  equivalenceBasis: "String equality after percent-encoding normalization.",
  canonicalizationRequired: true
})

const absoluteUriMetadata = makeSemanticSchemaMetadata({
  kind: "Identifier",
  canonicalName: "AbsoluteURI",
  overview: "RFC 3986 absolute URI without a fragment component.",
  status: "Stable",
  specifications: [{ name: "RFC 3986", section: "4.3", disposition: "Normative" }],
  equivalenceBasis: "Scheme-aware normalized string equality.",
  canonicalizationRequired: true
})

const uriMetadata = makeSemanticSchemaMetadata({
  kind: "Identifier",
  canonicalName: "URI",
  overview: "RFC 3986 URI syntax including optional fragment components.",
  status: "Stable",
  specifications: [{ name: "RFC 3986", section: "3", disposition: "Normative" }],
  equivalenceBasis: "Scheme-aware normalized string equality.",
  canonicalizationRequired: true
})

const makeUriChecks = (options: {
  readonly identifier: string
  readonly title: string
  readonly description: string
  readonly message: string
  readonly nonEmpty: boolean
  readonly predicate: (value: string) => boolean
}) => {
  const trimmed = S.isTrimmed({
    title: `${options.title} Trimmed`,
    description: `${options.description} Values must not contain leading or trailing whitespace.`,
    message: `${options.title} values must not contain leading or trailing whitespace`
  })
  const format = S.makeFilter(options.predicate, {
    title: options.title,
    description: options.description,
    message: options.message,
    arbitraryConstraint: {
      patterns: [
        !options.nonEmpty && Str.startsWith("Relative")(options.identifier)
          ? /^[a-z][a-z0-9/]{0,30}$/
          : /^https:\/\/example\.org\/[a-z0-9]{1,30}$/
      ]
    }
  })
  const checks = options.nonEmpty
    ? ([
        S.isNonEmpty({
          title: `${options.title} Non Empty`,
          description: `${options.description} Values must not be empty.`,
          message: `${options.title} values must not be empty`
        }),
        trimmed,
        format
      ] as const)
    : ([trimmed, format] as const)

  return S.makeFilterGroup(checks, {
    title: options.title,
    description: options.description
  })
}

const normalizePercentEncoding: (value: string) => string = replaceWith(/%[0-9a-fA-F]{2}/g, (token) => {
  const decoded = String.fromCharCode(Number.parseInt(pipe(token, Str.slice(1)), 16))
  return UNRESERVED.test(decoded) ? decoded : toAsciiUpperHex(token)
})

const normalizeAbsoluteUri = (value: string): string => {
  const url = new URL(value)
  const scheme = toAsciiLower(url.protocol)
  const hostWithoutDefaultPort = toAsciiLower(url.host)
  const pathname = normalizePercentEncoding(url.pathname)
  const search = normalizePercentEncoding(url.search)
  const hash = normalizePercentEncoding(url.hash)

  if (scheme === "mailto:") {
    return `${scheme}${pathname}${search}${hash}`
  }

  return `${scheme}//${hostWithoutDefaultPort}${pathname}${search}${hash}`
}

const looksLikeAbsoluteUri = (value: string): boolean => SCHEME_PREFIX.test(value)

const isUriReference = (value: string): boolean => Str.isEmpty(value) || URL.canParse(value, "https://example.invalid")

const isRelativeUriReference = (value: string): boolean =>
  Str.isEmpty(value) || (isUriReference(value) && !looksLikeAbsoluteUri(value))

const isAbsoluteUri = (value: string): boolean =>
  Str.isNonEmpty(value) && looksLikeAbsoluteUri(value) && URL.canParse(value) && !pipe(value, Str.includes("#"))

const isUri = (value: string): boolean => Str.isNonEmpty(value) && looksLikeAbsoluteUri(value) && URL.canParse(value)

const uriReferenceChecks = makeUriChecks({
  identifier: "URIReference",
  title: "URI Reference",
  description: "An RFC 3986 URI reference.",
  message: "Expected a valid RFC 3986 URI reference",
  nonEmpty: false,
  predicate: isUriReference
})

const relativeUriReferenceChecks = makeUriChecks({
  identifier: "RelativeURIReference",
  title: "Relative URI Reference",
  description: "An RFC 3986 relative URI reference.",
  message: "Expected a valid RFC 3986 relative URI reference",
  nonEmpty: false,
  predicate: isRelativeUriReference
})

const absoluteUriChecks = makeUriChecks({
  identifier: "AbsoluteURI",
  title: "Absolute URI",
  description: "An RFC 3986 absolute URI without a fragment component.",
  message: "Expected a valid RFC 3986 absolute URI",
  nonEmpty: true,
  predicate: isAbsoluteUri
})

const uriChecks = makeUriChecks({
  identifier: "URI",
  title: "URI",
  description: "An RFC 3986 URI.",
  message: "Expected a valid RFC 3986 URI",
  nonEmpty: true,
  predicate: isUri
})

/**
 * RFC 3986 URI reference syntax, including both absolute and relative forms.
 *
 * **Example** (Decode absolute URI reference)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { URIReference } from "@beep/rdf/Uri"
 *
 * Result.isSuccess(S.decodeResult(URIReference)("https://example.com/path")) // => true
 * ```
 *
 * @see {@link URIReference.Encoded} for the urireference supplied as a string
 * @category models
 */
export const URIReference = S.String.check(uriReferenceChecks).pipe(
  S.brand("URIReference"),
  $I.annotate("URIReference", {
    description: "RFC 3986 URI reference syntax, including both absolute and relative forms.",
    semanticSchemaMetadata: uriReferenceMetadata
  })
)

export type URIReference = typeof URIReference.Type

export declare namespace URIReference {
  /**
   * Wire shape of a {@link URIReference}.
   *
   * @see {@link URIReference} for the schema that checks the urireference supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * RFC 3986 relative URI reference syntax (`relative-ref`).
 *
 * **Example** (Decode relative path reference)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { RelativeURIReference } from "@beep/rdf/Uri"
 *
 * Result.isSuccess(S.decodeResult(RelativeURIReference)("/path/to/resource")) // => true
 * ```
 *
 * @see {@link RelativeURIReference.Encoded} for the relative urireference supplied as a string
 * @category models
 */
export const RelativeURIReference = S.String.check(relativeUriReferenceChecks).pipe(
  S.brand("RelativeURIReference"),
  $I.annotate("RelativeURIReference", {
    description: "RFC 3986 relative URI reference syntax (`relative-ref`).",
    semanticSchemaMetadata: relativeUriReferenceMetadata
  })
)

export type RelativeURIReference = typeof RelativeURIReference.Type

export declare namespace RelativeURIReference {
  /**
   * Wire shape of a {@link RelativeURIReference}.
   *
   * @see {@link RelativeURIReference} for the schema that checks the relative urireference supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * RFC 3986 absolute URI syntax without a fragment component.
 *
 * **Example** (Decode absolute URI)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { AbsoluteURI } from "@beep/rdf/Uri"
 *
 * Result.isSuccess(S.decodeResult(AbsoluteURI)("https://example.com")) // => true
 * ```
 *
 * @see {@link AbsoluteURI.Encoded} for the absolute uri supplied as a string
 * @category models
 */
export const AbsoluteURI = S.String.check(absoluteUriChecks).pipe(
  S.brand("AbsoluteURI"),
  $I.annotate("AbsoluteURI", {
    description: "RFC 3986 absolute URI syntax without a fragment component.",
    semanticSchemaMetadata: absoluteUriMetadata
  })
)

export type AbsoluteURI = typeof AbsoluteURI.Type

export declare namespace AbsoluteURI {
  /**
   * Wire shape of an {@link AbsoluteURI}.
   *
   * @see {@link AbsoluteURI} for the schema that checks the absolute uri supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * RFC 3986 URI syntax.
 *
 * **Example** (Decode URI with fragment)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { URI } from "@beep/rdf/Uri"
 *
 * Result.isSuccess(S.decodeResult(URI)("https://example.com/page#anchor")) // => true
 * ```
 *
 * @see {@link URI.Encoded} for the uri supplied as a string
 * @category models
 */
export const URI = S.String.check(uriChecks).pipe(
  S.brand("URI"),
  $I.annotate("URI", {
    description: "RFC 3986 URI syntax.",
    semanticSchemaMetadata: uriMetadata
  })
)

export type URI = typeof URI.Type

export declare namespace URI {
  /**
   * Wire shape of a {@link URI}.
   *
   * @see {@link URI} for the schema that checks the uri supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Normalize a URI or URI reference for transport-oriented comparisons.
 *
 * **Example** (Normalize scheme host and port)
 *
 * ```ts
 * import { normalizeUriReference } from "@beep/rdf/Uri"
 *
 * const normalized = normalizeUriReference("HTTP://Example.COM:80/Path")
 * normalized // => "http://example.com/Path"
 * ```
 *
 * @category converting
 */
export const normalizeUriReference = (value: URIReference | string): string =>
  looksLikeAbsoluteUri(value) && URL.canParse(value) ? normalizeAbsoluteUri(value) : normalizePercentEncoding(value)

/**
 * Resolve a URI reference against an absolute base URI.
 *
 * @category converting
 */
export const resolveUriReference: {
  /**
   * Data-last: reference first, returning a resolver over a base URI.
   *
   * **Example** (Resolve relative path in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { resolveUriReference } from "@beep/rdf/Uri"
   *
   * pipe("https://example.com/a/b", resolveUriReference("../c")) // => "https://example.com/c"
   * ```
   */
  (reference: URIReference | string): (base: AbsoluteURI | string) => string
  /**
   * Data-first: base URI and reference in one call.
   *
   * **Example** (Resolve relative path against base)
   *
   * ```ts
   * import { resolveUriReference } from "@beep/rdf/Uri"
   *
   * resolveUriReference("https://example.com/a/b", "../c") // => "https://example.com/c"
   * ```
   */
  (base: AbsoluteURI | string, reference: URIReference | string): string
} = dual(2, (base: AbsoluteURI | string, reference: URIReference | string): string =>
  normalizeAbsoluteUri(new URL(reference, base).href)
)

/**
 * Compare two URI values using URI-family normalization rules.
 *
 * @category predicates
 */
export const areUrisEquivalent: {
  /**
   * Data-last: right URI first, returning an equivalence predicate over a left URI.
   *
   * **Example** (Compare normalized URIs in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { areUrisEquivalent } from "@beep/rdf/Uri"
   *
   * pipe("HTTP://Example.COM/", areUrisEquivalent("http://example.com/")) // => true
   * ```
   */
  (right: URIReference | string): (left: URIReference | string) => boolean
  /**
   * Data-first: compare two URIs directly.
   *
   * **Example** (Compare case-normalized URIs)
   *
   * ```ts
   * import { areUrisEquivalent } from "@beep/rdf/Uri"
   *
   * areUrisEquivalent("HTTP://Example.COM/", "http://example.com/") // => true
   * ```
   */
  (left: URIReference | string, right: URIReference | string): boolean
} = dual(
  2,
  (left: URIReference | string, right: URIReference | string): boolean =>
    normalizeUriReference(left) === normalizeUriReference(right)
)
