/**
 * An Effect Schema read as an OWL data range: its XSD datatype, the checks that are XSD facets, and the checks that
 * are not. What a reader must not break: a check this module cannot state as a facet is listed in `unstated`, never
 * dropped in silence, so an export can say its range is wider than the schema.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * The XSD constraining facets a check can be stated as.
 *
 * @see {@link FacetName.Encoded} for the `"minInclusive" | "minExclusive" | "maxInclusive" | "maxExclusive" | "minLength" | "maxLength" | "pattern"` input
 * @category schemas
 */
// literal-case: XSD's own facet names, as OWL writes them
export const FacetName = LiteralKit([
  "minInclusive",
  "minExclusive",
  "maxInclusive",
  "maxExclusive",
  "minLength",
  "maxLength",
  "pattern"
]).pipe($I.annotate("FacetName", { description: "The XSD constraining facets a check can be stated as." }))

/**
 * One XSD constraining facet's name.
 *
 * @category models
 */
export type FacetName = typeof FacetName.Type

export declare namespace FacetName {
  /**
   * A facet name as it is encoded.
   *
   * @see {@link FacetName} for the schema that distinguishes the cases including `"minInclusive"` and `"minExclusive"`
   * @category models
   */
  export type Encoded =
    | "minInclusive"
    | "minExclusive"
    | "maxInclusive"
    | "maxExclusive"
    | "minLength"
    | "maxLength"
    | "pattern"
}

/**
 * The XSD datatype an Effect Schema is read as.
 *
 * **Details**
 *
 * Use `rdfs:Literal` when OWL has no corresponding datatype.
 *
 * @see {@link XsdDatatype.Encoded} for the datatype name with its `xsd:` prefix
 * @category schemas
 */
// literal-case: XSD's and RDF Schema's own datatype names, as OWL writes them
export const XsdDatatype = LiteralKit(["xsd:integer", "xsd:decimal", "xsd:string", "xsd:boolean", "rdfs:Literal"]).pipe(
  $I.annotate("XsdDatatype", { description: "The XSD datatype an Effect Schema is read as." })
)

/**
 * One XSD datatype.
 *
 * @category models
 */
export type XsdDatatype = typeof XsdDatatype.Type

export declare namespace XsdDatatype {
  /**
   * A datatype as it is encoded.
   *
   * @see {@link XsdDatatype} for the schema that checks the datatype name with its `xsd:` prefix
   * @category models
   */
  export type Encoded = "xsd:integer" | "xsd:decimal" | "xsd:string" | "xsd:boolean" | "rdfs:Literal"
}

/**
 * A value OWL can write as a literal.
 *
 * **Details**
 *
 * A literal can hold a string, number or boolean.
 *
 * @see {@link Primitive.Encoded} for the `string | number | boolean` input
 * @category schemas
 */
export const Primitive = S.Union([S.String, S.Finite, S.Boolean]).pipe(
  $I.annotate("Primitive", { description: "A value OWL can write as a literal." })
)

/**
 * A string, a number or a boolean.
 *
 * @category models
 */
export type Primitive = typeof Primitive.Type

export declare namespace Primitive {
  /**
   * A primitive as it is encoded.
   *
   * @see {@link Primitive} for the schema that distinguishes the cases including `string` and `number`
   * @category models
   */
  export type Encoded = string | number | boolean
}

/**
 * One XSD constraining facet.
 *
 * @see {@link Facet.Encoded} for the `facet` and `value` fields
 * @category models
 */
export class Facet extends S.Opaque<Facet, { readonly brand: unique symbol }>()(
  S.Struct({
    facet: FacetName.pipe(S.annotateKey({ description: "Which facet" })),
    value: S.Union([S.Finite, S.String]).pipe(S.annotateKey({ description: "The facet's bound" }))
  }).pipe($I.annotate("Facet", { description: "One XSD constraining facet." }))
) {}

