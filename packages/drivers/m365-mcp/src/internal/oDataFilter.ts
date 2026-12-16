/**
 * The OData `$filter` clauses the outbox's Graph reads build.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Str from "effect/String"

/**
 * An OData equality on a text property, with the value quoted and every single quote in it doubled.
 *
 * @category formatting
 */
export const odataEquals: {
  /**
   * Data-last: the value first, for a pipe.
   *
   * **Example** (Filtering on a quoted value in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { odataEquals } from "./oDataFilter.ts"
   *
   * pipe("internetMessageId", odataEquals("<a'b@example.org>"))
   * // => "internetMessageId eq '<a''b@example.org>'"
   * ```
   */
  (value: string): (property: string) => string
  /**
   * Data-first: the property and the value.
   *
   * **Example** (Filtering on a conversation)
   *
   * ```ts
   * import { odataEquals } from "./oDataFilter.ts"
   *
   * odataEquals("conversationId", "conversation-1")
   * // => "conversationId eq 'conversation-1'"
   * ```
   */
  (property: string, value: string): string
} = dual(2, (property: string, value: string): string => `${property} eq '${Str.replaceAll("'", "''")(value)}'`)
