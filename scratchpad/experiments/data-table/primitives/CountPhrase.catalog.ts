/**
 * A count and its noun in the table's English messages.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

const CountPhrase = S.TaggedUnion({
  Count: { count: S.Finite, text: S.String, one: S.String, many: S.String }
})

const phrases = {
  cases: CountPhrase,
  en: { Count: ".input {$count :number}\n.match $count\n1 {{{$text} {$one}}}\n* {{{$text} {$many}}}" },
  es: {},
  "es-MX": {}
} satisfies Book<typeof CountPhrase>

const say = English.words.say(phrases)

/**
 * The table supplies the formatted digits and the names of the counted things.
 *
 * @category formatting
 */
export const countWithNoun = (input: {
  readonly count: number
  readonly text: string
  readonly one: string
  readonly many: string
}): string => say(CountPhrase.cases.Count.make(input))
