/**
 * A column's catalogue of formats: each rule its data type admits, with the parameters its table declares, and none
 * the formats policy refuses. What the Format menu lists, and what an id in the address is read against.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as React from "react"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import type { PropertyDefinition } from "../core/Property/Property.model.ts"
import {
  allowedDatetimePresets,
  checkFormat,
  DatetimeFormat,
  DatetimeTimezone,
  DurationFormatStyle,
  NumberFormat,
  NumberFormatOptions,
  NumberRatio,
  NumberScale,
  siblingsOf,
  ValueFormat
} from "../core/ValueFormat/index.ts"
import type { DatetimePreset, PropertyOrConstant } from "../core/ValueFormat/index.ts"
import { formatWords } from "../primitives/FormatWords.data.ts"
import type { FormatParameters } from "./FormatChoice.ts"
import { FormatChoice, FormatChoiceId } from "./FormatChoice.ts"
import { Drawn } from "./Kit.ts"
import type { PropertyDescription } from "./Metadata.ts"
import type { ResolvedColumn } from "./Resolve.ts"

const choice = (id: string, words: string, rule: ValueFormat): FormatChoice =>
  FormatChoice.make({ id: FormatChoiceId.make(id), words, rule })

// A choice's words with its parameter: a constant is named ("Currency (USD)"); a sibling is not, since the preview
// beside the words shows the row's own value.
const withSource = (words: string, source: PropertyOrConstant): string =>
  source.type === "Constant" ? `${words} (${source.value})` : words

const inNumber = (format: NumberFormat) => ValueFormat.cases.Number.make({ format })

// Every digit kept, so a plain number never rounds what it holds; a scale keeps one decimal ("3.9K").
/**
 * The digit settings of the number choices that keep every digit: a column's own rule written with them is the same
 * rule as its choice, so the Format menu does not list it beside Default.
 *
 * @category data
 */
export const everyDigitOptions = NumberFormatOptions.make({ maximumFractionDigits: O.some(20) })
const everyDigit = everyDigitOptions
const oneDecimal = NumberFormatOptions.make({ maximumFractionDigits: O.some(1) })
// Money is never rounded: two decimals at least, every decimal it holds.
const moneyDigits = NumberFormatOptions.make({ minimumFractionDigits: O.some(2), maximumFractionDigits: O.some(20) })

/**
 * The Number choice's rule: the number with thousands separators and every digit it holds ("1,234.5"), as the floor's
 * number cells write it.
 *
 * @category data
 */
export const asANumber: ValueFormat = inNumber(NumberFormat.cases.Standard.make({ baseFormatOptions: everyDigit }))

/**
 * The Currency choice's rule in a currency: two decimals at least and every decimal the value holds ("$3.3756"), as
 * the catalog's money cell writes US dollars.
 *
 * @category constructors
 */
export const asMoney = (currencyCode: PropertyOrConstant): ValueFormat =>
  inNumber(NumberFormat.cases.Currency.make({ style: "Standard", currencyCode, baseFormatOptions: moneyDigits }))

/**
 * A Timestamp choice's rule in the reader's own zone: "Date and time, short" so is "Dec 24, 2024, 5:30 PM", as the
 * floor's instant cell writes it.
 *
 * @category constructors
 */
export const inReadersZone = (format: DatetimeFormat): ValueFormat =>
  ValueFormat.cases.Timestamp.make({ format, displayTimezone: DatetimeTimezone.cases.User.make({}) })

const numberChoices = (parameters: FormatParameters): ReadonlyArray<FormatChoice> => [
  choice("Number.Standard", formatWords.standard, asANumber),
  ...A.map(NumberScale.literals, (scaleType) =>
    choice(
      `Number.Scale.${scaleType}`,
      formatWords.scale[scaleType],
      inNumber(NumberFormat.cases.Scale.make({ scaleType, baseFormatOptions: oneDecimal }))
    )
  ),
  ...A.map(NumberRatio.literals, (ratioType) =>
    choice(`Number.Ratio.${ratioType}`, formatWords.ratio[ratioType], inNumber(NumberFormat.cases.Ratio.make({ ratioType })))
  ),
  ...A.flatMap(O.toArray(parameters.currency), (currencyCode) => [
    choice("Number.Currency", withSource(formatWords.currency, currencyCode), asMoney(currencyCode)),
    choice(
      "Number.Currency.Compact",
      withSource(formatWords.currencyCompact, currencyCode),
      inNumber(NumberFormat.cases.Currency.make({ style: "Compact", currencyCode }))
    )
  ]),
  ...A.map(O.toArray(parameters.unit), (unit) =>
    choice(
      "Number.CustomUnit",
      withSource(formatWords.unit, unit),
      inNumber(NumberFormat.cases.CustomUnit.make({ unit, baseFormatOptions: everyDigit }))
    )
  ),
  ...A.map(O.toArray(parameters.standardUnit), (unit) =>
    choice(
      "Number.StandardUnit",
      withSource(formatWords.standardUnit, unit),
      inNumber(NumberFormat.cases.StandardUnit.make({ unit, baseFormatOptions: everyDigit }))
    )
  ),
  ...A.map(O.toArray(parameters.affix), (decoration) =>
    choice("Number.Affix", formatWords.affix, inNumber(NumberFormat.cases.Affix.make({ decoration, baseFormatOptions: everyDigit })))
  ),
  ...A.map(O.toArray(parameters.labels), (values) =>
    choice("Number.FixedValues", formatWords.labels, inNumber(NumberFormat.cases.FixedValues.make({ values })))
  ),
  ...A.flatMap(O.toArray(parameters.duration), (inputUnit) => [
    choice(
      "Number.Duration.HumanReadable",
      formatWords.duration,
      inNumber(NumberFormat.cases.Duration.make({ formatStyle: DurationFormatStyle.cases.HumanReadable.make({}), inputUnit }))
    ),
    choice(
      "Number.Duration.Timecode",
      formatWords.timecode,
      inNumber(NumberFormat.cases.Duration.make({ formatStyle: DurationFormatStyle.cases.Timecode.make({}), inputUnit }))
    )
  ])
]

