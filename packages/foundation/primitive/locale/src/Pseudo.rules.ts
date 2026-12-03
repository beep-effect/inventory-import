/**
 * The en-XA pseudo-locale: the English with its letters accented, each pattern bracketed and padded, so text that was
 * never put through a catalog, and a layout too tight for a longer language, stand out on screen.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { Model } from "messageformat"
import { isSelectMessage, parseMessage, stringifyMessage } from "messageformat"

/** Each plain letter and the accented letter that stands for it. */
const accents: ReadonlyArray<readonly [string, string]> = [
  ["a", "á"],
  ["e", "é"],
  ["i", "í"],
  ["o", "ó"],
  ["u", "ú"],
  ["n", "ñ"],
  ["c", "ç"],
  ["y", "ý"],
  ["A", "Á"],
  ["E", "É"],
  ["I", "Í"],
  ["O", "Ó"],
  ["U", "Ú"],
  ["N", "Ñ"],
  ["C", "Ç"],
  ["Y", "Ý"]
]

/** A text with each letter of `accents` replaced by its accented twin. */
const accented = (text: string): string =>
  A.reduce(accents, text, (written, [plain, marked]) => Str.replaceAll(plain, marked)(written))

/** A pattern bracketed, its text accented and padded by about a third; placeholders and markup are left as they are. */
const padded = (pattern: Model.Pattern): Model.Pattern => {
  const letters = Str.length(A.join(A.filter(pattern, P.isString), ""))
  const padding = Str.repeat("~", Math.ceil(letters * 0.35))
  return ["[", ...A.map(pattern, (part) => (P.isString(part) ? accented(part) : part)), ` ${padding}]`]
}

/**
 * The en-XA text of an English MessageFormat 2 message, or None when the English does not parse.
 *
 * **Details**
 *
 * Only the text of each pattern changes. Declarations, selectors, variant keys, placeholders, their options and
 * markup are kept, so the message takes the same variables as the English.
 *
 * @category formatting
 */
export const pseudo = (english: string): O.Option<string> =>
  O.map(O.liftThrowable(parseMessage)(english), (message) =>
    stringifyMessage(
      isSelectMessage(message)
        ? { ...message, variants: A.map(message.variants, (variant) => ({ ...variant, value: padded(variant.value) })) }
        : { ...message, pattern: padded(message.pattern) }
    )
  )
