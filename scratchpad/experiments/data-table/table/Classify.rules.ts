/**
 * The adapter's walk: one node of a row's schema, on its decoded side, to the port's `PropertyType`, or the fields
 * refused with their paths.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import { CalendarDay } from "@beep/schema/LocalDate"

import { DecimalType } from "../core/DataType/DataType.model.ts"
import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import { SharedValueKind } from "../core/DataType/DataType.values.ts"
import { StructFieldApiName, ValueTypeApiName } from "../core/Identifier/Identifier.model.ts"
import { scalarPropertyType } from "../core/Property/Property.behavior.ts"
import type { Presence, PropertyType } from "../core/Property/Property.model.ts"
import {
  ArrayType,
  PropertyType as PropertyTypes,
  StructFieldType,
  StructType
} from "../core/Property/Property.model.ts"
import { DateValue, Day } from "../core/Value/Value.model.ts"
import type { ValueFormat } from "../core/ValueFormat/ValueFormat.model.ts"
import type { HeldRepresentation } from "./HeldRepresentation.ts"
import { UntypedField, UntypedReason } from "./UntypedField.schema.ts"
import type { ValueType, ValueTypes } from "./ValueType.ts"

/**
 * What the adapter derives for one field before it is named: the port's data type, the value type that named it,
 * that value type's format, whether a row may lack it, and a string literal union's values.
 *
 * @category models
 */
export interface Classified {
  readonly dataType: PropertyType
  readonly valueType: O.Option<ValueTypeApiName>
  readonly format: O.Option<ValueFormat>
  readonly presence: Presence
  readonly options: O.Option<A.NonEmptyReadonlyArray<string>>
}

type Classify = Result.Result<Classified, A.NonEmptyReadonlyArray<UntypedField>>

const isScalar = S.is(SharedValueKind)

const plain = (dataType: PropertyType): Classified => ({
  dataType,
  valueType: O.none(),
  format: O.none(),
  presence: "Required",
  options: O.none()
})
const scalar = (tag: SharedValueKind): Classified => plain(scalarPropertyType(tag))
const withOptions = (options: A.NonEmptyReadonlyArray<string>): Classified => ({
  ...scalar("String"),
  options: O.some(options)
})
const nullable = (classified: Classified): Classified => ({ ...classified, presence: "Nullable" })
const refused: {
  (reason: UntypedReason): (path: ReadonlyArray<string>) => Result.Result<never, A.NonEmptyReadonlyArray<UntypedField>>
  (path: ReadonlyArray<string>, reason: UntypedReason): Result.Result<never, A.NonEmptyReadonlyArray<UntypedField>>
} = dual(
  2,
  (path: ReadonlyArray<string>, reason: UntypedReason): Result.Result<never, A.NonEmptyReadonlyArray<UntypedField>> =>
    Result.fail(A.of(UntypedField.make({ path, reason })))
)
const refuse: {
  (reason: UntypedReason): (path: ReadonlyArray<string>) => Classify
  (path: ReadonlyArray<string>, reason: UntypedReason): Classify
} = dual(2, (path: ReadonlyArray<string>, reason: UntypedReason): Classify => refused(path, reason))

/** The identifiers that mean a calendar day: the repository's `CalendarDay`, and the port's `Day` and `DateValue`. */
const dayIdentifiers: ReadonlyArray<string> = A.filter(
  [
    SchemaAST.resolveIdentifier(CalendarDay.ast),
    SchemaAST.resolveIdentifier(Day.ast),
    SchemaAST.resolveIdentifier(DateValue.ast)
  ],
  P.isString
)

/**
 * The data types a value type may declare for a field whose structure gives the key: an `Int` may be named a
 * `Byte`, a string a `Date`, never the other way round.
 */
const fits: { readonly [T in PropertyTypeKind]: ReadonlyArray<PropertyTypeKind> } = {
  Boolean: ["Boolean"],
  Byte: ["Byte"],
  Short: ["Short"],
  Integer: ["Byte", "Short", "Integer", "Float", "Double"],
  Long: ["Long"],
  Float: ["Float"],
  Double: ["Float", "Double"],
  Decimal: ["Decimal"],
  String: ["String", "Date"],
  Date: ["Date"],
  Timestamp: ["Timestamp"],
  Array: ["Array"],
  Struct: ["Struct"]
}

