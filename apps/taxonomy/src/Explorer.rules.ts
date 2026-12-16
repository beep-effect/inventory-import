/**
 * Labels, ordering and literal search of the public vocabulary.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Regex from "effect/RegExp"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import type { Term } from "@beep/vocabulary/Taxonomy"
import { TermKind } from "@beep/vocabulary/Taxonomy"

/** The labels for term kinds shown in search and details.
 *
 * @category formatting
 */
export const kindLabel = (kind: TermKind): string =>
  TermKind.match(kind, {
    Class: () => "Class",
    ObjectProperty: () => "Object property",
    DatatypeProperty: () => "Datatype property",
    Scheme: () => "Vocabulary scheme",
    Concept: () => "Controlled value"
  })

/**
 * Terms in label order, using the identifier as a stable tie-breaker.
 *
 * @category constants
 */
export const TermOrder = {
  byLabel: Order.combine(
    Order.mapInput(Order.String, (term: Term) => term.label),
    Order.mapInput(Order.String, (term: Term) => term.id)
  )
}

/** The literal from a term's label, aliases or identifiers that matched the reader's query. */
const matchingText = ({ term, query }: { readonly term: Term; readonly query: RegExp }): O.Option<string> =>
  A.findFirst([term.label, ...term.aliases, term.key, term.id, term.iri], (text) => query.test(text))

const SearchQuery = S.Trim.check(S.isNonEmpty()).pipe(
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/** A blank query leaves the tree visible. Otherwise exact aliases and identifiers precede substring matches.
 *
 * @category getters
 */
export const searchTerms = ({ terms, query }: { readonly terms: ReadonlyArray<Term>; readonly query: string }) =>
  O.map(SearchQuery.decodeOption(query), (needle) => {
    const literal = Regex.escape(needle)
    const exact = new Regex.RegExp(`^${literal}$`, "iu")
    const partial = new Regex.RegExp(literal, "iu")
    const matches = A.filterMap(
      A.sort(terms, TermOrder.byLabel),
      Filter.fromPredicateOption((term) => {
        const exactMatch = matchingText({ term, query: exact })
        return exactMatch.pipe(
          O.orElse(() => matchingText({ term, query: partial })),
          O.map((matched) => ({ term, matched, exact: O.isSome(exactMatch) }))
        )
      })
    )
    return A.appendAll(
      A.filter(matches, (match) => match.exact),
      A.filter(matches, (match) => !match.exact)
    )
  })
