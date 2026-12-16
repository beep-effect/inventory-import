/**
 * An ontology as OWL 2, in functional syntax and in Turtle: each node of an expression becomes the OWL node it is
 * named after. Three things do not carry over. A check on an Effect Schema that is not an XSD facet is left out, so
 * that range is wider in the export. The Turtle export states no equivalent-class or inverse axiom, nor any axiom whose
 * expression names an inverse property. And OWL is read open-world: a reasoner given the export concludes less than
 * this package's closed-world evaluation does from `not`, `only`, `max` and counts. What a reader must not break: every
 * text written is valid in its syntax, so a part that cannot be stated leaves its whole axiom out.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DataRange } from "./Datatype.ts"
import { dataRangeOf } from "./Datatype.ts"
import type {
  Annotations,
  Cardinality,
  ClassExpression,
  NamedClass,
  NamedProperty,
  PropertyExpression
} from "./Expression.ts"
import { isChain, isDataProperty, isDatatype } from "./Expression.ts"
import type { Terms } from "./Vocabulary.ts"
import { JsonText } from "./internal/text.ts"

/** A value as a typed literal: a string as its JSON text, a boolean or number with its XSD datatype, anything else as the JSON text of its JSON. */
const typedLiteral = (value: unknown): string =>
  O.match(S.encodeUnknownOption(JsonText)(value), {
    onNone: () => typedLiteral("null"),
    onSome: (json) =>
      Match.value(value).pipe(
        Match.when(P.isString, () => json),
        Match.when(P.isBoolean, (flag) => `"${flag}"^^xsd:boolean`),
        Match.when(P.isNumber, (n) => `"${n}"^^${Number.isInteger(n) ? "xsd:integer" : "xsd:decimal"}`),
        Match.orElse(() => typedLiteral(json))
      )
  })

/** What a name becomes after the `:` prefix: only characters a prefixed name may hold. */
const local = (name: string): string => Str.replace(/[^A-Za-z0-9_-]/g, "_")(name)

/** A named class or property, as far as its name is concerned. */
interface Named {
  readonly name: string
  readonly annotations: Annotations
}

interface Names {
  readonly term: (term: Named) => string
  readonly individual: (value: unknown) => string
}

const namesOf = (ontology: Terms): Names => ({
  term: (term) =>
    term.annotations.iri.pipe(
      O.filter(Str.isNonEmpty),
      O.match({
        onNone: () => `:${local(term.name)}`,
        onSome: (iri) => `<${iri}>`
      })
    ),
  individual: (value) => `<${ontology.namespace}${encodeURIComponent(String(value))}>`
})

/** A term's description, when it has one, as a literal. */
const descriptionOf = (term: Named): O.Option<string> =>
  term.annotations.description.pipe(O.filter(Str.isNonEmpty), O.map(typedLiteral))

const header = (ontology: Terms): ReadonlyArray<readonly [string, string]> => [
  ["", ontology.namespace],
  ["owl", "http://www.w3.org/2002/07/owl#"],
  ["rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#"],
  ["rdfs", "http://www.w3.org/2000/01/rdf-schema#"],
  ["xsd", "http://www.w3.org/2001/XMLSchema#"]
]