const hasCheck: {
  (id: string): (checks: ReadonlyArray<SchemaAST.Check<never>>) => boolean
  (checks: ReadonlyArray<SchemaAST.Check<never>>, id: string): boolean
} = dual(2, (checks: ReadonlyArray<SchemaAST.Check<never>>, id: string): boolean =>
  A.some(
    checks,
    (check) =>
      check.annotations?.representation?.id === id ||
      (check instanceof SchemaAST.FilterGroup && hasCheck(check.checks, id))
  )
)

/** Reads `annotations.representation.id` on the node itself (not through `resolveAt`, which reads the last check). */
const representationId = (ast: SchemaAST.AST): O.Option<string> =>
  pipe(
    O.fromNullishOr(ast.annotations?.["representation"]),
    O.flatMap((representation) =>
      P.hasProperty(representation, "id") && P.isString(representation.id) ? O.some(representation.id) : O.none()
    )
  )

/**
 * A decoded schema's AST, or the representation of a known scalar from a spec or named derivation.
 *
 * @category models
 */
export type HeldField = SchemaAST.AST | HeldRepresentation

/** The absence representation at the root of a held field. */
export const heldRepresentation = (field: HeldField): HeldRepresentation => {
  if (P.isString(field)) return field
  if (O.contains(representationId(field), "effect/schema/Option")) return "Option"
  if (!SchemaAST.isUnion(field)) return "Plain"
  const nullable = A.some(field.types, SchemaAST.isNull)
  const undefinable = A.some(field.types, SchemaAST.isUndefined)
  return nullable ? (undefinable ? "Nullish" : "Nullable") : undefinable ? "Undefinable" : "Plain"
}

const heldValue: {
  (representation: HeldRepresentation): (field: SchemaAST.AST) => SchemaAST.AST
  (field: SchemaAST.AST, representation: HeldRepresentation): SchemaAST.AST
} = dual(2, (field: SchemaAST.AST, representation: HeldRepresentation): SchemaAST.AST => {
  if (representation === "Option" && SchemaAST.isDeclaration(field)) {
    return A.isReadonlyArrayNonEmpty(field.typeParameters) ? A.headNonEmpty(field.typeParameters) : field
  }
  if (SchemaAST.isUnion(field)) {
    const present = A.filter(field.types, (member) => !isNullish(member))
    if (A.isReadonlyArrayNonEmpty(present) && present.length === 1) return A.headNonEmpty(present)
  }
  return field
})

interface HeldMismatch {
  readonly expectedHeld: HeldRepresentation
  readonly actualHeld: HeldRepresentation
  readonly path: ReadonlyArray<string>
}

// The representations a field may be held in where another field's representation is wanted: the same, or plain
// where the wanted one may be absent (never for an Option, which is read as one), or for a nullish field either of its
// halves. An unknown representation is never compatible.
const acceptedHeld: { readonly [K in HeldRepresentation]: ReadonlyArray<HeldRepresentation> } = {
  Plain: ["Plain"],
  Option: ["Option"],
  Nullable: ["Nullable", "Plain"],
  Undefinable: ["Undefinable", "Plain"],
  Nullish: ["Nullish", "Plain", "Nullable", "Undefinable"],
  Unknown: []
}

const mayOmit = (field: HeldField): boolean => !P.isString(field) && SchemaAST.isOptional(field)

// Whether a field's root holds what is wanted there: a representation the wanted one accepts, and never an optional
// key where the wanted key is required.
const rootFits: {
  (
    actual: HeldField,
    expectedHeld: HeldRepresentation,
    actualHeld: HeldRepresentation
  ): (expected: HeldField) => boolean
  (expected: HeldField, actual: HeldField, expectedHeld: HeldRepresentation, actualHeld: HeldRepresentation): boolean
} = dual(
  4,
  (expected: HeldField, actual: HeldField, expectedHeld: HeldRepresentation, actualHeld: HeldRepresentation): boolean =>
    A.contains(acceptedHeld[expectedHeld], actualHeld) && !(mayOmit(actual) && !mayOmit(expected))
)

