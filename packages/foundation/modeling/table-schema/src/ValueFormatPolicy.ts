/**
 * Which display formats make sense for which property types, and the check that holds a column's format to it: the
 * kinds of rule a type admits, the number formats and the date presets within them, and the sibling property a rule
 * names, which must be text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertyTypeKind } from "./DataTypeValues.ts"
import { PropertyApiName } from "./Identifier.ts"
import type { PropertyDefinition } from "./Property.ts"
import { PropertyType } from "./Property.ts"
import type { ValueFormat } from "./ValueFormat.ts"
import {
  DatetimeFormat,
  DatetimeTimezone,
  NumberFormat,
  PropertyOrConstant,
  ValueFormat as ValueFormatSchema
} from "./ValueFormat.ts"
import { DatetimePreset, NumberFormatKind, ValueFormatKind } from "./ValueFormatValues.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Property type -> formats
// -----------------------------------------------------------------------------

const numberRule = ["Number"] as const

const noFormats = [] as const

/**
 * The kinds of formatting rule a property of each type can be printed with: a number's rule for every numeric type,
 * a day's and an instant's own, a yes or no's words, and a known identifier for text. A list and a group of fields
 * have none.
 *
 * **Example** (Look up the rules of a type tag)
 *
 * ```ts
 * import { allowedFormats } from "@beep/table-schema/ValueFormatPolicy"
 *
 * const facts = [allowedFormats.Integer, allowedFormats.Array]
 * facts // => [["Number"], []]
 * ```
 *
 * @category constants
 */
export const allowedFormats = {
  Boolean: ["Boolean"],
  Byte: numberRule,
  Short: numberRule,
  Integer: numberRule,
  Long: numberRule,
  Float: numberRule,
  Double: numberRule,
  Decimal: numberRule,
  String: ["KnownType"],
  Date: ["Date"],
  Timestamp: ["Timestamp"],
  Array: noFormats,
  Struct: noFormats
} as const satisfies R.ReadonlyRecord<PropertyTypeKind, ReadonlyArray<ValueFormatKind>>

const everyNumberFormat = NumberFormatKind.literals

// Fixed values label integer keys (`ValueFormat.ts`, `FixedValueKey`): a number with a fraction has no label.
const fractionalNumberFormats = A.filter(everyNumberFormat, (kind) => kind !== "FixedValues")

/**
 * The number formats a property of each type admits: every one for a whole number, every one but fixed values (whose
 * keys are integers) for a number with a fraction, none for a type that is not a number.
 *
 * @category constants
 */
export const allowedNumberFormats: R.ReadonlyRecord<PropertyTypeKind, ReadonlyArray<NumberFormatKind>> = {
  Boolean: [],
  Byte: everyNumberFormat,
  Short: everyNumberFormat,
  Integer: everyNumberFormat,
  Long: everyNumberFormat,
  Float: fractionalNumberFormats,
  Double: fractionalNumberFormats,
  Decimal: fractionalNumberFormats,
  String: [],
  Date: [],
  Timestamp: [],
  Array: [],
  Struct: []
}

/**
 * The date presets a property of each type admits: on a day, the ones that print no time of day (a day has none); on
 * an instant, all seven.
 *
 * @category constants
 */
export const allowedDatetimePresets: R.ReadonlyRecord<PropertyTypeKind, ReadonlyArray<DatetimePreset>> = {
  Boolean: [],
  Byte: [],
  Short: [],
  Integer: [],
  Long: [],
  Float: [],
  Double: [],
  Decimal: [],
  String: [],
  Date: ["DateFormatDate", "DateFormatYearAndMonth", "DateFormatRelativeToNow"],
  Timestamp: DatetimePreset.literals,
  Array: [],
  Struct: []
}

// -----------------------------------------------------------------------------
// Violations
// -----------------------------------------------------------------------------

const FormatViolationKind = LiteralKit([
  "FormatNotAllowed",
  "NumberFormatNotAllowed",
  "PresetNotAllowed",
  "SiblingMissing",
  "SiblingNotText"
])

/**
 * A column is given a kind of formatting rule its property's type does not admit.
 *
 * **Details**
 *
 * The rule falls outside {@link allowedFormats} for the property's type. A number rule on text is one example.
 *
 * @see {@link FormatNotAllowed.Encoded} for the `FormatNotAllowed` record with `property` and `kind`
 * @category models
 */
