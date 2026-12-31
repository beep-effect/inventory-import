/**
 * The types a catalog of words is written against: the English, one text for each case of a schema; a translation,
 * any of those cases; and the book that holds the cases and every language's words.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Order from "effect/Order"
import * as R from "effect/Record"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

import type { Entry } from "./Entry.schema.ts"
import { SourceHash } from "./Entry.schema.ts"
import type { Formatters } from "./Formatters.ts"
import type { Translated } from "./LocaleTag.schema.ts"

/**
 * A schema of `_tag` cases a catalog can be keyed by: an `S.TaggedUnion`, or a union closed by `toTaggedUnion` over
 * `_tag`.
 *
 * @category models
 */
export interface SayableCases {
  /** A case, with its `_tag`. */
  readonly Type: { readonly _tag: string }
  /** For each case's name, whether a value is that case: how a case is told apart without reading its `_tag`. */
  readonly guards: R.ReadonlyRecord<string, (u: unknown) => boolean>
}

/**
 * A schema of literal words a catalog can be keyed by, such as a `LiteralKit`.
 *
 * @category models
 */
export interface SayableWords {
  /** One of the words. */
  readonly Type: string
}

/**
 * What a catalog is keyed by: a schema whose values are `_tag` cases, or literal words.
 *
 * @category models
 */
export type Sayable = SayableCases | SayableWords

/**
 * The name of a case: its `_tag`, or the word itself.
 *
 * @category models
 */
export type CaseOf<T> = T extends { readonly _tag: infer Tag extends string } ? Tag : T extends string ? T : never

/**
 * The English: one MessageFormat 2 text for each case, none missing and none extra.
 *
 * **Gotchas**
 *
 * An extra case is refused only on an object literal checked with `satisfies`, which is how a catalog is written; a
 * missing case is refused everywhere.
 *
 * @category models
 */
export type Catalog<Cases extends Sayable> = R.ReadonlyRecord<CaseOf<Cases["Type"]>, string>

/**
 * A translation: any of the cases, each a whole entry with its text, the hash of the English it was made from, how it
 * was made and whether a person reviewed it; a missing case falls back to the next language.
 *
 * **Gotchas**
 *
 * The text is a plain string to the type-check. A text that is not MessageFormat 2 is passed over when a case is said,
 * as if the entry were missing, and the next language's text is said.
 *
 * @category models
 */
export type Translation<Cases extends Sayable> = Partial<R.ReadonlyRecord<CaseOf<Cases["Type"]>, Entry.Encoded>>

/**
 * The names of a case's parameters: every field but its `_tag`.
 *
 * @category models
 */
export type ParameterOf<T> = T extends string ? never : Exclude<keyof T, "_tag"> & string

/**
 * The value a parameter holds, across every case that has it.
 *
 * @category models
 */
export type ParameterValue<T, Name extends string> = T extends { readonly [K in Name]: infer Value } ? Value : never

/**
 * What a parameter's words are made with: the reader's formatters, and the words of another book.
 *
 * @category models
 */
export interface ParameterContext {
  /** The reader's formatters: days, moments, money and counts. */
  readonly formatters: Formatters
  /** A case of another book, said in the reader's language. */
  readonly say: {
    /**
     * Data-last. Capture the parameter's book before rendering its case.
     *
     * **Example** (Reuse the book while rendering a parameter)
     *
     * ```ts
     * import { LiteralKit } from "@beep/schema/LiteralKit"
     *
     * import * as English from "@beep/locale/English"
     * import type { Book, ParameterContext } from "@beep/locale/Catalog"
     *
     * const State = LiteralKit(["Ready", "Saved"])
     * const states = {
     *   cases: State,
     *   en: { Ready: "Ready to save", Saved: "Changes saved" },
     *   es: {},
     *   "es-MX": {}
     * } satisfies Book<typeof State>
     * const context: ParameterContext = { formatters: English.formatters, say: English.words.say }
     *
     *
     * const parameter = context.say(states)
     *
     * parameter("Saved")
     * // => "Changes saved"
     * ```
     */
    <Cases extends Sayable>(book: Book<Cases>): (self: Cases["Type"]) => string
    /**
     * Data-first. Render a parameter's case and book in one call.
     *
     * **Example** (Read a parameter from another message book)
     *
     * ```ts
     * import { LiteralKit } from "@beep/schema/LiteralKit"
     *
     * import * as English from "@beep/locale/English"
     * import type { Book, ParameterContext } from "@beep/locale/Catalog"
     *
     * const State = LiteralKit(["Ready", "Saved"])
     * const states = {
     *   cases: State,
     *   en: { Ready: "Ready to save", Saved: "Changes saved" },
     *   es: {},
     *   "es-MX": {}
     * } satisfies Book<typeof State>
     * const context: ParameterContext = { formatters: English.formatters, say: English.words.say }
     *
     *
     * context.say("Ready", states)
     * // => "Ready to save"
     * ```
     */
    <Cases extends Sayable>(self: Cases["Type"], book: Book<Cases>): string
  }
}

