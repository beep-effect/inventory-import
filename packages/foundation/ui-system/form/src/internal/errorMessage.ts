/**
 * The schema for raw errors from TanStack and the sentence each recognizable error carries.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { $FormId } from "./identity.ts"

const $I = $FormId.create("FormHook")

const ErrorMessage = S.Union([
  S.String,
  S.declare(
    (error): error is { readonly message: string } => P.hasProperty(error, "message") && P.isString(error.message),
    {
      toCodecArbitrary: () =>
        S.link<{ readonly message: string }>()(S.String, {
          decode: SchemaGetter.transform((message) => ({ message })),
          encode: SchemaGetter.transform(({ message }) => message)
        })
    }
  ).pipe(
    $I.annoteSchema("MessageError", { description: "An error with a string message, including inherited messages" })
  )
]).pipe($I.annoteSchema("ErrorMessage", { description: "An error TanStack can show as a sentence" }))

/** The schema and sentence reader shared by form and field errors. */
export const errorMessage = {
  schema: ErrorMessage,
  sentence: (error: unknown): O.Option<string> =>
    O.map(S.decodeUnknownOption(ErrorMessage)(error), (value) => (P.isString(value) ? value : value.message))
}