/** The IRI of the ontology itself: its namespace without the trailing `#` or `/`. */
const ontologyIri = (ontology: Terms): string => Str.replace(/[#/]$/, "")(ontology.namespace)

const kindOf = (property: PropertyExpression): string => (isDataProperty(property) ? "Data" : "Object")

const functionalRange = (range: DataRange): string =>
  O.match(range.oneOf, {
    onSome: (values) => `DataOneOf(${A.join(A.map(values, typedLiteral), " ")})`,
    onNone: () =>
      A.match(range.facets, {
        onEmpty: () => range.datatype,
        onNonEmpty: (facets) =>
          `DatatypeRestriction(${range.datatype} ${A.join(
            A.map(facets, ({ facet, value }) => `xsd:${facet} ${typedLiteral(value)}`),
            " "
          )})`
      })
  })

const functionalProperty =
  (names: Names) =>
  (expression: PropertyExpression): string =>
    Match.valueTags(expression, {
      Property: names.term,
      InverseOf: ({ property }) => `ObjectInverseOf(${functionalProperty(names)(property)})`,
      PropertyChain: ({ properties }) =>
        `ObjectPropertyChain(${A.join(A.map(properties, functionalProperty(names)), " ")})`
    })

const functionalClass =
  (names: Names) =>
  (expression: ClassExpression): string => {
    const cls = functionalClass(names)
    const property = functionalProperty(names)
    const counted =
      (axiom: string) =>
      (restriction: Cardinality): string =>
        `${kindOf(restriction.property)}${axiom}(${restriction.cardinality} ${property(restriction.property)}${O.match(
          restriction.filler,
          { onNone: () => "", onSome: (filler) => ` ${cls(filler)}` }
        )})`
    return Match.valueTags(expression, {
      Class: names.term,
      Datatype: ({ schema }) => schema.pipe(dataRangeOf, functionalRange),
      IntersectionOf: ({ operands }) => `ObjectIntersectionOf(${A.join(A.map(operands, cls), " ")})`,
      UnionOf: ({ operands }) => `ObjectUnionOf(${A.join(A.map(operands, cls), " ")})`,
      ComplementOf: ({ operand }) => `ObjectComplementOf(${cls(operand)})`,
      OneOf: ({ individuals }) => `ObjectOneOf(${A.join(A.map(individuals, names.individual), " ")})`,
      SomeValuesFrom: (restriction) =>
        `${kindOf(restriction.property)}SomeValuesFrom(${property(restriction.property)} ${cls(restriction.filler)})`,
      AllValuesFrom: (restriction) =>
        `${kindOf(restriction.property)}AllValuesFrom(${property(restriction.property)} ${cls(restriction.filler)})`,
      HasValue: (restriction) =>
        `${kindOf(restriction.property)}HasValue(${property(restriction.property)} ${
          isDataProperty(restriction.property) ? typedLiteral(restriction.value) : names.individual(restriction.value)
        })`,
      HasSelf: (restriction) => `ObjectHasSelf(${property(restriction.property)})`,
      MinCardinality: counted("MinCardinality"),
      MaxCardinality: counted("MaxCardinality"),
      ExactCardinality: counted("ExactCardinality")
    })
  }

/**
 * The ontology in OWL 2 functional syntax, the form the OWL specification is written in.
 *
 * **Example** (A class computed from an expression)
 *
 * ```ts
 * Ontology.toFunctional(BankOntology)
 * // EquivalentClasses(:Overdrawn ObjectIntersectionOf(:Account DataSomeValuesFrom(:Balance …)))
 * ```
 *
 * @category getters
 */
export const toFunctional = (ontology: Terms): string => {
  const names = namesOf(ontology)
  const cls = functionalClass(names)
  const prop = functionalProperty(names)
  const comment = (term: Named): ReadonlyArray<string> =>
    descriptionOf(term).pipe(
      O.map((text) => `AnnotationAssertion(rdfs:comment ${names.term(term)} ${text})`),
      A.fromOption
    )
  const classAxioms = (term: NamedClass): ReadonlyArray<string> => {
    const name = names.term(term)
    return [
      `Declaration(Class(${name}))`,
      ...comment(term),
      ...A.map(term.equivalentTo, (other) => `EquivalentClasses(${name} ${cls(other)})`),
      ...A.map(term.subClassOf, (other) => `SubClassOf(${name} ${cls(other)})`),
      ...A.map(term.disjointWith, (other) => `DisjointClasses(${name} ${cls(other)})`)
    ]
  }
  const propertyAxioms = (term: NamedProperty): ReadonlyArray<string> => {
    const name = names.term(term)
    const kind = kindOf(term)
    return [
      `Declaration(${kind}Property(${name}))`,
      ...comment(term),
      `${kind}PropertyDomain(${name} ${cls(term.domain)})`,
      `${kind}PropertyRange(${name} ${cls(term.range)})`,
      ...A.map(term.characteristics, (characteristic) => `${characteristic}${kind}Property(${name})`),
      ...A.map(term.subPropertyOf, (other) => `Sub${kind}PropertyOf(${name} ${prop(other)})`),
      ...A.map(term.superPropertyOf, (other) => `Sub${kind}PropertyOf(${prop(other)} ${name})`),
      ...A.map(term.inverseOf, (other) => `InverseObjectProperties(${name} ${prop(other)})`)
    ]
  }
  return A.join(
    [
      ...A.map(header(ontology), ([prefix, iri]) => `Prefix(${prefix}:=<${iri}>)`),
      "",
      `Ontology(<${ontologyIri(ontology)}>`,
      ...A.flatMap(R.values(ontology.classes), classAxioms),
      ...A.flatMap(R.values(ontology.properties), propertyAxioms),
      ")",
      ""
    ],
    "\n"
  )
}

const turtleLiteral = (value: unknown): string =>
  P.isNumber(value) || P.isBoolean(value) ? String(value) : typedLiteral(value)

const turtleRange = (range: DataRange): string =>
  O.match(range.oneOf, {
    onSome: (values) => `[ a rdfs:Datatype ; owl:oneOf ( ${A.join(A.map(values, turtleLiteral), " ")} ) ]`,
    onNone: () =>
      A.match(range.facets, {
        onEmpty: () => range.datatype,
        onNonEmpty: (facets) =>
          `[ a rdfs:Datatype ; owl:onDatatype ${range.datatype} ; owl:withRestrictions ( ${A.join(
            A.map(facets, ({ facet, value }) => `[ xsd:${facet} ${turtleLiteral(value)} ]`),
            " "
          )} ) ]`
      })
  })

/** A property expression in Turtle, or None for one that names an inverse property, which the export does not state. */
const turtleProperty =
  (names: Names) =>
  (expression: PropertyExpression): O.Option<string> =>
    Match.valueTags(expression, {
      Property: (named) => O.some(names.term(named)),
      InverseOf: () => O.none(),
      PropertyChain: ({ properties }) =>
        O.map(O.all(A.map(properties, turtleProperty(names))), (parts) => `( ${A.join(parts, " ")} )`)
    })

const count = (n: number): string => `"${n}"^^xsd:nonNegativeInteger`

/** A class expression in Turtle, or None when a part of it cannot be stated. */
const turtleClass =
  (names: Names) =>
  (expression: ClassExpression): O.Option<string> => {
    const cls = turtleClass(names)
    const listed = (operands: ReadonlyArray<ClassExpression>): O.Option<string> =>
      O.map(O.all(A.map(operands, cls)), (parts) => A.join(parts, " "))
    const restriction =
      (property: PropertyExpression) =>
      (rest: O.Option<string>): O.Option<string> =>
        O.flatMap(rest, (stated) =>
          property.pipe(
            turtleProperty(names),
            O.map((onProperty) => `[ a owl:Restriction ; owl:onProperty ${onProperty} ; ${stated} ]`)
          )
        )
    const counted =
      ([plain, qualified]: readonly [string, string]) =>
      (counting: Cardinality): O.Option<string> =>
        counting.filler.pipe(
          O.match({
            onNone: () => O.some(`owl:${plain} ${count(counting.cardinality)}`),
            onSome: (filler) =>
              filler.pipe(
                cls,
                O.map(
                  (stated) =>
                    `owl:${qualified} ${count(counting.cardinality)} ; owl:${
                      isDataProperty(counting.property) ? "onDataRange" : "onClass"
                    } ${stated}`
                )
              )
          }),
          restriction(counting.property)
        )
    return Match.valueTags(expression, {
      Class: (named) => O.some(names.term(named)),
      Datatype: ({ schema }) => schema.pipe(dataRangeOf, turtleRange, O.some),
      IntersectionOf: ({ operands }) =>
        O.map(listed(operands), (parts) => `[ a owl:Class ; owl:intersectionOf ( ${parts} ) ]`),
      UnionOf: ({ operands }) => O.map(listed(operands), (parts) => `[ a owl:Class ; owl:unionOf ( ${parts} ) ]`),
      ComplementOf: ({ operand }) =>
        operand.pipe(
          cls,
          O.map((stated) => `[ a owl:Class ; owl:complementOf ${stated} ]`)
        ),
      OneOf: ({ individuals }) =>
        O.some(`[ a owl:Class ; owl:oneOf ( ${A.join(A.map(individuals, names.individual), " ")} ) ]`),
      SomeValuesFrom: ({ filler, property }) =>
        filler.pipe(
          cls,
          O.map((stated) => `owl:someValuesFrom ${stated}`),
          restriction(property)
        ),
      AllValuesFrom: ({ filler, property }) =>
        filler.pipe(
          cls,
          O.map((stated) => `owl:allValuesFrom ${stated}`),
          restriction(property)
        ),
      HasValue: ({ property, value }) =>
        restriction(property)(
          O.some(`owl:hasValue ${isDataProperty(property) ? turtleLiteral(value) : names.individual(value)}`)
        ),
      HasSelf: ({ property }) => restriction(property)(O.some("owl:hasSelf true")),
      MinCardinality: counted(["minCardinality", "minQualifiedCardinality"]),
      MaxCardinality: counted(["maxCardinality", "maxQualifiedCardinality"]),
      ExactCardinality: counted(["cardinality", "qualifiedCardinality"])
    })
  }

/**
 * The ontology as OWL 2 in Turtle, the form RDF tools and triple stores load.
 *
 * **Example** (A functional object property)
 *
 * ```ts
 * Ontology.toTurtle(BankOntology)
 * // :HeldBy a owl:ObjectProperty, owl:FunctionalProperty ;
 * //     rdfs:domain :Account ;
 * //     rdfs:range :Customer .
 * ```
 *
 * @category getters
 */
export const toTurtle = (ontology: Terms): string => {
  const names = namesOf(ontology)
  const cls = turtleClass(names)
  const prop = turtleProperty(names)
  const statement =
    (subject: string) =>
    (predicates: ReadonlyArray<string>): string =>
      `${subject} ${A.join(predicates, " ;\n    ")} .`
  const said =
    (predicate: string) =>
    (stated: O.Option<string>): O.Option<string> =>
      O.map(stated, (object) => `${predicate} ${object}`)
  const comment = (term: Named): ReadonlyArray<string> => descriptionOf(term).pipe(said("rdfs:comment"), A.fromOption)
  const classStatement = (term: NamedClass): string =>
    statement(names.term(term))([
      "a owl:Class",
      ...comment(term),
      ...A.filterMap(
        term.subClassOf,
        Filter.fromPredicateOption((other: ClassExpression) => other.pipe(cls, said("rdfs:subClassOf")))
      ),
      ...A.filterMap(
        term.disjointWith,
        Filter.fromPredicateOption((other: ClassExpression) => other.pipe(cls, said("owl:disjointWith")))
      )
    ])
  const propertyStatements = (term: NamedProperty): ReadonlyArray<string> => {
    const name = names.term(term)
    const types = [
      isDataProperty(term) ? "owl:DatatypeProperty" : "owl:ObjectProperty",
      ...A.map(term.characteristics, (characteristic) => `owl:${characteristic}Property`)
    ]
    return [
      statement(name)([
        `a ${A.join(types, ", ")}`,
        ...comment(term),
        ...term.domain.pipe(cls, said("rdfs:domain"), A.fromOption),
        ...term.range.pipe(cls, said("rdfs:range"), A.fromOption),
        ...A.filterMap(
          term.subPropertyOf,
          Filter.fromPredicateOption((other: PropertyExpression) => other.pipe(prop, said("rdfs:subPropertyOf")))
        ),
        ...A.filterMap(
          A.filter(term.superPropertyOf, isChain),
          Filter.fromPredicateOption((other: PropertyExpression) => other.pipe(prop, said("owl:propertyChainAxiom")))
        )
      ]),
      ...A.filterMap(
        A.filter(term.superPropertyOf, P.not(isChain)),
        Filter.fromPredicateOption((other) =>
          other.pipe(
            prop,
            O.map((sub) => statement(sub)([`rdfs:subPropertyOf ${name}`]))
          )
        )
      )
    ]
  }
  return A.join(
    [
      ...A.map(header(ontology), ([prefix, iri]) => `@prefix ${prefix}: <${iri}> .`),
      "",
      A.join(
        [
          statement(`<${ontologyIri(ontology)}>`)(["a owl:Ontology"]),
          ...R.collect(ontology.classes, (_key, value) => classStatement(value)),
          ...A.flatMap(R.values(ontology.properties), propertyStatements)
        ],
        "\n\n"
      ),
      ""
    ],
    "\n"
  )
}

/**
 * Every check on an Effect Schema that an export leaves out, by the property whose range has it.
 *
 * @category getters
 */
export const unstated = (
  ontology: Terms
): ReadonlyArray<{ readonly property: string; readonly checks: A.NonEmptyReadonlyArray<string> }> =>
  A.filterMap(
    R.values(ontology.properties),
    Filter.fromPredicateOption((property) =>
      isDatatype(property.range)
        ? O.map(O.liftPredicate(dataRangeOf(property.range.schema).unstated, A.isReadonlyArrayNonEmpty), (checks) => ({
            property: property.name,
            checks
          }))
        : O.none()
    )
  )
