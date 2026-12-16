import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { BlobEnvelopeError } from "@beep/github-actions/BlobEnvelope"
import {
  BlobEnvelope,
  BlobMetadataDecodeError,
  BlobMetadataEncodeError,
  NotABlobEnvelopeError,
  TruncatedBlobEnvelopeError,
  UnsupportedBlobEnvelopeVersionError
} from "@beep/github-actions/BlobEnvelope"
import { deliberatelyInvalid } from "@beep/schema-tests/DeliberatelyInvalid"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../src/internal/identity.ts"

class BlobEnvelopeTestMeta extends S.Opaque<BlobEnvelopeTestMeta, { readonly brand: unique symbol }>()(
  S.Struct({ tag: S.String, durationMs: S.Finite }).pipe(
    $I.annotate("BlobEnvelopeTestMeta", { description: "The metadata the envelope tests frame." })
  )
) {}

class BlobEnvelopeTestOther extends S.Opaque<BlobEnvelopeTestOther, { readonly brand: unique symbol }>()(
  S.Struct({ completelyDifferent: S.Boolean }).pipe(
    $I.annotate("BlobEnvelopeTestOther", { description: "A metadata schema the framed metadata does not satisfy." })
  )
) {}

const Meta = BlobEnvelopeTestMeta

// Text that may be absent, with its JSON text view, as the envelope frames it.
const OptionalText = S.OptionFromNullOr(S.String).pipe(
  withStatics((codec) => ({
    FromJson: S.fromJsonString(codec).pipe(withStatics((json) => ({ encodeResult: S.encodeResult(json) })))
  }))
)

const isEnvelopeError = S.is(
  S.Union([
    NotABlobEnvelopeError,
    TruncatedBlobEnvelopeError,
    UnsupportedBlobEnvelopeVersionError,
    BlobMetadataDecodeError,
    BlobMetadataEncodeError
  ])
)

const bytes = (...values: ReadonlyArray<number>): Uint8Array => Uint8Array.from(values)

const listed = (value: Uint8Array): ReadonlyArray<number> => A.fromIterable(value)

const success = <A, E>(result: Result.Result<A, E>): A => Result.getOrThrowWith(result, identity)

const failed = <A, E>(result: Result.Result<A, E>): E => result.pipe(Result.flip, Result.getOrThrowWith(identity))

const encoded = (frame: {
  readonly metadata: { readonly tag: string; readonly durationMs: number }
  readonly body: Uint8Array
}): Uint8Array => success(BlobEnvelope.encodeResult(Meta.make(frame.metadata), frame.body, Meta))

const failure = (input: Uint8Array): BlobEnvelopeError => failed(BlobEnvelope.decodeResult(input, Meta))

