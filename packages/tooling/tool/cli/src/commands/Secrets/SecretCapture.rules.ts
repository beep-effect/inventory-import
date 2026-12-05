/**
 * The safe failure messages and metadata for the mint command.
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
 * Identifies a GitHub installation token by its public marker and fingerprint.
 *
 * @category constructors
 */
export const receiptOf =
  (reference: string) =>
  (token: Redacted.Redacted<string>): Effect.Effect<SecretReceipt, never, Digest.Digest> => {
    const value = Redacted.value(token)
    return Digest.Digest.use((digest) => digest.digestHex(Digest.sha256, new TextEncoder().encode(value))).pipe(
      Effect.map((hash) =>
        SecretReceipt.make({
          reference,
          length: Str.length(value),
          prefix: "ghs_",
          hash: Str.takeLeft(8)(hash)
        })
      )
    )
  }
