/**
 * Literal qualified names from the prefixes and terms in a vocabulary.
 *
 * @packageDocumentation
 */

/**
 * The namespace IRI and known local names for each prefix.
 *
 * @category models
 */
export type VocabShape = Readonly<Record<string, { readonly iri: string; readonly terms: ReadonlyArray<string> }>>

/**
 * The qualified names permitted by the vocabulary.
 *
 * @category models
 */
export type Curie<V extends VocabShape> = {
  readonly [Prefix in keyof V & string]: `${Prefix}:${V[Prefix]["terms"][number] & string}`
}[keyof V & string]
