/**
 * Asks the browser for a passkey assertion over a ruling digest. The one thing a reader must not break: the challenge
 * is the digest's 32 bytes, as the server reads it back, or no ruling verifies.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"
import * as Hex from "effect/encoding/Hex"

import type { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { PasskeyAssertion } from "@inventory/knowledge-contract/values/PasskeyAssertion.value"

import { $I } from "../../internal/identity.ts"

/**
 * The browser gave no passkey assertion over the ruling digest.
 *
 * **Details**
 *
 * The person closed the prompt, no passkey of theirs answered, or the browser offers none. `cause` is what the browser
 * answered, kept for the log; the person reads that nothing was recorded.
 *
 * @see {@link PasskeyNotSigned.Encoded} for the form it is encoded as.
 * @category errors
 */
export class PasskeyNotSigned extends S.TaggedError<PasskeyNotSigned, { readonly brand: unique symbol }>(
  $I.id("PasskeyNotSigned")
)(
  "PasskeyNotSigned",
  {
    cause: S.Defect({ includeStack: true }).annotateKey({ description: "What the browser answered the request with." })
  },
  { description: "The browser gave no passkey assertion over the ruling digest." }
) {
  static readonly is = S.is(this)
}

export declare namespace PasskeyNotSigned {
  /**
   * `PasskeyNotSigned` as it is encoded.
   *
   * @see {@link PasskeyNotSigned} for the error it encodes.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PasskeyNotSigned"
    readonly cause: S.Json
  }
}

/** Bytes the browser handed back, as the base64url text the assertion carries. */
const textOf = (bytes: ArrayBuffer): string => Base64Url.encode(new Uint8Array(bytes))

/** What the browser answered, as an assertion, or `PasskeyNotSigned` when it is not one. */
const assertionOf = (credential: Credential | null): Effect.Effect<PasskeyAssertion, PasskeyNotSigned> => {
  if (!(credential instanceof PublicKeyCredential) || !(credential.response instanceof AuthenticatorAssertionResponse))
    return Effect.fail(PasskeyNotSigned.make({ cause: "The browser answered with no passkey assertion." }))
  const response = credential.response
  return S.decodeEffect(PasskeyAssertion)({
    id: credential.id,
    rawId: textOf(credential.rawId),
    type: "public-key",
    response: {
      clientDataJSON: textOf(response.clientDataJSON),
      authenticatorData: textOf(response.authenticatorData),
      signature: textOf(response.signature)
    }
  }).pipe(Effect.mapError((cause) => PasskeyNotSigned.make({ cause })))
}

/**
 * Asks for one passkey touch over `digest`: the person's own passkey on this site, with their verification.
 *
 * **Details**
 *
 * The challenge is the digest's bytes; the server checks the assertion over the same bytes before it records a
 * ruling. Any refusal of the browser's, the person's closing the prompt included, fails as `PasskeyNotSigned`.
 *
 * @category programs
 */
export const signedOver = Effect.fn("Passkey.signedOver")(function* (
  digest: Digest
): Effect.fn.Return<PasskeyAssertion, PasskeyNotSigned> {
  const challenge = Hex.decode(digest)
  if (Result.isFailure(challenge)) return yield* PasskeyNotSigned.make({ cause: challenge.failure })
  const credential = yield* Effect.tryPromise({
    try: (signal) =>
      navigator.credentials.get({
        publicKey: { challenge: new Uint8Array(challenge.success), userVerification: "required" },
        signal
      }),
    catch: (cause) => PasskeyNotSigned.make({ cause })
  })
  return yield* assertionOf(credential)
})
