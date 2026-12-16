/**
 * Durable blob storage with a metadata channel, over the Actions cache or S3.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"
import type * as HttpMethod from "effect/http/HttpMethod"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { ActionOutputs } from "./ActionOutputs.service.ts"
import type { BlobEnvelopeError } from "./BlobEnvelope.rules.ts"
import { Secret } from "./Secret.rules.ts"
import { $I } from "./internal/identity.ts"
import { detailText, framed, statusText } from "./internal/messageText.ts"
import { sign, uriEncode } from "./internal/sigv4.ts"
import type { FramedEntry } from "./internal/storedBlob.ts"
import { framedGet, framedPut } from "./internal/storedBlob.ts"
import { unstubbed } from "./internal/testDouble.ts"

// literal-case: complete URL path segments, as URL normalization reads them
const DotSegment = LiteralKit([".", ".."]).pipe(
  $I.annotate("DotSegment", { description: "Complete path segments that URL normalization would resolve." })
)

// literal-case: URL protocol strings, as the WHATWG URL parser spells them
const EndpointProtocol = LiteralKit(["http:", "https:"]).pipe(
  $I.annotate("EndpointProtocol", { description: "Protocols supported by the S3 HTTP transport." })
)

/**
 * Why a blob could not be stored or retrieved.
 *
 * **Details**
 *
 * `Unreachable`: the store could not be contacted. `Refused`: it answered, unhappily; `status` says how.
 * `Misconfigured`: the layer was built with settings the store cannot use.
 *
 * **Example** (Recognise a refusal)
 *
 * ```ts
 * import { BlobStoreErrorReason } from "@beep/github-actions/BlobStore"
 *
 * BlobStoreErrorReason.is.Refused("Refused") // => true
 * ```
 *
 * @see {@link BlobStoreErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const BlobStoreErrorReason = LiteralKit(["Unreachable", "Refused", "Misconfigured"]).pipe(
  $I.annotate("BlobStoreErrorReason", { description: "Why a blob could not be stored or retrieved." })
)

export type BlobStoreErrorReason = typeof BlobStoreErrorReason.Type

export declare namespace BlobStoreErrorReason {
  /**
   * {@link BlobStoreErrorReason} as it is encoded.
   *
   * @see {@link BlobStoreErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Unreachable" | "Refused" | "Misconfigured"
}

/**
 * A blob cannot be stored or retrieved.
 *
 * **Example** (Describe a refused blob write)
 *
 * ```ts
 * import { BlobStoreError } from "@beep/github-actions/BlobStore"
 *
 * BlobStoreError.make({ reason: "Refused", key: "build/1", status: 403 }).message
 * // => "The blob store refused \"build/1\" with status 403"
 * ```
 *
 * @see {@link BlobStoreError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class BlobStoreError extends S.TaggedError<BlobStoreError, { readonly brand: unique symbol }>(
  $I.id("BlobStoreError")
)(
  "BlobStoreError",
  {
    reason: BlobStoreErrorReason.pipe(
      S.annotateKey({
        description:
          "`Unreachable`: the store could not be contacted. `Refused`: it answered, unhappily; `status` says how. `Misconfigured`: the layer was built with settings the store cannot use."
      })
    ),
    key: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The key involved. A stable identifier, never a value." })
    ),
    status: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "The HTTP status, when the store answered." })),
    detail: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "What is wrong, when the reason alone does not say." })
    ),
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "A blob cannot be stored or retrieved." }
) {
  /**
   * Guards whether an unknown value is a {@link BlobStoreError}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Describes the storage failure with the available key, status and detail.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { BlobStoreError } from "@beep/github-actions/BlobStore"
   *
   * BlobStoreError.make({ reason: "Unreachable", key: "build/1" }).message
   * // => "The blob store could not be reached for \"build/1\""
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return BlobStoreErrorReason.match(this.reason, {
      Unreachable: () => `The blob store could not be reached${framed({ prefix: ' for "', closing: '"' })(this.key)}`,
      Refused: () => `The blob store refused "${this.key}"${statusText(this.status)}${detailText(this.detail)}`,
      Misconfigured: () => `The blob store is misconfigured${detailText(this.detail)}`
    })
  }
}

export declare namespace BlobStoreError {
  /**
   * {@link BlobStoreError} as it is encoded.
   *
   * @see {@link BlobStoreError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BlobStoreError"
    readonly reason: BlobStoreErrorReason.Encoded
    readonly key?: string
    readonly status?: number
    readonly detail?: string
    readonly cause?: S.Json
  }
}

/**
 * A stored value: the caller's metadata beside the bytes it describes.
 *
 * @category models
 */