export class FormatNotAllowed extends S.Opaque<FormatNotAllowed, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("FormatNotAllowed"),
    property: PropertyApiName.annotateKey({ description: "The property the rule would print." }),
    kind: ValueFormatKind.annotateKey({ description: "The kind of rule given." }),
    propertyType: PropertyTypeKind.annotateKey({ description: "Type tag of the property." }),
    allowed: S.Array(ValueFormatKind).annotateKey({ description: "The kinds of rule the type admits." })
  }).pipe(
    $I.annotate("FormatNotAllowed", {
      description: "A column is given a kind of formatting rule its property's type does not admit."
    })
  )
) {}

export declare namespace FormatNotAllowed {
  /**
   * `FormatNotAllowed` on the wire.
   *
   * @see {@link FormatNotAllowed} for the schema that checks the `FormatNotAllowed` record with `property` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly type: "FormatNotAllowed"
    readonly property: string
    readonly kind: ValueFormatKind.Encoded
    readonly propertyType: PropertyTypeKind.Encoded
    readonly allowed: ReadonlyArray<ValueFormatKind.Encoded>
  }
}

/**
 * A number's rule uses a number format the property's type does not admit.
 *
 * **Details**
 *
 * {@link allowedNumberFormats} excludes fixed values on a decimal.
 *
 * @see {@link NumberFormatNotAllowed.Encoded} for the `NumberFormatNotAllowed` record with `property` and `format`
 * @category models
 */
export class NumberFormatNotAllowed extends S.Opaque<NumberFormatNotAllowed, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("NumberFormatNotAllowed"),
    property: PropertyApiName.annotateKey({ description: "The property the rule would print." }),
    format: NumberFormatKind.annotateKey({ description: "The number format given." }),
    propertyType: PropertyTypeKind.annotateKey({ description: "Type tag of the property." }),
    allowed: S.Array(NumberFormatKind).annotateKey({ description: "The number formats the type admits." })
  }).pipe(
    $I.annotate("NumberFormatNotAllowed", {
      description: "A number's rule uses a number format the property's type does not admit."
    })
  )
) {}

export declare namespace NumberFormatNotAllowed {
  /**
   * `NumberFormatNotAllowed` on the wire.
   *
   * @see {@link NumberFormatNotAllowed} for the schema that checks the `NumberFormatNotAllowed` record with `property` and `format`
   * @category models
   */
  export interface Encoded {
    readonly type: "NumberFormatNotAllowed"
    readonly property: string
    readonly format: NumberFormatKind.Encoded
    readonly propertyType: PropertyTypeKind.Encoded
    readonly allowed: ReadonlyArray<NumberFormatKind.Encoded>
  }
}

/**
 * A date's or an instant's rule uses a preset the property's type does not admit.
 *
 * **Details**
 *
 * {@link allowedDatetimePresets} excludes a time of day on a calendar day.
 *
 * @see {@link PresetNotAllowed.Encoded} for the `PresetNotAllowed` record with `property` and `preset`
 * @category models
 */
export class PresetNotAllowed extends S.Opaque<PresetNotAllowed, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("PresetNotAllowed"),
    property: PropertyApiName.annotateKey({ description: "The property the rule would print." }),
    preset: DatetimePreset.annotateKey({ description: "The preset given." }),
    propertyType: PropertyTypeKind.annotateKey({ description: "Type tag of the property." }),
    allowed: S.Array(DatetimePreset).annotateKey({ description: "The presets the type admits." })
  }).pipe(
    $I.annotate("PresetNotAllowed", {
      description: "A date's or an instant's rule uses a preset the property's type does not admit."
    })
  )
) {}

export declare namespace PresetNotAllowed {
  /**
   * `PresetNotAllowed` on the wire.
   *
   * @see {@link PresetNotAllowed} for the schema that checks the `PresetNotAllowed` record with `property` and `preset`
   * @category models
   */
  export interface Encoded {
    readonly type: "PresetNotAllowed"
    readonly property: string
    readonly preset: DatetimePreset.Encoded
    readonly propertyType: PropertyTypeKind.Encoded
    readonly allowed: ReadonlyArray<DatetimePreset.Encoded>
  }
}