/**
 * A parameter's value, with what its words are made with.
 *
 * @category models
 */
export interface ParameterGiven<Value> extends ParameterContext {
  /** The value the case holds. */
  readonly value: Value
}

/**
 * For any parameter, how its value is written before it enters the message: a field as its own words, money with its
 * currency, a day rather than a moment.
 *
 * @category models
 */
export type ParameterWords<Cases extends Sayable> = {
  readonly [Name in ParameterOf<Cases["Type"]>]?: (given: ParameterGiven<ParameterValue<Cases["Type"], Name>>) => string
}

/**
 * The schema of the cases, the English, each translated language's words for them, and how parameters are written.
 *
 * **Details**
 *
 * The book holds its schema so the cases are inferred from it when a case is said. It has one translation for each
 * translated language, so a new one is a type error until its catalog is written. Spanish as written in Mexico holds
 * only the entries that differ from Spanish.
 *
 * A parameter with no words of its own is written by the reader's formatters when it is an instant (its day and time)
 * or an exact decimal (every digit it holds); any other value enters the message as it is.
 *
 * A book with `englishOnly` keeps its translations empty, and the command that fills translations passes over it.
 *
 * @category models
 */
export type Book<Cases extends Sayable> = {
  /** The schema whose cases the book says. */
  readonly cases: Cases
  /** The English, every case. */
  readonly en: Catalog<Cases>
  /** How a parameter is written, where the reader's formatters do not write it. */
  readonly parameters?: ParameterWords<Cases>
  /** Set when the words are only ever said in English, so no translation is written for them. */
  readonly englishOnly?: true
} & R.ReadonlyRecord<Translated, Translation<Cases>>

// Lengths separate the fields even when the message itself contains a newline or a catalog key.
const field = (value: string): string => `${value.length}:${value}`
type TextBook = {
  readonly en: Readonly<Record<string, string>>
  readonly es: R.ReadonlyRecord<string, { readonly text: string }>
  readonly "es-MX": R.ReadonlyRecord<string, { readonly text: string }>
}
const bookLines = ({
  group,
  name,
  book
}: {
  readonly group: string
  readonly name: string
  readonly book: TextBook
}) => {
  const lines = ({
    language,
    texts
  }: {
    readonly language: string
    readonly texts: R.ReadonlyRecord<string, string>
  }) => R.collect(texts, (key, text) => field(group) + field(name) + field(language) + field(key) + field(text))
  return [
    ...lines({ language: "en", texts: book.en }),
    ...lines({ language: "es", texts: R.map(book.es, (entry) => entry.text) }),
    ...lines({ language: "es-MX", texts: R.map(book["es-MX"], (entry) => entry.text) })
  ]
}
/** Hash the exact shipped words in named books, independent of their declaration order.
 *
 * @category converting
 */
export const catalogEditionOf = (groups: R.ReadonlyRecord<string, R.ReadonlyRecord<string, TextBook>>): SourceHash => {
  const entries = A.flatMap(R.toEntries(groups), ([group, books]) =>
    A.flatMap(R.toEntries(books), ([name, book]) => bookLines({ group, name, book }))
  )
  return SourceHash.make(bytesToHex(sha256(utf8ToBytes(A.join(A.sort(entries, Order.String), "")))))
}
