/**
 * The schema for a secret that contains a non-whitespace character. The one thing a reader must not break:
 * preserve the secret byte for byte.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

/**
 * Secret text that is not blank, kept byte for byte
 *
 * **Details**
 *
 * Secret text with at least one non-whitespace character; its bytes are never trimmed.
 *
 * The text of a nonblank secret.
 *
 * @category models
 */
export const NonBlankSecret = S.String.check(S.isPattern(/\S/)).pipe(
  $I.annotate("NonBlankSecret", { description: "Secret text that is not blank, kept byte for byte" }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema),
    is: S.is(schema)
  }))
)

export type NonBlankSecret = typeof NonBlankSecret.Type

export declare namespace NonBlankSecret {
  /**
   * `NonBlankSecret` on the wire.
   *
   * @category models
   */
  export type Encoded = string
}
