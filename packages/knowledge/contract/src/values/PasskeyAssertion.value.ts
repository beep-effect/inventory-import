/**
 * A browser's passkey assertion over a ruling digest, as WebAuthn returns it: the fields the server verifies and
 * nothing else.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * The signed parts of a passkey assertion.
 *
 * **Details**
 *
 * Each is base64url, as the browser encodes it.
 *
 * @see {@link AssertionResponse.Encoded} for the three signed parts.
 * @category models
 */
export class AssertionResponse extends S.Opaque<AssertionResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    clientDataJSON: S.NonEmptyString.annotateKey({ description: "The client data the browser signed over." }),
    authenticatorData: S.NonEmptyString.annotateKey({ description: "The authenticator's data, counter included." }),
    signature: S.NonEmptyString.annotateKey({ description: "The signature over both." })
  }).pipe($I.annotate("AssertionResponse", { description: "The signed parts of a passkey assertion." }))
) {}
export declare namespace AssertionResponse {
  /**
   * The encoded form of AssertionResponse.
   *
   * @see {@link AssertionResponse} for the parts the server verifies.
   * @category models
   */
  export interface Encoded {
    readonly clientDataJSON: string
    readonly authenticatorData: string
    readonly signature: string
  }
}

/**
 * A passkey assertion whose challenge is a ruling digest.
 *
 * **Details**
 *
 * `id` names the credential; the server looks it up among the signed-in person's own passkeys and verifies the
 * signature against the ruling digest it computed, never against a challenge the browser sent.
 *
 * @see {@link PasskeyAssertion.Encoded} for the assertion on the wire.
 * @category models
 */
export class PasskeyAssertion extends S.Opaque<PasskeyAssertion, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.annotateKey({ description: "The credential ID, base64url." }),
    rawId: S.NonEmptyString.annotateKey({ description: "The credential ID's bytes, base64url." }),
    // literal-case: WebAuthn names the credential type "public-key".
    type: LiteralKit(["public-key"]).annotateKey({ description: "The WebAuthn credential type." }),
    response: AssertionResponse.annotateKey({ description: "The signed parts." })
  }).pipe($I.annotate("PasskeyAssertion", { description: "A passkey assertion whose challenge is a ruling digest." }))
) {}
export declare namespace PasskeyAssertion {
  /**
   * The encoded form of PasskeyAssertion.
   *
   * @see {@link PasskeyAssertion} for how the server checks it.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly rawId: string
    readonly type: "public-key"
    readonly response: AssertionResponse.Encoded
  }
}
