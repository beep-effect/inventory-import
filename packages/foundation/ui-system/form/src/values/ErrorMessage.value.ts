/**
 * The schema for a raw error from TanStack that carries a sentence: text, or anything with a `message` of text.
 * `errorSentence` and `formSentence` in `Form.rules.ts` read errors through it.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

const MessageError = S.declare(
  (error): error is { readonly message: string } => P.hasProperty(error, "message") && P.isString(error.message),
  {
    toCodecArbitrary: () =>
      S.link<{ readonly message: string }>()(S.String, {
        decode: SchemaGetter.transform((message) => ({ message })),
        encode: SchemaGetter.transform(({ message }) => message)
      })
  }
).pipe($I.annotate("MessageError", { description: "An error with a string message, including inherited messages" }))

/**
 * An error TanStack can show as a sentence
 *
 * **Details**
 *
 * An error TanStack can show as a sentence: text given as it is, or the text of its `message`.
 *
 * @see {@link ErrorMessage.Encoded} for a string or a record with a `message` field
 * @category models
 */
export const ErrorMessage = S.Union([
  S.String.annotateKey({ description: "An error given directly as text" }),
  MessageError.annotateKey({ description: "An error that carries its text in a message property" })
]).pipe(
  S.decodeTo(
    S.String,
    SchemaTransformation.transform<string, string | { readonly message: string }>({
      decode: (error) => (P.isString(error) ? error : error.message),
      encode: identity
    })
  ),
  $I.annotate("ErrorMessage", { description: "An error TanStack can show as a sentence" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type ErrorMessage = typeof ErrorMessage.Type

export declare namespace ErrorMessage {
  /**
   * The error representation as TanStack Form keeps it.
   *
   * @see {@link ErrorMessage} for the schema that checks a string or a record with a `message` field
   * @category models
   */
  export type Encoded = string | { readonly message: string }
}
