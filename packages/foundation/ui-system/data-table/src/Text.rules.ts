/**
 * Reading a text in one spelling, through its schema.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { BlankText } from "./values/BlankText.value.ts"
import { LowerCased } from "./values/LowerCased.value.ts"
import { Trimmed } from "./values/Trimmed.value.ts"
import { UpperCased } from "./values/UpperCased.value.ts"

/**
 * A text in lower case: `readLowerCased("Stored Item")` is `O.some("stored item")`.
 *
 * @category converting
 */
export const readLowerCased: (text: string) => O.Option<string> = S.decodeOption(LowerCased)
const readUpperCased = S.decodeOption(UpperCased)

/**
 * Whether a key pressed is one of `keys`, in either case: "Z" with Shift is "z".
 *
 * @category predicates
 */
export const isKeyAmong: {
  /**
   * Data-last: the keys first, for a check made once and asked of each key pressed.
   *
   * **Example** (Ask each key pressed)
   *
   * ```ts
   * import { isKeyAmong } from "@inventory/data-table/Text.rules"
   *
   * const isUndo = isKeyAmong(["z"])
   * const pressed = [isUndo("Z"), isUndo("y")]
   * pressed // => [true, false]
   * ```
   */
  (keys: ReadonlyArray<string>): (key: string) => boolean
  /**
   * Data-first: the key pressed and the keys it may be.
   *
   * **Example** (Read a key pressed with Shift)
   *
   * ```ts
   * import { isKeyAmong } from "@inventory/data-table/Text.rules"
   *
   * isKeyAmong("Z", ["z", "y"]) // => true
   * ```
   */
  (key: string, keys: ReadonlyArray<string>): boolean
} = dual(2, (key: string, keys: ReadonlyArray<string>): boolean =>
  O.exists(readLowerCased(key), (lower) => A.contains(keys, lower))
)

/**
 * Whether an element's tag name is one of `tags` (written in upper case), however the document spells it.
 *
 * @category predicates
 */
export const isTagAmong: {
  /**
   * Data-last: the tags first, for a check made once and asked of each element.
   *
   * **Example** (Ask each tag name)
   *
   * ```ts
   * import { isTagAmong } from "@inventory/data-table/Text.rules"
   *
   * const isField = isTagAmong(["INPUT", "TEXTAREA"])
   * const tags = [isField("input"), isField("div")]
   * tags // => [true, false]
   * ```
   */
  (tags: ReadonlyArray<string>): (tag: string) => boolean
  /**
   * Data-first: the tag name and the tags it may be.
   *
   * **Example** (Read a tag spelled in lower case)
   *
   * ```ts
   * import { isTagAmong } from "@inventory/data-table/Text.rules"
   *
   * isTagAmong("textarea", ["INPUT", "TEXTAREA"]) // => true
   * ```
   */
  (tag: string, tags: ReadonlyArray<string>): boolean
} = dual(2, (tag: string, tags: ReadonlyArray<string>): boolean =>
  O.exists(readUpperCased(tag), (upper) => A.contains(tags, upper))
)

/**
 * A text without the spaces around it: `readTrimmed(" 12 ")` is `O.some("12")`.
 *
 * @category converting
 */
export const readTrimmed: (text: string) => O.Option<string> = S.decodeOption(Trimmed)

/**
 * Whether a text holds nothing but spaces: `isBlankText("  ")` is `true`.
 *
 * @category predicates
 */
export const isBlankText: (text: string) => boolean = S.is(BlankText)
