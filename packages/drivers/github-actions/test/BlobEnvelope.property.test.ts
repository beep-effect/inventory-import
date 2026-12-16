import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import {
  BlobEnvelope,
  BlobMetadataDecodeError,
  BlobMetadataEncodeError,
  NotABlobEnvelopeError,
  TruncatedBlobEnvelopeError,
  UnsupportedBlobEnvelopeVersionError
} from "@beep/github-actions/BlobEnvelope"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

class BlobEnvelopePropertyMeta extends S.Opaque<BlobEnvelopePropertyMeta, { readonly brand: unique symbol }>()(
  S.Struct({ label: S.String, count: S.Int }).pipe(
    $I.annotate("BlobEnvelopePropertyMeta", { description: "Metadata a property test frames beside a body." })
  )
) {}

const Body = S.Uint8Array.check(S.isMaxLength(128)).pipe(
  $I.annotate("BlobEnvelopePropertyBody", { description: "A body of at most 128 bytes." })
)

const unwrap = <A, E>(result: Result.Result<A, E>): A => Result.getOrThrowWith(result, identity)

describe("BlobEnvelope property floor", () => {
  roundTrips({ name: "NotABlobEnvelopeError", schema: NotABlobEnvelopeError })
  roundTrips({ name: "TruncatedBlobEnvelopeError", schema: TruncatedBlobEnvelopeError })
  roundTrips({ name: "UnsupportedBlobEnvelopeVersionError", schema: UnsupportedBlobEnvelopeVersionError })
  roundTrips({ name: "BlobMetadataDecodeError", schema: BlobMetadataDecodeError })
  roundTrips({ name: "BlobMetadataEncodeError", schema: BlobMetadataEncodeError })
  it.effect.prop(
    "envelope codec preserves metadata and every body byte",
    [Arbitrary.schema(BlobEnvelopePropertyMeta), Arbitrary.schema(Body)],
    ([metadata, body]) =>
      Effect.sync(() => {
        const frame = unwrap(BlobEnvelope.encodeResult(metadata, body, BlobEnvelopePropertyMeta))
        const decoded = unwrap(BlobEnvelope.decodeResult(frame, BlobEnvelopePropertyMeta))
        assert.isTrue(S.toEquivalence(BlobEnvelopePropertyMeta)(decoded.metadata, metadata))
        assert.deepStrictEqual(decoded.body, body)
        const reframed = unwrap(BlobEnvelope.encodeResult(decoded.metadata, decoded.body, BlobEnvelopePropertyMeta))
        assert.deepStrictEqual(reframed, frame)
        assert.deepStrictEqual(unwrap(BlobEnvelope.decodeResult(reframed, BlobEnvelopePropertyMeta)), decoded)
        decoded.body.fill(42)
        assert.deepStrictEqual(unwrap(BlobEnvelope.decodeResult(frame, BlobEnvelopePropertyMeta)).body, body)
      }),
    runs
  )
})
