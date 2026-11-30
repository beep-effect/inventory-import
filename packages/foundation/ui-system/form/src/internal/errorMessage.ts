/**
 * The schema for raw errors from TanStack and the sentence each recognizable error carries.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { FormSentence, plainSentence } from "../Form.ts"
import { $FormId } from "./identity.ts"

const $I = $FormId.create("FormHook")

const MessageError = S.declare(
  (error): error is { readonly message: string } => P.hasProperty(error, "message") && P.isString(error.message),
  {
    toCodecArbitrary: () =>
      S.link<{ readonly message: string }>()(S.String, {
        decode: SchemaGetter.transform((message) => ({ message })),
        encode: SchemaGetter.transform(({ message }) => message)
      })
  }
).pipe($I.annoteSchema("MessageError", { description: "An error with a string message, including inherited messages" }))

const ErrorMessage = S.Union([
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
  $I.annoteSchema("ErrorMessage", { description: "An error TanStack can show as a sentence" })
)

const sentence = S.decodeUnknownOption(ErrorMessage)

/** The schema and sentence readers for form and field errors. */
export const errorMessage = {
  schema: ErrorMessage,
  sentence,
  formSentence: (error: unknown): O.Option<FormSentence> =>
    FormSentence.is(error) ? O.some(error) : O.map(sentence(error), plainSentence)
}
