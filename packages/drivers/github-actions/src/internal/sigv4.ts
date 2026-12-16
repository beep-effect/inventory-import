/**
 * AWS Signature Version 4, for S3-compatible object stores.
 *
 * **Details**
 *
 * **Pure**, and about a hundred lines, which is the whole argument for not taking an `@aws-sdk/*` dependency to
 * obtain it. Signing is a specified algorithm over strings and HMACs; the SDK around it exists to manage credentials,
 * retries and a service catalogue this package does not want.
 *
 * Native HMAC supplies the synchronous signing primitive; incremental hashing is centralized in `sha256` and
 * `digestFile`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, flow, pipe } from "effect/Function"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"

import * as O from "@beep/utils/Option"

import { sha256Hex } from "./digest.ts"
import { $I } from "./identity.ts"

const { createHmac } = process.getBuiltinModule("node:crypto")

const ALGORITHM = "AWS4-HMAC-SHA256"

const LowerCased = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("LowerCased", { description: "A header name in lower case, as SigV4 canonicalizes it." })
)

const Trimmed = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  $I.annotate("SigV4Trimmed", { description: "A header value without its edge whitespace, as SigV4 signs it." })
)

const foldCase = (text: string): string => A.join(A.getSomes([S.decodeOption(LowerCased)(text)]), "")

const trimEdges = (text: string): string => A.join(A.getSomes([S.decodeOption(Trimmed)(text)]), "")

const hmac: {
  (key: Uint8Array | string, value: string): Uint8Array
  (value: string): (key: Uint8Array | string) => Uint8Array
} = dual(
  2,
  (key: Uint8Array | string, value: string): Uint8Array =>
    new Uint8Array(createHmac("sha256", key).update(value).digest())
)

/**
 * Percent-encode one path segment the way SigV4 requires.
 *
 * **Gotchas**
 *
 * `encodeURIComponent` leaves `!'()*` alone and AWS does not, so a key containing any of them signs one string and
 * requests another, which fails as an opaque `SignatureDoesNotMatch` rather than as anything that names the
 * character. The unreserved set is exactly `A-Za-z0-9-_.~`.
 *
 * **Example** (Encode reserved path characters)
 *
 * ```ts
 * import { uriEncode } from "./sigv4.ts"
 *
 * uriEncode("a b+c") // => "a%20b%2Bc"
 * ```
 *
 * @category formatting
 */
export const uriEncode = (value: string): string =>
  pipe(
    encodeURIComponent(value),
    Str.replaceAll("!", "%21"),
    Str.replaceAll("'", "%27"),
    Str.replaceAll("(", "%28"),
    Str.replaceAll(")", "%29"),
    Str.replaceAll("*", "%2A")
  )

/**
 * Plain-object credentials and coordinates used to sign a request.
 *
 * **Example** (Validate SigV4Credentials input)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import * as S from "effect/Schema"
 *
 * import { SigV4Credentials } from "./sigv4.ts"
 *
 * const input = {
 *   accessKeyId: "example-access",
 *   secretAccessKey: Redacted.make("example-secret"),
 *   region: "us-east-1",
 *   service: "s3"
 * }
 * S.is(SigV4Credentials)(input) // => true
 * ```
 *
 * @see {@link SigV4Credentials.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SigV4Credentials extends S.Opaque<SigV4Credentials, { readonly brand: unique symbol }>()(
  S.Struct({
    accessKeyId: S.String.pipe(S.annotateKey({ description: "The public access key identifier." })),
    secretAccessKey: S.Redacted(S.String).pipe(
      S.annotateKey({ description: "The signing secret, opened once by the caller through Secret.forSigning." })
    ),
    sessionToken: S.String.pipe(
      S.Redacted,
      S.optionalKey,
      S.annotateKey({ description: "A temporary session token, absent otherwise." })
    ),
    region: S.String.pipe(S.annotateKey({ description: "The signing region." })),
    service: S.String.pipe(
      S.annotateKey({
        description: "The signing service, usually s3, though the algorithm is not S3-specific."
      })
    )
  }).pipe(
    $I.annotate("SigV4Credentials", {
      description: "Plain-object credentials and coordinates used to sign a request."
    })
  )
) {}

export declare namespace SigV4Credentials {
  /**
   * {@link SigV4Credentials} as it is encoded.
   *
   * @see {@link SigV4Credentials} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly accessKeyId: string
    readonly secretAccessKey: Redacted.Redacted<string>
    readonly sessionToken?: Redacted.Redacted<string>
    readonly region: string
    readonly service: string
  }
}

/**
 * {@link SigV4Credentials} with its secrets opened: what {@link canonicalize} and {@link sign} read.
 *
 * **Details**
 *
 * The caller opens the secrets once, through `Secret.forSigning`, which masks each value before handing it over;
 * this module never opens a `Redacted` itself. It is a plain interface on purpose, so no schema holds a secret in
 * clear text.
 *
 * **Example** (Open credentials for signing)
 *
 * ```ts
 * import type { OpenedCredentials } from "./sigv4.ts"
 *
 * const credentials: OpenedCredentials = {
 *   accessKeyId: "example-access-key",
 *   secretAccessKey: "example-secret-key",
 *   region: "us-east-1",
 *   service: "s3"
 * }
 * credentials.service // => "s3"
 * ```
 *
 * @see {@link SigV4Credentials} for the sealed form, whose secrets stay redacted.
 * @category models
 */