/**
 * A formatting rule reads its text from a sibling property the object type does not declare.
 *
 * **Details**
 *
 * {@link checkFormatSibling} reports a missing property when {@link siblingsOf} names a source for a unit, currency or zone that the object type does not declare.
 *
 * @see {@link SiblingMissing.Encoded} for the `SiblingMissing` record with `property` and `sibling`
 * @category models
 */
export class SiblingMissing extends S.Opaque<SiblingMissing, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("SiblingMissing"),
    property: PropertyApiName.annotateKey({ description: "The property the rule would print." }),
    sibling: PropertyApiName.annotateKey({ description: "The sibling the rule names, which is not declared." })
  }).pipe(
    $I.annotate("SiblingMissing", {
      description: "A formatting rule reads its text from a sibling property the object type does not declare."
    })
  )
) {}

export declare namespace SiblingMissing {
  /**
   * `SiblingMissing` on the wire.
   *
   * @see {@link SiblingMissing} for the schema that checks the `SiblingMissing` record with `property` and `sibling`
   * @category models
   */
  export interface Encoded {
    readonly type: "SiblingMissing"
    readonly property: string
    readonly sibling: string
  }
}

/**
 * A formatting rule reads its text from a sibling property that does not hold text.
 *
 * **Details**
 *
 * {@link checkFormatSibling} reports this when the sibling a rule reads does not hold text.
 *
 * @see {@link SiblingNotText.Encoded} for the `SiblingNotText` record with `property` and `sibling`
 * @category models
 */
export class SiblingNotText extends S.Opaque<SiblingNotText, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("SiblingNotText"),
    property: PropertyApiName.annotateKey({ description: "The property the rule would print." }),
    sibling: PropertyApiName.annotateKey({ description: "The sibling the rule names." }),
    siblingType: PropertyTypeKind.annotateKey({ description: "Type tag of the sibling, which is not text." })
  }).pipe(
    $I.annotate("SiblingNotText", {
      description: "A formatting rule reads its text from a sibling property that does not hold text."
    })
  )
) {}

export declare namespace SiblingNotText {
  /**
   * `SiblingNotText` on the wire.
   *
   * @see {@link SiblingNotText} for the schema that checks the `SiblingNotText` record with `property` and `sibling`
   * @category models
   */
  export interface Encoded {
    readonly type: "SiblingNotText"
    readonly property: string
    readonly sibling: string
    readonly siblingType: PropertyTypeKind.Encoded
  }
}

/**
 * One way a column's formatting rule can disagree with the property it prints or the object type.
 *
 * **Details**
 *
 * {@link checkFormat} reports an incompatible rule ({@link FormatNotAllowed}), number format ({@link NumberFormatNotAllowed}) or preset ({@link PresetNotAllowed}). A sibling can be absent ({@link SiblingMissing}) or have the wrong type ({@link SiblingNotText}).
 *
 * @see {@link FormatViolation.Encoded} for the input alternatives including `FormatNotAllowed.Encoded` and `NumberFormatNotAllowed.Encoded`
 * @category models
 */
export const FormatViolation = FormatViolationKind.mapMembers(() =>
  Tuple.make(FormatNotAllowed, NumberFormatNotAllowed, PresetNotAllowed, SiblingMissing, SiblingNotText)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("FormatViolation", {
    description: "One way a column's formatting rule can disagree with the property it prints or the object type."
  })
)

export type FormatViolation = typeof FormatViolation.Type

export declare namespace FormatViolation {
  /**
   * `FormatViolation` on the wire.
   *
   * @see {@link FormatViolation} for the schema that distinguishes the cases including `FormatNotAllowed.Encoded` and `NumberFormatNotAllowed.Encoded`
   * @category models
   */
  export type Encoded =
    | FormatNotAllowed.Encoded
    | NumberFormatNotAllowed.Encoded
    | PresetNotAllowed.Encoded
    | SiblingMissing.Encoded
    | SiblingNotText.Encoded
}

// -----------------------------------------------------------------------------
// Checking a rule against a property
// -----------------------------------------------------------------------------

type PropertyTable = R.ReadonlyRecord<PropertyApiName, PropertyDefinition>