// The value a field holds inside its representation, when the field is a schema and not only a representation.
const heldInside: {
  (representation: HeldRepresentation): (field: HeldField) => O.Option<SchemaAST.AST>
  (field: HeldField, representation: HeldRepresentation): O.Option<SchemaAST.AST>
} = dual(2, (field: HeldField, representation: HeldRepresentation): O.Option<SchemaAST.AST> =>
  P.isString(field) ? O.none() : O.some(heldValue(field, representation))
)

// The representations each side of a comparison is held in.
interface HeldSides {
  readonly expectedHeld: HeldRepresentation
  readonly actualHeld: HeldRepresentation
}

// A list's element, or unknown when the field is no list.
const elementOf = (field: O.Option<SchemaAST.AST>): HeldField =>
  field.pipe(
    O.filter(SchemaAST.isArrays),
    O.match({
      onNone: (): HeldField => "Unknown",
      onSome: (array) => A.match(array.rest, { onEmpty: (): HeldField => "Unknown", onNonEmpty: A.headNonEmpty })
    })
  )

// A struct's member by its name, or unknown when the struct has none.
const memberOf: {
  (name: string): (node: SchemaAST.Objects) => HeldField
  (node: SchemaAST.Objects, name: string): HeldField
} = dual(2, (node: SchemaAST.Objects, name: string): HeldField =>
  O.match(
    A.findFirst(node.propertySignatures, (field) => field.name === name),
    { onNone: (): HeldField => "Unknown", onSome: (signature) => signature.type }
  )
)

// The first of a struct's fields whose held shape differs, read field by field; a side that is no struct is unknown.
const fieldsMismatch: {
  (
    found: O.Option<SchemaAST.AST>,
    fields: ReadonlyArray<StructFieldType>,
    held: HeldSides,
    path: ReadonlyArray<string>
  ): (wanted: O.Option<SchemaAST.AST>) => O.Option<HeldMismatch>
  (
    wanted: O.Option<SchemaAST.AST>,
    found: O.Option<SchemaAST.AST>,
    fields: ReadonlyArray<StructFieldType>,
    held: HeldSides,
    path: ReadonlyArray<string>
  ): O.Option<HeldMismatch>
} = dual(
  5,
  (
    wanted: O.Option<SchemaAST.AST>,
    found: O.Option<SchemaAST.AST>,
    fields: ReadonlyArray<StructFieldType>,
    held: HeldSides,
    path: ReadonlyArray<string>
  ): O.Option<HeldMismatch> =>
    O.match(O.all([O.filter(wanted, SchemaAST.isObjects), O.filter(found, SchemaAST.isObjects)]), {
      onNone: () =>
        O.some({
          expectedHeld: O.exists(wanted, SchemaAST.isObjects) ? held.expectedHeld : "Unknown",
          actualHeld: O.exists(found, SchemaAST.isObjects) ? held.actualHeld : "Unknown",
          path
        }),
      onSome: ([wantedStruct, foundStruct]) =>
        A.findFirst(fields, ({ apiName, dataType }) =>
          heldMismatch(
            memberOf(wantedStruct, apiName),
            memberOf(foundStruct, apiName),
            dataType,
            A.append(path, apiName)
          )
        )
    })
)

// Below a root that fits: a list's elements, or a struct's fields, compared in turn; any other type is done.
const innerMismatch: {
  (
    actual: HeldField,
    type: PropertyType,
    held: HeldSides,
    path: ReadonlyArray<string>
  ): (expected: HeldField) => O.Option<HeldMismatch>
  (
    expected: HeldField,
    actual: HeldField,
    type: PropertyType,
    held: HeldSides,
    path: ReadonlyArray<string>
  ): O.Option<HeldMismatch>
} = dual(
  5,
  (
    expected: HeldField,
    actual: HeldField,
    type: PropertyType,
    held: HeldSides,
    path: ReadonlyArray<string>
  ): O.Option<HeldMismatch> => {
    const wanted = heldInside(expected, held.expectedHeld)
    const found = heldInside(actual, held.actualHeld)
    if (PropertyTypes.guards.Array(type))
      return wanted.pipe(elementOf, heldMismatch(elementOf(found), type.elementType, A.append(path, "[]")))
    if (PropertyTypes.guards.Struct(type)) return fieldsMismatch(wanted, found, type.fields, held, path)
    return O.none()
  }
)

/**
 * Compares the held shape of a sibling read through struct fields and list elements. Value refinements still
 * belong to the named cell's guard when it draws.
 *
 * @category projections
 */
