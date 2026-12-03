/**
 * The types a catalog of words is written against: the English, one text for each case of a schema; a translation,
 * any of those cases; and the book that holds the cases and every language's words.
 *
 * @packageDocumentation
 */

import type { Entry } from "./Entry.schema.ts"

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
  readonly guards: { readonly [Case in string]: (u: unknown) => boolean }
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
export type Catalog<Cases extends Sayable> = { readonly [Case in CaseOf<Cases["Type"]>]: string }

/**
 * A translation: any of the cases; a missing one falls back to the next language.
 *
 * @category models
 */
export type Translation<Cases extends Sayable> = {
  readonly [Case in CaseOf<Cases["Type"]>]?: Pick<Entry.Encoded, "text">
}

/**
 * The schema of the cases and each language's words for them.
 *
 * **Details**
 *
 * The book holds its schema so the cases are inferred from it when a case is said. Spanish as written in Mexico holds
 * only the entries that differ from Spanish.
 *
 * @category models
 */
export interface Book<Cases extends Sayable> {
  /** The schema whose cases the book says. */
  readonly cases: Cases
  /** The English, every case. */
  readonly en: Catalog<Cases>
  /** The Spanish, any case. */
  readonly es: Translation<Cases>
  /** The Spanish as written in Mexico, where it differs from the Spanish. */
  readonly "es-MX": Translation<Cases>
}
