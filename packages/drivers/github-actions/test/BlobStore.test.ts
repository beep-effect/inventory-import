import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestClock from "effect/testing/TestClock"

import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
import { NotABlobEnvelopeError } from "@beep/github-actions/BlobEnvelope"
import type { BlobStoreShape, S3Config } from "@beep/github-actions/BlobStore"
import { BlobStore, BlobStoreError } from "@beep/github-actions/BlobStore"

import { $I } from "../src/internal/identity.ts"
import { canonicalize, digestHex, sign, signingKey, uriEncode } from "../src/internal/sigv4.ts"
import { UnstubbedMemberError } from "../src/internal/testDouble.ts"

interface AlternateBlobStoreShape extends BlobStoreShape {}

class AlternateBlobStore extends Context.Service<AlternateBlobStore, AlternateBlobStoreShape>()(
  $I.id("BlobStoreTestAlternateBlobStore")
) {}

class Meta extends S.Class<Meta, { readonly brand: unique symbol }>($I.id("BlobStoreTestMeta"))(
  { tag: S.String, durationMs: S.Finite },
  { description: "The metadata the blob store tests store beside a body." }
) {}

const fetchStub = (
  handle: (
    input: Parameters<typeof globalThis.fetch>[0],
    init: Parameters<typeof globalThis.fetch>[1]
  ) => Response | Promise<Response>
): typeof globalThis.fetch =>
  Object.assign(
    (input: Parameters<typeof globalThis.fetch>[0], init: Parameters<typeof globalThis.fetch>[1]) =>
      Promise.resolve(handle(input, init)),
    { preconnect: () => {} }
  )

const CONFIG: S3Config.Encoded = {
  bucket: "cache",
  region: "auto",
  endpoint: "https://account.r2.cloudflarestorage.com",
  accessKeyId: "AKIAEXAMPLE",
  secretAccessKey: Redacted.make("secret-key")
}

const SIGNING = {
  accessKeyId: CONFIG.accessKeyId,
  secretAccessKey: "secret-key",
  region: CONFIG.region,
  service: "s3"
}

interface RecordingOutputs {
  readonly masked: Array<string>
  readonly layer: Layer.Layer<ActionOutputs>
}

const recordingOutputs = (): RecordingOutputs => {
  const masked: Array<string> = []
  const layer = ActionOutputs.layerTest({
    setSecret: (value) =>
      Effect.suspend(() => {
        masked.push(value)
        return Effect.void
      })
  })
  return { masked, layer }
}

const s3With = (setup: {
  readonly fake: typeof globalThis.fetch
  readonly config: S3Config.Encoded
  readonly outputs: RecordingOutputs
}) =>
  BlobStore.layerS3(setup.config).pipe(
    Layer.provide(
      Layer.mergeAll(
        setup.outputs.layer,
        FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(setup.fake)))
      )
    )
  )

const s3 = (fake: typeof globalThis.fetch) => s3With({ fake, config: CONFIG, outputs: recordingOutputs() })

const pathLine = (canonicalRequest: string): O.Option<string> => A.get(Str.split(canonicalRequest, "\n"), 1)

const authorizationOf = (headers: Record<string, string>): string =>
  A.join(A.getSomes([R.get(headers, "authorization")]), "")

const methodOf = (init: Parameters<typeof globalThis.fetch>[1]): string => {
  const method = init?.method
  return P.isString(method) ? method : "GET"
}

const hasSearchOrHash = P.or(Str.includes("?"), Str.includes("#"))