export const heldMismatch: {
  (actual: HeldField, type: PropertyType, path: ReadonlyArray<string>): (expected: HeldField) => O.Option<HeldMismatch>
  (expected: HeldField, actual: HeldField, type: PropertyType, path: ReadonlyArray<string>): O.Option<HeldMismatch>
} = dual(
  4,
  (expected: HeldField, actual: HeldField, type: PropertyType, path: ReadonlyArray<string>): O.Option<HeldMismatch> => {
    const held = { expectedHeld: heldRepresentation(expected), actualHeld: heldRepresentation(actual) }
    if (!rootFits(expected, actual, held.expectedHeld, held.actualHeld)) return O.some({ ...held, path })
    // The same schema on both sides holds the same shape all the way down.
    return expected === actual ? O.none() : innerMismatch(expected, actual, type, held, path)
  }
)

const stringLiterals = (asts: ReadonlyArray<SchemaAST.AST>): O.Option<A.NonEmptyReadonlyArray<string>> => {
  const literals = A.flatMap(asts, (ast) => (SchemaAST.isLiteral(ast) && P.isString(ast.literal) ? [ast.literal] : []))
  return A.isReadonlyArrayNonEmpty(literals) && literals.length === asts.length ? O.some(literals) : O.none()
}

const isNullish = (ast: SchemaAST.AST): boolean => SchemaAST.isNull(ast) || SchemaAST.isUndefined(ast)

const decodeIdentity = S.decodeOption(ValueTypeApiName)
const decodeFieldName = S.decodeOption(StructFieldApiName)
const samePath = A.makeEquivalence(Str.Equivalence)

// The refusals a value type is meant to settle, at the node it names: a declaration the adapter does not know (a
// scalar or a struct value type says what it is), and a union of shapes (a struct value type, such as a tagged union
// of classes). A recursive tree, a tuple, an index signature, a field of no table type, or a refusal below the node
// stays refused whatever the identifier says.
const settles: {
  (path: ReadonlyArray<string>, declared: PropertyTypeKind): (refused: A.NonEmptyReadonlyArray<UntypedField>) => boolean
  (refused: A.NonEmptyReadonlyArray<UntypedField>, path: ReadonlyArray<string>, declared: PropertyTypeKind): boolean
} = dual(
  3,
  (refused: A.NonEmptyReadonlyArray<UntypedField>, path: ReadonlyArray<string>, declared: PropertyTypeKind) => {
    const [first, ...more] = refused
    return (
      A.isReadonlyArrayEmpty(more) &&
      samePath(first.path, path) &&
      (UntypedReason.guards.UnknownDeclaration(first.reason)
        ? isScalar(declared) || declared === "Struct"
        : UntypedReason.guards.MixedUnion(first.reason) && declared === "Struct")
    )
  }
)

/**
 * A field matched to a known value type by its identifier. When its structure gives a data type, the value type
 * must fit it (`fits`), or the field is refused: an `Int` that carries the identifier "Sku" cannot take over the SKU
 * column. When the structure says nothing (an `S.declare`d cost, a union of classes), the value type says it; any
 * other refusal stands (`settles`).
 */
const agree: {
  (
    identity: ValueTypeApiName,
    found: Classify,
    path: ReadonlyArray<string>
  ): (type: ValueType<unknown, PropertyTypeKind>) => Classify
  (
    type: ValueType<unknown, PropertyTypeKind>,
    identity: ValueTypeApiName,
    found: Classify,
    path: ReadonlyArray<string>
  ): Classify
} = dual(
  4,
  (
    type: ValueType<unknown, PropertyTypeKind>,
    identity: ValueTypeApiName,
    found: Classify,
    path: ReadonlyArray<string>
  ): Classify => {
    const named = (classified: Classified): Classified => ({
      ...classified,
      valueType: O.some(identity),
      format: type.format
    })
    const declared = type.dataType
    // A decimal value type states the most decimals its values may hold as its column's scale.
    const declaredType = (tag: SharedValueKind): PropertyType =>
      tag === "Decimal" ? DecimalType.make({ scale: type.decimals }) : scalarPropertyType(tag)
    return Result.match(found, {
      onFailure: (refused) =>
        !settles(refused, path, declared)
          ? Result.fail(refused)
          : isScalar(declared)
            ? Result.succeed(named(plain(declaredType(declared))))
            : Result.succeed(named(plain(StructType.make({ fields: [] })))),
      onSuccess: (classified) =>
        !A.contains(fits[classified.dataType.type], declared)
          ? refuse(
              path,
              UntypedReason.cases.ValueTypeDisagrees.make({ identity, declared, found: classified.dataType.type })
            )
          : isScalar(declared)
            ? Result.succeed(named({ ...classified, dataType: declaredType(declared) }))
            : Result.succeed(named(classified))
    })
  }
)

