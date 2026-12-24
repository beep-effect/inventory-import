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
 * A failure of the reader worker, every reason with its stack, for the page's log
 *
 * **Details**
 *
 * A failure of the reader as it crosses to the page: every reason of its cause, each failure and defect with its stack
 * (`S.Defect({ includeStack: true })`: both ends are ours, and it never leaves the page). The page writes it to the log
 * as one record; it is never shown.
 *
 * Decoding yields a `Cause` whose failures and defects are `Error`s.
 *
 * @see {@link ReaderCause.Encoded} for the `S.Json` input
 * @category models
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
export type ReaderCause = typeof ReaderCause.Type
export declare namespace ReaderCause {
  /**
   * `ReaderCause` as it crosses between threads: JSON.
   *
   * @see {@link ReaderCause} for the schema that checks the `S.Json` input
   * @category models
   */
  export type Encoded = S.Json
}