describe("SigV4", () => {
  it("reproduces AWS's documented canonical request for GET Object", () => {
    const { canonicalRequest } = canonicalize(
      {
        method: "GET",
        path: "test.txt",
        host: "examplebucket.s3.amazonaws.com",
        headers: { range: "bytes=0-9" },
        body: new Uint8Array(0),
        now: DateTime.toDateUtc(DateTime.makeUnsafe("2013-05-24T00:00:00.000Z"))
      },
      {
        accessKeyId: "AKIAIOSFODNN7EXAMPLE",
        secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
        region: "us-east-1",
        service: "s3"
      }
    )
    assert.strictEqual(
      digestHex(canonicalRequest),
      "7344ae5b7ee6c3e7e6b0fe0640412a37625d1fbfff95c48bbb2dc43964946972",
      "the oracle is AWS's published hash; its example is virtual-host addressed, so the path is just the key"
    )
  })

  it("reproduces AWS's documented signing-key derivation", () => {
    const key = signingKey("wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", "20120215", "us-east-1", "iam")
    assert.strictEqual(
      Buffer.from(key).toString("hex"),
      "f4780e2d9f65fa895f9c67b32ce1baf0b0d8a43505a000a1a9e090d414db404d"
    )
  })

  it("encodes the characters encodeURIComponent leaves alone", () => {
    assert.strictEqual(
      uriEncode("a!b'c(d)e*f"),
      "a%21b%27c%28d%29e%2Af",
      "!'()* are reserved to AWS; left raw, the key signs one string, requests another, and gets SignatureDoesNotMatch"
    )
    assert.strictEqual(uriEncode("plain-file_name.tar~gz"), "plain-file_name.tar~gz")
  })

  it("signs the headers it returns, so nothing is sent unsigned", () => {
    const headers = sign(
      {
        method: "PUT",
        path: "bucket/key",
        host: "example.test",
        headers: {},
        body: new Uint8Array([1, 2, 3]),
        now: DateTime.toDateUtc(DateTime.makeUnsafe("2024-01-01T00:00:00.000Z"))
      },
      {
        accessKeyId: "AK",
        secretAccessKey: "SK",
        region: "us-east-1",
        service: "s3",
        sessionToken: "ST"
      }
    )
    const signedHeaders = A.flatMap(
      A.getSomes([O.fromNullishOr(/SignedHeaders=([^,]+)/.exec(authorizationOf(headers))?.[1])]),
      Str.split(";")
    )
    const sent = A.sort(
      A.filter(R.keys(headers), (name) => name !== "authorization"),
      Order.String
    )
    assert.deepStrictEqual(A.sort(signedHeaders, Order.String), sent, "every header sent must be a header signed")
    assert.include(signedHeaders, "x-amz-security-token", "a session token must be signed, not merely sent")
  })

  it("sorts canonical headers regardless of insertion order", () => {
    const request = {
      method: "GET",
      path: "bucket/key",
      host: "example.test",
      body: new Uint8Array(0),
      now: DateTime.toDateUtc(DateTime.makeUnsafe("2024-01-01T00:00:00.000Z"))
    }
    const credentials = { accessKeyId: "AK", secretAccessKey: "SK", region: "us-east-1", service: "s3" }
    const first = canonicalize({ ...request, headers: { "z-last": "1", "a-first": "2" } }, credentials)
    const second = canonicalize({ ...request, headers: { "a-first": "2", "z-last": "1" } }, credentials)
    assert.strictEqual(
      first.canonicalRequest,
      second.canonicalRequest,
      "the signature covers this string; an order-dependent form signs validly and the server rejects it"
    )
  })
})