export interface StoredBlob<A> {
  /** The payload, verbatim. */
  readonly body: Uint8Array
  /** The caller's own metadata, decoded through the caller's own schema. */
  readonly metadata: A
}

/**
 * The members of the {@link BlobStore} service: `get`, `put` and `has` over blobs that carry the caller's own
 * metadata.
 *
 * **Gotchas**
 *
 * The S3 backend keeps the endpoint's existing path escapes and encodes only raw object key segments. Its credentials
 * are registered with the runner's log mask once, not per object.
 *
 * @category services
 */
export interface BlobStoreShape {
  /**
   * Read a blob, or nothing if the key is absent.
   *
   * **Details**
   *
   * Fails with {@link BlobStoreError}, or a {@link BlobEnvelopeError} when the stored bytes are not a valid envelope
   * for `schema`. Data-first `get(key, schema)`; data-last `get(schema)(key)`.
   */
  readonly get: {
    /**
     * Data-first: the key and the metadata's schema.
     *
     * **Example** (Read a blob)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     *
     * import type { BlobStoreShape } from "@beep/github-actions/BlobStore"
     * import { BlobStore } from "@beep/github-actions/BlobStore"
     *
     * const program = Effect.flatMap(BlobStore, (store: BlobStoreShape) => store.get("build/1", S.String))
     * const task = Effect.gen(function* () {
     *   const services = yield* Layer.build(BlobStore.layerMemory)
     *   return yield* program.pipe(Effect.provideContext(services))
     * }).pipe(Effect.scoped)
     * task.pipe(Effect.runSync, O.isNone) // => true
     * ```
     */
    <A, I>(
      self: string,
      schema: S.Codec<A, I>
    ): Effect.Effect<O.Option<StoredBlob<A>>, BlobStoreError | BlobEnvelopeError>
    /**
     * Data-last: the metadata's schema, giving a function of the key.
     *
     * **Example** (Read a blob in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     *
     * import type { BlobStoreShape } from "@beep/github-actions/BlobStore"
     * import { BlobStore } from "@beep/github-actions/BlobStore"
     *
     * const program = Effect.flatMap(BlobStore, (store: BlobStoreShape) => store.get(S.String)("build/1"))
     * const task = Effect.gen(function* () {
     *   const services = yield* Layer.build(BlobStore.layerMemory)
     *   return yield* program.pipe(Effect.provideContext(services))
     * }).pipe(Effect.scoped)
     * task.pipe(Effect.runSync, O.isNone) // => true
     * ```
     */
    <A, I>(
      schema: S.Codec<A, I>
    ): (self: string) => Effect.Effect<O.Option<StoredBlob<A>>, BlobStoreError | BlobEnvelopeError>
  }
  /** Whether a key is present, without moving the body. */
  readonly has: (key: string) => Effect.Effect<boolean, BlobStoreError>
  /**
   * Write a blob.
   *
   * **Details**
   *
   * Data-first `put(key, blob, schema)`; data-last `put(blob, schema)(key)`.
   */
  readonly put: {
    /**
     * Data-first: the key, the blob and the metadata's schema.
     *
     * **Example** (Write a blob)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as S from "effect/Schema"
     *
     * import type { BlobStoreShape } from "@beep/github-actions/BlobStore"
     * import { BlobStore } from "@beep/github-actions/BlobStore"
     *
     * const program = Effect.gen(function* () {
     *   const store: BlobStoreShape = yield* BlobStore
     *   yield* store.put("build/1", { metadata: "tag", body: new Uint8Array([1]) }, S.String)
     *   return yield* store.has("build/1")
     * })
     * const task = Effect.gen(function* () {
     *   const services = yield* Layer.build(BlobStore.layerMemory)
     *   return yield* program.pipe(Effect.provideContext(services))
     * }).pipe(Effect.scoped)
     * Effect.runSync(task) // => true
     * ```
     */
    <A, I>(
      self: string,
      blob: StoredBlob<A>,
      schema: S.Codec<A, I>
    ): Effect.Effect<void, BlobStoreError | BlobEnvelopeError>
    /**
     * Data-last: the blob and the metadata's schema, giving a function of the key.
     *
     * **Example** (Write a blob in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as S from "effect/Schema"
     *
     * import type { BlobStoreShape } from "@beep/github-actions/BlobStore"
     * import { BlobStore } from "@beep/github-actions/BlobStore"
     *
     * const program = Effect.gen(function* () {
     *   const store: BlobStoreShape = yield* BlobStore
     *   yield* store.put({ metadata: "tag", body: new Uint8Array([1]) }, S.String)("build/1")
     *   return yield* store.has("build/1")
     * })
     * const task = Effect.gen(function* () {
     *   const services = yield* Layer.build(BlobStore.layerMemory)
     *   return yield* program.pipe(Effect.provideContext(services))
     * }).pipe(Effect.scoped)
     * Effect.runSync(task) // => true
     * ```
     */
    <A, I>(
      blob: StoredBlob<A>,
      schema: S.Codec<A, I>
    ): (self: string) => Effect.Effect<void, BlobStoreError | BlobEnvelopeError>
  }
}

