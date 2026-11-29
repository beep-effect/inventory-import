// One cell of a staged file as the reader found it, and what it shows the person.
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import { absentAsNone } from "@inventory/kernel/Wire"

/** One cell as the reader found it: `text` with nothing coerced, and `shown` when Excel displays it differently. */
export const StagedCell = S.Struct({
  text: S.String.check(S.isMaxLength(32767)).annotateKey({
    description: "The cell's value as text, nothing coerced",
    examples: ["120"]
  }),
  shown: S.String.check(S.isMaxLength(32767)).pipe(
    absentAsNone({ description: "What Excel displays, when that differs from the value; left out otherwise" })
  )
}).annotate({
  identifier: "StagedCell",
  description:
    "One cell as the reader found it: `text` with nothing coerced, and `shown` when Excel displays it differently"
})
/** The decoded value of `StagedCell`: one cell as the reader found it. */
export type StagedCell = typeof StagedCell.Type

/**
 * What a cell shows the person: what Excel displays when that differs from its value, else its value. A CSV cell has
 * no display of its own, so it shows its text.
 *
 * @example shownText({ text: "45306", shown: O.some("2024-01-15") }) // "2024-01-15"
 */
export const shownText = (cell: StagedCell): string =>
  O.match(cell.shown, { onNone: () => cell.text, onSome: identity })
