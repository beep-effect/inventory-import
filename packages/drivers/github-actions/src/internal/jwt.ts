/**
 * The payload of a JWT read without its signature, and the unsigned framing that test doubles build tokens with.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"
import * as Base64Url from "effect/encoding/Base64Url"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "./identity.ts"

/**
 * Whether token framing or payload decoding failed.
 *
 * **Example** (Recognise a framing failure)
 *
 * ```ts
 * import { JwtPayloadFailureKind } from "./jwt.ts"
 *
 * JwtPayloadFailureKind.is.Segments("Segments") // => true
 * ```
 *
 * @see {@link JwtPayloadFailureKind.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const JwtPayloadFailureKind = LiteralKit(["Segments", "Payload"]).pipe(
  $I.annotate("JwtPayloadFailureKind", { description: "Whether token framing or payload decoding failed." })
)

export type JwtPayloadFailureKind = typeof JwtPayloadFailureKind.Type

export declare namespace JwtPayloadFailureKind {
  /**
   * {@link JwtPayloadFailureKind} as it is encoded.
   *
   * @see {@link JwtPayloadFailureKind} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Segments" | "Payload"
}

/**
 * A token whose framing is wrong: not three segments, or an empty payload.
 *
 * **Example** (Admit a framing failure)
 *
 * ```ts
 * import { JwtSegmentsFailure } from "./jwt.ts"
 *
 * JwtSegmentsFailure.make({ detail: "expected three segments, got 1" }).kind // => "Segments"
 * ```
 *
 * @see {@link JwtSegmentsFailure.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class JwtSegmentsFailure extends S.Opaque<JwtSegmentsFailure, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(JwtPayloadFailureKind.Enum.Segments).pipe(S.annotateKey({ description: "Invalid token framing." })),
    detail: S.String.pipe(S.annotateKey({ description: "Why the token payload could not be read." }))
  }).pipe(
    $I.annotate("JwtSegmentsFailure", {
      description: "A token whose framing is wrong: not three segments, or an empty payload."
    })
  )
) {}

export declare namespace JwtSegmentsFailure {
  /**
   * {@link JwtSegmentsFailure} as it is encoded.
   *
   * @see {@link JwtSegmentsFailure} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly kind: "Segments"
    readonly detail: string
  }
}

/**
 * A token whose payload segment is not base64url JSON, with the codec failure.
 *
 * **Example** (Admit a payload failure)
 *
 * ```ts
 * import { JwtCodecFailure } from "./jwt.ts"
 *
 * JwtCodecFailure.make({ detail: "the payload is not base64url JSON", cause: "bad" }).kind // => "Payload"
 * ```
 *
 * @see {@link JwtCodecFailure.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class JwtCodecFailure extends S.Opaque<JwtCodecFailure, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(JwtPayloadFailureKind.Enum.Payload).pipe(
      S.annotateKey({ description: "Invalid base64url or JSON payload." })
    ),
    detail: S.String.pipe(S.annotateKey({ description: "Why the token payload could not be read." })),
    cause: S.Unknown.pipe(S.annotateKey({ description: "The underlying codec failure, including explicit undefined." }))
  }).pipe(
    $I.annotate("JwtCodecFailure", {
      description: "A token whose payload segment is not base64url JSON, with the codec failure."
    })
  )
) {}

export declare namespace JwtCodecFailure {
  /**
   * {@link JwtCodecFailure} as it is encoded.
   *
   * @see {@link JwtCodecFailure} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly kind: "Payload"
    readonly detail: string
    readonly cause: unknown
  }
}

/**
 * Why a token's payload could not be read: its framing, or its payload codec.
 *
 * **Example** (Validate a payload failure)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { JwtPayloadFailure } from "./jwt.ts"
 *
 * S.is(JwtPayloadFailure)({ kind: "Segments", detail: "expected three JWT segments" }) // => true
 * ```
 *
 * @see {@link JwtPayloadFailure.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const JwtPayloadFailure = JwtPayloadFailureKind.mapMembers(() =>
  Tuple.make(JwtSegmentsFailure, JwtCodecFailure)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("JwtPayloadFailure", {
    description: "Why a token's payload could not be read: its framing, or its payload codec."
  })
)

export type JwtPayloadFailure = typeof JwtPayloadFailure.Type

export declare namespace JwtPayloadFailure {
  /**
   * {@link JwtPayloadFailure} as it is encoded.
   *
   * @see {@link JwtPayloadFailure} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = JwtSegmentsFailure.Encoded | JwtCodecFailure.Encoded
}

const codecFailure = (cause: unknown): JwtPayloadFailure =>
  JwtCodecFailure.make({ detail: "the payload is not base64url JSON", cause })

/**
 * The decoded payload of `token` (the middle segment, base64url JSON), without any check on the signature.
 *
 * **Gotchas**
 *
 * Payload decoding deliberately does not verify signatures: runner-issued claims scope requests or are republished for
 * another verifier and never authorize an action here. Keep core Base64Url's strict alphabet decoding, including `-`
 * and `_`, rather than Node's forgiving decoder. {@link unsignedJwt} is the framing counterpart for token fixtures.
 *
 * **Example** (Read claims from an unsigned fixture)
 *
 * ```ts
 * import * as Result from "effect/Result"
 *
 * import { payloadOf } from "./jwt.ts"
 *
 * Result.isSuccess(payloadOf("e30.eyJzdWIiOiJ0ZXN0In0.unsigned")) // => true
 * ```
 *
 * @category converting
 */