export interface OpenedCredentials {
  readonly accessKeyId: string
  readonly secretAccessKey: string
  readonly sessionToken?: string
  readonly region: string
  readonly service: string
}

/**
 * A plain-object request with the exact payload and reproducible signing instant.
 *
 * **Example** (Validate SigV4Request input)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as S from "effect/Schema"
 *
 * import { SigV4Request } from "./sigv4.ts"
 *
 * const input = {
 *   method: "GET",
 *   path: "/object.txt",
 *   host: "example.s3.amazonaws.com",
 *   headers: {},
 *   body: new Uint8Array(),
 *   now: DateTime.makeUnsafe("2013-05-24T00:00:00Z").pipe(DateTime.toDateUtc)
 * }
 * S.is(SigV4Request)(input) // => true
 * ```
 *
 * @see {@link SigV4Request.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SigV4Request extends S.Opaque<SigV4Request, { readonly brand: unique symbol }>()(
  S.Struct({
    method: S.String.pipe(S.annotateKey({ description: "The HTTP method, preserved verbatim." })),
    path: S.String.pipe(S.annotateKey({ description: "The raw object path, including empty segments." })),
    encodedPathPrefix: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "An already encoded endpoint path prefix; omitted requests retain raw-path signing."
      })
    ),
    host: S.String.pipe(S.annotateKey({ description: "The host and optional port sent to the server." })),
    headers: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "String-valued headers in any case and order." })
    ),
    body: S.Uint8Array.pipe(S.annotateKey({ description: "The exact payload bytes." })),
    now: S.instanceOf(Date).pipe(S.annotateKey({ description: "The explicit JavaScript Date signing instant." }))
  }).pipe(
    $I.annotate("SigV4Request", {
      description: "A plain-object request with the exact payload and reproducible signing instant."
    })
  )
) {}

export declare namespace SigV4Request {
  /**
   * {@link SigV4Request} as it is encoded.
   *
   * @see {@link SigV4Request} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly method: string
    readonly path: string
    readonly encodedPathPrefix?: string
    readonly host: string
    readonly headers: { readonly [name: string]: string }
    readonly body: Uint8Array
    readonly now: Date
  }
}

/**
 * The headers a request will be signed over, and the canonical request built from them.
 *
 * @category models
 */
export interface CanonicalRequest {
  /** The headers to send, lower-cased, whitespace-collapsed and including the signing headers. */
  readonly headers: Record<string, string>
  /** The canonical request string the signature covers. */
  readonly canonicalRequest: string
  /** The sorted, `;`-joined names of the signed headers. */
  readonly signedHeaders: string
  /** The `x-amz-date` timestamp. */
  readonly amzDate: string
  /** The `YYYYMMDD` date of the credential scope. */
  readonly dateStamp: string
}

const timestamps = (now: Date): { readonly amzDate: string; readonly dateStamp: string } => {
  const amzDate = `${pipe(now.toISOString(), Str.replace(/[:-]|\.\d{3}/g, ""), Str.slice(0, 15))}Z`
  return { amzDate, dateStamp: Str.slice(0, 8)(amzDate) }
}

const byName = Order.mapInput(Order.String, (entry: readonly [string, string]) => entry[0])

/**
 * Assemble the headers that will be signed, and the canonical request over them.
 *
 * **Details**
 *
 * Exported separately from {@link sign} so a test can pin it against AWS's **own documented** canonical request
 * rather than against this implementation's output. Data-first `canonicalize(request, credentials)`; data-last
 * `canonicalize(credentials)(request)`.
 *
 * **Gotchas**
 *
 * Canonical headers must be lowercased, whitespace-collapsed and sorted by name. The signature covers this exact
 * string; a different order yields SignatureDoesNotMatch with no more precise server diagnosis.
 *
 * @category converting
 */