/**
 * How to reach an S3-compatible object store.
 *
 * **Details**
 *
 * Addressing is always **path-style** (`<endpoint>/<bucket>/<key>`), which is what makes the same layer work against
 * R2, MinIO and Spaces: virtual-host addressing needs per-bucket DNS that none of them provide the same way. Omitting
 * the endpoint targets AWS itself.
 *
 * **Example** (Validate an S3 configuration)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import * as S from "effect/Schema"
 *
 * import { S3Config } from "@beep/github-actions/BlobStore"
 *
 * S.is(S3Config)({
 *   bucket: "build-cache",
 *   region: "us-east-1",
 *   accessKeyId: "example-key",
 *   secretAccessKey: Redacted.make("example-secret")
 * }) // => true
 * ```
 *
 * @see {@link S3Config.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class S3Config extends S.Opaque<S3Config, { readonly brand: unique symbol }>()(
  S.Struct({
    bucket: S.String.pipe(S.annotateKey({ description: "The bucket name." })),
    region: S.String.pipe(
      S.annotateKey({ description: "The bucket's region, used for SigV4 signing and the default AWS endpoint." })
    ),
    endpoint: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "A custom path-style endpoint. Omitting it targets AWS itself." })
    ),
    accessKeyId: S.String.pipe(S.annotateKey({ description: "The access key id." })),
    secretAccessKey: S.Redacted(S.String).pipe(
      S.annotateKey({ description: "The secret access key, masked in the runner log and opened only to sign." })
    ),
    sessionToken: S.String.pipe(
      S.Redacted,
      S.optionalKey,
      S.annotateKey({ description: "For temporary credentials." })
    ),
    prefix: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Prepended to every key, so one bucket can hold several caches." })
    )
  }).pipe($I.annotate("S3Config", { description: "How to reach an S3-compatible object store." }))
) {}

export declare namespace S3Config {
  /**
   * {@link S3Config} as it is encoded.
   *
   * @see {@link S3Config} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly bucket: string
    readonly region: string
    readonly endpoint?: string
    readonly accessKeyId: string
    readonly secretAccessKey: Redacted.Redacted<string>
    readonly sessionToken?: Redacted.Redacted<string>
    readonly prefix?: string
  }
}

const dies = unstubbed("BlobStore.makeTest")

const unstubbedMembers: BlobStoreShape = {
  get: dual(
    2,
    <A, I>(
      _key: string,
      _schema: S.Codec<A, I>
    ): Effect.Effect<O.Option<StoredBlob<A>>, BlobStoreError | BlobEnvelopeError> => dies("get")
  ),
  put: dual(
    3,
    <A, I>(
      _key: string,
      _blob: StoredBlob<A>,
      _schema: S.Codec<A, I>
    ): Effect.Effect<void, BlobStoreError | BlobEnvelopeError> => dies("put")
  ),
  has: () => dies("has")
}

/**
 * Durable blob storage with a metadata channel.
 *
 * **Details**
 *
 * `get`/`put`/`has` over `Uint8Array` **plus the caller's own metadata**, framed by {@link BlobEnvelope}. The metadata
 * channel is the reason this exists: fields like a cache tag or a duration travel as schema-typed metadata, and a
 * format revision is detected in the blob rather than by prefixing keys.
 *
 * Deliberately no `list` and no `remove`: eviction belongs to the backend, and both backends already have one.
 *
 * Backends: {@link BlobStore.layerS3}, `GitHubCacheBlobStore.layer` and the in-memory {@link BlobStore.layerMemory}.
 *
 * **Example** (Store and retrieve a blob with typed metadata)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * import type { BlobStoreShape } from "@beep/github-actions/BlobStore"
 * import { BlobStore } from "@beep/github-actions/BlobStore"
 *
 * const program = Effect.gen(function* () {
 *   const store: BlobStoreShape = yield* BlobStore
 *   yield* store.put("build/1", { metadata: "x", body: new Uint8Array([1, 2, 3]) }, S.String)
 *   const stored = yield* store.get("build/1", S.String)
 *   return O.isSome(stored)
 * })
 * const task = Effect.gen(function* () {
 *   const services = yield* Layer.build(BlobStore.layerMemory)
 *   return yield* program.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 * Effect.runSync(task) // => true
 * ```
 *
 * @category services
 */
