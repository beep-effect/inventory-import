/**
 * Projections from a property type to the codecs of its values, and from a selector to the type it addresses.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import {
  BooleanType,
  ByteType,
  DateType,
  DecimalType,
  DoubleType,
  FloatType,
  IntegerType,
  LongType,
  ShortType,
  StringType,
  TimestampType
} from "./DataType.model.ts"
import { SharedValueKind } from "./DataType.values.ts"
import type { PropertyApiName, StructFieldApiName } from "./Identifier.model.ts"
import type { PropertyDefinition, StructFieldType } from "./Property.model.ts"
import { PropertyLabel, PropertySelector, PropertyType } from "./Property.model.ts"
import { isValue, sharedCodec } from "./Value.behavior.ts"
import { ScalarValue } from "./Value.model.ts"
import { structCodec } from "./internal/projectedCodec.ts"

/**
 * The codec of one value of each leaf property type, keyed by the type's tag.
 *
 * **Example** (Count the leaf rows and find one in the shared table)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as R from "effect/Record"
 * import { leafCodec } from "@beep/table-schema/Property.behavior"
 * import { sharedCodec } from "@beep/table-schema/Value.behavior"
 *
 * const tags: ReadonlyArray<string> = R.keys(leafCodec)
 * const facts = [tags.length, A.contains(tags, "vector"), leafCodec.Date === sharedCodec.Date]
 * facts // => [11, false, true]
 * ```
 *
 * @category getters
 */
export const leafCodec = sharedCodec

/**
 * The property type of one scalar tag, built from the tag alone.
 *
 * **Example** (Build the property type a scalar tag names)
 *
 * ```ts
 * import { scalarPropertyType } from "@beep/table-schema/Property.behavior"
 *
 * const tags = [scalarPropertyType("Decimal").type, scalarPropertyType("Date").type]
 * tags // => ["Decimal", "Date"]
 * ```
 *
 * @category constructors
 */
export const scalarPropertyType: (tag: SharedValueKind) => PropertyType = SharedValueKind.match({
  Boolean: (): PropertyType => BooleanType.make({}),
  Byte: (): PropertyType => ByteType.make({}),
  Short: (): PropertyType => ShortType.make({}),
  Integer: (): PropertyType => IntegerType.make({}),
  Long: (): PropertyType => LongType.make({}),
  Float: (): PropertyType => FloatType.make({}),
  Double: (): PropertyType => DoubleType.make({}),
  Decimal: (): PropertyType => DecimalType.make({}),
  String: (): PropertyType => StringType.make({}),
  Date: (): PropertyType => DateType.make({}),
  Timestamp: (): PropertyType => TimestampType.make({})
})

/**
 * The codec of one value of the given property type: wire JSON on the encoded side, domain value on the type side.
 *
 * **Example** (Project an array-of-timestamps type to its codec)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { TimestampType } from "@beep/table-schema/DataType.model"
 * import { ArrayType } from "@beep/table-schema/Property.model"
 * import { valueCodec } from "@beep/table-schema/Property.behavior"
 *
 * const codec = valueCodec(ArrayType.make({ elementType: TimestampType.make({}) }))
 * const decoded = await Effect.runPromise(S.decodeEffect(codec)(["2021-01-04T05:00:00Z"]))
 * const wire = await Effect.runPromise(S.encodeUnknownEffect(codec)(decoded))
 * wire // => ["2021-01-04T05:00:00.000Z"]
 * ```
 *
 * @category getters
 */
export const valueCodec: (type: PropertyType) => S.Codec<unknown, unknown> = PropertyType.matchOrElse(
  {
    Array: ({ elementType }) => S.Array(valueCodec(elementType)),
    Struct: ({ fields }) => structCodec(A.map(fields, (field) => Tuple.make(field.apiName, fieldCodec(field.dataType))))
  },
  (leaf) => leafCodec[leaf.type]
)

/**
 * The codec of a property as a field of a record: possibly absent on the wire, an `Option` in the domain.
 *
 * **Example** (Decode an absent field to none)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { StringType } from "@beep/table-schema/DataType.model"
 * import { fieldCodec } from "@beep/table-schema/Property.behavior"
 *
 * const Row = S.Struct({ nickname: fieldCodec(StringType.make({})) })
 * const row = await Effect.runPromise(S.decodeEffect(Row)({}))
 * O.isNone(row.nickname) // => true
 * ```
 *
 * @category getters
 */
export const fieldCodec = (type: PropertyType) => S.OptionFromOptionalNullOr(valueCodec(type))

