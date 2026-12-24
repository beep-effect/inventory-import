/**
 * What a number format code means, as far as this package reads one: whether it shows a date or time, and the text
 * Excel would display for the supported formats (dates and times, zero-padding, one plain number pattern,
 * and General). A code it does not render is refused, never guessed. The General rule and the date tokens follow
 * what the reader this package replaced (SheetJS SSF) displayed, so a swap changes no displayed text.
 *
 * **Details**
 *
 * Notice: the format behaviour here follows SheetJS (https://sheetjs.com, Apache License 2.0), which is also this
 * package's test oracle. The implementation is this package's own.
 *
 * decision: 2026-11-19-xlsx-displayed-text
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"
import { partsOf, roundedParts } from "./serial.ts"

/**
 * The number format used to display a cell value.
 *
 * **Details**
 *
 * Branch with `RawFormatKind.match`.
 *
 * @see {@link RawFormatKind.Encoded} for the cases tagged `General` and `Date` among others
 * @category models
 */
export const RawFormatKind = LiteralKit(["General", "Date", "ZeroPadded", "Fixed", "Other"])
  .toTaggedUnion("kind")({
    General: {},
    Date: {},
    ZeroPadded: { width: S.Finite },
    Fixed: { decimals: S.Finite, thousands: S.Boolean, percent: S.Boolean, prefix: S.String, suffix: S.String },
    Other: {}
  })
  .pipe($I.annotate("RawFormatKind", { description: "The number format used to display a cell value." }))

export type RawFormatKind = typeof RawFormatKind.Type

export declare namespace RawFormatKind {
  /**
   * The format kind and any display settings it carries.
   *
   * @see {@link RawFormatKind} for the schema that checks the cases tagged `General` and `Date` among others
   * @category models
   */
  export type Encoded =
    | { readonly kind: "General" }
    | { readonly kind: "Date" }
    | { readonly kind: "ZeroPadded"; readonly width: number }
    | {
        readonly kind: "Fixed"
        readonly decimals: number
        readonly thousands: boolean
        readonly percent: boolean
        readonly prefix: string
        readonly suffix: string
      }
    | { readonly kind: "Other" }
}

/**
 * Excel's built-in short date.
 *
 * @category constants
 */
export const shortDateFormat = { id: 14, code: "m/d/yy" }

/**
 * The format codes Excel has built in, by id (ECMA-376 part 1, 18.8.30), as far as a file may leave them unwritten.
 *
 * @category constants
 */
export const builtinFormats: { readonly [id: number]: string } = {
  0: "General",
  1: "0",
  2: "0.00",
  3: "#,##0",
  4: "#,##0.00",
  9: "0%",
  10: "0.00%",
  11: "0.00E+00",
  12: "# ?/?",
  13: "# ??/??",
  [shortDateFormat.id]: shortDateFormat.code,
  15: "d-mmm-yy",
  16: "d-mmm",
  17: "mmm-yy",
  18: "h:mm AM/PM",
  19: "h:mm:ss AM/PM",
  20: "h:mm",
  21: "h:mm:ss",
  22: "m/d/yy h:mm",
  37: "#,##0 ;(#,##0)",
  38: "#,##0 ;[Red](#,##0)",
  39: "#,##0.00;(#,##0.00)",
  40: "#,##0.00;[Red](#,##0.00)",
  45: "mm:ss",
  46: "[h]:mm:ss",
  47: "mmss.0",
  48: "##0.0E+0",
  49: "@"
}