/**
 * Gives the decoded side of one node the port's data type, or refuses it with its path. The mapping:
 *
 * | Decoded AST node (after `SchemaAST.toType`) | Data type |
 * | --- | --- |
 * | any node whose `identifier` names a known value type | that value type's tag, if it fits the structure |
 * | `String` whose identifier is `CalendarDay`'s, `Day`'s or `DateValue`'s | `Date` |
 * | `String`, `TemplateLiteral` | `String` |
 * | `Literal` string, `Union` of string `Literal`s, all-string `Enum` | `String`, `options` the literals |
 * | `Number` with the `isInt` check | `Integer` (a safe integer, P2) |
 * | `Number` | `Double` |
 * | `BigInt` | `Long` |
 * | `Boolean` | `Boolean` |
 * | `Declaration` `effect/schema/DateTimeUtc` | `Timestamp` |
 * | `Declaration` `effect/schema/BigDecimal` | `Decimal` |
 * | `Declaration` `effect/schema/Option` of X | X, `Nullable` |
 * | `Union` of X with `Null` or `Undefined` | X, `Nullable` |
 * | `Arrays` with only a rest element, or `NonEmptyArray`'s head-and-same-rest | `Array` of the element |
 * | `Objects` with no index signature | `Struct`, each field with its presence |
 * | a `?:` key (`SchemaAST.isOptional`) | its value's type, `Optional` |
 *
 * Refused: an unknown `Declaration` (`UnknownDeclaration`); a union of anything else (`MixedUnion`, or
 * `NonStringLiterals` when every member is a literal); any other `Arrays` (`Tuple`); an index signature; `Suspend`
 * (`Recursive`); `Never`, `Unknown`, `Any`, `Void`, `Null`, `Undefined`, symbols, `object` (`NoTableType`). A struct
 * reports every field it refused. `Byte`, `Short` and `Float` are never inferred: only a value type says them.
 *
 * @category projections
 */
export const classify: {
  (valueTypes: ValueTypes, path: ReadonlyArray<string>): (ast: SchemaAST.AST) => Classify
  (ast: SchemaAST.AST, valueTypes: ValueTypes, path: ReadonlyArray<string>): Classify
} = dual(3, (ast: SchemaAST.AST, valueTypes: ValueTypes, path: ReadonlyArray<string>): Classify => {
  const decoded = SchemaAST.toType(ast)
  const found = structural(decoded, valueTypes, path)
  return pipe(
    O.fromNullishOr(SchemaAST.resolveIdentifier(decoded)),
    O.flatMap(decodeIdentity),
    O.flatMap((identity) =>
      valueTypes.known.pipe(
        HashMap.get(identity),
        O.map((type) => ({ identity, type }))
      )
    ),
    O.match({
      onNone: () => found,
      onSome: ({ identity, type }) => agree(type, identity, found, path)
    })
  )
})

const structField: {
  (
    signature: SchemaAST.PropertySignature,
    valueTypes: ValueTypes,
    path: ReadonlyArray<string>
  ): (name: string) => Result.Result<StructFieldType, A.NonEmptyReadonlyArray<UntypedField>>
  (
    name: string,
    signature: SchemaAST.PropertySignature,
    valueTypes: ValueTypes,
    path: ReadonlyArray<string>
  ): Result.Result<StructFieldType, A.NonEmptyReadonlyArray<UntypedField>>
} = dual(
  4,
  (
    name: string,
    signature: SchemaAST.PropertySignature,
    valueTypes: ValueTypes,
    path: ReadonlyArray<string>
  ): Result.Result<StructFieldType, A.NonEmptyReadonlyArray<UntypedField>> =>
    O.match(decodeFieldName(name), {
      onNone: () => refused(A.append(path, name), UntypedReason.cases.NotAName.make({ name })),
      onSome: (apiName) =>
        Result.map(classify(signature.type, valueTypes, A.append(path, name)), (inner) =>
          StructFieldType.make({
            apiName,
            dataType: inner.dataType,
            valueTypeApiName: inner.valueType,
            presence: SchemaAST.isOptional(signature.type) ? "Optional" : inner.presence
          })
        )
    })
)

