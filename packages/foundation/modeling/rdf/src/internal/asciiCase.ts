/**
 * ASCII letter case conversion helpers used by URI and N-Quads formatters.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Str from "effect/String"

import { replaceWith } from "@beep/utils/Str"

const shiftAsciiRange = (options: { readonly pattern: RegExp; readonly delta: number }): ((value: string) => string) =>
  replaceWith(options.pattern, (ch) =>
    O.match(Str.codePointAt(0)(ch), {
      onNone: () => ch,
      onSome: (cp) => String.fromCodePoint(cp + options.delta)
    })
  )

/**
 * Convert ASCII uppercase letters (`A`–`Z`) to lowercase.
 *
 * @category formatting
 */
export const toAsciiLower: (value: string) => string = shiftAsciiRange({ pattern: /[A-Z]/g, delta: 32 })

/**
 * Convert lowercase ASCII hexadecimal digits (`a`–`f`) to uppercase.
 *
 * @category formatting
 */
export const toAsciiUpperHex: (value: string) => string = shiftAsciiRange({ pattern: /[a-f]/g, delta: -32 })
