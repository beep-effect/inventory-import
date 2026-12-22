/**
 * The line under a table's toolbar that says what this visit's last save, undo or explanation did: a sentence naming
 * the record, the line's Undo where the newest saved edit may be undone, and what else the answer meant (earlier edits
 * that can no longer be undone).
 *
 * **Details**
 *
 * Decision the-line-after-a-save-sits-under-the-toolbar-and-names-the-record.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { CellAt } from "@beep/table-schema/Edit"

import { $I } from "../internal/identity.ts"

/**
 * What the line under a table's toolbar says of the last save or undo.
 *
 * **Details**
 *
 * What the line under the toolbar says: its sentence, whether Undo follows it, and the notes after.
 *
 * @see {@link EditLine.Encoded} for fields such as `lead` and `undo`
 * @category models
 */
export class EditLine extends S.Class<EditLine, { readonly brand: unique symbol }>($I.id("EditLine"))(
  {
    lead: S.NonEmptyString.pipe(S.annotateKey({ description: "The sentence, naming the record." })),
    undo: S.Boolean.pipe(S.annotateKey({ description: "Whether the line offers Undo after its sentence." })),
    after: S.Array(S.String).pipe(
      S.annotateKey({ description: "What else the answer meant, each a sentence." }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    about: S.OptionFromOptionalKey(CellAt).pipe(
      S.annotateKey({
        description:
          "The cell whose refused value or conflict the line says, which leaving it with Escape or Take clears."
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  { description: "What the line under a table's toolbar says of the last save or undo." }
) {}

export declare namespace EditLine {
  /**
   * Encoded form of {@link EditLine}.
   *
   * @see {@link EditLine} for the schema that checks fields such as `lead` and `undo`
   * @category models
   */
  export interface Encoded {
    readonly lead: string
    readonly undo: boolean
    readonly after: ReadonlyArray<string>
    readonly about?: CellAt.Encoded
  }
}