/**
 * A field keyed by a symbol: no column can be named by it, so it is refused, its path read from the symbol.
 *
 * @category projections
 */
export const symbolKey: {
  (path: ReadonlyArray<string>): (key: symbol) => Result.Result<never, A.NonEmptyReadonlyArray<UntypedField>>
  (key: symbol, path: ReadonlyArray<string>): Result.Result<never, A.NonEmptyReadonlyArray<UntypedField>>
} = dual(2, (key: symbol, path: ReadonlyArray<string>): Result.Result<never, A.NonEmptyReadonlyArray<UntypedField>> =>
  refused(
    A.append(path, String(key)),
    UntypedReason.cases.SymbolKey.make({ description: O.fromUndefinedOr(key.description) })
  )
)

type ClassifiedFields = Result.Result<ReadonlyArray<StructFieldType>, A.NonEmptyReadonlyArray<UntypedField>>

/**
 * Classifies a struct's declared fields, keeping each refusal at its path. Named cells use the same field rules
 * for the siblings they read.
 *
 * @category projections
 */
export const classifyStructFields: {
  (valueTypes: ValueTypes, path: ReadonlyArray<string>): (node: SchemaAST.Objects) => ClassifiedFields
  (node: SchemaAST.Objects, valueTypes: ValueTypes, path: ReadonlyArray<string>): ClassifiedFields
} = dual(3, (node: SchemaAST.Objects, valueTypes: ValueTypes, path: ReadonlyArray<string>): ClassifiedFields => {
  if (A.isReadonlyArrayNonEmpty(node.indexSignatures)) {
    return refused(path, UntypedReason.cases.IndexSignature.make({}))
  }
  const results = A.flatMap(
    node.propertySignatures,
    (signature): Array<Result.Result<StructFieldType, A.NonEmptyReadonlyArray<UntypedField>>> =>
      P.isString(signature.name)
        ? [structField(signature.name, signature, valueTypes, path)]
        : P.isSymbol(signature.name)
          ? [symbolKey(signature.name, path)]
          : []
  )
  const problems = A.flatten(A.getFailures(results))
  return A.isReadonlyArrayNonEmpty(problems) ? Result.fail(problems) : Result.succeed(A.getSuccesses(results))
})

// A value inside a value that may be absent, or an element of a list, must itself be present: a cell cannot tell two
// absences apart, and a list's empty slot has no column.
const absentInside =
  (path: ReadonlyArray<string>) =>
  (classified: Classified): Classify =>
    classified.presence === "Required"
      ? Result.succeed(nullable(classified))
      : refuse(path, UntypedReason.cases.NestedAbsence.make({}))

const noTableType: {
  (astTag: SchemaAST.AST["_tag"]): (path: ReadonlyArray<string>) => () => Classify
  (path: ReadonlyArray<string>, astTag: SchemaAST.AST["_tag"]): () => Classify
} = dual(
  2,
  (path: ReadonlyArray<string>, astTag: SchemaAST.AST["_tag"]) => () =>
    refuse(path, UntypedReason.cases.NoTableType.make({ astTag }))
)

