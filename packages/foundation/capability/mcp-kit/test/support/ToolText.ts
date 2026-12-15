/**
 * Readers of a tool result's first text content, which the kit's handlers
 * fill with the JSON of their value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as McpSchema from "effect/ai/McpSchema"

import { UnknownValue } from "@beep/schema/Wire"

const isTextContent = S.is(McpSchema.TextContent)

/**
 * The text of a result's first content, failing when it is not text.
 *
 * @category getters
 */
export const firstText = (result: {
  readonly content: ReadonlyArray<unknown>
}): Effect.Effect<string, Cause.NoSuchElementError> =>
  Effect.fromOption(
    A.head(result.content).pipe(
      O.filter(isTextContent),
      O.map((content) => content.text)
    )
  )

/**
 * The JSON value of a result's first text content.
 *
 * @category getters
 */
export const firstJson = (result: {
  readonly content: ReadonlyArray<unknown>
}): Effect.Effect<unknown, Cause.NoSuchElementError | S.SchemaError> =>
  firstText(result).pipe(Effect.flatMap(UnknownValue.FromJson.decodeEffect))