const isGeneralAt: {
  (at: number): (code: string) => boolean
  (code: string, at: number): boolean
} = dual(2, (code: string, at: number): boolean => Str.toLowerCase(Str.slice(at, at + 7)(code)) === "general")
const elapsed = /^\[(h+|m+|s+)\]$/i
const numberRun = /^[0#?.,E+%-]$/
const dateLetters = "MDYHSEmdyhseg"
const calendarOrMeridiem = /^(?:b[12]|a\/p|am\/pm)/i

/** One past the closing delimiter, or past the end of an unfinished quoted literal or bracket block. */
const afterDelimiter = (
  delimiter: string
): {
  (at: number): (code: string) => number
  (code: string, at: number): number
} =>
  dual(
    2,
    (code: string, at: number): number => O.getOrElse(Str.indexOf(code, delimiter, at + 1), () => code.length) + 1
  )

const blockEnd = afterDelimiter("]")
const quoteEnd = afterDelimiter('"')

/** Advance past text that cannot introduce a date field, including the E inside a numeric exponent. */
const afterFormatText = ({
  code,
  at,
  c
}: {
  readonly code: string
  readonly at: number
  readonly c: string
}): number => {
  if (c === '"') return quoteEnd(code, at)
  if (Str.includes(c)("\\_*")) return at + 2
  if (c === "G" && isGeneralAt(code, at)) return at + 7
  let next = at + 1
  if (Str.includes(c)("0#.")) {
    while (numberRun.test(Str.slice(next, next + 1)(code))) next += 1
  }
  return next
}

/**
 * Whether a format code shows its number as a date or a time: it has a year, month, day, hour or second letter, an
 * AM/PM mark or an elapsed-time block outside quotes, escapes and the word General.
 *
 * @category predicates
 */
export const isDateFormat = (code: string): boolean => {
  let i = 0
  while (i < code.length) {
    const c = Str.slice(i, i + 1)(code)
    if (c === "[") {
      const end = blockEnd(code, i)
      if (elapsed.test(Str.slice(i, end)(code))) return true
      i = end
      continue
    }
    if (Str.includes(c)(dateLetters) || calendarOrMeridiem.test(Str.slice(i, i + 5)(code))) return true
    i = afterFormatText({ code, at: i, c })
  }
  return false
}

const zeroPadded = /^0{2,}$/
const plain = /^(#,##0|0)(?:\.(0+))?(%?)$/
const bareLiteral = "$-+/():!^&'~{}<>= €"

const quotedLiteralAt: {
  (at: number): (code: string) => O.Option<readonly [string, number]>
  (code: string, at: number): O.Option<readonly [string, number]>
} = dual(2, (code: string, at: number): O.Option<readonly [string, number]> => {
  const end = quoteEnd(code, at)
  return end <= code.length ? O.some([Str.slice(at + 1, end - 1)(code), end]) : O.none()
})

const literalPieceAt: {
  (i: number): (code: string) => O.Option<readonly [string, number]>
  (code: string, i: number): O.Option<readonly [string, number]>
} = dual(2, (code: string, i: number): O.Option<readonly [string, number]> => {
  if (i >= code.length) return O.none()
  const c = Str.slice(i, i + 1)(code)
  if (c === '"') return quotedLiteralAt(code, i)
  if (c === "\\" && i + 1 < code.length) return O.some([Str.slice(i + 1, i + 2)(code), i + 2])
  if (Str.slice(i, i + 2)(code) === "[$") {
    const end = blockEnd(code, i)
    const inside = Str.slice(i + 2, end - 1)(code)
    const piece = O.match(Str.indexOf("-")(inside), {
      onNone: () => inside,
      onSome: (dash) => Str.slice(0, dash)(inside)
    })
    return O.some([piece, end])
  }
  return Str.includes(c)(bareLiteral) ? O.some([c, i + 1]) : O.none()
})

/** Reads the literal text at the start of `code` from `at`: quoted, escaped, a currency block or bare signs. */
const literalFrom: {
  (at: number): (code: string) => readonly [text: string, next: number]
  (code: string, at: number): readonly [text: string, next: number]
} = dual(2, (code: string, at: number): readonly [text: string, next: number] => {
  const [next, text] = Iterable.reduce(
    Iterable.unfold(at, (i) => O.map(literalPieceAt(code, i), (piece) => [piece, piece[1]] as const)),
    [at, ""] satisfies readonly [number, string],
    ([, text], [piece, next]): readonly [number, string] => [next, text + piece]
  )
  return [text, next]
})

const fixedFormat = (code: string): RawFormatKind => {
  const [prefix, start] = literalFrom(code, 0)
  let end = start
  while (end < code.length && Str.includes(code[end] ?? " ")("#,0.%")) end += 1
  const [suffix, rest] = literalFrom(code, end)
  const found = plain.exec(Str.slice(start, end)(code))
  if (found === null || rest !== code.length) return { kind: "Other" }
  return {
    kind: "Fixed",
    decimals: (found[2] ?? "").length,
    thousands: found[1] === "#,##0",
    percent: found[3] === "%",
    prefix,
    suffix
  }
}

/** What a format code is. A code with sections, colours, conditions, fractions or exponents is `Other`.
 *
 * @category converting
 */
export const classify = (code: string): RawFormatKind => {
  if (Str.isEmpty(code) || Str.toLowerCase(code) === "general") return { kind: "General" }
  if (isDateFormat(code)) return { kind: "Date" }
  if (zeroPadded.test(code)) return { kind: "ZeroPadded", width: code.length }
  return fixedFormat(code)
}

const stripDecimal = (text: string): string =>
  Str.includes(".")(text) ? Str.replace(/(?:\.0*|(\.\d*[1-9])0+)$/, "$1")(text) : text

const normalizeExponent = (text: string): string =>
  Str.includes("E")(text)
    ? Str.replace(/(E[+-])(\d)$/, "$10$2")(Str.replace(/(?:\.0*|(\.\d*[1-9])0+)E/, "$1E")(text))
    : text

// Use decimal notation whenever the displayed digits fit the General column width.
const fitGeneralDecimal = ({ value, width }: { readonly value: number; readonly width: number }): string => {
  const exact = stripDecimal(value.toFixed(12))
  if (exact.length <= width) return exact
  const rounded = value.toPrecision(10)
  return rounded.length <= width ? rounded : value.toExponential(5)
}

const generalDigits = (value: number): string => {
  const magnitude = Math.floor(Math.log10(Math.abs(value)))
  if (Num.between(magnitude, { minimum: -4, maximum: -1 })) return value.toPrecision(10 + magnitude)
  const width = value < 0 ? 12 : 11
  if (Math.abs(magnitude) <= 9) return fitGeneralDecimal({ value, width })
  if (magnitude === 10) return Str.slice(0, 12)(value.toFixed(10))
  const exact = stripDecimal(value.toFixed(11))
  // At this magnitude a decimal rounded to zero would hide the entire value.
  return exact.length > width || Number(exact) === 0 ? value.toPrecision(6) : exact
}

/**
 * A number as the General format shows it: an integer in full, otherwise at most eleven characters (twelve with a
 * minus sign), as a decimal when one fits and in scientific form with six significant digits when none does.
 *
 * @category formatting
 */
export const renderGeneral = (value: number): string => {
  if (Number.isInteger(value) && Math.abs(value) < 2_147_483_648) return String(value)
  return stripDecimal(normalizeExponent(Str.toUpperCase(generalDigits(value))))
}

const grouped = (digits: string): string => {
  const first = digits.length % 3
  const groups = A.unfold(first, (i) => (i < digits.length ? O.some([Str.slice(i, i + 3)(digits), i + 3]) : O.none()))
  return A.join(first === 0 ? groups : A.prepend(groups, Str.slice(0, first)(digits)), ",")
}

const fixedDigits = ({
  kind,
  size
}: {
  readonly kind: Extract<RawFormatKind, { readonly kind: "Fixed" }>
  readonly size: number
}): O.Option<string> => {
  const scaled = Math.round(size * (kind.percent ? 100 : 1) * 10 ** kind.decimals)
  if (!(scaled < 1e21)) return O.none()
  const digits = Str.padStart(kind.decimals + 1, "0")(String(scaled))
  const whole = Str.slice(0, digits.length - kind.decimals)(digits)
  const decimals = kind.decimals === 0 ? "" : `.${Str.slice(digits.length - kind.decimals)(digits)}`
  return O.some(
    `${kind.prefix}${kind.thousands ? grouped(whole) : whole}${decimals}${kind.percent ? "%" : ""}${kind.suffix}`
  )
}

const paddedDigits = ({ size, width }: { readonly size: number; readonly width: number }): O.Option<string> => {
  const whole = Math.round(size)
  return whole < 1e21 ? O.some(Str.padStart(width, "0")(String(whole))) : O.none()
}

/** A number under a `ZeroPadded` or `Fixed` format, or None when it is too large to write out in digits.
 *
 * @category formatting
 */
export const renderNumber = (input: {
  readonly kind: Extract<RawFormatKind, { readonly kind: "ZeroPadded" | "Fixed" }>
  readonly value: number
}): O.Option<string> => {
  const { kind, value } = input
  const size = Math.abs(value)
  const digits = RawFormatKind.guards.ZeroPadded(kind)
    ? paddedDigits({ size, width: kind.width })
    : fixedDigits({ kind, size })
  return O.map(digits, (text) => (value < 0 ? `-${text}` : text))
}

/** How many letters a date token ran to ("yyyy" is 4). */
const run = { n: S.Finite.annotateKey({ description: "Number of consecutive letters in the date token" }) }

/** One piece of a date format: literal text, a field of the date (`m` is a month, or a minute after an hour), or AM/PM. */
const DateToken = LiteralKit(["Text", "Year", "Month", "Day", "Hour", "Minute", "Second", "AmPm"])
  .toTaggedUnion("t")({
    Text: { v: S.String.annotateKey({ description: "Literal text copied into the display" }) },
    Year: run,
    Month: run,
    Day: run,
    Hour: run,
    Minute: run,
    Second: run,
    AmPm: {
      short: S.Boolean.annotateKey({ description: "Whether the token uses one letter for each meridiem" }),
      am: S.String.annotateKey({ description: "Text shown before noon" }),
      pm: S.String.annotateKey({ description: "Text shown from noon onward" })
    }
  })
  .pipe(
    $I.annotate("DateToken", {
      description: "Literal text, a calendar field run or a meridiem in a date format"
    })
  )
type DateToken = typeof DateToken.Type

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
]
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const dateLiteral = ",$-+/():!^&'~{}<>=€ "

/** The first section of a format code: what a positive number is shown with. */
const firstSection = (code: string): readonly [section: string, sections: number] => {
  let i = 0
  let cut = code.length
  let sections = 1
  while (i < code.length) {
    const c = code[i] ?? ""
    if (c === '"') i = quoteEnd(code, i) - 1
    else if (c === "\\") i += 1
    else if (c === "[") i = blockEnd(code, i) - 1
    else if (c === ";") {
      cut = Math.min(cut, i)
      sections += 1
    }
    i += 1
  }
  return [Str.slice(0, cut)(code), sections]
}

/** Reads quoted, escaped, spaced or bare text in a date section. */
const dateTextFrom: {
  (at: number, c: string): (section: string) => O.Option<readonly [text: string, next: number]>
  (section: string, at: number, c: string): O.Option<readonly [text: string, next: number]>
} = dual(3, (section: string, at: number, c: string): O.Option<readonly [text: string, next: number]> => {
  if (c === '"') {
    const end = quoteEnd(section, at)
    return O.some([Str.slice(at + 1, end - 1)(section), end])
  }
  if (c === "\\") return O.some([section[at + 1] ?? "", at + 2])
  if (c === "_") return O.some([" ", at + 2])
  if (Str.includes(c)(dateLiteral) || Str.includes(c)("cfijklopqrtuvwxzP")) return O.some([c, at + 1])
  return O.none()
})

/** Reads a meridiem or the literal A that starts it. */
const meridiemFrom: {
  (at: number, c: string): (section: string) => readonly [token: DateToken, next: number]
  (section: string, at: number, c: string): readonly [token: DateToken, next: number]
} = dual(3, (section: string, at: number, c: string): readonly [token: DateToken, next: number] => {
  const upper = Str.toUpperCase(Str.slice(at, at + 5)(section))
  if (upper === "AM/PM") return [DateToken.cases.AmPm.make({ short: false, am: "AM", pm: "PM" }), at + 5]
  if (Str.startsWith("A/P")(upper)) {
    return [DateToken.cases.AmPm.make({ short: true, am: c, pm: section[at + 2] ?? "P" }), at + 3]
  }
  return [DateToken.cases.Text.make({ v: c }), at + 1]
})

/** A letter of a date format: a meridiem or a calendar field. */
// literal-case: the letters of an Excel number-format code
const DateLetter = LiteralKit(["a", "y", "m", "d", "h", "s"]).pipe(
  $I.annotate("DateLetter", { description: "A letter of a date format: a meridiem or a calendar field" })
)
type DateLetter = typeof DateLetter.Type

/** The date field each format letter names: `m` is a month unless it follows an hour. */
const fieldOfLetter = { y: "Year", m: "Month", d: "Day", h: "Hour", s: "Second" } as const

/** Reads a meridiem or a run of one calendar letter, treating a month after an hour as minutes. */
const dateLetterFrom: {
  (at: number, letter: DateLetter, last: string): (section: string) => readonly [token: DateToken, next: number]
  (section: string, at: number, letter: DateLetter, last: string): readonly [token: DateToken, next: number]
} = dual(
  4,
  (section: string, at: number, letter: DateLetter, last: string): readonly [token: DateToken, next: number] => {
    if (letter === "a") return meridiemFrom(section, at, Str.slice(at, at + 1)(section))
    let end = at + 1
    while (end < section.length && Str.toLowerCase(section[end] ?? "") === letter) end += 1
    const field = letter === "m" && last === "h" ? "Minute" : fieldOfLetter[letter]
    return [DateToken.cases[field].make({ n: end - at }), end]
  }
)

/** A month letter just before seconds is minutes, as in "mm:ss". */
const resolveMinutes = (tokens: ReadonlyArray<DateToken>): ReadonlyArray<DateToken> => {
  const [, resolved] = A.mapAccum(A.reverse(tokens), "", (after, token): readonly [string, DateToken] => {
    if (DateToken.isAnyOf(["Text", "AmPm"])(token)) return [after, token]
    if (DateToken.guards.Month(token) && after === "Second") return [after, DateToken.cases.Minute.make({ n: token.n })]
    return [token.t, token]
  })
  return A.reverse(resolved)
}

type DateCursor = { readonly i: number; readonly last: string }
type DateStep = readonly [O.Option<DateToken>, DateCursor]

const readDateToken = (input: DateCursor & { readonly section: string; readonly c: string }): DateStep => {
  const { section, i, last, c } = input
  const lower = Str.toLowerCase(c)
  if (DateLetter.is(lower)) {
    const [token, next] = dateLetterFrom(section, i, lower, last)
    return [O.some(token), { i: next, last: lower }]
  }
  const literal = dateTextFrom(section, i, c)
  if (O.isNone(literal)) return [O.none(), { i: section.length, last }]
  const [v, next] = literal.value
  return [O.some(DateToken.cases.Text.make({ v })), { i: next, last }]
}

/** The tokens of a date format, or None when it holds something this package does not render. */
const dateTokens = (section: string): O.Option<ReadonlyArray<DateToken>> => {
  const tokens = Iterable.unfold({ i: 0, last: "" }, ({ i, last }: DateCursor): O.Option<DateStep> => {
    while (i < section.length) {
      const c = Str.slice(i, i + 1)(section)
      if (c === "*") {
        i += 2
        continue
      }
      if (c === "[") {
        const end = blockEnd(section, i)
        if (elapsed.test(Str.slice(i, end)(section))) return O.some([O.none(), { i: end, last }])
        i = end
        continue
      }
      return O.some(readDateToken({ section, i, last, c }))
    }
    return O.none()
  })
  return O.map(O.all(tokens), resolveMinutes)
}

const padded: {
  (width: number): (value: number) => string
  (value: number, width: number): string
} = dual(2, (value: number, width: number): string => Str.padStart(width, "0")(String(value)))

/**
 * A serial as a date format shows it, or None for a format this package does not render: elapsed time,
 * fractions of a second, eras, or a zero under a format with a section of its own for zero.
 *
 * @category formatting
 */
export const renderDate = (input: {
  readonly code: string
  readonly serial: number
  readonly date1904: boolean
}): O.Option<string> => {
  const { code, serial, date1904 } = input
  const [section, sections] = firstSection(code)
  if (sections >= 3 && serial === 0) return O.none()
  const parsed = dateTokens(section)
  if (O.isNone(parsed)) return O.none()
  const tokens = parsed.value
  const timed = A.some(tokens, DateToken.isAnyOf(["Hour", "Minute", "Second"]))
  const twelve = A.some(tokens, DateToken.guards.AmPm)
  const exact = partsOf({ serial, date1904 })
  const parts = timed ? roundedParts({ parts: exact, date1904 }) : exact
  // What one token shows, or None for a run this package does not render (three or more of h, m or s).
  const shown = DateToken.match({
    Text: ({ v }) => O.some(v),
    AmPm: ({ am, pm }) => O.some(parts.hour >= 12 ? pm : am),
    Year: ({ n }) => O.some(n <= 2 ? padded(parts.year % 100, 2) : padded(parts.year % 10_000, 4)),
    Month: ({ n }) => {
      const name = months[parts.month - 1] ?? ""
      return O.some(
        n <= 2 ? padded(parts.month, n) : n === 3 ? Str.slice(0, 3)(name) : n === 5 ? Str.slice(0, 1)(name) : name
      )
    },
    Day: ({ n }) => {
      const name = weekdays[parts.weekday] ?? ""
      return O.some(n <= 2 ? padded(parts.day, n) : n === 3 ? Str.slice(0, 3)(name) : name)
    },
    Hour: ({ n }) => (n > 2 ? O.none() : O.some(padded(twelve ? 1 + ((parts.hour + 11) % 12) : parts.hour, n))),
    Minute: ({ n }) => (n > 2 ? O.none() : O.some(padded(parts.minute, n))),
    Second: ({ n }) => (n > 2 ? O.none() : O.some(padded(parts.second, n)))
  })
  return O.map(O.all(Iterable.map(tokens, shown)), (pieces) => A.join(pieces, ""))
}