/**
 * The type a comparison with a property of the given type is made against: the type itself, or an array's element type.
 *
 * **Details**
 *
 * An operator applied to an array property tests the elements of the array:
 * the wire has no wrapper for "some element is less than 5", it is `lt` on the
 * array property itself. So the operand of an array is an operand of its
 * element type, at any depth, and every other type is compared as itself. The
 * operand codec, the operand table of the filter policy and the in-memory
 * transport all read this one rule.
 *
 * `type`: The type of the property an operator is applied to.
 *
 * **Example** (Look through an array of arrays to what its operands are compared with)
 *
 * ```ts
 * import { DateType, StringType } from "@beep/table-schema/DataType.model"
 * import { ArrayType } from "@beep/table-schema/Property.model"
 * import { operandType } from "@beep/table-schema/Property.behavior"
 *
 * const calendar = ArrayType.make({ elementType: ArrayType.make({ elementType: DateType.make({}) }) })
 * const tags = [operandType(calendar).type, operandType(StringType.make({})).type]
 * tags // => ["Date", "String"]
 * ```
 *
 * @category getters
 */
export const operandType = (type: PropertyType): PropertyType =>
  PropertyType.guards.Array(type) ? operandType(type.elementType) : type

/**
 * The codec of a comparison operand of the given property type: the wire scalar encoded, the property's value decoded.
 *
 * **Details**
 *
 * `type`: The type of the property the operand is compared with.
 *
 * **Example** (Read a wire operand as a value of the property it is compared with)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { DateType, LongType } from "@beep/table-schema/DataType.model"
 * import { ArrayType } from "@beep/table-schema/Property.model"
 * import { operandCodec } from "@beep/table-schema/Property.behavior"
 *
 * const badge = await Effect.runPromise(S.decodeEffect(operandCodec(LongType.make({})))("9007199254740993"))
 * const hired = operandCodec(ArrayType.make({ elementType: DateType.make({}) }))
 * const day = await Effect.runPromise(S.decodeEffect(hired)("2021-01-04"))
 * const wire = await Effect.runPromise(S.encodeEffect(hired)(day))
 * const facts = [badge, day, wire, O.isNone(S.decodeOption(hired)("4 January"))]
 * facts // => [BigInt("9007199254740993"), "2021-01-04", "2021-01-04", true]
 * ```
 *
 * @category getters
 */
export const operandCodec = (type: PropertyType): S.Codec<unknown, ScalarValue> =>
  ScalarValue.pipe(S.decodeTo(valueCodec(operandType(type))))

// -----------------------------------------------------------------------------
// Selector -> the type it addresses
// -----------------------------------------------------------------------------

const structFieldType: {
  (type: PropertyType, field: StructFieldApiName): O.Option<PropertyType>
  (field: StructFieldApiName): (type: PropertyType) => O.Option<PropertyType>
} = dual(2, (type: PropertyType, field: StructFieldApiName): O.Option<PropertyType> =>
  PropertyType.matchOrElse(
    type,
    {
      Struct: ({ fields }) =>
        O.map(
          A.findFirst(fields, (candidate) => candidate.apiName === field),
          (found) => found.dataType
        ),
      // A field of an array of structs is addressed with the same selector as a field of a struct.
      Array: ({ elementType }) => structFieldType(elementType, field)
    },
    O.none<PropertyType>
  )
)

const selectIn = (properties: Readonly<Record<PropertyApiName, PropertyDefinition>>) => {
  const select: (selector: PropertySelector) => O.Option<O.Option<PropertyType>> = PropertySelector.match({
    Property: ({ apiName }) => O.map(R.get(properties, apiName), (definition) => O.some(definition.dataType)),
    StructField: ({ propertyApiName, structFieldApiName }) =>
      pipe(
        R.get(properties, propertyApiName),
        O.flatMap((definition) => structFieldType(definition.dataType, structFieldApiName)),
        O.map(O.some)
      ),
    // Which property plays a role is a fact of the object type, not of its property table.
    TitleProperty: () => O.some(O.none<PropertyType>()),
    PrimaryKeyProperty: () => O.some(O.none<PropertyType>())
  })
  return select
}

/**
 * The type of what a selector addresses in a table of properties, in two layers.
 *
 * @category getters
 */
