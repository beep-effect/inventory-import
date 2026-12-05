/**
 * The schema for a secret that contains a non-whitespace character. The one thing a reader must not break:
 * preserve the secret byte for byte.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

/** Secret text with at least one non-whitespace character; its bytes are never trimmed. */
export const NonBlankSecret = S.String.check(S.isPattern(/\S/)).pipe(
  $I.annotate("NonBlankSecret", { description: "Secret text that is not blank, kept byte for byte" }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema),
    is: S.is(schema)
  }))
)

/** The text of a nonblank secret. */
export type NonBlankSecret = typeof NonBlankSecret.Type

/** `NonBlankSecret` on the wire. */
export declare namespace NonBlankSecret {
  export type Encoded = string
}
