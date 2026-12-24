/**
 * Read a target's secret through its 1Password reference. The value stays redacted and is never written out.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { $I } from "./internal/identity.ts"

/**
 * A secret could not be read; the message names the reference, never a value
 *
 * @see {@link SecretReaderError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class SecretReaderError extends S.TaggedError<SecretReaderError, { readonly brand: unique symbol }>(
  $I.id("SecretReaderError")
)(
  "SecretReaderError",
  { message: S.NonEmptyString.pipe(S.annotateKey({ description: "Diagnostic without the secret value" })) },
  { description: "A secret could not be read; the message names the reference, never a value" }
) {}

/**
 * The reader of 1Password references.
 *
 * @category services
 */
export interface SecretReaderShape {
  /** Read one `op://` reference into a redacted value. */
  readonly read: (reference: string) => Effect.Effect<Redacted.Redacted<string>, SecretReaderError>
}

const failure = (message: string) => SecretReaderError.make({ message })

/**
 * Reads secrets the target file names by reference.
 *
 * @category services
 */
export class SecretReader extends Context.Service<SecretReader, SecretReaderShape>()($I.id("SecretReader")) {
  /** Read through the `op` command on the path; its standard error is discarded unread. */
  static readonly layerOp: Layer.Layer<SecretReader, never, ChildProcessSpawner.ChildProcessSpawner> = Layer.effect(
    SecretReader,
    Effect.gen(function* () {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const read: SecretReaderShape["read"] = Effect.fn("SecretReader.read")(function* (
        reference: string
      ): Effect.fn.Return<Redacted.Redacted<string>, SecretReaderError> {
        const unreadable = () => failure("Could not read " + reference + " with op")
        const value = yield* Effect.scoped(
          Effect.gen(function* () {
            const handle = yield* spawner.spawn(
              ChildProcess.make("op", ["read", "--no-newline", reference], { stdout: "pipe", stderr: "ignore" })
            )
            const text = yield* handle.stdout.pipe(Stream.decodeText(), Stream.mkString)
            const code = yield* handle.exitCode
            return code === 0 ? Redacted.make(text) : undefined
          })
        ).pipe(Effect.mapError(unreadable))
        if (value === undefined || value.pipe(Redacted.value, Str.isEmpty)) return yield* unreadable()
        return value
      })
      return SecretReader.of({ read })
    })
  )
}

export declare namespace SecretReaderError {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SecretReaderError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SecretReaderError"
    readonly message: string
  }
}
