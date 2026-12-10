/**
 * The table's counts in words, each with its one and its many, set once: the book `Counted`'s cases are said from.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"

import { Counted } from "./values/Counted.value.ts"

/**
 * The table's counts by locale and kind.
 *
 * @category constants
 */
export const countedBook = {
  cases: Counted,
  en: {
    Items: ".input {$count :integer}\n.match $count\n1 {{1 item}}\n* {{{$count} items}}",
    Width: ".input {$pixels :number}\n.match $pixels\n1 {{1 pixel}}\n* {{{$pixels} pixels}}",
    LetGo:
      ".input {$count :integer}\n.match $count\n1 {{{$named} scrolls with the other columns here: held at the start, it would leave no room to see the rest.}}\n* {{{$named} scroll with the other columns here: held at the start, they would leave no room to see the rest.}}",
    Position: ".input {$place :integer}\n.input {$of :integer}\n{{position {$place} of {$of} columns}}",
    Rows: ".input {$count :integer}\n.match $count\n1 {{1 {$one}}}\n* {{{$count} {$many}}}"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof Counted>