export const payloadOf = (token: string): Result.Result<unknown, JwtPayloadFailure> => {
  const segments = Str.split(token, ".")
  const payload = O.filter(A.get(segments, 1), Str.isNonEmpty)
  if (segments.length !== 3 || O.isNone(payload)) {
    return Result.fail(JwtSegmentsFailure.make({ detail: `expected three segments, got ${segments.length}` }))
  }
  const json = Base64Url.decodeString(payload.value)
  if (Result.isFailure(json)) {
    return json.failure.pipe(codecFailure, Result.fail)
  }
  return Result.mapError(UnknownValue.FromJson.decodeUnknownResult(json.success), codecFailure)
}

const segmentOf = (value: unknown): Result.Result<string, S.SchemaError> =>
  Result.map(UnknownValue.FromJson.encodeResult(value), Base64Url.encode)

/**
 * An unsigned JWT: `header.payload.unsigned`, each JSON segment base64url-encoded.
 *
 * **Gotchas**
 *
 * For building test doubles and nothing else: the signature segment is a placeholder, so this token fails any
 * verifier. A header or payload that JSON cannot hold (`undefined`, say) fails with the encoding failure.
 *
 * @category converting
 */
export const unsignedJwt: {
  /**
   * Data-first: the header, then the payload.
   *
   * **Example** (Build a token with a placeholder signature)
   *
   * ```ts
   * import * as Result from "effect/Result"
   *
   * import { unsignedJwt } from "./jwt.ts"
   *
   * Result.isSuccess(unsignedJwt({}, {})) // => true
   * ```
   */
  (header: unknown, payload: unknown): Result.Result<string, S.SchemaError>
  /**
   * Data-last: the payload first, then the header.
   *
   * **Example** (Frame a payload under a header given last)
   *
   * ```ts
   * import * as Result from "effect/Result"
   *
   * import { unsignedJwt } from "./jwt.ts"
   *
   * Result.isFailure(unsignedJwt(undefined)({})) // => true
   * ```
   */
  (payload: unknown): (header: unknown) => Result.Result<string, S.SchemaError>
} = dual(2, (header: unknown, payload: unknown): Result.Result<string, S.SchemaError> =>
  Result.flatMap(segmentOf(header), (head) => Result.map(segmentOf(payload), (body) => `${head}.${body}.unsigned`))
)
