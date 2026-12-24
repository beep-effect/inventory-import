/**
 * The rows one act on a group names, as the group's state, its event and the command that decides it hold them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * The rows one act on a group names, as one text
 *
 * **Details**
 *
 * The rows of one act on a group, as the one text an encoder writes for them: never empty, and bounded at a million
 * characters, a bound this model sets. It takes the ids of 50,000 items at their longest (16 characters each, quoted
 * and with a comma: 950,001), which is every row of the largest file staged when each holds one item. A group over
 * more than that is no valid command and gets no named refusal: its screen has to send it as more than one act. No
 * rule reads inside it: a group names the same rows as another when its text is the same.
 *
 * @see {@link Rows.Encoded} for the rows supplied as a string
 * @category models
 */
export const Rows = S.String.check(S.isMinLength(1), S.isMaxLength(1_000_000)).pipe(
  $I.annotate("Rows", {
    description: "The rows one act on a group names, as one text"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type Rows = typeof Rows.Type
export declare namespace Rows {
  /**
   * The `Rows` shape as it is encoded.
   *
   * @see {@link Rows} for the schema that checks the rows supplied as a string
   * @category models
   */
  export type Encoded = string
}