export declare namespace Facet {
  /**
   * A facet as it is encoded.
   *
   * @see {@link Facet} for the schema that checks the `facet` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly facet: FacetName.Encoded
    readonly value: number | string
  }
}

/**
 * An Effect Schema as OWL sees it.
 *
 * @see {@link DataRange.Encoded} for fields such as `datatype` and `facets`
 * @category models
 */
export class DataRange extends S.Opaque<DataRange, { readonly brand: unique symbol }>()(
  S.Struct({
    datatype: XsdDatatype.pipe(
      S.annotateKey({ description: "The XSD datatype, or rdfs:Literal for a schema OWL has no datatype for" })
    ),
    facets: S.Array(Facet).pipe(
      S.annotateKey({ description: "The checks stated as XSD facets" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    oneOf: S.NonEmptyArray(Primitive).pipe(
      S.annotateKey({ description: "The values of a schema of literals (OWL DataOneOf)" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    unstated: S.Array(S.String).pipe(
      S.annotateKey({
        description:
          "What each check OWL cannot state expects, in words. An export leaves these out, so the exported range is wider than the schema."
      }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  }).pipe($I.annotate("DataRange", { description: "An Effect Schema as OWL sees it." }))
) {}

export declare namespace DataRange {
  /**
   * A data range as it is encoded.
   *
   * @see {@link DataRange} for the schema that checks fields such as `datatype` and `facets`
   * @category models
   */
  export interface Encoded {
    readonly datatype: XsdDatatype.Encoded
    readonly facets?: ReadonlyArray<Facet.Encoded>
    readonly oneOf?: readonly [Primitive.Encoded, ...ReadonlyArray<Primitive.Encoded>]
    readonly unstated?: ReadonlyArray<string>
  }
}

/** A check OWL cannot state, in the words it was given. */
class UnstatedCheck extends S.Opaque<UnstatedCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    expected: S.String.pipe(
      S.annotateKey({ description: "What the check expects, in words" }),
      S.withConstructorDefault(Effect.succeed("a check with no description"))
    )
  }).pipe($I.annotate("UnstatedCheck", { description: "A check OWL cannot state, in the words it was given." }))
) {}

/** What one check says as facets, and whether those facets state all of it. */
interface Reading {
  readonly facets: ReadonlyArray<Facet>
  readonly stated: boolean
}

const literalOf = (ast: SchemaAST.AST): O.Option<Primitive> =>
  SchemaAST.isLiteral(ast) ? O.liftPredicate(ast.literal, S.is(Primitive)) : O.none()

const datatypeOf = (value: Primitive): XsdDatatype =>
  Match.value(value).pipe(
    Match.when(P.isString, (): XsdDatatype => "xsd:string"),
    Match.when(P.isBoolean, (): XsdDatatype => "xsd:boolean"),
    Match.orElse((n): XsdDatatype => (Number.isInteger(n) ? "xsd:integer" : "xsd:decimal"))
  )

/** The values of a schema of literals, when it is one. */
const literalsOf = (ast: SchemaAST.AST): O.Option<A.NonEmptyReadonlyArray<Primitive>> =>
  SchemaAST.isUnion(ast)
    ? pipe(O.all(A.map(ast.types, literalOf)), O.flatMap(O.liftPredicate(A.isReadonlyArrayNonEmpty<Primitive>)))
    : O.map(literalOf(ast), A.of)

const oneDatatype = (literals: A.NonEmptyReadonlyArray<Primitive>): XsdDatatype => {
  const datatypes = A.dedupe(A.map(literals, datatypeOf))
  return A.isReadonlyArrayNonEmpty(A.tailNonEmpty(datatypes)) ? "rdfs:Literal" : A.headNonEmpty(datatypes)
}

const filtersOf = (checks: ReadonlyArray<SchemaAST.Check<any>>): ReadonlyArray<SchemaAST.Filter<any>> =>
  A.flatMap(checks, (check) =>
    Match.valueTags(check, {
      Filter: (filter): ReadonlyArray<SchemaAST.Filter<any>> => [filter],
      FilterGroup: (group) => filtersOf(group.checks)
    })
  )

const numberAt =
  (key: string) =>
  (payload: unknown): O.Option<number> =>
    P.hasProperty(payload, key) ? O.liftPredicate(payload[key], P.isNumber) : O.none()

const isTrueAt =
  (key: string) =>
  (payload: unknown): boolean =>
    P.hasProperty(payload, key) && payload[key] === true

const facet =
  (name: FacetName) =>
  (key: string) =>
  (payload: unknown): ReadonlyArray<Facet> =>
    numberAt(key)(payload).pipe(
      O.map((value) => Facet.make({ facet: name, value })),
      A.fromOption
    )

const readingOf = (facets: ReadonlyArray<ReadonlyArray<Facet>>): Reading => ({
  facets: A.flatten(facets),
  stated: A.every(facets, A.isReadonlyArrayNonEmpty)
})

const isInt = "effect/schema/isInt"

/** How each check Effect Schema represents is read as facets, by the check's representation id. */
const readers: R.ReadonlyRecord<string, (payload: unknown) => Reading> = {
  [isInt]: () => readingOf([]),
  "effect/schema/isGreaterThan": (payload) => readingOf([facet("minExclusive")("exclusiveMinimum")(payload)]),
  "effect/schema/isGreaterThanOrEqualTo": (payload) => readingOf([facet("minInclusive")("minimum")(payload)]),
  "effect/schema/isLessThan": (payload) => readingOf([facet("maxExclusive")("exclusiveMaximum")(payload)]),
  "effect/schema/isLessThanOrEqualTo": (payload) => readingOf([facet("maxInclusive")("maximum")(payload)]),
  "effect/schema/isBetween": (payload) =>
    readingOf([
      facet(isTrueAt("exclusiveMinimum")(payload) ? "minExclusive" : "minInclusive")("minimum")(payload),
      facet(isTrueAt("exclusiveMaximum")(payload) ? "maxExclusive" : "maxInclusive")("maximum")(payload)
    ]),
  "effect/schema/isMinLength": (payload) => readingOf([facet("minLength")("minLength")(payload)]),
  "effect/schema/isMaxLength": (payload) => readingOf([facet("maxLength")("maxLength")(payload)])
}

const idOf = (filter: SchemaAST.Filter<any>): O.Option<string> =>
  O.fromUndefinedOr(filter.annotations?.representation?.id)

const read = (filter: SchemaAST.Filter<any>): Reading =>
  filter.pipe(
    idOf,
    O.flatMap((id) => R.get(readers, id)),
    O.match({
      onNone: () => readingOf([[]]),
      onSome: (reader) => reader(filter.annotations?.representation?.payload)
    })
  )

const expectedOf = (filter: SchemaAST.Filter<any>): string =>
  UnstatedCheck.make(
    O.match(O.fromUndefinedOr(filter.annotations?.expected), {
      onNone: () => ({}),
      onSome: (expected) => ({ expected })
    })
  ).expected

const baseDatatype = (ast: SchemaAST.AST): XsdDatatype =>
  SchemaAST.isNumber(ast)
    ? "xsd:decimal"
    : SchemaAST.isString(ast)
      ? "xsd:string"
      : SchemaAST.isBoolean(ast)
        ? "xsd:boolean"
        : "rdfs:Literal"

/** A schema that is not one of literals: its datatype and what its checks say as facets. */
const restricted = (ast: SchemaAST.AST): DataRange => {
  const filters = O.match(O.fromUndefinedOr(ast.checks), { onNone: () => [], onSome: filtersOf })
  const readings = A.map(filters, (filter) => ({ filter, reading: read(filter) }))
  return DataRange.make({
    datatype: A.some(filters, (filter) => filter.pipe(idOf, O.contains(isInt))) ? "xsd:integer" : baseDatatype(ast),
    facets: A.flatMap(readings, ({ reading }) => reading.facets),
    unstated: A.flatMap(readings, ({ filter, reading }) => (reading.stated ? [] : [expectedOf(filter)]))
  })
}

/**
 * Read an Effect Schema as an OWL data range.
 *
 * @category getters
 */
export const dataRangeOf = (schema: S.Top): DataRange =>
  O.match(literalsOf(schema.ast), {
    onNone: () => restricted(schema.ast),
    onSome: (literals) => DataRange.make({ datatype: oneDatatype(literals), oneOf: O.some(literals) })
  })