export class BlobStore extends Context.Service<BlobStore, BlobStoreShape>()($I.id("BlobStore")) {
  /**
   * An S3-compatible backend, signed with SigV4.
   *
   * **Details**
   *
   * No `@aws-sdk/*` dependency: signing is a specified algorithm over strings and HMACs, and this package already has
   * `node:crypto`. The SDK's weight is in credential management, retries and a service catalogue none of which this
   * needs.
   *
   * A parameterized layer factory mints a fresh layer per call and layers memoize by reference: bind it to a `const`
   * rather than calling it at each composition site.
   *
   * **Example** (Configure an S3-compatible backend)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as Redacted from "effect/Redacted"
   *
   * import { BlobStore } from "@beep/github-actions/BlobStore"
   *
   * const layer = BlobStore.layerS3({
   *   bucket: "build-cache",
   *   region: "us-east-1",
   *   accessKeyId: "example-key",
   *   secretAccessKey: Redacted.make("example-secret")
   * })
   * Layer.isLayer(layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerS3 = (
    config: S3Config.Encoded
  ): Layer.Layer<BlobStore, never, HttpClient.HttpClient | ActionOutputs> =>
    Layer.effect(BlobStore, makeS3(config).pipe(Effect.map((shape) => BlobStore.of(shape))))

  /**
   * A test double. Unstubbed members die rather than reporting a miss.
   *
   * **Example** (Stub a key-presence check)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { BlobStore } from "@beep/github-actions/BlobStore"
   *
   * const store = BlobStore.makeTest({ has: () => Effect.succeed(true) })
   * Effect.runSync(store.has("build/1")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest: (overrides?: Partial<BlobStoreShape>) => BlobStoreShape = (overrides) => ({
    ...unstubbedMembers,
    ...overrides
  })

  /**
   * {@link BlobStore.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a stubbed blob service)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import type { BlobStoreShape } from "@beep/github-actions/BlobStore"
   * import { BlobStore } from "@beep/github-actions/BlobStore"
   *
   * const layer = BlobStore.layerTest({ has: () => Effect.succeed(false) })
   * const program = Effect.flatMap(BlobStore, (store: BlobStoreShape) => store.has("build/1"))
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(layer)
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task) // => false
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<BlobStoreShape>): Layer.Layer<BlobStore> =>
    Layer.sync(BlobStore, () => {
      const shape = BlobStore.makeTest(overrides)
      const get: BlobStoreShape["get"] = shape.get
      const has: BlobStoreShape["has"] = shape.has
      const put: BlobStoreShape["put"] = shape.put
      return BlobStore.of({ get, has, put })
    })

  /**
   * An in-memory backend.
   *
   * **Details**
   *
   * Not a stub: it runs the real {@link BlobEnvelope} framing, so a round trip through it exercises encode and decode
   * exactly as a network backend would. A test that wants to prove its metadata survives storage should use this
   * rather than a double whose `get` returns whatever its `put` was handed.
   *
   * **Example** (Round trip metadata through the memory backend)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   *
   * import type { BlobStoreShape } from "@beep/github-actions/BlobStore"
   * import { BlobStore } from "@beep/github-actions/BlobStore"
   *
   * const program = Effect.gen(function* () {
   *   const store: BlobStoreShape = yield* BlobStore
   *   yield* store.put("build/1", { metadata: "x", body: new Uint8Array([1, 2, 3]) }, S.String)
   *   const stored = yield* store.get("build/1", S.String)
   *   return O.map(stored, (blob) => blob.metadata)
   * })
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(BlobStore.layerMemory)
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task) // => O.some("x")
   * ```
   *
   * @category layers
   */
  static readonly layerMemory: Layer.Layer<BlobStore> = Layer.sync(BlobStore, () => {
    const entries = MutableHashMap.empty<string, Uint8Array>()
    const get: BlobStoreShape["get"] = framedGet(
      Effect.fnUntraced(function* (key: string): Effect.fn.Return<O.Option<Uint8Array>> {
        return MutableHashMap.get(entries, key)
      })
    )
    const put: BlobStoreShape["put"] = framedPut(
      Effect.fnUntraced(function* ({ key, framed }: FramedEntry): Effect.fn.Return<void> {
        MutableHashMap.set(entries, key, framed)
      })
    )
    const has: BlobStoreShape["has"] = Effect.fn("BlobStore.has")(function* (key: string): Effect.fn.Return<boolean> {
      return MutableHashMap.has(entries, key)
    })
    return BlobStore.of({ get, has, put })
  })
}