const structural: {
  (valueTypes: ValueTypes, path: ReadonlyArray<string>): (ast: SchemaAST.AST) => Classify
  (ast: SchemaAST.AST, valueTypes: ValueTypes, path: ReadonlyArray<string>): Classify
} = dual(3, (ast: SchemaAST.AST, valueTypes: ValueTypes, path: ReadonlyArray<string>): Classify =>
  pipe(
    Match.value(ast),
    Match.tagsExhaustive({
      String: (node) => {
        const identifier = SchemaAST.resolveIdentifier(node)
        return Result.succeed(
          scalar(
            O.exists(O.fromUndefinedOr(identifier), (name) => A.contains(dayIdentifiers, name)) ? "Date" : "String"
          )
        )
      },
      TemplateLiteral: () => Result.succeed(scalar("String")),
      Number: (node) =>
        Result.succeed(
          scalar(
            O.exists(O.fromUndefinedOr(node.checks), (checks) => hasCheck(checks, "effect/schema/isInt"))
              ? "Integer"
              : "Double"
          )
        ),
      BigInt: () => Result.succeed(scalar("Long")),
      Boolean: () => Result.succeed(scalar("Boolean")),
      Literal: (node) =>
        P.isString(node.literal)
          ? Result.succeed(withOptions([node.literal]))
          : refuse(path, UntypedReason.cases.NonStringLiterals.make({})),
      Enum: (node) => {
        const values = A.filter(
          A.map(node.enums, ([, value]) => value),
          P.isString
        )
        return A.isReadonlyArrayNonEmpty(values) && values.length === node.enums.length
          ? Result.succeed(withOptions(values))
          : refuse(path, UntypedReason.cases.NonStringLiterals.make({}))
      },
      Declaration: (node) => {
        const unknown = () =>
          refuse(
            path,
            UntypedReason.cases.UnknownDeclaration.make({
              identifier: O.fromNullishOr(SchemaAST.resolveIdentifier(node))
            })
          )
        // A declaration the floor knows by its representation is classified as its own; any other is refused.
        const known = (id: string): Classify =>
          id === "effect/schema/DateTimeUtc"
            ? Result.succeed(scalar("Timestamp"))
            : id === "effect/schema/BigDecimal"
              ? Result.succeed(scalar("Decimal"))
              : id === "effect/schema/Option"
                ? O.match(A.head(node.typeParameters), {
                    onNone: unknown,
                    onSome: (inner) => Result.flatMap(classify(inner, valueTypes, path), absentInside(path))
                  })
                : unknown()
        return O.match(representationId(node), { onNone: unknown, onSome: known })
      },
      Union: (node) => {
        const present = A.filter(node.types, (member) => !isNullish(member))
        const lift = (classified: Classified): Classify =>
          present.length < node.types.length ? absentInside(path)(classified) : Result.succeed(classified)
        // A union the floor cannot read as one of its own: literals not all strings, or members of mixed kinds.
        const refused = (): Classify =>
          A.every(present, SchemaAST.isLiteral)
            ? refuse(path, UntypedReason.cases.NonStringLiterals.make({}))
            : refuse(path, UntypedReason.cases.MixedUnion.make({ members: present.length }))
        // Its one member left once the absent ones are taken out, read as that member.
        const single = (): Classify =>
          A.head(present).pipe(
            O.filter(() => present.length === 1),
            O.match({ onNone: refused, onSome: (only) => Result.flatMap(classify(only, valueTypes, path), lift) })
          )
        return O.match(stringLiterals(present), {
          onNone: single,
          onSome: (options) => lift(withOptions(options))
        })
      },
      Arrays: (node) => {
        const [element, ...more] = node.rest
        const onlyRest = A.isReadonlyArrayEmpty(node.elements)
        const nonEmpty = node.elements.length === 1 && node.elements[0] === element
        const elementPath = A.append(path, "[]")
        return P.isNotUndefined(element) && A.isReadonlyArrayEmpty(more) && (onlyRest || nonEmpty)
          ? Result.flatMap(classify(element, valueTypes, elementPath), (inner) =>
              inner.presence === "Required"
                ? Result.succeed(
                    plain(ArrayType.make({ elementType: inner.dataType, elementValueTypeApiName: inner.valueType }))
                  )
                : refuse(elementPath, UntypedReason.cases.AbsentElement.make({}))
            )
          : refuse(path, UntypedReason.cases.Tuple.make({}))
      },
      Objects: (node) =>
        Result.map(classifyStructFields(node, valueTypes, path), (fields) => plain(StructType.make({ fields }))),
      Suspend: () => refuse(path, UntypedReason.cases.Recursive.make({})),
      Null: noTableType(path, "Null"),
      Undefined: noTableType(path, "Undefined"),
      Void: noTableType(path, "Void"),
      Never: noTableType(path, "Never"),
      Unknown: noTableType(path, "Unknown"),
      Any: noTableType(path, "Any"),
      Symbol: noTableType(path, "Symbol"),
      UniqueSymbol: noTableType(path, "UniqueSymbol"),
      ObjectKeyword: noTableType(path, "ObjectKeyword")
    })
  )
)