describe("BlobEnvelope", () => {
  describe("round trip", () => {
    it("recovers metadata and body exactly", () => {
      const body = bytes(1, 2, 3, 250, 0, 255)
      const decoded = success(
        BlobEnvelope.decodeResult(encoded({ metadata: { tag: "turbo", durationMs: 12 }, body }), Meta)
      )
      assert.deepStrictEqual(decoded.metadata, Meta.make({ tag: "turbo", durationMs: 12 }))
      assert.deepStrictEqual(listed(decoded.body), listed(body))
    })

    it("handles an empty body", () => {
      const decoded = success(
        BlobEnvelope.decodeResult(encoded({ metadata: { tag: "t", durationMs: 0 }, body: bytes() }), Meta)
      )
      assert.deepStrictEqual(listed(decoded.body), [])
    })

    it("handles metadata containing multi-byte characters", () => {
      const decoded = success(
        BlobEnvelope.decodeResult(encoded({ metadata: { tag: "héllo — 🎉", durationMs: 1 }, body: bytes(9) }), Meta)
      )
      assert.strictEqual(
        decoded.metadata.tag,
        "héllo — 🎉",
        "the length prefix counts bytes, not characters; a code-unit count would slice the body at the wrong offset"
      )
      assert.deepStrictEqual(listed(decoded.body), [9])
    })

    it("does not alias the frame's buffer, so mutating the body is safe", () => {
      const frame = encoded({ metadata: { tag: "t", durationMs: 1 }, body: bytes(1, 2, 3) })
      const decoded = success(BlobEnvelope.decodeResult(frame, Meta))
      const copy = Uint8Array.from(frame)
      decoded.body.set([99], 0)
      assert.deepStrictEqual(listed(frame), listed(copy), "the frame must be unchanged")
    })

    it("copies the body of a Buffer frame without sharing ownership", () => {
      const frame = Buffer.from(encoded({ metadata: { tag: "t", durationMs: 1 }, body: bytes(1, 2, 3) }))
      const decoded = success(BlobEnvelope.decodeResult(frame, Meta))
      assert.deepStrictEqual(listed(decoded.body), [1, 2, 3])
      const copy = Uint8Array.from(frame)
      decoded.body.set([99], 0)
      assert.deepStrictEqual(listed(frame), listed(copy), "mutating the body must leave the Buffer frame unchanged")
      frame.set([88], frame.length - 2)
      assert.deepStrictEqual(
        listed(decoded.body),
        [99, 2, 3],
        "mutating the Buffer frame must leave the body unchanged"
      )
    })
  })

  describe("legacy and version handling", () => {
    it("reports raw unframed bytes as NotABlobEnvelopeError, not as corrupt metadata", () => {
      assert.instanceOf(
        failure(bytes(1, 2, 3, 4, 5, 6, 7, 8, 9, 10)),
        NotABlobEnvelopeError,
        "a store holding pre-envelope entries must produce a clean miss, not a garbage read"
      )
    })

    it("reports an empty blob as NotABlobEnvelopeError", () => {
      assert.instanceOf(failure(bytes()), NotABlobEnvelopeError)
    })

    it("reports a future version as UnsupportedBlobEnvelopeVersionError, carrying the version", () => {
      const frame = encoded({ metadata: { tag: "t", durationMs: 1 }, body: bytes(1) })
      frame.set([99], 4)
      const error = failure(frame)
      assert.instanceOf(error, UnsupportedBlobEnvelopeVersionError)
      assert.strictEqual(error.version, 99)
    })

    it("keys stay stable across revisions: the version is in the blob, not the key", () => {
      const frame = encoded({ metadata: { tag: "t", durationMs: 1 }, body: bytes(1) })
      frame.set([2], 4)
      assert.instanceOf(
        failure(frame),
        UnsupportedBlobEnvelopeVersionError,
        "a revision is detected on read, so a consumer never namespaces keys by format version"
      )
    })
  })

  describe("truncation", () => {
    it("reports a frame cut off inside the header", () => {
      assert.instanceOf(
        failure(encoded({ metadata: { tag: "t", durationMs: 1 }, body: bytes(1) }).subarray(0, 6)),
        TruncatedBlobEnvelopeError
      )
    })

    it("reports a frame cut off inside the metadata", () => {
      const frame = encoded({ metadata: { tag: "a-fairly-long-tag", durationMs: 1 }, body: bytes(1, 2, 3) })
      assert.instanceOf(failure(frame.subarray(0, frame.length - 12)), TruncatedBlobEnvelopeError)
    })
  })

  describe("schema mismatch", () => {
    it("refuses Option metadata that cannot decode after JSON serialization", () => {
      const error = failed(BlobEnvelope.encodeResult(O.some("hello"), bytes(42), S.Option(S.String)))
      assert.instanceOf(error, BlobMetadataEncodeError)
      assert.instanceOf(error.cause, S.SchemaError)
    })

    it("preserves OptionFromNullOr wire bytes and recovers Some and None", () => {
      const codec = OptionalText
      for (const metadata of [O.some("hello"), O.none<string>()]) {
        const frame = success(BlobEnvelope.encodeResult(metadata, bytes(42), codec))
        const text = success(codec.FromJson.encodeResult(metadata))
        const metaBytes = new TextEncoder().encode(text)
        assert.deepStrictEqual(listed(frame), [
          0x45,
          0x46,
          0x42,
          0x53,
          1,
          0,
          0,
          0,
          metaBytes.length,
          ...listed(metaBytes),
          42
        ])
        const decoded = success(BlobEnvelope.decodeResult(frame, codec))
        assert.deepStrictEqual(decoded.metadata, metadata)
        assert.deepStrictEqual(listed(decoded.body), [42])
      }
    })

    it("reports metadata that does not satisfy the caller's schema", () => {
      const frame = encoded({ metadata: { tag: "t", durationMs: 1 }, body: bytes(1) })
      assert.instanceOf(failed(BlobEnvelope.decodeResult(frame, BlobEnvelopeTestOther)), BlobMetadataDecodeError)
    })

    it("reports a value that cannot be encoded", () => {
      const error = failed(BlobEnvelope.encodeResult(deliberatelyInvalid<never>({ tag: 1 }), bytes(), Meta))
      assert.instanceOf(error, BlobMetadataEncodeError)
    })
  })

  describe("properties", () => {
    it.prop(
      "any metadata and body round-trips",
      [S.String, S.Int.check(S.isBetween({ minimum: 0, maximum: 2 ** 31 })), S.Uint8Array.check(S.isMaxLength(64))],
      ([tag, durationMs, body]) => {
        const decoded = success(BlobEnvelope.decodeResult(encoded({ metadata: { tag, durationMs }, body }), Meta))
        assert.strictEqual(decoded.metadata.tag, tag)
        assert.strictEqual(decoded.metadata.durationMs, durationMs)
        assert.deepStrictEqual(listed(decoded.body), listed(body))
        return true
      }
    )

    it.prop(
      "arbitrary bytes never throw: a corrupt cache entry is a typed miss, never a defect",
      [S.Uint8Array.check(S.isMaxLength(128))],
      ([input]) => {
        const result = BlobEnvelope.decodeResult(input, Meta)
        assert.isTrue(
          Result.match(result, {
            onFailure: isEnvelopeError,
            onSuccess: (blob) => P.isUint8Array(blob.body)
          })
        )
        return true
      }
    )
  })
})
