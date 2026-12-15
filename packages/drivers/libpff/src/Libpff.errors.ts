/**
 * Typed technical errors for the libpff driver boundary.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Redacted technical error reasons emitted by the libpff driver.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { LibpffErrorReason } from "@beep/libpff/LibpffError"
 *
 * LibpffErrorReason.is.EngineUnavailable("EngineUnavailable") // => true
 * LibpffErrorReason.is.Timeout("Process") // => false
 * ```
 *
 * @category models
 */
export const LibpffErrorReason = LiteralKit(["Config", "EngineUnavailable", "OutputLimit", "Process", "Timeout"]).pipe(
  $I.annotate("LibpffErrorReason", {
    description: "Redacted technical error reasons emitted by the libpff driver."
  })
)

export type LibpffErrorReason = typeof LibpffErrorReason.Type

export declare namespace LibpffErrorReason {
  /**
   * Encoded representation of {@link LibpffErrorReason}.
   *
   * @category models
   */
  export type Encoded = "Config" | "EngineUnavailable" | "OutputLimit" | "Process" | "Timeout"
}

/**
 * Sanitized classification derived from bounded pffexport process diagnostics.
 *
 * **Example** (Check a classification)
 *
 * ```ts
 * import { LibpffProcessClassification } from "@beep/libpff/LibpffError"
 *
 * LibpffProcessClassification.is.Corrupt("Corrupt") // => true
 * ```
 *
 * @category models
 */
export const LibpffProcessClassification = LiteralKit(["Codepage", "Corrupt", "Password"]).pipe(
  $I.annotate("LibpffProcessClassification", {
    description: "Sanitized classification derived from bounded pffexport process diagnostics."
  })
)

export type LibpffProcessClassification = typeof LibpffProcessClassification.Type

export declare namespace LibpffProcessClassification {
  /**
   * Encoded representation of {@link LibpffProcessClassification}.
   *
   * @category models
   */
  export type Encoded = "Codepage" | "Corrupt" | "Password"
}

/**
 * Options for configuring LibpffError instances.
 *
 * **Example** (Make options with an exit code)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { LibpffErrorOptions } from "@beep/libpff/LibpffError"
 *
 * LibpffErrorOptions.make({ exitCode: S.Natural.make(2) }).exitCode // => 2
 * ```
 *
 * @category models
 */
export class LibpffErrorOptions extends S.Opaque<LibpffErrorOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.optionalKey(S.String).annotateKey({
      description: "Sanitized technical cause string when one is safe to retain."
    }),
    exitCode: S.optionalKey(S.Natural).annotateKey({
      description: "Process exit status associated with the libpff failure when one was available."
    }),
    processClassification: S.optionalKey(LibpffProcessClassification).annotateKey({
      description: "Sanitized process-failure classification derived from bounded stderr without retaining raw output."
    })
  }).pipe(
    $I.annotate("LibpffErrorOptions", {
      description: "Options for configuring LibpffError instances."
    })
  )
) {}

export declare namespace LibpffErrorOptions {
  /**
   * Encoded representation of {@link LibpffErrorOptions}.
   *
   * @category models
   */
  export interface Encoded {
    readonly cause?: string
    readonly exitCode?: number
    readonly processClassification?: LibpffProcessClassification.Encoded
  }
}

/**
 * Redacted technical failure raised inside the libpff driver boundary.
 *
 * **Details**
 *
 * The cause, exit code and process classification are each absent unless a sanitized value was available; the error
 * never carries raw process output.
 *
 * @category errors
 */
export class LibpffError extends S.TaggedError<LibpffError, { readonly brand: unique symbol }>($I.id("LibpffError"))(
  "LibpffError",
  {
    cause: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description: "Sanitized technical cause string when one is safe to retain."
      })
    ),
    exitCode: S.OptionFromOptionalKey(S.Natural).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description: "Process exit status associated with the libpff failure when one was available."
      })
    ),
    processClassification: S.OptionFromOptionalKey(LibpffProcessClassification).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description: "Sanitized process-failure classification derived from bounded stderr."
      })
    ),
    reason: LibpffErrorReason.annotateKey({
      description: "Redacted technical error reason."
    })
  },
  {
    description: "Redacted technical failure raised inside the libpff driver boundary."
  }
) {
  /**
   * Whether two libpff errors carry the same declared fields.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(LibpffError)

  /**
   * Decode an unknown value into a libpff error.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(LibpffError)

  /**
   * Encode a libpff error into its encoded wire shape.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(LibpffError)

  /**
   * Create a libpff technical error from a reason and its sanitized context.
   *
   * @category constructors
   */
  static readonly fromReason: {
    /**
     * Data-last. Fix the sanitized context, then name the reason.
     *
     * **Example** (Reuse one context for a process failure)
     *
     * ```ts
     * import { LibpffError, LibpffErrorOptions } from "@beep/libpff/LibpffError"
     *
     * const withCause = LibpffError.fromReason(LibpffErrorOptions.make({ cause: "pffexport stalled" }))
     * withCause("Process").reason // => "Process"
     * ```
     */
    (options: LibpffErrorOptions): (reason: LibpffErrorReason) => LibpffError
    /**
     * Data-first. The reason, then the sanitized context.
     *
     * **Example** (Make a timeout error)
     *
     * ```ts
     * import { LibpffError, LibpffErrorOptions } from "@beep/libpff/LibpffError"
     *
     * LibpffError.fromReason("Timeout", LibpffErrorOptions.make({})).reason // => "Timeout"
     * ```
     */
    (reason: LibpffErrorReason, options: LibpffErrorOptions): LibpffError
  } = dual(2, (reason: LibpffErrorReason, options: LibpffErrorOptions): LibpffError =>
    LibpffError.make({
      cause: O.fromUndefinedOr(options.cause),
      exitCode: O.fromUndefinedOr(options.exitCode),
      processClassification: O.fromUndefinedOr(options.processClassification),
      reason
    })
  )
}

export declare namespace LibpffError {
  /**
   * Encoded representation of {@link LibpffError}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LibpffError"
    readonly cause?: string
    readonly exitCode?: number
    readonly processClassification?: LibpffProcessClassification.Encoded
    readonly reason: LibpffErrorReason.Encoded
  }
}

/**
 * Create a libpff technical error with a typed reason and its sanitized context.
 *
 * @category constructors
 */
export const makeLibpffError: {
  /**
   * Data-last. Fix the sanitized context, then name the reason.
   *
   * **Example** (Name the reason last)
   *
   * ```ts
   * import { LibpffErrorOptions, makeLibpffError } from "@beep/libpff/LibpffError"
   *
   * makeLibpffError(LibpffErrorOptions.make({ cause: "pffexport stalled" }))("Timeout").reason // => "Timeout"
   * ```
   */
  (options: LibpffErrorOptions): (reason: LibpffErrorReason) => LibpffError
  /**
   * Data-first. The reason, then the sanitized context.
   *
   * **Example** (Make an unavailable-engine error)
   *
   * ```ts
   * import { LibpffErrorOptions, makeLibpffError } from "@beep/libpff/LibpffError"
   *
   * makeLibpffError("EngineUnavailable", LibpffErrorOptions.make({})).reason // => "EngineUnavailable"
   * ```
   */
  (reason: LibpffErrorReason, options: LibpffErrorOptions): LibpffError
} = LibpffError.fromReason
