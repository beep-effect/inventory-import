/**
 * One cell of a staged file as the reader found it, and what it shows the person.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"

/**
 * One cell as the reader found it: `text` with nothing coerced, and `shown` when Excel displays it differently
 *
 * @see {@link StagedCell.Encoded} for the `text` and `shown` fields
 * @category models
 */
export class StagedCell extends S.Opaque<StagedCell, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.check(S.isMaxLength(32767)).annotateKey({
      description: "The cell's value as text, nothing coerced",
      examples: ["120"]
    }),
    shown: S.String.check(S.isMaxLength(32767)).pipe(
      absentAsNone({ description: "What Excel displays, when that differs from the value; left out otherwise" })
    )
  }).pipe(
    $I.annotate("StagedCell", {
      description:
        "One cell as the reader found it: `text` with nothing coerced, and `shown` when Excel displays it differently"
    })
  )
) {
  /** Excel's display text when present, otherwise the underlying cell text. */
  static readonly shownText = (cell: StagedCell): string =>
    O.match(cell.shown, { onNone: () => cell.text, onSome: identity })

  static readonly encodeEffect = S.encodeEffect(this)

  static readonly isText = S.is(this.fields.text)
}

export declare namespace StagedCell {
  /**
   * The encoded value of `StagedCell`, written out.
   *
   * @see {@link StagedCell} for the schema that checks the `text` and `shown` fields
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly shown?: string
  }
}

/**
 * What a cell shows the person: what Excel displays when that differs from its value, else its value. A CSV cell has
 * no display of its own, so it shows its text.
 *
 * **Example** (Preferring the date displayed in a spreadsheet)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { shownText } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 *
 * shownText(StagedCell.make({ text: "45306", shown: O.some("2024-01-15") })) // => "2024-01-15"
 * ```
 *
 * @category getters
 */
export const shownText = StagedCell.shownText