// PROVISIONAL PF3 (asked of Benjamin: whether "Relative to today, within a day" is listed on a column none of whose
// values is within a day of today, where it reads as Date, or Date and time, does): it is listed whatever the column
// holds, since a menu read from the data would change as days pass, and it comes last on a day and an instant alike,
// after every preset that writes the value out.
const relativeLast = (presets: ReadonlyArray<DatetimePreset>): ReadonlyArray<DatetimePreset> =>
  A.appendAll(
    A.filter(presets, (preset) => preset !== "DateFormatRelativeToNow"),
    A.filter(presets, (preset) => preset === "DateFormatRelativeToNow")
  )

// A day's or an instant's ways to be written: each preset its type admits, then each declared pattern.
const datetimeFormats = (
  type: "Date" | "Timestamp",
  parameters: FormatParameters
): ReadonlyArray<readonly [string, string, DatetimeFormat]> => [
  ...A.map(
    relativeLast(allowedDatetimePresets[type]),
    (preset) => [preset, formatWords.preset[preset], DatetimeFormat.cases.LocalizedFormat.make({ preset })] as const
  ),
  ...A.map(
    parameters.patterns,
    (pattern) =>
      [`Pattern.${pattern}`, `${formatWords.pattern} ${pattern}`, DatetimeFormat.cases.StringFormat.make({ pattern })] as const
  )
]

const dayChoices = (parameters: FormatParameters): ReadonlyArray<FormatChoice> =>
  A.map(datetimeFormats("Date", parameters), ([id, words, format]) =>
    choice(`Date.${id}`, words, ValueFormat.cases.Date.make({ format }))
  )

// Whether the zone an instant is shown in changes what a format prints: every one but ISO 8601, which prints the
// instant in UTC whatever zone it is given, so "ISO 8601, in Asia/Tokyo" would read as "ISO 8601" does.
const readsTheZone = (format: DatetimeFormat): boolean =>
  !(DatetimeFormat.guards.LocalizedFormat(format) && format.preset === "DateFormatIsoInstant")

const instantChoices = (parameters: FormatParameters): ReadonlyArray<FormatChoice> =>
  A.flatMap(datetimeFormats("Timestamp", parameters), ([id, words, format]) => [
    choice(`Timestamp.${id}`, words, inReadersZone(format)),
    // A zone variant only of a format the zone changes.
    ...A.map(readsTheZone(format) ? O.toArray(parameters.zone) : [], (zoneId) =>
      choice(
        `Timestamp.${id}.Zone`,
        zoneId.type === "Constant" ? `${words}, ${formatWords.inZone} ${zoneId.value}` : `${words}, ${formatWords.inItsZone}`,
        ValueFormat.cases.Timestamp.make({ format, displayTimezone: DatetimeTimezone.cases.Static.make({ zoneId }) })
      )
    )
  ])

const flagChoices = (parameters: FormatParameters): ReadonlyArray<FormatChoice> =>
  A.map(O.toArray(parameters.flagWords), ({ valueIfTrue, valueIfFalse }) =>
    choice(
      "Boolean.Words",
      `${valueIfTrue} ${formatWords.or} ${valueIfFalse}`,
      ValueFormat.cases.Boolean.make({ valueIfTrue, valueIfFalse })
    )
  )

// PROVISIONAL PF2 (asked of Benjamin: which choices a column's Format menu lists): each rule the column's data type
// admits, with only the parameters its table declares (a currency, a unit, labels, a pattern, a zone, a yes or no's
// words); a parametric rule with no declared parameter is not listed, and no editor lets a person type one. A text
// column lists nothing (the port's only text rule, a known type, has no lookup here), nor a list or a group of fields.
/**
 * The format choices of one column: each rule its data type admits, with the parameters its table declares, kept only
 * where the formats policy passes it (a sibling that is missing or not text is never offered).
 *
 * @category rules
 */
