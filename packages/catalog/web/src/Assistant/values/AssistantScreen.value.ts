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
 * @category models
 */
export class AssistantScreen extends S.Opaque<AssistantScreen, { readonly brand: unique symbol }>()(
  S.Struct({ table: S.String, drawing: S.Int }).pipe(
    $I.annotate("AssistantScreen", {
      description: "One drawing of a table's assistant"
    })
  )
) {}
export declare namespace AssistantScreen {
  export interface Encoded {
    readonly table: string
    readonly drawing: number
  }
}
