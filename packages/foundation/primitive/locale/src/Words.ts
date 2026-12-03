/**
 * The words service: a case of a schema said in the reader's language, from its book, through MessageFormat 2, with
 * Spanish as written in Mexico falling back to Spanish and Spanish to English, and the pseudo-locale made from the
 * English.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { constVoid, dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { MessageFormat } from "messageformat"

import type { Book, Sayable } from "./Catalog.ts"
import type * as Formatters from "./Formatters.ts"
import type { Translated } from "./LocaleTag.schema.ts"
import { LocaleTag, intlLocaleOf } from "./LocaleTag.schema.ts"
import { pseudo } from "./Pseudo.rules.ts"
import { ReaderLocale } from "./ReaderLocale.ts"
import { $LocaleId } from "./internal/identity.ts"

const $I = $LocaleId.create("Words")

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
    /** Data-last: the book first, for a pipe or a list of cases. */
    <Cases extends Sayable>(book: Book<Cases>): (self: Cases["Type"]) => string
    /** Data-first: the case and its book. */
    <Cases extends Sayable>(self: Cases["Type"], book: Book<Cases>): string
  }
}

/**
 * The words of a reader's formatters, as a plain value for React and for pure rules.
 *
 * **Details**
 *
 * A case's text is its language's entry, else the next language's: Spanish as written in Mexico falls back to Spanish,
 * and Spanish to English. The pseudo-locale is made from the English. Each text is compiled once. A variable the case
 * does not give shows as MessageFormat 2's own mark, `{$name}`, a text that does not compile as the case's name in
 * braces, and a value that is no case of the book as `{?}`, so each is seen on screen rather than hidden.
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
    return O.flatten(MutableHashMap.get(compiled, text))
  }

  const say: WordsShape["say"] = dual(2, (self: Sayable["Type"], book: Book<Sayable>): string => {
    const cases = book.cases
    const caseName: O.Option<string> =
      "guards" in cases
        ? A.findFirst(R.keys(book.en), (name) => O.exists(R.get(cases.guards, name), (is) => is(self)))
        : O.liftPredicate(self, P.isString)
    const params = P.isString(self) ? {} : { ...self }
    const textOf = (name: string): O.Option<string> => {
      const english = R.get(book.en, name)
      const translated = (language: Translated): O.Option<string> =>
        O.map(O.flatMap(R.get(book[language], name), O.fromUndefinedOr), (entry) => entry.text)
      return LocaleTag.match(tag, {
        en: () => english,
        es: () => O.firstSomeOf([translated("es"), english]),
        "es-MX": () => O.firstSomeOf([translated("es-MX"), translated("es"), english]),
        "en-XA": () => english
      })
    }
    return O.match(caseName, {
      onNone: () => "{?}",
      onSome: (name) =>
        O.match(O.flatMap(textOf(name), compiledOf), {
          onNone: () => `{${name}}`,
          onSome: (format) => format.format(params, constVoid)
        })
    })
  })
  return { tag, say }
}

/**
 * The words in the reader's language, required wherever a case is said to a person.
 *
 * @category services
 */
export class Words extends Context.Service<Words, WordsShape>()($I`Words`) {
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
