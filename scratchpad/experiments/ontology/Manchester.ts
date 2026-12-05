/**
 * An ontology's expressions in OWL's Manchester syntax, the form people
 * read and write: `Account and (Balance some integer[< 0])`. It is what a
 * person, or an agent, is shown of a class or property.
 *
 * @module
 */
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DataRange } from "./Datatype.ts"
import { dataRangeOf } from "./Datatype.ts"
import type { ClassExpression, ClassInput, NamedClass, NamedProperty, PropertyExpression } from "./Expression.ts"
import { isProperty, termOf, toClass } from "./Expression.ts"

const facetSymbol: Record<DataRange["facets"][number]["facet"], string> = {
  minInclusive: ">=",
  minExclusive: ">",
  maxInclusive: "<=",
  maxExclusive: "<",
  minLength: "minLength",
  maxLength: "maxLength",
  pattern: "pattern"
}

const jsonString = S.fromJsonString(S.Unknown)

const literal = (value: unknown): string =>
  typeof value === "string" ? O.getOrElse(S.encodeUnknownOption(jsonString)(value), () => String(value)) : String(value)

const dataRange = (range: DataRange): string => {
  if (range.oneOf !== undefined) return `{${A.join(A.map(range.oneOf, literal), ", ")}}`
  const name = range.datatype === "rdfs:Literal" ? "Literal" : Str.slice(4)(range.datatype)
  const facets = [
    ...A.map(range.facets, ({ facet, value }) => `${facetSymbol[facet]} ${literal(value)}`),
    ...range.unstated
  ]
  return facets.length === 0 ? name : `${name}[${A.join(facets, ", ")}]`
}

const property = (expression: PropertyExpression): string => {
  switch (expression._tag) {
    case "Property":
      return expression.name
    case "InverseOf":
      return `inverse (${property(expression.property)})`
    case "PropertyChain":
      return A.join(A.map(expression.properties, property), " o ")
  }
}

const atomic = new Set(["Class", "Datatype", "OneOf"])
const nested = (expression: ClassExpression): string =>
  atomic.has(expression._tag) ? cls(expression) : `(${cls(expression)})`

const cardinality = { MinCardinality: "min", MaxCardinality: "max", ExactCardinality: "exactly" }

const cls = (expression: ClassExpression): string => {
  switch (expression._tag) {
    case "Class":
      return expression.name
    case "Datatype": {
      const range = dataRangeOf(expression.schema)
      return dataRange(range)
    }
    case "IntersectionOf":
      return A.join(A.map(expression.operands, nested), " and ")
    case "UnionOf":
      return A.join(A.map(expression.operands, nested), " or ")
    case "ComplementOf":
      return `not ${nested(expression.operand)}`
    case "OneOf":
      return `{${A.join(A.map(expression.individuals, literal), ", ")}}`
    case "SomeValuesFrom":
      return `${property(expression.property)} some ${nested(expression.filler)}`
    case "AllValuesFrom":
      return `${property(expression.property)} only ${nested(expression.filler)}`
    case "HasValue":
      return `${property(expression.property)} value ${literal(expression.value)}`
    case "HasSelf":
      return `${property(expression.property)} Self`
    default:
      return `${property(expression.property)} ${cardinality[expression._tag]} ${expression.cardinality}${
        expression.filler !== undefined ? ` ${nested(expression.filler)}` : ""
      }`
  }
}

/**
 * An expression in Manchester syntax.
 *
 * **Example:**
 * ```typescript
 * Ontology.toManchester(Ontology.and(Account, Ontology.some(Balance, Negative)));
 * // "Account and (Balance some integer[< 0])"
 * ```
 */
export const toManchester = (expression: ClassInput<any> | PropertyExpression<any, any>): string => {
  const term = termOf(expression)
  return isProperty(term) ? property(term) : cls(toClass(term as ClassInput))
}

const frame = (head: string, lines: ReadonlyArray<readonly [string, ReadonlyArray<string>]>) =>
  A.join(
    [
      head,
      ...A.map(
        A.filter(lines, ([, items]) => items.length > 0),
        ([key, items]) => `    ${key}: ${A.join(items, ", ")}`
      )
    ],
    "\n"
  )

/**
 * Everything said of a named class or property, as a Manchester frame: what
 * an agent is told a term means.
 *
 * **Example:**
 * ```typescript
 * Ontology.describe(Overdrawn);
 * // Class: Overdrawn
 * //     EquivalentTo: Account and (Balance some integer[< 0])
 * ```
 */
export const describe = (given: NamedClass<string, any> | NamedProperty<string, any, any>): string => {
  const term = termOf(given)
  const annotation =
    term.annotations.description !== undefined && Str.isNonEmpty(term.annotations.description)
      ? [literal(term.annotations.description)]
      : []
  return term._tag === "Class"
    ? frame(`Class: ${term.name}`, [
        ["Annotations", annotation],
        ["EquivalentTo", A.map(term.equivalentTo, cls)],
        ["SubClassOf", A.map(term.subClassOf, cls)],
        ["DisjointWith", A.map(term.disjointWith, cls)]
      ])
    : frame(`${term.range._tag === "Datatype" ? "DataProperty" : "ObjectProperty"}: ${term.name}`, [
        ["Annotations", annotation],
        ["Domain", [cls(term.domain)]],
        ["Range", [cls(term.range)]],
        ["Characteristics", [...term.characteristics]],
        ["SubPropertyOf", A.map(term.subPropertyOf, property)],
        [
          "SubPropertyChain",
          A.map(
            A.filter(term.superPropertyOf, (p) => p._tag === "PropertyChain"),
            property
          )
        ],
        [
          "SuperPropertyOf",
          A.map(
            A.filter(term.superPropertyOf, (p) => p._tag !== "PropertyChain"),
            property
          )
        ],
        ["InverseOf", A.map(term.inverseOf, property)]
      ])
}