const lookupOf = (source: PropertyOrConstant): ReadonlyArray<PropertyApiName> =>
  PropertyOrConstant.match(source, {
    PropertyType: ({ propertyApiName }): ReadonlyArray<PropertyApiName> => [propertyApiName],
    Constant: (): ReadonlyArray<PropertyApiName> => []
  })

const optionalLookup = (source: O.Option<PropertyOrConstant>): ReadonlyArray<PropertyApiName> =>
  O.match(source, { onNone: () => [], onSome: lookupOf })

/**
 * The sibling properties a rule reads its text from: a currency's code, a unit, an affix's two sides, an instant's
 * fixed zone. A rule with none of these reads only its own value.
 *
 * @category getters
 */
export const siblingsOf = (rule: ValueFormat): ReadonlyArray<PropertyApiName> =>
  ValueFormatSchema.match(rule, {
    Number: ({ format }) =>
      NumberFormat.match(format, {
        Standard: () => [],
        FixedValues: () => [],
        Currency: ({ currencyCode }) => lookupOf(currencyCode),
        StandardUnit: ({ unit }) => lookupOf(unit),
        CustomUnit: ({ unit }) => lookupOf(unit),
        Affix: ({ decoration }) => A.appendAll(optionalLookup(decoration.prefix), optionalLookup(decoration.postfix)),
        Duration: () => [],
        Scale: () => [],
        Ratio: () => []
      }),
    Timestamp: ({ displayTimezone }) =>
      DatetimeTimezone.guards.Static(displayTimezone) ? lookupOf(displayTimezone.zoneId) : [],
    Date: () => [],
    Boolean: () => [],
    KnownType: () => []
  })

const presetOf = (rule: ValueFormat): O.Option<DatetimePreset> =>
  ValueFormatSchema.isAnyOf(["Date", "Timestamp"])(rule) && DatetimeFormat.guards.LocalizedFormat(rule.format)
    ? O.some(rule.format.preset)
    : O.none()

/**
 * Checks whether a named format parameter can read text from its sibling.
 *
 * @category getters
 */