export const canonicalize: {
  /**
   * Data-first: the request and the credentials.
   *
   * **Example** (Inspect canonical signing headers)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { canonicalize } from "./sigv4.ts"
   *
   * const request = {
   *   method: "GET",
   *   path: "/object.txt",
   *   host: "example.s3.amazonaws.com",
   *   headers: {},
   *   body: new Uint8Array(),
   *   now: DateTime.makeUnsafe("2013-05-24T00:00:00Z").pipe(DateTime.toDateUtc)
   * }
   * const credentials = {
   *   accessKeyId: "example-access-key",
   *   secretAccessKey: "example-secret-key",
   *   region: "us-east-1",
   *   service: "s3"
   * }
   *
   * canonicalize(request, credentials).signedHeaders // => "host;x-amz-content-sha256;x-amz-date"
   * ```
   */
  (request: SigV4Request.Encoded, credentials: OpenedCredentials): CanonicalRequest
  /**
   * Data-last: the credentials, giving a function of the request.
   *
   * **Example** (Canonicalize requests with one set of credentials)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { canonicalize } from "./sigv4.ts"
   *
   * const credentials = {
   *   accessKeyId: "example-access-key",
   *   secretAccessKey: "example-secret-key",
   *   region: "us-east-1",
   *   service: "s3"
   * }
   * const request = {
   *   method: "GET",
   *   path: "/object.txt",
   *   host: "example.s3.amazonaws.com",
   *   headers: {},
   *   body: new Uint8Array(),
   *   now: DateTime.makeUnsafe("2013-05-24T00:00:00Z").pipe(DateTime.toDateUtc)
   * }
   *
   * canonicalize(credentials)(request).amzDate // => "20130524T000000Z"
   * ```
   */
  (credentials: OpenedCredentials): (request: SigV4Request.Encoded) => CanonicalRequest
} = dual(2, (request: SigV4Request.Encoded, credentials: OpenedCredentials): CanonicalRequest => {
  const { amzDate, dateStamp } = timestamps(request.now)
  const payloadHash = sha256Hex(request.body)

  const normalized = R.reduce(request.headers, R.empty<string, string>(), (headers, value, name) => {
    const lowered = foldCase(name)
    const trimmed = trimEdges(value)
    return R.set(
      headers,
      lowered,
      O.match(R.get(headers, lowered), {
        onNone: () => trimmed,
        onSome: (previous) => `${previous}, ${trimmed}`
      })
    )
  })
  const signingHeaders: Record<string, string> = {
    ...R.remove(normalized, "authorization"),
    host: request.host,
    "x-amz-date": amzDate,
    "x-amz-content-sha256": payloadHash,
    ...O.getSomesStruct({
      "x-amz-security-token": O.fromUndefinedOr(credentials.sessionToken)
    })
  }
  const headers = R.map(signingHeaders, flow(trimEdges, Str.replace(/\s+/g, " ")))

  const canonicalEntries = A.sort(R.toEntries(headers), byName)
  const canonicalHeaders = A.join(
    A.map(canonicalEntries, ([name, value]) => `${name}:${value}\n`),
    ""
  )
  const signedHeaders = A.join(
    A.map(canonicalEntries, ([name]) => name),
    ";"
  )

  const encodedObjectPath = A.join(
    A.map(Str.split(Str.startsWith("/")(request.path) ? request.path : `/${request.path}`, "/"), uriEncode),
    "/"
  )
  const pathPrefix = P.isString(request.encodedPathPrefix) ? request.encodedPathPrefix : ""
  const canonicalPath = `${pathPrefix}${encodedObjectPath}`

  return {
    headers,
    signedHeaders,
    amzDate,
    dateStamp,
    canonicalRequest: A.join([request.method, canonicalPath, "", canonicalHeaders, signedHeaders, payloadHash], "\n")
  }
})

/**
 * Derive a signing key.
 *
 * **Details**
 *
 * Four nested HMACs over date, region, service and the literal `aws4_request`. Exported so a test can reproduce
 * AWS's documented derivation example. Data-first `signingKey(secret, date, region, service)`; data-last
 * `signingKey(date, region, service)(secret)`.
 *
 * **Gotchas**
 *
 * SigV4 requires synchronous HMAC, which Effect Crypto cannot provide; derive signing keys through native crypto.
 *
 * @category converting
 */
