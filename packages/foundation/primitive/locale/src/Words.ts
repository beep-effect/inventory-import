/**
 * The words service: a case of a schema said in the reader's language, from its book, through MessageFormat 2, with
 * Spanish as written in Mexico falling back to Spanish and Spanish to English, and the pseudo-locale made from the
 * English.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { constVoid, dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { MessageFormat } from "messageformat"

import type { Book, ParameterContext, ParameterGiven, Sayable } from "./Catalog.ts"
import type * as Formatters from "./Formatters.ts"
import type { Translated } from "./LocaleTag.schema.ts"
import { LocaleTag, intlLocaleOf } from "./LocaleTag.schema.ts"
import { pseudo } from "./Pseudo.rules.ts"
import { ReaderLocale } from "./ReaderLocale.ts"
import { $I } from "./internal/identity.ts"

/** A book as `say` reads it, whatever its cases: a parameter's words take any value its case holds. */
type SayingBook = {
  readonly cases: Sayable
  readonly en: { readonly [Case in string]: string }
  readonly parameters?: {
    readonly [Name in string]?: (given: ParameterGiven<unknown>) => string
  }
} & { readonly [Language in Translated]: { readonly [Case in string]?: { readonly text: string } } }

/**
 * What the words service gives: the language, and a case said in it.
 *
 * @category services
 */
export interface WordsShape {
  /** The language the words are said in. */
  readonly tag: LocaleTag
  /** A case in that language, from its book. */
  readonly say: {
    /**
     * Data-last. Capture the book to render several cases.
     *
     * **Example** (Use the same words for two save states)
     *
     * ```ts
     * import { LiteralKit } from "@beep/schema/LiteralKit"
     *
     * import * as English from "@beep/locale/English"
     * import type { Book } from "@beep/locale/Catalog"
     * import type { WordsShape } from "@beep/locale/Words"
     *
     * const State = LiteralKit(["Ready", "Saved"])
     * const states = {
     *   cases: State,
     *   en: { Ready: "Ready to save", Saved: "Changes saved" },
     *   es: {},
     *   "es-MX": {}
     * } satisfies Book<typeof State>
     * const words: WordsShape = English.words
     *
     *
     * const sayState = words.say(states)
     *
     * sayState("Ready")
     * // => "Ready to save"
     * sayState("Saved")
     * // => "Changes saved"
     * ```
     */
    <Cases extends Sayable>(book: Book<Cases>): (self: Cases["Type"]) => string
    /**
     * Data-first. Render a case with its book immediately.
     *
     * **Example** (Write the confirmation for a saved change)
     *
     * ```ts
     * import { LiteralKit } from "@beep/schema/LiteralKit"
     *
     * import * as English from "@beep/locale/English"
     * import type { Book } from "@beep/locale/Catalog"
     * import type { WordsShape } from "@beep/locale/Words"
     *
     * const State = LiteralKit(["Ready", "Saved"])
     * const states = {
     *   cases: State,
     *   en: { Ready: "Ready to save", Saved: "Changes saved" },
     *   es: {},
     *   "es-MX": {}
     * } satisfies Book<typeof State>
     * const words: WordsShape = English.words
     *
     *
     * words.say("Saved", states)
     * // => "Changes saved"
     * ```
     */
    <Cases extends Sayable>(self: Cases["Type"], book: Book<Cases>): string
  }
}

/**
 * The words of a reader's formatters, as a plain value for React and for pure rules.
 *
 * **Details**
 *
 * A case's text is its language's entry, else the next language's: Spanish as written in Mexico falls back to Spanish,
 * and Spanish to English. A translated text that does not compile, the same check an entry's text is decoded with, is
 * passed over the same way. The pseudo-locale is made from the English. Each text is compiled once.
 *
 * Each parameter is written before it enters the message: by the book's own words for it, else an instant as its day
 * and time in the reader's zone and an exact decimal with every digit it holds, else as it is.
 *
 * A variable the case does not give shows as MessageFormat 2's own mark, `{$name}`, English that does not compile as
 * the case's name in braces, and a value that is no case of the book as `{?}`, so each is seen on screen rather than
 * hidden.
 *
 * @category constructors
 */
export const wordsFor = (formatters: Formatters.Formatters): WordsShape => {
  const tag: WordsShape["tag"] = formatters.reader.tag
  const locale = intlLocaleOf(tag)
  const compiled = MutableHashMap.empty<string, O.Option<MessageFormat>>()
  const compiledOf = (text: string): O.Option<MessageFormat> => {
    if (!MutableHashMap.has(compiled, text)) {
      MutableHashMap.set(
        compiled,
        text,
        O.flatMap(
          // The pseudo-locale's text is made from the English here, so it is made once for each English text.
          LocaleTag.is["en-XA"](tag) ? pseudo(text) : O.some(text),
          // Placeholders are not isolated for right-to-left text: no shipped language needs it, and the marks would
          // stay in every string and every cell of a download.
          O.liftThrowable((source: string) => new MessageFormat(locale, source, { bidiIsolation: "none" }))
        )
      )
    }
    return compiled.pipe(MutableHashMap.get(text), O.flatten)
  }

  const written = (value: unknown): unknown => {
    if (DateTime.isDateTime(value)) {
      return formatters.moment(DateTime.toUtc(value))
    }
    if (BigDecimal.isBigDecimal(value)) {
      return BigDecimal.format(value)
    }
    return value
  }

  const say: WordsShape["say"] = dual(2, (self: Sayable["Type"], book: SayingBook): string => {
    const cases = book.cases
    const caseName: O.Option<string> =
      "guards" in cases
        ? A.findFirst(R.keys(book.en), (name) => O.exists(R.get(cases.guards, name), (is) => is(self)))
        : O.liftPredicate(self, P.isString)
    const context: ParameterContext = { formatters, say }
    const params = P.isString(self)
      ? {}
      : R.map({ ...self }, (value, name) =>
          O.fromUndefinedOr(book.parameters).pipe(
            O.flatMap((words) => O.flatMap(R.get(words, name), O.fromUndefinedOr)),
            O.match({
              onNone: () => written(value),
              onSome: (word) => word({ ...context, value })
            })
          )
        )
    const textsOf = (name: string): ReadonlyArray<O.Option<string>> => {
      const english = R.get(book.en, name)
      const translated = (language: Translated): O.Option<string> =>
        R.get(book[language], name).pipe(
          O.flatMap(O.fromUndefinedOr),
          O.map((entry) => entry.text)
        )
      return LocaleTag.match(tag, {
        en: () => [english],
        es: () => [translated("es"), english],
        "es-MX": () => [translated("es-MX"), translated("es"), english],
        "en-XA": () => [english]
      })
    }
    return O.match(caseName, {
      onNone: () => "{?}",
      onSome: (name) =>
        O.match(
          A.findFirst(A.getSomes(textsOf(name)), (text) => compiledOf(text)),
          {
            onNone: () => `{${name}}`,
            onSome: (format) => format.format(params, constVoid)
          }
        )
    })
  })
  return { tag, say }
}

/**
 * The words in the reader's language, required wherever a case is said to a person.
 *
 * @category services
 */
export class Words extends Context.Service<Words, WordsShape>()($I.id("Words")) {
  /** The words of the reader's locale. */
  static readonly layer: Layer.Layer<Words, never, ReaderLocale> = Layer.effect(
    Words,
    Effect.gen(function* () {
      const locale = yield* ReaderLocale
      const words = wordsFor(locale.formatters)
      const tag: WordsShape["tag"] = words.tag
      const say: WordsShape["say"] = words.say
      return Words.of({ tag, say })
    })
  )
}