describe("BlobStore", () => {
  describe("the S3 backend", () => {
    for (const [endpointPath, encodedPathPrefix] of [
      ["/s3", "/s3"],
      ["/s3///", "/s3"],
      ["/gateway%2ftenant/sp%20ace/%252F", "/gateway%2ftenant/sp%20ace/%252F"],
      ["/gateway%2ftenant/sp%20ace/%252F///", "/gateway%2ftenant/sp%20ace/%252F"]
    ] as const) {
      const seen: Array<HttpClientRequest.HttpClientRequest> = []
      const http = HttpClient.make((request) => {
        seen.push(request)
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(null, {
              status: request.method === "GET" ? 404 : 200
            })
          )
        )
      })
      const layer = BlobStore.layerS3({
        ...CONFIG,
        endpoint: `https://example.test:9000${endpointPath}`,
        prefix: "ci?#%/"
      }).pipe(
        Layer.provide(
          Layer.mergeAll(
            ActionOutputs.layerTest({ setSecret: () => Effect.void }),
            Layer.succeed(HttpClient.HttpClient)(http)
          )
        )
      )
      it.layer(layer, { timeout: "10 seconds" })((it) => {
        it.effect(
          `signs and sends the exact endpoint path ${endpointPath} for GET, PUT and HEAD`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            yield* TestClock.setTime(1704067200000)
            const store = yield* BlobStore
            const key = "a%2Fb//?#"
            const got = yield* store.get(key, Meta)
            assertNone(got)
            yield* store.put(
              key,
              {
                metadata: Meta.make({ tag: "endpoint", durationMs: 1 }),
                body: new Uint8Array([7])
              },
              Meta
            )
            const has1 = yield* store.has(key)
            assert.isTrue(has1)
            assert.deepStrictEqual(
              A.map(seen, (entry) => entry.method),
              ["GET", "PUT", "HEAD"]
            )
            for (const entry of seen) {
              const expectedPath = `${encodedPathPrefix}/cache/ci%3F%23%25//a%252Fb//%3F%23`
              assert.strictEqual(entry.url, `https://example.test:9000${expectedPath}`)
              const body = P.isTagged("Uint8Array")(entry.body) ? entry.body.body : new Uint8Array(0)
              const signingRequest = {
                method: entry.method,
                host: "example.test:9000",
                path: `cache/ci?#%//${key}`,
                encodedPathPrefix,
                headers: {},
                body,
                now: DateTime.toDateUtc(DateTime.makeUnsafe("2024-01-01T00:00:00Z"))
              }
              assertSome(pathLine(canonicalize(signingRequest, SIGNING).canonicalRequest), expectedPath)
              assert.strictEqual(entry.headers.authorization, sign(signingRequest, SIGNING).authorization)
              assert.strictEqual(entry.headers.host, "example.test:9000")
            }
            const invalid = yield* Effect.flip(store.has("a/../b"))
            assert.deepStrictEqual(
              invalid,
              BlobStoreError.make({
                reason: "Misconfigured",
                key: "a/../b",
                detail: "The object path must not contain complete . or .. segments"
              })
            )
            assert.strictEqual(seen.length, 3)
          })
        )
      })
    }

    for (const endpoint of [
      "not a URL",
      "https://[invalid",
      "/relative",
      "ftp://example.test/s3",
      "https://example.test/s3?x=1",
      "https://example.test/s3?",
      "https://example.test/s3#fragment",
      "https://example.test/s3#"
    ]) {
      let executions = 0
      const http = HttpClient.make((request) => {
        executions += 1
        return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
      })
      const layer = BlobStore.layerS3({ ...CONFIG, endpoint }).pipe(
        Layer.provide(
          Layer.mergeAll(
            ActionOutputs.layerTest({ setSecret: () => Effect.void }),
            Layer.succeed(HttpClient.HttpClient)(http)
          )
        )
      )
      it.layer(layer, { timeout: "10 seconds" })((it) => {
        it.effect(
          `rejects invalid or unsupported endpoint ${endpoint} before GET, PUT or HEAD executes`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const store = yield* BlobStore
            const errors = [
              yield* Effect.flip(store.get("key", Meta)),
              yield* Effect.flip(
                store.put(
                  "key",
                  {
                    metadata: Meta.make({ tag: "invalid-endpoint", durationMs: 1 }),
                    body: new Uint8Array([1])
                  },
                  Meta
                )
              ),
              yield* Effect.flip(store.has("key"))
            ]
            for (const error of errors) {
              assert.instanceOf(error, BlobStoreError)
              assert.strictEqual(error.reason, "Misconfigured")
              assert.strictEqual(error.key, "key")
              assert.strictEqual(
                error.detail,
                hasSearchOrHash(endpoint)
                  ? "The endpoint must not contain a search or hash"
                  : "The endpoint must be a valid absolute HTTP URL"
              )
            }
            assert.strictEqual(executions, 0)
          })
        )
      })
    }

    {
      let executions = 0
      const http = HttpClient.make((request) => {
        executions += 1
        return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
      })
      const layer = BlobStore.layerS3(CONFIG).pipe(
        Layer.provide(
          Layer.mergeAll(
            ActionOutputs.layerTest({ setSecret: () => Effect.void }),
            Layer.succeed(HttpClient.HttpClient)(http)
          )
        )
      )
      it.layer(layer, { timeout: "10 seconds" })((it) => {
        it.effect(
          "rejects dot-segment keys for GET, PUT and HEAD before HTTP execution",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const store = yield* BlobStore
            for (const key of [".", "..", "a/../b", "./b", "a/./b", "../outside", "a/.", "a/..", "a//../b"]) {
              const error = BlobStoreError.make({
                reason: "Misconfigured",
                key,
                detail: "The object path must not contain complete . or .. segments"
              })
              const flip2 = yield* Effect.flip(store.get(key, Meta))
              assert.deepStrictEqual(flip2, error)
              const flip3 = yield* Effect.flip(
                store.put(
                  key,
                  {
                    metadata: Meta.make({ tag: "dot-segment", durationMs: 1 }),
                    body: new Uint8Array([1])
                  },
                  Meta
                )
              )
              assert.deepStrictEqual(flip3, error)
              const flip4 = yield* Effect.flip(store.has(key))
              assert.deepStrictEqual(flip4, error)
              assert.strictEqual(executions, 0)
            }
          })
        )
      })
    }

    for (const config of [
      { ...CONFIG, bucket: "." },
      { ...CONFIG, bucket: ".." },
      { ...CONFIG, bucket: "a/./b" },
      { ...CONFIG, bucket: "a/../b" },
      { ...CONFIG, prefix: "." },
      { ...CONFIG, prefix: ".." },
      { ...CONFIG, prefix: "a/./b" },
      { ...CONFIG, prefix: "a/../b" }
    ]) {
      let executions = 0
      const http = HttpClient.make((request) => {
        executions += 1
        return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
      })
      const layer = BlobStore.layerS3(config).pipe(
        Layer.provide(
          Layer.mergeAll(
            ActionOutputs.layerTest({ setSecret: () => Effect.void }),
            Layer.succeed(HttpClient.HttpClient)(http)
          )
        )
      )
      it.layer(layer, { timeout: "10 seconds" })((it) => {
        it.effect(
          `rejects a dot segment in bucket ${config.bucket} or prefix ${config.prefix}`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const error = yield* Effect.flip((yield* BlobStore).has("safe-key"))
            assert.deepStrictEqual(
              error,
              BlobStoreError.make({
                reason: "Misconfigured",
                key: "safe-key",
                detail: "The object path must not contain complete . or .. segments"
              })
            )
            assert.strictEqual(executions, 0)
          })
        )
      })
    }

    {
      const seen: Array<string> = []
      const fake = fetchStub((input) => {
        seen.push(String(input))
        return new Response(null, { status: 200 })
      })
      it.layer(s3(fake), { timeout: "10 seconds" })((it) => {
        it.effect(
          "preserves dotted names, literal percent escapes and empty segments",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const store = yield* BlobStore
            for (const key of ["...", "a/.hidden/b", "a/b..", "%2e", "%2E%2E", "a//b", "a/"]) {
              const has5 = yield* store.has(key)
              assert.isTrue(has5)
            }
            assert.deepStrictEqual(seen, [
              `${CONFIG.endpoint}/cache/...`,
              `${CONFIG.endpoint}/cache/a/.hidden/b`,
              `${CONFIG.endpoint}/cache/a/b..`,
              `${CONFIG.endpoint}/cache/%252e`,
              `${CONFIG.endpoint}/cache/%252E%252E`,
              `${CONFIG.endpoint}/cache/a//b`,
              `${CONFIG.endpoint}/cache/a/`
            ])
          })
        )
      })
    }

    {
      const seen: Array<{ readonly url: string; readonly method: string; readonly authorization: string | null }> = []

      const fake: typeof globalThis.fetch = fetchStub(
        (input: Parameters<typeof globalThis.fetch>[0], init: Parameters<typeof globalThis.fetch>[1]) => {
          seen.push({
            url: String(input),
            method: methodOf(init),
            authorization: new Headers(init?.headers).get("authorization")
          })
          return new Response(null, { status: 200 })
        }
      )
      it.layer(s3(fake), { timeout: "30 seconds" })((it) => {
        it.effect(
          "puts a framed blob at a path-style url",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            yield* (yield* BlobStore).put(
              "build/1",
              { metadata: Meta.make({ tag: "x", durationMs: 12 }), body: new Uint8Array([9]) },
              Meta
            )

            assert.strictEqual(
              seen[0]?.url,
              "https://account.r2.cloudflarestorage.com/cache/build/1",
              "path-style, not virtual-host, so one signer-agnostic layer serves R2, MinIO and Spaces as well as AWS"
            )
            assert.strictEqual(seen[0]?.method, "PUT")
            assert.include(String(seen[0]?.authorization), "AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE/")
          })
        )
      })
    }

    {
      const seen: Array<string> = []

      const fake: typeof globalThis.fetch = fetchStub((input: Parameters<typeof globalThis.fetch>[0]) => {
        seen.push(String(input))
        return new Response(null, { status: 200 })
      })
      it.layer(s3With({ fake, config: { ...CONFIG, prefix: "ci" }, outputs: recordingOutputs() }), {
        timeout: "30 seconds"
      })((it) => {
        it.effect(
          "applies the key prefix",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            yield* (yield* BlobStore).has("k")
            assert.strictEqual(seen[0], "https://account.r2.cloudflarestorage.com/cache/ci/k")
          })
        )
      })
    }

    {
      const keys = ["a#b", "a?b", "a%2Fb", "a//b", "folder/", "/leading//"]

      const paths = ["a%23b", "a%3Fb", "a%252Fb", "a//b", "folder/", "/leading//"]

      const seen: Array<{ readonly url: string; readonly authorization: string | null }> = []

      const fake: typeof globalThis.fetch = fetchStub(
        (input: Parameters<typeof globalThis.fetch>[0], init: Parameters<typeof globalThis.fetch>[1]) => {
          seen.push({ url: String(input), authorization: new Headers(init?.headers).get("authorization") })
          return new Response(null, { status: 200 })
        }
      )
      it.layer(s3With({ fake, config: { ...CONFIG, prefix: "ci?#%/" }, outputs: recordingOutputs() }), {
        timeout: "30 seconds"
      })((it) => {
        it.effect(
          "encodes raw object segments once and signs the resource sent",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            yield* TestClock.setTime(1704067200000)

            const store = yield* BlobStore

            for (const key of keys) {
              yield* store.has(key)
            }
            assert.deepStrictEqual(
              A.map(seen, (entry) => entry.url),
              A.map(paths, (path) => `${CONFIG.endpoint}/cache/ci%3F%23%25//${path}`)
            )
            for (const { index, key } of A.map(keys, (key, index) => ({ index, key }))) {
              const expected = sign(
                {
                  method: "HEAD",
                  path: `cache/ci?#%//${key}`,
                  host: "account.r2.cloudflarestorage.com",
                  headers: {},
                  body: new Uint8Array(0),
                  now: DateTime.toDateUtc(DateTime.makeUnsafe("2024-01-01T00:00:00Z"))
                },
                SIGNING
              )
              assert.strictEqual(seen[index]?.authorization, expected.authorization)
            }
          })
        )
      })
    }

    {
      const stored = MutableHashMap.empty<string, Uint8Array>()

      const fake: typeof globalThis.fetch = fetchStub(
        (input: Parameters<typeof globalThis.fetch>[0], init: Parameters<typeof globalThis.fetch>[1]) => {
          const url = String(input)
          if (init?.method === "PUT") {
            return new Response(init.body).arrayBuffer().then((buffer) => {
              MutableHashMap.set(stored, url, new Uint8Array(buffer))
              return new Response(null, { status: 200 })
            })
          }
          return O.match(MutableHashMap.get(stored, url), {
            onNone: () => new Response(null, { status: 404 }),
            onSome: (bytes) => new Response(bytes, { status: 200 })
          })
        }
      )

      const keys = ["a/b", "a//b", "folder", "folder/", "a#b", "a?b", "a%2Fb"]
      it.layer(s3(fake), { timeout: "30 seconds" })((it) => {
        it.effect(
          "keeps repeated and trailing slash keys distinct in storage",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const store = yield* BlobStore
            const indexed = A.map(keys, (key, index) => ({ index, key }))

            for (const { index, key } of indexed) {
              yield* store.put(
                key,
                { metadata: Meta.make({ tag: key, durationMs: index }), body: new Uint8Array([index]) },
                Meta
              )
            }

            for (const { index, key } of indexed) {
              const found = yield* store.get(key, Meta)
              assertSome(found, {
                metadata: Meta.make({ tag: key, durationMs: index }),
                body: new Uint8Array([index])
              })
              assert.strictEqual(found.value.metadata.tag, key)
              assert.deepStrictEqual(found.value.body, new Uint8Array([index]))
            }
            assert.strictEqual(MutableHashMap.size(stored), keys.length)
          })
        )
      })
    }

    {
      const seen: Array<{ readonly date: string | null; readonly authorization: string | null }> = []

      const fake: typeof globalThis.fetch = fetchStub(
        (_input: Parameters<typeof globalThis.fetch>[0], init: Parameters<typeof globalThis.fetch>[1]) => {
          const headers = new Headers(init?.headers)
          seen.push({ date: headers.get("x-amz-date"), authorization: headers.get("authorization") })
          return new Response(null, { status: 200 })
        }
      )
      it.layer(s3(fake), { timeout: "30 seconds" })((it) => {
        it.effect(
          "reads the signing instant from TestClock on every request",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const store = yield* BlobStore

            yield* TestClock.setTime(1704067200000)

            yield* store.has("key")

            yield* TestClock.setTime(1704153600000)

            yield* store.has("key")
            assert.deepStrictEqual(
              A.map(seen, (entry) => entry.date),
              ["20240101T000000Z", "20240102T000000Z"]
            )
            const instants = ["2024-01-01T00:00:00Z", "2024-01-02T00:00:00Z"]
            for (const { index, instant } of A.map(instants, (instant, index) => ({ index, instant }))) {
              const expected = sign(
                {
                  method: "HEAD",
                  path: "cache/key",
                  host: "account.r2.cloudflarestorage.com",
                  headers: {},
                  body: new Uint8Array(0),
                  now: DateTime.toDateUtc(DateTime.makeUnsafe(instant))
                },
                SIGNING
              )
              assert.strictEqual(seen[index]?.authorization, expected.authorization)
            }
          })
        )
      })
    }

    {
      const fake: typeof globalThis.fetch = fetchStub(() => new Response("", { status: 404 }))
      it.layer(s3(fake), { timeout: "30 seconds" })((it) => {
        it.effect(
          "reports a miss as nothing, not as a failure",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const found = yield* (yield* BlobStore).get("absent", Meta)
            assertNone(found)
          })
        )
      })
    }

    {
      const present: typeof globalThis.fetch = fetchStub(() => new Response(null, { status: 200 }))

      const absent: typeof globalThis.fetch = fetchStub(() => new Response(null, { status: 404 }))
      it.layer(
        Layer.mergeAll(
          s3(present),
          Layer.effect(AlternateBlobStore, BlobStore).pipe(Layer.provide(Layer.fresh(s3(absent))))
        ),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect(
          "has() is false for 404 and true for 200",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore | AlternateBlobStore> {
            const has6 = yield* (yield* BlobStore).has("k")
            assert.isTrue(has6)
            const has7 = yield* (yield* AlternateBlobStore).has("k")
            assert.isFalse(has7)
          })
        )
      })
    }

    {
      const fake: typeof globalThis.fetch = fetchStub(() => new Response("denied", { status: 403 }))
      it.layer(s3(fake), { timeout: "30 seconds" })((it) => {
        it.effect(
          "fails typed, carrying the status, when the store refuses",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const error = yield* Effect.flip(Effect.flatMap(BlobStore, (store) => store.get("k", Meta)))
            assert.instanceOf(error, BlobStoreError)
            if (BlobStoreError.is(error)) {
              assert.strictEqual(error.reason, "Refused")
              assert.strictEqual(error.status, 403)
            }
          })
        )
      })
    }

    {
      const stored = MutableHashMap.empty<string, Uint8Array>()

      const fake: typeof globalThis.fetch = fetchStub(
        (input: Parameters<typeof globalThis.fetch>[0], init: Parameters<typeof globalThis.fetch>[1]) => {
          const key = String(input)
          if (methodOf(init) === "PUT") {
            return new Response(init?.body).arrayBuffer().then((buffer) => {
              MutableHashMap.set(stored, key, new Uint8Array(buffer))
              return new Response(null, { status: 200 })
            })
          }
          return O.match(MutableHashMap.get(stored, key), {
            onNone: () => new Response(null, { status: 404 }),
            onSome: (found) => new Response(found, { status: 200 })
          })
        }
      )

      const layer = s3(fake)
      it.layer(layer, { timeout: "30 seconds" })((it) => {
        it.effect(
          "round-trips metadata and body through the real frame",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const store = yield* BlobStore

            yield* store.put(
              "k",
              { metadata: Meta.make({ tag: "turbo", durationMs: 4200 }), body: new Uint8Array([1, 2, 3]) },
              Meta
            )

            const found = yield* store.get("k", Meta)

            assertSome(found, {
              metadata: Meta.make({ tag: "turbo", durationMs: 4200 }),
              body: new Uint8Array([1, 2, 3])
            })

            assert.deepStrictEqual(found.value.metadata, Meta.make({ tag: "turbo", durationMs: 4200 }))

            assert.deepStrictEqual(A.fromIterable(found.value.body), [1, 2, 3])
          })
        )
      })
    }

    {
      const fake: typeof globalThis.fetch = fetchStub(
        () => new Response(new Uint8Array([1, 2, 3, 4, 5]), { status: 200 })
      )
      it.layer(s3(fake), { timeout: "30 seconds" })((it) => {
        it.effect(
          "reports an unframed legacy blob as a typed miss, not as garbage metadata",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const error = yield* Effect.flip(Effect.flatMap(BlobStore, (store) => store.get("legacy", Meta)))
            assert.instanceOf(
              error,
              NotABlobEnvelopeError,
              "the magic prefix exists so pre-envelope entries fail clean and named, never decoded as metadata"
            )
          })
        )
      })
    }

    {
      const outputs = recordingOutputs()

      const fake: typeof globalThis.fetch = fetchStub(() => new Response(null, { status: 200 }))

      const layer = s3With({ fake, config: { ...CONFIG, sessionToken: Redacted.make("session") }, outputs })
      it.layer(layer, { timeout: "30 seconds" })((it) => {
        it.effect(
          "masks the signing key once, at layer construction",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
            const store = yield* BlobStore

            yield* store.has("a")

            yield* store.has("b")
            assert.deepStrictEqual(
              outputs.masked,
              ["secret-key", "session"],
              "both credentials are masked in order, once each, not once per request"
            )
          })
        )
      })
    }
  })

  describe("the in-memory backend", () => {
    it.layer(BlobStore.layerMemory, { timeout: "30 seconds" })((it) => {
      it.effect(
        "runs the real framing, so a round trip proves the metadata survives",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
          const store = yield* BlobStore
          const has8 = yield* store.has("k")
          assert.isFalse(has8)
          yield* store.put("k", { metadata: Meta.make({ tag: "t", durationMs: 1 }), body: new Uint8Array([7]) }, Meta)
          const has9 = yield* store.has("k")
          assert.isTrue(has9)
          const found = yield* store.get("k", Meta)
          assertSome(found, { metadata: Meta.make({ tag: "t", durationMs: 1 }), body: new Uint8Array([7]) })
          assert.strictEqual(found.value.metadata.tag, "t")
          assert.deepStrictEqual(A.fromIterable(found.value.body), [7])
        })
      )
    })
    it.layer(BlobStore.layerMemory, { timeout: "30 seconds" })((it) => {
      it.effect(
        "reports an absent key as nothing",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
          const got10 = yield* (yield* BlobStore).get("absent", Meta)
          assertNone(got10)
        })
      )
    })
  })

  describe("test double", () => {
    const unstubbedHas = Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
      const exit = yield* Effect.exit(Effect.flatMap(BlobStore, (store) => store.has("k")))
      assertExitFailure(
        exit,
        Cause.die(
          UnstubbedMemberError.make({
            message: "BlobStore.makeTest: has() was called but not stubbed — pass a `has` override."
          })
        )
      )
    })
    it.effect("an unstubbed member dies rather than reporting a miss", () =>
      unstubbedHas().pipe(Effect.provideService(BlobStore, BlobStore.makeTest()))
    )
  })
})
