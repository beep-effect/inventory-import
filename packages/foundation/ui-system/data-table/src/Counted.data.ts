/**
 * The table's counts in words, each with its one and its many, set once: the book `Counted`'s cases are said from.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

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
  es: {
    Items: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 elemento}}\n* {{{$count} elementos}}",
      sourceHash: "c3d119b349dff9ec70f50455c539aa16c08e3e5f0744e3c3f31200a512b4cb00",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Width: modelEntry({
      text: ".input {$pixels :number}\n.match $pixels\n1 {{1 píxel}}\n* {{{$pixels} píxeles}}",
      sourceHash: "8dd23bdf06b483fa377e8b9791d4b4952be992501a4ae95be16e4abcf1d3a006",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    LetGo: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{{$named} se desplaza aquí con las otras columnas: si se mantuviera fija al inicio, no dejaría espacio para ver el resto.}}\n* {{{$named} se desplazan aquí con las otras columnas: si se mantuvieran fijas al inicio, no dejarían espacio para ver el resto.}}",
      sourceHash: "5cee1b3760e6685a2cbb4adb0a0092196c2a58e1ae2578ae36e7f348d0bd0c92",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    Position: modelEntry({
      text: ".input {$place :integer}\n.input {$of :integer}\n{{posición {$place} de {$of} columnas}}",
      sourceHash: "4f5bf751e3576f6c79a50f19f6e3c0b982e629a64d4da627f6f131d99f7459f7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Rows: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 {$one}}}\n* {{{$count} {$many}}}",
      sourceHash: "c80a260d3e52ca330ecf306bf80d5ea95736fdf98810e8853cb1729e94d0759c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof Counted>
