/**
 * An ontology as OWL 2, in functional syntax and in Turtle. Each node of an
 * expression becomes the OWL node it is named after.
 *
 * Two things do not carry over. A check on an Effect Schema that is not an
 * XSD facet is left out, so that range is wider in the export. And OWL is
 * read open-world: a reasoner given the export concludes less than this
 * package's closed-world evaluation does from `not`, `only`, `max` and
 * counts.
 *
 * @module
 */
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DataRange } from "./Datatype.ts"
import { dataRangeOf } from "./Datatype.ts"
import type { ClassExpression, PropertyExpression } from "./Expression.ts"
import { isDataProperty } from "./Expression.ts"
import type { Terms } from "./Vocabulary.ts"
import { iriOf } from "./Vocabulary.ts"

const jsonString = S.fromJsonString(S.Unknown)

const quoted = (value: string): string => O.getOrElse(S.encodeUnknownOption(jsonString)(value), () => '""')

const typedLiteral = (value: unknown): string =>
  typeof value === "string"
    ? quoted(value)
    : typeof value === "boolean"
      ? `"${value}"^^xsd:boolean`
      : typeof value === "number"
        ? `"${value}"^^${Number.isInteger(value) ? "xsd:integer" : "xsd:decimal"}`
        : S.encodeUnknownOption(jsonString)(value).pipe(
            O.getOrElse(() => "null"),
            quoted
          )

/** What a name becomes after the `:` prefix: only characters a prefixed name may hold. */
const local = (name: string): string => Str.replace(/[^A-Za-z0-9_-]/g, "_")(name)

interface Names {
  readonly term: (term: { readonly name: string; readonly annotations: { readonly iri?: string } }) => string
  readonly individual: (value: unknown) => string
}

const namesOf = (ontology: Terms): Names => ({
  term: (term) =>
    term.annotations.iri !== undefined && Str.isNonEmpty(term.annotations.iri)
      ? `<${term.annotations.iri}>`
      : `:${local(term.name)}`,
  individual: (value) => `<${ontology.namespace}${encodeURIComponent(String(value))}>`
})

// ---------------------------------------------------------------- functional

const functionalRange = (range: DataRange): string => {
  if (range.oneOf !== undefined) return `DataOneOf(${A.join(A.map(range.oneOf, typedLiteral), " ")})`
  if (range.facets.length === 0) return range.datatype
  const facets = A.map(range.facets, ({ facet, value }) => `xsd:${facet} ${typedLiteral(value)}`)
  return `DatatypeRestriction(${range.datatype} ${A.join(facets, " ")})`
}

const functionalProperty = (names: Names, expression: PropertyExpression): string => {
  switch (expression._tag) {
    case "Property":
      return names.term(expression)
    case "InverseOf":
      return `ObjectInverseOf(${functionalProperty(names, expression.property)})`
    case "PropertyChain":
      return `ObjectPropertyChain(${A.join(
        A.map(expression.properties, (p) => functionalProperty(names, p)),
        " "
      )})`
  }
}

const functionalClass = (names: Names, expression: ClassExpression): string => {
  const cls = (e: ClassExpression) => functionalClass(names, e)
  const kind = "property" in expression && isDataProperty(expression.property) ? "Data" : "Object"
  const property = "property" in expression ? functionalProperty(names, expression.property) : ""
  switch (expression._tag) {
    case "Class":
      return names.term(expression)
    case "Datatype": {
      const range = dataRangeOf(expression.schema)
      return functionalRange(range)
    }
    case "IntersectionOf":
      return `ObjectIntersectionOf(${A.join(A.map(expression.operands, cls), " ")})`
    case "UnionOf":
      return `ObjectUnionOf(${A.join(A.map(expression.operands, cls), " ")})`
    case "ComplementOf":
      return `ObjectComplementOf(${cls(expression.operand)})`
    case "OneOf":
      return `ObjectOneOf(${A.join(A.map(expression.individuals, names.individual), " ")})`
    case "SomeValuesFrom":
      return `${kind}SomeValuesFrom(${property} ${cls(expression.filler)})`
    case "AllValuesFrom":
      return `${kind}AllValuesFrom(${property} ${cls(expression.filler)})`
    case "HasValue":
      return `${kind}HasValue(${property} ${
        kind === "Data" ? typedLiteral(expression.value) : names.individual(expression.value)
      })`
    case "HasSelf":
      return `ObjectHasSelf(${property})`
    default:
      return `${kind}${expression._tag}(${expression.cardinality} ${property}${
        expression.filler !== undefined ? ` ${cls(expression.filler)}` : ""
      })`
  }
}

const header = (ontology: Terms): ReadonlyArray<readonly [string, string]> => [
  ["", ontology.namespace],
  ["owl", "http://www.w3.org/2002/07/owl#"],
  ["rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#"],
  ["rdfs", "http://www.w3.org/2000/01/rdf-schema#"],
  ["xsd", "http://www.w3.org/2001/XMLSchema#"]
]