export const checkFormatSibling: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Admit a unit read from a text, in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { IntegerType, StringType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { checkFormatSibling } from "@beep/table-schema/ValueFormatPolicy"
   *
   * const quantity = PropertyApiName.make("quantityOnHand")
   * const uom = PropertyApiName.make("uom")
   * const count = PropertyApiName.make("count")
   * const properties = {
   *   [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *   [uom]: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *   [count]: PropertyDefinition.make({ dataType: IntegerType.make({}) })
   * }
   * pipe(uom, checkFormatSibling(quantity, properties)) // => []
   * ```
   */
  (property: PropertyApiName, properties: PropertyTable): (sibling: PropertyApiName) => ReadonlyArray<FormatViolation>
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Refuse a unit read from a number)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { IntegerType, StringType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { checkFormatSibling } from "@beep/table-schema/ValueFormatPolicy"
   *
   * const quantity = PropertyApiName.make("quantityOnHand")
   * const uom = PropertyApiName.make("uom")
   * const count = PropertyApiName.make("count")
   * const properties = {
   *   [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *   [uom]: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *   [count]: PropertyDefinition.make({ dataType: IntegerType.make({}) })
   * }
   * const found = checkFormatSibling(count, quantity, properties)
   * A.map(found, (violation) => violation.type) // => ["SiblingNotText"]
   * ```
   */
  (sibling: PropertyApiName, property: PropertyApiName, properties: PropertyTable): ReadonlyArray<FormatViolation>
} = dual(
  3,
  (sibling: PropertyApiName, property: PropertyApiName, properties: PropertyTable): ReadonlyArray<FormatViolation> =>
    O.match(R.get(properties, sibling), {
      onNone: () => [SiblingMissing.make({ property, sibling })],
      onSome: (definition) =>
        PropertyType.guards.String(definition.dataType)
          ? []
          : [SiblingNotText.make({ property, sibling, siblingType: definition.dataType.type })]
    })
)

/**
 * Checks a column's formatting rule against the property it prints and the object type's properties, and returns
 * every violation: a kind of rule, a number format or a preset the property's type does not admit, and each sibling it
 * reads that is not declared or is not text (each naming both fields).
 *
 * @category getters
 */
export const checkFormat: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Admit a quantity printed with its unit, in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { IntegerType, StringType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { NumberFormat, NumberValueFormat, PropertyOrConstant } from "@beep/table-schema/ValueFormat"
   * import { checkFormat } from "@beep/table-schema/ValueFormatPolicy"
   *
   * const quantity = PropertyApiName.make("quantityOnHand")
   * const uom = PropertyApiName.make("uom")
   * const count = PropertyApiName.make("count")
   * const properties = {
   *   [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *   [uom]: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *   [count]: PropertyDefinition.make({ dataType: IntegerType.make({}) })
   * }
   * const inUnit = (unit: PropertyApiName) =>
   *   NumberValueFormat.make({
   *     format: NumberFormat.cases.CustomUnit.make({
   *       unit: PropertyOrConstant.cases.PropertyType.make({ propertyApiName: unit })
   *     })
   *   })
   * pipe(inUnit(uom), checkFormat({ name: quantity, type: IntegerType.make({}) }, properties)) // => []
   * ```
   */
  (
    property: { readonly name: PropertyApiName; readonly type: PropertyType },
    properties: PropertyTable
  ): (rule: ValueFormat) => ReadonlyArray<FormatViolation>
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Refuse a unit read from an undeclared sibling)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { IntegerType, StringType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { NumberFormat, NumberValueFormat, PropertyOrConstant } from "@beep/table-schema/ValueFormat"
   * import { checkFormat } from "@beep/table-schema/ValueFormatPolicy"
   *
   * const quantity = PropertyApiName.make("quantityOnHand")
   * const uom = PropertyApiName.make("uom")
   * const count = PropertyApiName.make("count")
   * const properties = {
   *   [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *   [uom]: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *   [count]: PropertyDefinition.make({ dataType: IntegerType.make({}) })
   * }
   * const inUnit = (unit: PropertyApiName) =>
   *   NumberValueFormat.make({
   *     format: NumberFormat.cases.CustomUnit.make({
   *       unit: PropertyOrConstant.cases.PropertyType.make({ propertyApiName: unit })
   *     })
   *   })
   * const found = checkFormat(inUnit(PropertyApiName.make("unit")), { name: quantity, type: IntegerType.make({}) }, properties)
   * A.map(found, (violation) => violation.type) // => ["SiblingMissing"]
   * ```
   */
  (
    rule: ValueFormat,
    property: { readonly name: PropertyApiName; readonly type: PropertyType },
    properties: PropertyTable
  ): ReadonlyArray<FormatViolation>
} = dual(
  3,
  (
    rule: ValueFormat,
    property: { readonly name: PropertyApiName; readonly type: PropertyType },
    properties: PropertyTable
  ): ReadonlyArray<FormatViolation> => {
    const tag = property.type.type
    const kinds: ReadonlyArray<ValueFormatKind> = allowedFormats[tag]
    const kind: ReadonlyArray<FormatViolation> = A.contains(kinds, rule.type)
      ? []
      : [FormatNotAllowed.make({ property: property.name, kind: rule.type, propertyType: tag, allowed: kinds })]
    const number: ReadonlyArray<FormatViolation> =
      ValueFormatSchema.guards.Number(rule) &&
      A.contains(kinds, rule.type) &&
      !A.contains(allowedNumberFormats[tag], rule.format.type)
        ? [
            NumberFormatNotAllowed.make({
              property: property.name,
              format: rule.format.type,
              propertyType: tag,
              allowed: allowedNumberFormats[tag]
            })
          ]
        : []
    const preset: ReadonlyArray<FormatViolation> = presetOf(rule).pipe(
      O.filter((found) => A.contains(kinds, rule.type) && !A.contains(allowedDatetimePresets[tag], found)),
      O.match({
        onNone: () => [],
        onSome: (found) => [
          PresetNotAllowed.make({
            property: property.name,
            preset: found,
            propertyType: tag,
            allowed: allowedDatetimePresets[tag]
          })
        ]
      })
    )
    return A.flatten([kind, number, preset, A.flatMap(siblingsOf(rule), checkFormatSibling(property.name, properties))])
  }
)
