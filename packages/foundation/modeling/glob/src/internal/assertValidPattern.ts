/**
 * The pattern guard every engine entry runs first: a pattern is a string no longer than the length cap. An over-length pattern is the typed guard signal, never a bare error.
 *
 * **Details**
 *
 * Ported from minimatch@10.2.5 (https://github.com/isaacs/minimatch, BlueOak-1.0.0); its notice is in the package's LICENSE.
 *
 * the over-length throw is rewired from a bare TypeError to the
 * GuardExceeded("PatternTooLong") signal the facade materializes into the
 * typed GlobPatternError. A non-string throws InvalidPattern — it cannot arrive
 * through the schema-typed public surface, so it is programmer error and dies
 * as a defect.
 *
 * @packageDocumentation
 */

import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { defect } from "@beep/utils/Defect"

import { $I } from "./identity.ts"
import { GuardExceeded, MAX_PATTERN_LENGTH } from "./limits.ts"

/**
 * An internal glob boundary received a non-string pattern, indicating a programmer error.
 *
 * **Example** (Inspect an invalid-pattern error)
 *
 * ```ts
 * import { InvalidPattern } from "./assertValidPattern.ts";
 *
 * const error = InvalidPattern.make({ message: "invalid pattern" });
 * error.message // => "invalid pattern"
 * ```
 *
 * @see {@link InvalidPattern.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class InvalidPattern extends S.TaggedError<InvalidPattern, { readonly brand: unique symbol }>(
  $I.id("InvalidPattern")
)(
  "InvalidPattern",
  {
    message: S.String.pipe(S.annotateKey({ description: "Why the programmer-supplied pattern is invalid." }))
  },
  {
    description: "An internal glob boundary received a non-string pattern, indicating a programmer error."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace InvalidPattern {
  /**
   * `InvalidPattern` as it is encoded.
   *
   * @see {@link InvalidPattern} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidPattern"
    readonly message: string
  }
}

/**
 * Rejects non-string patterns and strings that exceed the glob engine's length cap.
 *
 * **Gotchas**
 *
 * A non-string throws {@link InvalidPattern}, indicating a programmer error.
 * An over-length string throws {@link GuardExceeded} with the `PatternTooLong`
 * reason; the facade materializes this signal into a typed `GlobPatternError`.
 *
 * **Example** (Validate a pattern before compilation)
 *
 * ```ts
 * import { assertValidPattern } from "./assertValidPattern.ts";
 *
 * assertValidPattern("packages/*") // => undefined
 * ```
 *
 * @category programs
 */
export const assertValidPattern: (pattern: unknown) => void = (pattern: unknown): asserts pattern is string => {
  if (!P.isString(pattern)) {
    return defect(InvalidPattern.make({ message: "invalid pattern" }))
  }

  if (pattern.length > MAX_PATTERN_LENGTH) {
    return defect(GuardExceeded.fromReason("PatternTooLong", MAX_PATTERN_LENGTH, pattern.length))
  }
}