const OBJECT_PATH_DETAIL = "The object path must not contain complete . or .. segments"

const ENDPOINT_DETAIL = "The endpoint must be a valid absolute HTTP URL"

/**
 * One request the S3 backend sends: the URL to call and the signed headers to call it with.
 *
 * @category models
 */
interface SignedS3Request {
  readonly url: string
  readonly headers: Record<string, string>
}

/**
 * What the S3 backend signs: the method, the object path, the body and the signing instant.
 *
 * @category models
 */
interface S3RequestParts {
  readonly method: HttpMethod.HttpMethod
  readonly path: string
  readonly body: Uint8Array
  readonly now: DateTime.Utc
}

const stripTrailingSlashes = (pathname: string): string => {
  // Strip trailing slashes without a backtracking regex.
  let stripped = pathname
  while (Str.endsWith("/")(stripped)) {
    stripped = Str.slice(0, -1)(stripped)
  }
  return stripped
}

const makeS3 = Effect.fn("makeS3")(function* (
  config: S3Config.Encoded
): Effect.fn.Return<BlobStoreShape, never, HttpClient.HttpClient | ActionOutputs> {
  const http = yield* HttpClient.HttpClient
  const endpointResult = S.decodeResult(S.URLFromString)(
    P.isString(config.endpoint) ? config.endpoint : `https://s3.${config.region}.amazonaws.com`
  )

  // Opened once, here, through the package's secret seam, which masks each value with the runner's log filter
  // first. Opening it per request would emit a workflow command per object; the signer only reads the opened values.
  const secretAccessKey = yield* Secret.forSigning(config.secretAccessKey)
  const sessionToken = yield* O.fromUndefinedOr(config.sessionToken).pipe(
    O.map(Secret.forSigning),
    Effect.transposeOption
  )

  const objectPath = (key: string): string =>
    A.join([config.bucket, ...O.toArray(O.fromUndefinedOr(config.prefix)), key], "/")

  const request: {
    (endpoint: URL, parts: S3RequestParts): SignedS3Request
    (parts: S3RequestParts): (endpoint: URL) => SignedS3Request
  } = dual(2, (endpoint: URL, parts: S3RequestParts): SignedS3Request => {
    const encodedPathPrefix = stripTrailingSlashes(endpoint.pathname)
    const headers = sign(
      {
        method: parts.method,
        path: parts.path,
        encodedPathPrefix,
        host: endpoint.host,
        headers: {},
        body: parts.body,
        now: DateTime.toDateUtc(parts.now)
      },
      {
        accessKeyId: config.accessKeyId,
        secretAccessKey,
        ...O.getSomesStruct({ sessionToken }),
        region: config.region,
        service: "s3"
      }
    )
    return {
      url: `${endpoint.origin}${encodedPathPrefix}/${A.join(A.map(Str.split(parts.path, "/"), uriEncode), "/")}`,
      headers
    }
  })

  const send: {
    (
      method: HttpMethod.HttpMethod,
      key: string,
      body: Uint8Array
    ): Effect.Effect<HttpClientResponse.HttpClientResponse, BlobStoreError>
    (
      key: string,
      body: Uint8Array
    ): (method: HttpMethod.HttpMethod) => Effect.Effect<HttpClientResponse.HttpClientResponse, BlobStoreError>
  } = dual(
    3,
    Effect.fn("BlobStore.send")(function* (
      method: HttpMethod.HttpMethod,
      key: string,
      body: Uint8Array
    ): Effect.fn.Return<HttpClientResponse.HttpClientResponse, BlobStoreError> {
      const endpoint = yield* Effect.fromResult(endpointResult).pipe(
        Effect.mapError((cause) =>
          BlobStoreError.make({ reason: "Misconfigured", key, detail: ENDPOINT_DETAIL, cause })
        )
      )
      if (!S.is(EndpointProtocol)(endpoint.protocol) || Str.isEmpty(endpoint.host)) {
        return yield* BlobStoreError.make({ reason: "Misconfigured", key, detail: ENDPOINT_DETAIL })
      }
      if (Str.includes("?")(endpoint.href) || Str.includes("#")(endpoint.href)) {
        return yield* BlobStoreError.make({
          reason: "Misconfigured",
          key,
          detail: "The endpoint must not contain a search or hash"
        })
      }
      const path = objectPath(key)
      if (A.some(Str.split(path, "/"), S.is(DotSegment))) {
        return yield* BlobStoreError.make({ reason: "Misconfigured", key, detail: OBJECT_PATH_DETAIL })
      }
      const now = yield* DateTime.now
      const { url, headers } = request(endpoint, { method, path, body, now })
      const base = HttpClientRequest.make(method)(url, { headers })
      const built = body.byteLength === 0 ? base : HttpClientRequest.bodyUint8Array(base, body)
      return yield* http
        .execute(built)
        .pipe(Effect.mapError((cause) => BlobStoreError.make({ reason: "Unreachable", key, cause })))
    })
  )

  const accepted: {
    (key: string, status: number): Effect.Effect<void, BlobStoreError>
    (status: number): (key: string) => Effect.Effect<void, BlobStoreError>
  } = dual(2, (key: string, status: number): Effect.Effect<void, BlobStoreError> =>
    Bool.match(status < 200 || status >= 300, {
      onTrue: () => Effect.fail(BlobStoreError.make({ reason: "Refused", key, status })),
      onFalse: () => Effect.void
    })
  )

  const get: BlobStoreShape["get"] = framedGet(
    Effect.fnUntraced(function* (key: string): Effect.fn.Return<O.Option<Uint8Array>, BlobStoreError> {
      const response = yield* send("GET", key, new Uint8Array(0))
      if (response.status === 404) {
        return O.none()
      }
      yield* accepted(key, response.status)
      const buffer = yield* response.arrayBuffer.pipe(
        Effect.mapError((cause) => BlobStoreError.make({ reason: "Unreachable", key, cause }))
      )
      return O.some(new Uint8Array(buffer))
    })
  )

  const put: BlobStoreShape["put"] = framedPut(
    Effect.fnUntraced(function* ({ key, framed }: FramedEntry): Effect.fn.Return<void, BlobStoreError> {
      const response = yield* send("PUT", key, framed)
      yield* accepted(key, response.status)
    })
  )

  const has: BlobStoreShape["has"] = Effect.fn("BlobStore.has")(function* (
    key: string
  ): Effect.fn.Return<boolean, BlobStoreError> {
    const response = yield* send("HEAD", key, new Uint8Array(0))
    if (response.status === 404) {
      return false
    }
    yield* accepted(key, response.status)
    return true
  })

  return { get, has, put }
})
