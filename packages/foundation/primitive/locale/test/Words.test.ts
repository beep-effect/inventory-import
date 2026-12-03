/**
 * A case said in each language from its book: the translation where there is one, the next language where there is
 * not, the pseudo-locale from the English, and visible marks where a variable or a text is missing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"

import type { Book } from "@beep/locale/Catalog"
import type { Entry } from "@beep/locale/Entry"
import { Made, sourceHashOf } from "@beep/locale/Entry"
import * as Formatters from "@beep/locale/Formatters"
import { formIssueFormatter } from "@beep/locale/IssueWords"
import type { LocaleTag } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"
import { LiteralKit } from "@beep/schema/LiteralKit"

const Reason = S.TaggedUnion({
  missing: { field: S.String },
  notOneOf: { field: S.String, value: S.String, count: S.Int }
})

/** A translated entry a person wrote and reviewed, from its English. */
const written =
  (english: string) =>
  (text: string): Entry.Encoded => ({
    text,
    sourceHash: sourceHashOf(english),
    made: Made.cases.Written.make({}),
    reviewed: true
  })

const reasons = {
  cases: Reason,
  en: {
    missing: "{$field} is empty.",
    notOneOf:
      '.input {$count :integer}\n.match $count\none {{{$field} "{$value}" is not the one choice.}}\n* {{{$field} "{$value}" is not one of the {$count} choices.}}'
  },
  es: { missing: written("{$field} is empty.")("{$field} está vacío.") },
  "es-MX": {
    notOneOf: written('{$field} "{$value}" is not one of the {$count} choices.')(
      '{$field} "{$value}" no es una de las {$count} opciones.'
    )
  }
} satisfies Book<typeof Reason>

const Heading = LiteralKit(["needs", "ready"])

const headings = {
  cases: Heading,
  en: { needs: "Needs a decision", ready: "Ready" },
  es: { ready: written("Ready")("Lista") },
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

  it("passes over a translation that is not MessageFormat 2 and says the next language's text", () => {
    const broken = { ...reasons, es: { missing: written("{$field} is empty.")("{$field está vacío.") } }
    expect([wordsOf("es").say(missing, broken), wordsOf("es-MX").say(missing, broken)]).toEqual([
      "Cost is empty.",
      "Cost is empty."
    ])
  })
})

const Field = LiteralKit(["quantity", "cost"])

const fields = {
  cases: Field,
  en: { quantity: "Quantity", cost: "Cost" },
  es: { quantity: written("Quantity")("Cantidad"), cost: written("Cost")("Costo") },
  "es-MX": {}
} satisfies Book<typeof Field>

const Line = S.TaggedUnion({
  imported: { when: S.DateTimeUtc },
  costs: { amount: S.BigDecimal },
  empty: { field: Field }
})

const lines = {
  cases: Line,
  en: { imported: "Imported on {$when}.", costs: "Costs {$amount}.", empty: "{$field} is empty." },
  es: {
    imported: written("Imported on {$when}.")("Importado el {$when}."),
    costs: written("Costs {$amount}.")("Cuesta {$amount}."),
    empty: written("{$field} is empty.")("{$field} está vacío.")
  },
  "es-MX": {},
  parameters: { field: ({ value, say }) => say(value, fields) }
} satisfies Book<typeof Line>

describe("Words.say writes each parameter before it enters the message", () => {
  const when = Line.cases.imported.make({ when: DateTime.makeUnsafe("2026-01-05T12:00:00Z") })
  const costs = Line.cases.costs.make({ amount: BigDecimal.make(123450n, 2) })
  const empty = Line.cases.empty.make({ field: "quantity" })

  it("writes an instant as its day and time in the reader's zone", () => {
    expect([wordsOf("en").say(when, lines), wordsOf("es-MX").say(when, lines)]).toEqual([
      "Imported on Jan 5, 2026, 6:00 AM.",
      "Importado el 5 ene 2026, 6:00 a.m.."
    ])
  })

  it("writes an exact decimal with every digit it holds", () => {
    expect(wordsOf("en").say(costs, lines)).toBe("Costs 1234.5.")
  })

  it("writes a parameter by the book's own words for it, here a field in the reader's language", () => {
    expect([wordsOf("en").say(empty, lines), wordsOf("es").say(empty, lines)]).toEqual([
      "Quantity is empty.",
      "Cantidad está vacío."
    ])
  })

  it("writes money with its currency through the book's words and the reader's formatters", () => {
    const priced = {
      ...lines,
      parameters: { ...lines.parameters, amount: ({ value, formatters }) => formatters.money(value, "USD") }
    } satisfies Book<typeof Line>
    expect([wordsOf("en").say(costs, priced), wordsOf("es-MX").say(costs, priced)]).toEqual([
      "Costs $1,234.50.",
      "Cuesta USD\u00a01,234.50."
    ])
  })
})

it("preserves a form issue's path and English while each reader words the check and missing key", () => {
  const result = S.decodeUnknownResult(S.Struct({ name: S.String.check(S.isMinLength(3)), sku: S.String }))(
    { name: "x" },
    { errors: "all" }
  )
  const { issue } = result.pipe(Result.flip, Result.getOrThrow)
  const original = SchemaIssue.makeFormatterStandardSchemaV1()(issue)
  const english = formIssueFormatter(wordsOf("en"))(issue)
  const pseudo = formIssueFormatter(wordsOf("en-XA"))(issue)
  expect(english).toEqual(original)
  expect(english.issues).toEqual([
    { path: ["name"], message: "Expected a value with a length of at least 3" },
    { path: ["sku"], message: "Missing key" }
  ])
  expect(A.map(pseudo.issues, (one) => one.path)).toEqual(A.map(english.issues, (one) => one.path))
  expect(A.map(pseudo.issues, (one) => one.message)).toEqual([
    expect.stringMatching(/^\[/),
    expect.stringMatching(/^\[/)
  ])
})