export const formatChoicesFor: {
  (
    parameters: FormatParameters,
    properties: Readonly<Record<PropertyApiName, PropertyDefinition>>
  ): (property: PropertyDescription) => ReadonlyArray<FormatChoice>
  (
    property: PropertyDescription,
    parameters: FormatParameters,
    properties: Readonly<Record<PropertyApiName, PropertyDefinition>>
  ): ReadonlyArray<FormatChoice>
} = dual(
  3,
  (
    property: PropertyDescription,
    parameters: FormatParameters,
    properties: Readonly<Record<PropertyApiName, PropertyDefinition>>
  ): ReadonlyArray<FormatChoice> => {
    const type = property.definition.dataType
    const candidates: ReadonlyArray<FormatChoice> =
      type.type === "Boolean"
        ? flagChoices(parameters)
        : type.type === "Date"
          ? dayChoices(parameters)
          : type.type === "Timestamp"
            ? instantChoices(parameters)
            : type.type === "String" || type.type === "Array" || type.type === "Struct"
              ? []
              : numberChoices(parameters)
    const name = PropertyApiName.make(property.name)
    return A.filter(candidates, (found) =>
      A.isReadonlyArrayEmpty(checkFormat(found.rule, { name, type }, properties))
    )
  }
)

/**
 * Each column's catalogue by id, as the address reads a `format` against it.
 *
 * @category rules
 */
export const columnFormats = (
  columns: ReadonlyArray<{ readonly property: PropertyDescription; readonly formats: ReadonlyArray<FormatChoice> }>
): ReadonlyArray<{ readonly property: string; readonly choices: ReadonlyArray<FormatChoiceId> }> =>
  A.map(columns, (column) => ({ property: column.property.name, choices: A.map(column.formats, (found) => found.id) }))

/**
 * The choice of an id in a column's catalogue, if the column offers it.
 *
 * @category rules
 */
export const choiceOf: {
  (id: FormatChoiceId): (choices: ReadonlyArray<FormatChoice>) => O.Option<FormatChoice>
  (choices: ReadonlyArray<FormatChoice>, id: FormatChoiceId): O.Option<FormatChoice>
} = dual(
  2,
  (choices: ReadonlyArray<FormatChoice>, id: FormatChoiceId): O.Option<FormatChoice> =>
    A.findFirst(choices, (found) => found.id === id)
)

// A group of a column keyed on its value and its unit (PG1) names its unit after the value when the chosen rule reads
// none of its own (Number, Thousands), so the headings of 0 BX and 0 EA never read the same; a rule that reads the
// sibling already says it. This rests on PROVISIONAL PG1 (`sameInItsUnit` in `Calculate.rules.ts`): were 10 EA and
// 10 BX one value, the groups would not be keyed on the unit and this naming would go with it.
const namingUnit = (drawn: Drawn, unit: O.Option<string>): Drawn =>
  O.match(unit, {
    onNone: () => drawn,
    onSome: (found) =>
      Drawn.$is("Shown")(drawn)
        ? Drawn.Shown({ element: React.createElement(React.Fragment, null, drawn.element, ` ${found}`) })
        : drawn
  })

/**
 * The column as the view says to draw it, its cells and its total: through the chosen format when its catalogue offers
 * that id, else as it opened (an id it does not offer is drawn as Default; the address read refuses it with why).
 *
 * @category rules
 */
export const withFormat: {
  (id: O.Option<FormatChoiceId>): <Row>(column: ResolvedColumn<Row>) => ResolvedColumn<Row>
  <Row>(column: ResolvedColumn<Row>, id: O.Option<FormatChoiceId>): ResolvedColumn<Row>
} = dual(
  2,
  <Row>(column: ResolvedColumn<Row>, id: O.Option<FormatChoiceId>): ResolvedColumn<Row> =>
    O.match(
      O.flatMap(id, (found) => choiceOf(column.formats, found)),
      {
        onNone: () => column,
        onSome: (choice) => ({
          ...column,
          draw: (row: Row) => column.drawAs(row, choice.rule),
          drawTotal: (value, as, _rule, unit) => column.drawTotal(value, as, O.some(choice.rule), unit),
          drawValue: (value, _rule, unit) =>
            namingUnit(
              column.drawValue(value, O.some(choice.rule), unit),
              A.isReadonlyArrayEmpty(siblingsOf(choice.rule)) ? unit : O.none()
            )
        })
      }
    )
)

/**
 * A data type's rules that a column of it can never list, with why: the reason the matrix test reads beside each
 * kind the policy admits but the catalogue withholds.
 *
 * @category data
 */
export const withheldKinds = {
  String: { KnownType: "no lookup of a platform identifier exists here" },
  Array: {},
  Struct: {}
} as const
