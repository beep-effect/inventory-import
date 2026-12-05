/**
 * A failure of the reader worker as it crosses to the page: every reason of its cause, for the page's log. It is
 * never shown to the person.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A failure of the reader as it crosses to the page: every reason of its cause, each failure and defect with its stack
 * (`S.Defect({ includeStack: true })`: both ends are ours, and it never leaves the page). The page writes it to the log
 * as one record; it is never shown.
 */
export const ReaderCause = S.toCodecJson(
  S.Cause(S.Defect({ includeStack: true }), S.Defect({ includeStack: true }))
).pipe(
  $I.annotate("ReaderCause", {
    description: "A failure of the reader worker, every reason with its stack, for the page's log"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    encodeOption: S.encodeOption(schema)
  }))
)
/** A failure of the reader, decoded: a `Cause` whose failures and defects are `Error`s with their stacks. */
export type ReaderCause = typeof ReaderCause.Type
/** `ReaderCause` as it crosses between threads: JSON. */
export declare namespace ReaderCause {
  export type Encoded = S.Json
}
