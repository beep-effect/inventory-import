import * as A from "effect/Array"
import { dual } from "effect/Function"

/** The longest prefix within a UTF-16 budget, taking whole code points. */
export const firstUnits: {
  (units: number): (text: string) => string
  (text: string, units: number): string
} = dual(
  2,
  (text: string, units: number): string =>
    A.reduce(A.fromIterable(text), { kept: "", full: false }, (cut, character) =>
      cut.full || cut.kept.length + character.length > units
        ? { kept: cut.kept, full: true }
        : { kept: `${cut.kept}${character}`, full: false }
    ).kept
)

/** Shortens the text to its whole-code-point prefix with room for the ellipsis. */
export const cutByHand: {
  (max: number): (text: string) => string
  (text: string, max: number): string
} = dual(2, (text: string, max: number): string => (text.length <= max ? text : `${firstUnits(text, max - 1)}…`))
