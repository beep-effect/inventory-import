/**
 * The types a catalog of words is written against: the English, one text for each case of a schema; a translation,
 * any of those cases; and the book that holds the cases and every language's words.
 *
 * @packageDocumentation
 */

import type { Entry } from "./Entry.schema.ts"

/**
 * What a catalog is keyed by: a schema whose values are `_tag` cases, or literal words.
 *
 * **Details**
 *
 * An `S.TaggedUnion`, a union closed by `toTaggedUnion` over `_tag`, and a `LiteralKit` each fit.
 *
 * @category models
 */
export interface Sayable {
  /** A value of the schema: a case with its `_tag`, or one of its words. */
  readonly Type: { readonly _tag: string } | string
}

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
