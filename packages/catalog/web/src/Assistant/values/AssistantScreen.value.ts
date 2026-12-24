/**
 * One drawing of a table's assistant: the table, and a number no other drawing has.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * One drawing of a table's assistant
 *
 * **Details**
 *
 * A drawing of one table's assistant: another number each time the assistant comes on screen.
 *
 * @see {@link AssistantScreen.Encoded} for the `table` and `drawing` fields
 * @category models
 */
export class AssistantScreen extends S.Opaque<AssistantScreen, { readonly brand: unique symbol }>()(
  S.Struct({ table: S.String, drawing: S.Int }).pipe(
    $I.annotate("AssistantScreen", {
      description: "One drawing of a table's assistant"
    })
  )
) {
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace AssistantScreen {
  /**
   * The encoded form accepted by the `AssistantScreen` schema, with `table`, `drawing`.
   *
   * @see {@link AssistantScreen} for the schema that checks the `table` and `drawing` fields
   * @category models
   */
  export interface Encoded {
    readonly table: string
    readonly drawing: number
  }
}
