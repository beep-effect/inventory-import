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
  (keys: ReadonlyArray<string>): (key: string) => boolean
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
  (tags: ReadonlyArray<string>): (tag: string) => boolean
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
