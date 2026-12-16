/**
 * Moving, pinning and sizing a column in words: the resize handle's name and value, the View list's reorder handle.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as English from "@beep/locale/English"

import { columnWords } from "./ColumnWords.data.ts"
import { countedBook } from "./Counted.data.ts"
import { Counted } from "./values/Counted.value.ts"

const sentence = (parts: ReadonlyArray<string>): string => A.join(A.filter(parts, Str.isNonEmpty), " ")

/**
 * The resize handle's name: "Resize Unit cost".
 *
 * @category formatting
 */
export const resizeSentence = (label: string): string =>
  sentence([columnWords.resize.before, label, columnWords.resize.after])

/**
 * A column's width as the resize handle says it: "104 pixels", "1 pixel".
 *
 * @category formatting
 */
export const widthSentence = (pixels: number): string =>
  English.words.say(Counted.cases.Width.make({ pixels }), countedBook)

/**
 * The View list's reorder handle's name: "Reorder Tags column".
 *
 * @category formatting
 */
export const reorderSentence = (label: string): string =>
  sentence([columnWords.reorder.before, label, columnWords.reorder.after])

/**
 * A step of a column's move in the View list, in words: "Unit cost moved to position 2 of 14 columns.", or, for a move
 * refused, "Unit cost stays at position 1 of 14 columns: it moves only among the pinned columns."
 *
 * @category formatting
 */
export const movingSentence = (options: {
  readonly label: string
  readonly step: "lifted" | "over" | "dropped" | "moved" | "putBack" | "stays"
  readonly place: number
  readonly of: number
  readonly why?: keyof typeof columnWords.moving.within
}): string => {
  const said = sentence([
    options.label,
    columnWords.moving[options.step],
    English.words.say(Counted.cases.Position.make({ place: options.place, of: options.of }), countedBook)
  ])
  return O.match(O.fromUndefinedOr(options.why), {
    onNone: () => (options.step === "lifted" ? `${said}. ${columnWords.moving.keys}` : `${said}.`),
    onSome: (why) => `${said}: ${columnWords.moving.within[why]}.`
  })
}

/**
 * The columns a frame too narrow cannot keep held at the start, by label: "UoM and Name scroll with the other columns
 * here: ...".
 *
 * @category formatting
 */
export const heldLetGoSentence = (labels: ReadonlyArray<string>): string => {
  const named =
    labels.length <= 1
      ? A.join(labels, "")
      : `${A.join(A.dropRight(labels, 1), ", ")} and ${A.getUnsafe(labels, labels.length - 1)}`
  return English.words.say(Counted.cases.LetGo.make({ count: labels.length, named }), countedBook)
}
