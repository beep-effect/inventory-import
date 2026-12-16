/**
 * An ontology's expressions in OWL's Manchester syntax, the form people read and write: `Account and (Balance some
 * integer[< 0])`. It is what a person, or an agent, is shown of a class or property. What a reader must not break: an
 * operand that is not atomic is put in parentheses, so the text reads back as the expression it was written from.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DataRange, FacetName } from "./Datatype.ts"
import { dataRangeOf } from "./Datatype.ts"
import type {
  Cardinality,
  ClassExpression,
  ClassInput,
  NamedClass,
  NamedProperty,
  PropertyExpression
} from "./Expression.ts"
import { OneOf, isChain, isDatatype, isNamedClass, isProperty, termOf, toClass } from "./Expression.ts"
import { JsonText } from "./internal/text.ts"

const facetSymbol: R.ReadonlyRecord<FacetName, string> = {
  minInclusive: ">=",
  minExclusive: ">",
  maxInclusive: "<=",
  maxExclusive: "<",
  minLength: "minLength",
  maxLength: "maxLength",
  pattern: "pattern"
}

/** A value as Manchester writes it: a string as its JSON text, anything else as itself. */
const literal = (value: unknown): string =>
  O.match(S.encodeUnknownOption(JsonText)(value), {
    onNone: () => String(value),
    onSome: (json) => (P.isString(value) ? json : String(value))
  })

const dataRange = (range: DataRange): string =>
  O.match(range.oneOf, {
    onSome: (values) => `{${A.join(A.map(values, literal), ", ")}}`,
    onNone: () => {
      const name = range.datatype === "rdfs:Literal" ? "Literal" : Str.slice(4)(range.datatype)
      return A.match(
        [...A.map(range.facets, ({ facet, value }) => `${facetSymbol[facet]} ${literal(value)}`), ...range.unstated],
        {
          onEmpty: () => name,
          onNonEmpty: (facets) => `${name}[${A.join(facets, ", ")}]`
        }
      )
    }
  })

const property = (expression: PropertyExpression): string =>
  Match.valueTags(expression, {
    Property: (named) => named.name,
    InverseOf: (inverse) => `inverse (${property(inverse.property)})`,
    PropertyChain: (chain) => A.join(A.map(chain.properties, property), " o ")
  })

/** An operand as it is written inside another expression: in parentheses unless it is atomic. */
const nested = (expression: ClassExpression): string =>
  isNamedClass(expression) || isDatatype(expression) || expression instanceof OneOf
    ? cls(expression)
    : `(${cls(expression)})`

const counted =
  (word: string) =>
  (restriction: Cardinality): string =>
    `${property(restriction.property)} ${word} ${restriction.cardinality}${O.match(restriction.filler, {
      onNone: () => "",
      onSome: (filler) => ` ${nested(filler)}`
    })}`

const cls = (expression: ClassExpression): string =>
  Match.valueTags(expression, {
    Class: (named) => named.name,
    Datatype: ({ schema }) => schema.pipe(dataRangeOf, dataRange),
    IntersectionOf: ({ operands }) => A.join(A.map(operands, nested), " and "),
    UnionOf: ({ operands }) => A.join(A.map(operands, nested), " or "),
    ComplementOf: ({ operand }) => `not ${nested(operand)}`,
    OneOf: ({ individuals }) => `{${A.join(A.map(individuals, literal), ", ")}}`,
    SomeValuesFrom: (restriction) => `${property(restriction.property)} some ${nested(restriction.filler)}`,
    AllValuesFrom: (restriction) => `${property(restriction.property)} only ${nested(restriction.filler)}`,
    HasValue: (restriction) => `${property(restriction.property)} value ${literal(restriction.value)}`,
    HasSelf: (restriction) => `${property(restriction.property)} Self`,
    MinCardinality: counted("min"),
    MaxCardinality: counted("max"),
    ExactCardinality: counted("exactly")
  })

/**
 * An expression in Manchester syntax.
 *
 * **Example** (An intersection with a restriction)
 *
 * ```ts
 * Ontology.toManchester(Ontology.and(Account, Ontology.some(Balance, Negative)))
 * // "Account and (Balance some integer[< 0])"
 * ```
 *
 * @category getters
 */
export const toManchester = (expression: ClassInput<any> | PropertyExpression<any, any>): string =>
  isPropertyInput(expression) ? property(termOf(expression)) : cls(toClass(expression))

const isPropertyInput = (
  expression: ClassInput<any> | PropertyExpression<any, any>
): expression is PropertyExpression<any, any> => isProperty(expression)

/** A frame: its head, then each keyword with what is said under it, leaving out a keyword with nothing said. */
const frame =
  (head: string) =>
  (lines: ReadonlyArray<readonly [string, ReadonlyArray<string>]>): string =>
    A.join(
      [
        head,
        ...A.map(
          A.filter(lines, ([, items]) => A.isReadonlyArrayNonEmpty(items)),
          ([key, items]) => `    ${key}: ${A.join(items, ", ")}`
        )
      ],
      "\n"
    )

/**
 * Everything said of a named class or property, as a Manchester frame: what an agent is told a term means.
 *
 * **Example** (A class computed from an expression)
 *
 * ```ts
 * Ontology.describe(Overdrawn)
 * // Class: Overdrawn
 * //     EquivalentTo: Account and (Balance some integer[< 0])
 * ```
 *
 * @category getters
 */
export const describe = (given: NamedClass<string, any> | NamedProperty<string, any, any>): string => {
  const term = termOf(given)
  const annotation = term.annotations.description.pipe(O.filter(Str.isNonEmpty), O.map(literal), A.fromOption)
  return Match.valueTags(term, {
    Property: (named) =>
      frame(`${isDatatype(named.range) ? "DataProperty" : "ObjectProperty"}: ${named.name}`)([
        ["Annotations", annotation],
        ["Domain", [cls(named.domain)]],
        ["Range", [cls(named.range)]],
        ["Characteristics", named.characteristics],
        ["SubPropertyOf", A.map(named.subPropertyOf, property)],
        ["SubPropertyChain", A.map(A.filter(named.superPropertyOf, isChain), property)],
        ["SuperPropertyOf", A.map(A.filter(named.superPropertyOf, P.not(isChain)), property)],
        ["InverseOf", A.map(named.inverseOf, property)]
      ]),
    Class: (named) =>
      frame(`Class: ${named.name}`)([
        ["Annotations", annotation],
        ["EquivalentTo", A.map(named.equivalentTo, cls)],
        ["SubClassOf", A.map(named.subClassOf, cls)],
        ["DisjointWith", A.map(named.disjointWith, cls)]
      ])
  })
}