export const selectedType: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Read a declared property's type, in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType.model"
   * import { PropertyApiName } from "@beep/table-schema/Identifier.model"
   * import { selectedType } from "@beep/table-schema/Property.behavior"
   * import { PropertyByName, PropertyDefinition } from "@beep/table-schema/Property.model"
   *
   * const quantity = PropertyApiName.make("quantity")
   * const properties = { [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const type = pipe(
   *   PropertyByName.make({ apiName: quantity }),
   *   selectedType(properties),
   *   O.flatten,
   *   O.map((found) => found.type),
   *   O.getOrNull
   * )
   * type // => "Integer"
   * ```
   */
  (
    properties: Readonly<Record<PropertyApiName, PropertyDefinition>>
  ): (selector: PropertySelector) => O.Option<O.Option<PropertyType>>
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Find nothing for an undeclared property)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType.model"
   * import { PropertyApiName } from "@beep/table-schema/Identifier.model"
   * import { selectedType } from "@beep/table-schema/Property.behavior"
   * import { PropertyByName, PropertyDefinition } from "@beep/table-schema/Property.model"
   *
   * const quantity = PropertyApiName.make("quantity")
   * const properties = { [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const missing = PropertyByName.make({ apiName: PropertyApiName.make("age") })
   * O.isNone(selectedType(missing, properties)) // => true
   * ```
   */
  (
    selector: PropertySelector,
    properties: Readonly<Record<PropertyApiName, PropertyDefinition>>
  ): O.Option<O.Option<PropertyType>>
} = dual(
  2,
  (
    selector: PropertySelector,
    properties: Readonly<Record<PropertyApiName, PropertyDefinition>>
  ): O.Option<O.Option<PropertyType>> => selectIn(properties)(selector)
)

// A struct field's value: a field that may be absent may be missing, null or `None`, and an `Option` is read through;
// a required field is held to its type as it stands.
const fieldConforms: {
  (field: StructFieldType, raw: unknown): boolean
  (raw: unknown): (field: StructFieldType) => boolean
} = dual(2, (field: StructFieldType, raw: unknown): boolean =>
  field.presence === "Required"
    ? isValueOf(field.dataType)(raw)
    : O.match(O.isOption(raw) ? raw : P.isNullish(raw) ? O.none() : O.some(raw), {
        onNone: () => true,
        onSome: isValueOf(field.dataType)
      })
)

/**
 * Whether a value is of a property type all the way down: a scalar by its tag's guard, an array when every element
 * is of the element type, a struct when every field is of its own type and present where it is required.
 *
 * **Example** (Hold a list and a group of fields to their element and field types)
 *
 * ```ts
 * import { DoubleType } from "@beep/table-schema/DataType.model"
 * import { StructFieldApiName } from "@beep/table-schema/Identifier.model"
 * import { ArrayType, StructFieldType, StructType } from "@beep/table-schema/Property.model"
 * import { isValueOf } from "@beep/table-schema/Property.behavior"
 *
 * const lengths = ArrayType.make({ elementType: DoubleType.make({}) })
 * const box = StructType.make({
 *   fields: [StructFieldType.make({ apiName: StructFieldApiName.make("length"), dataType: DoubleType.make({}) })]
 * })
 * const verdicts = [isValueOf(lengths)([1, 2]), isValueOf(lengths)([null, 1]), isValueOf(box)({ length: "long" })]
 * verdicts // => [true, false, false]
 * ```
 *
 * @category predicates
 */
export const isValueOf = (type: PropertyType): P.Predicate<unknown> =>
  PropertyType.matchOrElse(
    type,
    {
      Array: ({ elementType }): P.Predicate<unknown> => {
        const element = isValueOf(elementType)
        return (input) => isValue.Array(input) && A.every(input, element)
      },
      Struct:
        ({ fields }): P.Predicate<unknown> =>
        (input) =>
          isValue.Struct(input) && A.every(fields, (field) => fieldConforms(field, input[field.apiName]))
    },
    (leaf): P.Predicate<unknown> => isValue[leaf.type]
  )

/**
 * A property's label: the title its field gives, shown as written, else its name.
 *
 * **Details**
 *
 * The title is the field's title annotation, carried on the definition as its display name; "SKU" stays "SKU". A
 * property without one is labelled by its name, which the screen writes in sentence case or says from its words
 * catalogue in the reader's language.
 *
 * @category getters
 */
export const propertyLabel: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Label a property without a title by its name)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { IntegerType } from "@beep/table-schema/DataType.model"
   * import { PropertyApiName } from "@beep/table-schema/Identifier.model"
   * import { propertyLabel } from "@beep/table-schema/Property.behavior"
   * import { PropertyDefinition, PropertyLabel } from "@beep/table-schema/Property.model"
   *
   * const quantity = PropertyDefinition.make({ dataType: IntegerType.make({}) })
   * const label = pipe(quantity, propertyLabel(PropertyApiName.make("quantityOnHand")))
   * PropertyLabel.guards.Named(label) // => true
   * ```
   */
  (name: PropertyApiName): (definition: PropertyDefinition) => PropertyLabel
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Keep a title as written)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StringType } from "@beep/table-schema/DataType.model"
   * import { PropertyApiName } from "@beep/table-schema/Identifier.model"
   * import { propertyLabel } from "@beep/table-schema/Property.behavior"
   * import { PropertyDefinition, PropertyLabel } from "@beep/table-schema/Property.model"
   *
   * const sku = PropertyDefinition.make({ dataType: StringType.make({}), displayName: O.some("SKU") })
   * const label = propertyLabel(sku, PropertyApiName.make("sku"))
   * PropertyLabel.guards.Titled(label) && label.title // => "SKU"
   * ```
   */
  (definition: PropertyDefinition, name: PropertyApiName): PropertyLabel
} = dual(2, (definition: PropertyDefinition, name: PropertyApiName): PropertyLabel =>
  O.match(definition.displayName, {
    onNone: () => PropertyLabel.cases.Named.make({ name }),
    onSome: (title) => PropertyLabel.cases.Titled.make({ title })
  })
)
