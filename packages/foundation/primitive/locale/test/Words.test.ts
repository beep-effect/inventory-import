/**
 * A case said in each language from its book: the translation where there is one, the next language where there is
 * not, the pseudo-locale from the English, and visible marks where a variable or a text is missing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import * as Formatters from "@beep/locale/Formatters"
import type { LocaleTag } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"
import { LiteralKit } from "@beep/schema/LiteralKit"

const Reason = S.TaggedUnion({
  missing: { field: S.String },
  notOneOf: { field: S.String, value: S.String, count: S.Int }
})

const reasons = {
  cases: Reason,
  en: {
    missing: "{$field} is empty.",
    notOneOf:
      '.input {$count :integer}\n.match $count\none {{{$field} "{$value}" is not the one choice.}}\n* {{{$field} "{$value}" is not one of the {$count} choices.}}'
  },
  es: { missing: { text: "{$field} está vacío." } },
  "es-MX": { notOneOf: { text: '{$field} "{$value}" no es una de las {$count} opciones.' } }
} satisfies Book<typeof Reason>

const Heading = LiteralKit(["needs", "ready"])

const headings = {
  cases: Heading,
  en: { needs: "Needs a decision", ready: "Ready" },
  es: { ready: { text: "Lista" } },
  "es-MX": {}
} satisfies Book<typeof Heading>

const wordsOf = (tag: LocaleTag) =>
  wordsFor(Formatters.make(Reader.make({ tag, zone: DateTime.zoneMakeNamedUnsafe("America/Mexico_City") })))

const missing = Reason.cases.missing.make({ field: "Cost" })
const notOneOf = Reason.cases.notOneOf.make({ field: "Unit", value: "box", count: 3 })

describe("Words.say", () => {
  it("says a case in English", () => {
    const words = wordsOf("en")
    expect([words.say(missing, reasons), words.say(notOneOf, reasons)]).toEqual([
      "Cost is empty.",
      'Unit "box" is not one of the 3 choices.'
    ])
  })

  it("says a case in Spanish, and the English where Spanish has no entry", () => {
    const words = wordsOf("es")
    expect([words.say(missing, reasons), words.say(notOneOf, reasons)]).toEqual([
      "Cost está vacío.",
      'Unit "box" is not one of the 3 choices.'
    ])
  })

  it("says a case in Spanish as written in Mexico, and the Spanish where it has no entry", () => {
    const words = wordsOf("es-MX")
    expect([words.say(missing, reasons), words.say(notOneOf, reasons)]).toEqual([
      "Cost está vacío.",
      'Unit "box" no es una de las 3 opciones.'
    ])
  })

  it("says a case in the pseudo-locale made from the English", () => {
    expect(wordsOf("en-XA").say(missing, reasons)).toBe("[Cost ís émptý. ~~~~]")
  })

  it("says each case of a list with the book first", () => {
    expect(A.map([missing, notOneOf], wordsOf("en").say(reasons))).toEqual([
      "Cost is empty.",
      'Unit "box" is not one of the 3 choices.'
    ])
  })

  it("says the words of a flat LiteralKit table", () => {
    const words = wordsOf("es")
    expect([words.say("needs", headings), words.say("ready", headings)]).toEqual(["Needs a decision", "Lista"])
  })

  it("shows a variable the case does not give as MessageFormat 2's own mark", () => {
    const fieldless = { ...reasons, en: { ...reasons.en, missing: "{$name} is empty." } }
    expect(wordsOf("en").say(missing, fieldless)).toBe("{$name} is empty.")
  })

  it("shows English that does not compile as the case's name in braces", () => {
    const unreadable = { ...reasons, en: { ...reasons.en, missing: "{$field is empty." } }
    expect(wordsOf("en").say(missing, unreadable)).toBe("{missing}")
  })

  it("refuses, by type, a case of another union in both forms", () => {
    const Other = S.TaggedUnion({ gone: {} })
    const words = wordsOf("en")
    // @ts-expect-error a case of another union.
    const dataFirst = words.say(Other.cases.gone.make({}), reasons)
    // @ts-expect-error a case of another union, the book first.
    const dataLast = words.say(reasons)(Other.cases.gone.make({}))
    expect([dataFirst, dataLast]).toEqual(["{?}", "{?}"])
  })
})