export const signingKey: {
  /**
   * Data-first: the secret, the date stamp, the region and the service.
   *
   * **Example** (Derive a SHA-256 signing key)
   *
   * ```ts
   * import { signingKey } from "./sigv4.ts"
   *
   * signingKey("example-secret-key", "20130524", "us-east-1", "s3").length // => 32
   * ```
   */
  (secretAccessKey: string, dateStamp: string, region: string, service: string): Uint8Array
  /**
   * Data-last: the date stamp, the region and the service, giving a function of the secret.
   *
   * **Example** (Derive signing keys for one scope)
   *
   * ```ts
   * import { signingKey } from "./sigv4.ts"
   *
   * signingKey("20130524", "us-east-1", "s3")("example-secret-key").length // => 32
   * ```
   */
  (dateStamp: string, region: string, service: string): (secretAccessKey: string) => Uint8Array
} = dual(4, (secretAccessKey: string, dateStamp: string, region: string, service: string): Uint8Array =>
  hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), region), service), "aws4_request")
)

/**
 * Sign a request, returning the headers to send.
 *
 * **Details**
 *
 * The returned record is the caller's headers **plus** everything signing added (`host`, `x-amz-date`,
 * `x-amz-content-sha256`, the optional `x-amz-security-token` and `authorization`), so a caller sends exactly what
 * was signed rather than assembling a second, subtly different set. Data-first `sign(request, credentials)`;
 * data-last `sign(credentials)(request)`.
 *
 * @category converting
 */
export const sign: {
  /**
   * Data-first: the request and the credentials.
   *
   * **Example** (Sign a reproducible S3 request)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { sign } from "./sigv4.ts"
   *
   * const request = {
   *   method: "GET",
   *   path: "/object.txt",
   *   host: "example.s3.amazonaws.com",
   *   headers: {},
   *   body: new Uint8Array(),
   *   now: DateTime.makeUnsafe("2013-05-24T00:00:00Z").pipe(DateTime.toDateUtc)
   * }
   * const credentials = {
   *   accessKeyId: "example-access-key",
   *   secretAccessKey: "example-secret-key",
   *   region: "us-east-1",
   *   service: "s3"
   * }
   *
   * sign(request, credentials)["x-amz-date"] // => "20130524T000000Z"
   * ```
   */
  (request: SigV4Request.Encoded, credentials: OpenedCredentials): Record<string, string>
  /**
   * Data-last: the credentials, giving a function of the request.
   *
   * **Example** (Sign requests with one set of credentials)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { sign } from "./sigv4.ts"
   *
   * const credentials = {
   *   accessKeyId: "example-access-key",
   *   secretAccessKey: "example-secret-key",
   *   region: "us-east-1",
   *   service: "s3"
   * }
   * const request = {
   *   method: "GET",
   *   path: "/object.txt",
   *   host: "example.s3.amazonaws.com",
   *   headers: {},
   *   body: new Uint8Array(),
   *   now: DateTime.makeUnsafe("2013-05-24T00:00:00Z").pipe(DateTime.toDateUtc)
   * }
   *
   * sign(credentials)(request).host // => "example.s3.amazonaws.com"
   * ```
   */
  (credentials: OpenedCredentials): (request: SigV4Request.Encoded) => Record<string, string>
} = dual(2, (request: SigV4Request.Encoded, credentials: OpenedCredentials): Record<string, string> => {
  const { headers, canonicalRequest, signedHeaders, amzDate, dateStamp } = canonicalize(request, credentials)
  const scope = `${dateStamp}/${credentials.region}/${credentials.service}/aws4_request`
  const stringToSign = A.join([ALGORITHM, amzDate, scope, sha256Hex(canonicalRequest)], "\n")
  const key = signingKey(credentials.secretAccessKey, dateStamp, credentials.region, credentials.service)
  const signature = Hex.encode(hmac(key, stringToSign))

  return {
    ...headers,
    authorization: `${ALGORITHM} Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
  }
})

/**
 * The hex SHA-256 of a string, for tests that pin an intermediate.
 *
 * **Example** (Hash an empty payload)
 *
 * ```ts
 * import { digestHex } from "./sigv4.ts"
 *
 * digestHex("") // => "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * ```
 *
 * @category converting
 */
export const digestHex: (value: string | Uint8Array) => string = sha256Hex
