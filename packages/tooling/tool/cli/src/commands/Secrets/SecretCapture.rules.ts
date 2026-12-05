/**
 * The safe failure messages and receipt metadata for secret capture.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { RepoError } from "../../Cli.errors.ts"
import { SecretReceipt } from "./SecretCapture.schema.ts"

/**
 * Replaces any diagnostic from a boundary that handles secrets with a fixed sentence.
 *
 * @category combinators
 */
export const secretFailure =
  (failure: { readonly path: string; readonly message: string }) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, RepoError, R> =>
    effect.pipe(
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause) ? Effect.interrupt : Effect.fail(RepoError.make(failure))
      )
    )

/**
 * Identifies a stored secret by its reference, length, four-character prefix and fingerprint.
 *
 * @category constructors
 */
export const receiptOf =
  (reference: string) =>
  (secret: Redacted.Redacted<string>): Effect.Effect<SecretReceipt, never, Digest.Digest> => {
    const value = Redacted.value(secret)
    return Digest.Digest.use((digest) => digest.digestHex(Digest.sha256, new TextEncoder().encode(value))).pipe(
      Effect.map((hash) =>
        SecretReceipt.make({
          reference,
          length: Str.length(value),
          prefix: Str.takeLeft(4)(value),
          hash: Str.takeLeft(8)(hash)
        })
      )
    )
  }