/** The IRI of the ontology itself: its namespace without the trailing `#` or `/`. */
const ontologyIri = (ontology: Terms): string => Str.replace(/[#/]$/, "")(ontology.namespace)

/**
 * The ontology in OWL 2 functional syntax, the form the OWL specification
 * is written in.
 *
 * **Example:**
 * ```typescript
 * Ontology.toFunctional(BankOntology);
 * // EquivalentClasses(:Overdrawn ObjectIntersectionOf(:Account DataSomeValuesFrom(:Balance …)))
 * ```
 */
export const toFunctional = (ontology: Terms): string => {
  const names = namesOf(ontology)
  const cls = (e: ClassExpression) => functionalClass(names, e)
  const prop = (e: PropertyExpression) => functionalProperty(names, e)
  const axioms: Array<string> = []
  const comment = (term: {
    readonly name: string
    readonly annotations: { readonly iri?: string; readonly description?: string }
  }) => {
    if (term.annotations.description !== undefined && Str.isNonEmpty(term.annotations.description)) {
      axioms.push(`AnnotationAssertion(rdfs:comment ${names.term(term)} ${quoted(term.annotations.description)})`)
    }
  }
  for (const term of ontology.classes.values()) {
    const name = names.term(term)
    axioms.push(`Declaration(Class(${name}))`)
    comment(term)
    for (const other of term.equivalentTo) axioms.push(`EquivalentClasses(${name} ${cls(other)})`)
    for (const other of term.subClassOf) axioms.push(`SubClassOf(${name} ${cls(other)})`)
    for (const other of term.disjointWith) axioms.push(`DisjointClasses(${name} ${cls(other)})`)
  }
  for (const term of ontology.properties.values()) {
    const name = names.term(term)
    const kind = isDataProperty(term) ? "Data" : "Object"
    axioms.push(`Declaration(${kind}Property(${name}))`)
    comment(term)
    axioms.push(`${kind}PropertyDomain(${name} ${cls(term.domain)})`)
    axioms.push(`${kind}PropertyRange(${name} ${cls(term.range)})`)
    for (const characteristic of term.characteristics) {
      axioms.push(`${characteristic}${kind}Property(${name})`)
    }
    for (const other of term.subPropertyOf) axioms.push(`Sub${kind}PropertyOf(${name} ${prop(other)})`)
    for (const other of term.superPropertyOf) axioms.push(`Sub${kind}PropertyOf(${prop(other)} ${name})`)
    for (const other of term.inverseOf) axioms.push(`InverseObjectProperties(${name} ${prop(other)})`)
  }
  return A.join(
    [
      ...A.map(header(ontology), ([prefix, iri]) => `Prefix(${prefix}:=<${iri}>)`),
      "",
      `Ontology(<${ontologyIri(ontology)}>`,
      ...axioms,
      ")",
      ""
    ],
    "\n"
  )
}

// -------------------------------------------------------------------- turtle

const turtleLiteral = (value: unknown): string =>
  typeof value === "number" || typeof value === "boolean" ? String(value) : typedLiteral(value)

const turtleRange = (range: DataRange): string => {
  if (range.oneOf !== undefined)
    return `[ a rdfs:Datatype ; owl:oneOf ( ${A.join(A.map(range.oneOf, turtleLiteral), " ")} ) ]`
  if (range.facets.length === 0) return range.datatype
  const facets = A.map(range.facets, ({ facet, value }) => `[ xsd:${facet} ${turtleLiteral(value)} ]`)
  return `[ a rdfs:Datatype ; owl:onDatatype ${range.datatype} ; owl:withRestrictions ( ${A.join(facets, " ")} ) ]`
}

const turtleProperty = (names: Names, expression: PropertyExpression): string =>
  expression._tag === "Property"
    ? names.term(expression)
    : expression._tag === "InverseOf"
      ? `[ owl:inverseOf ${turtleProperty(names, expression.property)} ]`
      : `( ${A.join(
          A.map(expression.properties, (p) => turtleProperty(names, p)),
          " "
        )} )`

const count = (n: number) => `"${n}"^^xsd:nonNegativeInteger`

const turtleClass = (names: Names, expression: ClassExpression): string => {
  const cls = (e: ClassExpression) => turtleClass(names, e)
  const restriction = (rest: string) =>
    "property" in expression
      ? `[ a owl:Restriction ; owl:onProperty ${turtleProperty(names, expression.property)} ; ${rest} ]`
      : ""
  const data = "property" in expression && isDataProperty(expression.property)
  switch (expression._tag) {
    case "Class":
      return names.term(expression)
    case "Datatype": {
      const range = dataRangeOf(expression.schema)
      return turtleRange(range)
    }
    case "IntersectionOf":
      return `[ a owl:Class ; owl:intersectionOf ( ${A.join(A.map(expression.operands, cls), " ")} ) ]`
    case "UnionOf":
      return `[ a owl:Class ; owl:unionOf ( ${A.join(A.map(expression.operands, cls), " ")} ) ]`
    case "ComplementOf":
      return `[ a owl:Class ; owl:complementOf ${cls(expression.operand)} ]`
    case "OneOf":
      return `[ a owl:Class ; owl:oneOf ( ${A.join(A.map(expression.individuals, names.individual), " ")} ) ]`
    case "SomeValuesFrom":
      return restriction(`owl:someValuesFrom ${cls(expression.filler)}`)
    case "AllValuesFrom":
      return restriction(`owl:allValuesFrom ${cls(expression.filler)}`)
    case "HasValue":
      return restriction(`owl:hasValue ${data ? turtleLiteral(expression.value) : names.individual(expression.value)}`)
    case "HasSelf":
      return restriction("owl:hasSelf true")
    default: {
      const word = { MinCardinality: "min", MaxCardinality: "max", ExactCardinality: "" }[expression._tag]
      const plain = word === "" ? "cardinality" : `${word}Cardinality`
      const qualified = word === "" ? "qualifiedCardinality" : `${word}QualifiedCardinality`
      return expression.filler === undefined
        ? restriction(`owl:${plain} ${count(expression.cardinality)}`)
        : restriction(
            `owl:${qualified} ${count(expression.cardinality)} ; owl:${data ? "onDataRange" : "onClass"} ${cls(expression.filler)}`
          )
    }
  }
}

const characteristicClass = (characteristic: string): string => `owl:${characteristic}Property`

/**
 * The ontology as OWL 2 in Turtle, the form RDF tools and triple stores
 * load.
 *
 * **Example:**
 * ```typescript
 * Ontology.toTurtle(BankOntology);
 * // :HeldBy a owl:ObjectProperty, owl:FunctionalProperty ;
 * //     rdfs:domain :Account ;
 * //     rdfs:range :Customer .
 * ```
 */
export const toTurtle = (ontology: Terms): string => {
  const names = namesOf(ontology)
  const cls = (e: ClassExpression) => turtleClass(names, e)
  const prop = (e: PropertyExpression) => turtleProperty(names, e)
  const statements: Array<string> = []
  const statement = (subject: string, predicates: ReadonlyArray<string>) =>
    statements.push(`${subject} ${A.join(predicates, " ;\n    ")} .`)
  statement(`<${ontologyIri(ontology)}>`, ["a owl:Ontology"])
  for (const term of ontology.classes.values()) {
    statement(names.term(term), [
      "a owl:Class",
      ...(term.annotations.description !== undefined && Str.isNonEmpty(term.annotations.description)
        ? [`rdfs:comment ${quoted(term.annotations.description)}`]
        : []),
      ...A.map(term.equivalentTo, (other) => `owl:equivalentClass ${cls(other)}`),
      ...A.map(term.subClassOf, (other) => `rdfs:subClassOf ${cls(other)}`),
      ...A.map(term.disjointWith, (other) => `owl:disjointWith ${cls(other)}`)
    ])
  }
  for (const term of ontology.properties.values()) {
    const name = names.term(term)
    const types = [
      isDataProperty(term) ? "owl:DatatypeProperty" : "owl:ObjectProperty",
      ...A.map(term.characteristics, characteristicClass)
    ]
    statement(name, [
      `a ${A.join(types, ", ")}`,
      ...(term.annotations.description !== undefined && Str.isNonEmpty(term.annotations.description)
        ? [`rdfs:comment ${quoted(term.annotations.description)}`]
        : []),
      `rdfs:domain ${cls(term.domain)}`,
      `rdfs:range ${cls(term.range)}`,
      ...A.map(term.subPropertyOf, (other) => `rdfs:subPropertyOf ${prop(other)}`),
      ...A.map(
        A.filter(term.superPropertyOf, (other) => other._tag === "PropertyChain"),
        (other) => `owl:propertyChainAxiom ${prop(other)}`
      ),
      ...A.map(term.inverseOf, (other) => `owl:inverseOf ${prop(other)}`)
    ])
    for (const other of term.superPropertyOf) {
      if (other._tag !== "PropertyChain") statement(prop(other), [`rdfs:subPropertyOf ${name}`])
    }
  }
  return A.join(
    [
      ...A.map(header(ontology), ([prefix, iri]) => `@prefix ${prefix}: <${iri}> .`),
      "",
      A.join(statements, "\n\n"),
      ""
    ],
    "\n"
  )
}

/** Every check on an Effect Schema that an export leaves out, by the property whose range has it. */
export const unstated = (
  ontology: Terms
): ReadonlyArray<{ readonly property: string; readonly checks: ReadonlyArray<string> }> =>
  A.flatMap([...ontology.properties.values()], (property) => {
    const checks = property.range._tag === "Datatype" ? dataRangeOf(property.range.schema).unstated : []
    return checks.length === 0 ? [] : [{ property: property.name, checks }]
  })

export { iriOf }
