/**
 * A column's catalogue of formats: each rule its data type admits, with the parameters its table declares, and none
 * the formats policy refuses. What the Format menu lists, and what an id in the address is read against.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import * as React from "react"

import { readerTags } from "@beep/locale/LocaleTag"
import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import type { FormatParameters } from "@beep/table-schema/FormatChoice"
import { FormatChoice, FormatChoiceId } from "@beep/table-schema/FormatChoice"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { PropertyDefinition } from "@beep/table-schema/Property"
import { PropertyType } from "@beep/table-schema/Property"
import type { TableView } from "@beep/table-schema/TableView"
import {
  DatetimeFormat,
  DatetimeTimezone,
  DurationFormatStyle,
  NumberFormat,
  NumberFormatOptions,
  PropertyOrConstant,
  ValueFormat
} from "@beep/table-schema/ValueFormat"
import { FormatInput, formatValue } from "@beep/table-schema/ValueFormatBehavior"
import { allowedDatetimePresets, checkFormat, siblingsOf } from "@beep/table-schema/ValueFormatPolicy"
import type { DatetimePreset } from "@beep/table-schema/ValueFormatValues"
import { NumberRatio, NumberScale } from "@beep/table-schema/ValueFormatValues"

import { formatWords } from "./FormatWords.data.ts"
import type { ReaderSettings } from "./Formatted.rules.ts"
import { readerSettings } from "./Formatted.rules.ts"
import { Drawn } from "./Kit.rules.ts"
import type { PropertyDescription } from "./Metadata.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import { unitSiblingOf } from "./TotalChoice.rules.ts"

const choice: {
  (words: string, rule: ValueFormat): (id: string) => FormatChoice
  (id: string, words: string, rule: ValueFormat): FormatChoice
} = dual(3, (id: string, words: string, rule: ValueFormat): FormatChoice =>
  FormatChoice.make({ id: FormatChoiceId.make(id), words, rule })
)

// A choice's words with its parameter: a constant is named ("Currency (USD)"); a sibling is not, since the preview
// beside the words shows the row's own value.
const withSource: {
  (source: PropertyOrConstant): (words: string) => string
  (words: string, source: PropertyOrConstant): string
} = dual(2, (words: string, source: PropertyOrConstant): string =>
  PropertyOrConstant.guards.Constant(source) ? `${words} (${source.value})` : words
)

const inNumber = (format: NumberFormat) => ValueFormat.cases.Number.make({ format })

// Every digit kept, so a plain number never rounds what it holds; a scale keeps one decimal ("3.9K").
/**
 * The digit settings of the number choices that keep every digit: a column's own rule written with them is the same
 * rule as its choice, so the Format menu does not list it beside Default.
 *
 * @category constants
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
 * @category constants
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
    choice(
      `Number.Ratio.${ratioType}`,
      formatWords.ratio[ratioType],
      inNumber(NumberFormat.cases.Ratio.make({ ratioType }))
    )
  ),
  ...A.flatMap(O.toArray(parameters.currency), (currencyCode) => [
    choice("Number.Currency", withSource(formatWords.currency, currencyCode), asMoney(currencyCode)),
    choice(
      "Number.Currency.Compact",
      withSource(formatWords.currencyCompact, currencyCode),
      inNumber(NumberFormat.cases.Currency.make({ style: "Compact", currencyCode }))
    )
  ]),
  ...parameters.unit.pipe(
    O.toArray,
    A.map((unit) =>
      choice(
        "Number.CustomUnit",
        withSource(formatWords.unit, unit),
        inNumber(NumberFormat.cases.CustomUnit.make({ unit, baseFormatOptions: everyDigit }))
      )
    )
  ),
  ...parameters.standardUnit.pipe(
    O.toArray,
    A.map((unit) =>
      choice(
        "Number.StandardUnit",
        withSource(formatWords.standardUnit, unit),
        inNumber(NumberFormat.cases.StandardUnit.make({ unit, baseFormatOptions: everyDigit }))
      )
    )
  ),
  ...parameters.affix.pipe(
    O.toArray,
    A.map((decoration) =>
      choice(
        "Number.Affix",
        formatWords.affix,
        inNumber(NumberFormat.cases.Affix.make({ decoration, baseFormatOptions: everyDigit }))
      )
    )
  ),
  ...parameters.labels.pipe(
    O.toArray,
    A.map((values) =>
      choice("Number.FixedValues", formatWords.labels, inNumber(NumberFormat.cases.FixedValues.make({ values })))
    )
  ),
  ...A.flatMap(O.toArray(parameters.duration), (inputUnit) => [
    choice(
      "Number.Duration.HumanReadable",
      formatWords.duration,
      inNumber(
        NumberFormat.cases.Duration.make({ formatStyle: DurationFormatStyle.cases.HumanReadable.make({}), inputUnit })
      )
    ),
    choice(
      "Number.Duration.Timecode",
      formatWords.timecode,
      inNumber(
        NumberFormat.cases.Duration.make({ formatStyle: DurationFormatStyle.cases.Timecode.make({}), inputUnit })
      )
    )
  ])
]

// PF3: "Relative to today, within a day" is listed wherever the type admits it, whatever the column holds, as
// the decision "a column lists every admitted format with declared parameters"
// lists every admitted rule; it comes last on a day and an instant alike, after every preset that writes the value out.
const relativeLast = (presets: ReadonlyArray<DatetimePreset>): ReadonlyArray<DatetimePreset> =>
  A.appendAll(
    A.filter(presets, (preset) => preset !== "DateFormatRelativeToNow"),
    A.filter(presets, (preset) => preset === "DateFormatRelativeToNow")
  )

// A day's or an instant's ways to be written: each preset its type admits, then each declared pattern.
const datetimeFormats: {
  (
    parameters: FormatParameters
  ): (type: "Date" | "Timestamp") => ReadonlyArray<readonly [string, string, DatetimeFormat]>
  (type: "Date" | "Timestamp", parameters: FormatParameters): ReadonlyArray<readonly [string, string, DatetimeFormat]>
} = dual(
  2,
  (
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
        [
          `Pattern.${pattern}`,
          `${formatWords.pattern} ${pattern}`,
          DatetimeFormat.cases.StringFormat.make({ pattern })
        ] as const
    )
  ]
)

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
        PropertyOrConstant.guards.Constant(zoneId)
          ? `${words}, ${formatWords.inZone} ${zoneId.value}`
          : `${words}, ${formatWords.inItsZone}`,
        ValueFormat.cases.Timestamp.make({ format, displayTimezone: DatetimeTimezone.cases.Static.make({ zoneId }) })
      )
    )
  ])

const flagChoices = (parameters: FormatParameters): ReadonlyArray<FormatChoice> =>
  parameters.flagWords.pipe(
    O.toArray,
    A.map(({ valueIfTrue, valueIfFalse }) =>
      choice(
        "Boolean.Words",
        `${valueIfTrue} ${formatWords.or} ${valueIfFalse}`,
        ValueFormat.cases.Boolean.make({ valueIfTrue, valueIfFalse })
      )
    )
  )

// A column lists each rule its data type admits with the parameters its table declares, and nobody types one, as
// the decision "a column lists every admitted format with declared parameters" says.
/**
 * The format choices of one column: each rule its data type admits, with the parameters its table declares, kept only
 * where the formats policy passes it (a sibling that is missing or not text is never offered).
 *
 * @category getters
 */
export const formatChoicesFor: {
  /**
   * Data-last: the parameters and the other properties first, for a pipe from the property.
   *
   * **Example** (A whole number offers the plain number first)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { FormatParameters } from "@beep/table-schema/FormatChoice"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { formatChoicesFor } from "@inventory/data-table/FormatChoice.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const choices = pipe(quantity, formatChoicesFor(FormatParameters.make({}), {}))
   * O.map(A.head(choices), (choice) => choice.id) // => O.some("Number.Standard")
   * ```
   */
  (
    parameters: FormatParameters,
    properties: R.ReadonlyRecord<PropertyApiName, PropertyDefinition>
  ): (property: PropertyDescription) => ReadonlyArray<FormatChoice>
  /**
   * Data-first: the property, the parameters and the other properties.
   *
   * **Example** (A text has no format to choose)
   *
   * ```ts
   * import { StringType } from "@beep/table-schema/DataType"
   * import { FormatParameters } from "@beep/table-schema/FormatChoice"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { formatChoicesFor } from "@inventory/data-table/FormatChoice.rules"
   *
   * const name = { name: "name", definition: PropertyDefinition.make({ dataType: StringType.make({}) }) }
   * formatChoicesFor(name, FormatParameters.make({}), {}).length // => 0
   * ```
   */
  (
    property: PropertyDescription,
    parameters: FormatParameters,
    properties: R.ReadonlyRecord<PropertyApiName, PropertyDefinition>
  ): ReadonlyArray<FormatChoice>
} = dual(
  3,
  (
    property: PropertyDescription,
    parameters: FormatParameters,
    properties: R.ReadonlyRecord<PropertyApiName, PropertyDefinition>
  ): ReadonlyArray<FormatChoice> => {
    const type = property.definition.dataType
    const candidates: ReadonlyArray<FormatChoice> = PropertyType.guards.Boolean(type)
      ? flagChoices(parameters)
      : PropertyType.guards.Date(type)
        ? dayChoices(parameters)
        : PropertyType.guards.Timestamp(type)
          ? instantChoices(parameters)
          : PropertyType.isAnyOf(["String", "Array", "Struct"])(type)
            ? []
            : numberChoices(parameters)
    const name = PropertyApiName.make(property.name)
    return A.filter(candidates, (found) => A.isReadonlyArrayEmpty(checkFormat(found.rule, { name, type }, properties)))
  }
)

// One of the unit, as a choice is drawn to see what its figure counts; no sibling is read, so the figure stands alone.
const oneOfTheUnit = FormatInput.cases.Number.make({ value: BigDecimal.fromBigInt(1n) })
const figureOf = (text: string): O.Option<number> =>
  O.map(O.fromNullishOr(/-?\d[\d,]*(?:\.\d+)?/.exec(text)), ([found]) => Number(Str.replaceAll(",", "")(found)))
// A number never reads the time, so any fixed moment draws the same figure; English, so the figure reads back.
const figureDrawnBy = (rule: ValueFormat): O.Option<number> =>
  formatValue(oneOfTheUnit, rule, {
    ...readerSettings(DateTime.makeUnsafe(0), readerTags.english),
    sibling: () => O.none()
  }).pipe(Result.getSuccess, O.flatMap(figureOf))

// the decision "a column that reads a unit lists only formats that keep it": a column
// whose own format reads a unit from a sibling lists only the choices that keep that unit.
/**
 * A column's choices less those that drop the unit its own format reads from a sibling. Read from each choice's rule by
 * drawing one of the unit through it: a choice keeps the unit when its figure still counts that unit, one of it reading
 * as no more than one (1, 0.001K, 0.000001M), so the sibling's unit still says what the figure counts; a choice whose
 * figure is a share of the value (100%, 1,000‰, 10,000 bp) or that prints no figure (a label) drops it. A column whose
 * own format reads no unit keeps every choice.
 *
 * @category combinators
 */
export const keptInItsUnit: {
  /**
   * Data-last: the column's own format first, for a pipe from its choices.
   *
   * **Example** (No choices keeps none)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { keptInItsUnit } from "@inventory/data-table/FormatChoice.rules"
   *
   * pipe([], keptInItsUnit(O.none())).length // => 0
   * ```
   */
  (own: O.Option<ValueFormat>): (choices: ReadonlyArray<FormatChoice>) => ReadonlyArray<FormatChoice>
  /**
   * Data-first: the column's choices and its own format.
   *
   * **Example** (A column with no format of its own)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { keptInItsUnit } from "@inventory/data-table/FormatChoice.rules"
   *
   * keptInItsUnit([], O.none()).length // => 0
   * ```
   */
  (choices: ReadonlyArray<FormatChoice>, own: O.Option<ValueFormat>): ReadonlyArray<FormatChoice>
} = dual(2, (choices: ReadonlyArray<FormatChoice>, own: O.Option<ValueFormat>): ReadonlyArray<FormatChoice> =>
  own.pipe(O.flatMap(unitSiblingOf), O.isNone)
    ? choices
    : A.filter(choices, (found) => O.exists(figureDrawnBy(found.rule), (figure) => Math.abs(figure) <= 1))
)

/**
 * Each column's catalogue by id, as the address reads a `format` against it.
 *
 * @category getters
 */
export const columnFormats = (
  columns: ReadonlyArray<{ readonly property: PropertyDescription; readonly formats: ReadonlyArray<FormatChoice> }>
): ReadonlyArray<{ readonly property: string; readonly choices: ReadonlyArray<FormatChoiceId> }> =>
  A.map(columns, (column) => ({ property: column.property.name, choices: A.map(column.formats, (found) => found.id) }))

/**
 * The choice of an id in a column's catalogue, if the column offers it.
 *
 * @category getters
 */
export const choiceOf: {
  /**
   * Data-last: the id first, for a pipe from the column's choices.
   *
   * **Example** (A column with no choices)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
   * import { choiceOf } from "@inventory/data-table/FormatChoice.rules"
   *
   * pipe([], choiceOf(FormatChoiceId.make("currency"))) // => O.none()
   * ```
   */
  (id: FormatChoiceId): (choices: ReadonlyArray<FormatChoice>) => O.Option<FormatChoice>
  /**
   * Data-first: the column's choices and the id.
   *
   * **Example** (An id the column does not offer)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
   * import { choiceOf } from "@inventory/data-table/FormatChoice.rules"
   *
   * choiceOf([], FormatChoiceId.make("percent")) // => O.none()
   * ```
   */
  (choices: ReadonlyArray<FormatChoice>, id: FormatChoiceId): O.Option<FormatChoice>
} = dual(2, (choices: ReadonlyArray<FormatChoice>, id: FormatChoiceId): O.Option<FormatChoice> =>
  A.findFirst(choices, (found) => found.id === id)
)

// A group of a column is keyed on its value and its unit
// (the decision "a quantity groups by its value and unit", `sameInItsUnit` in `Calculate.rules.ts`), so a
// group names its unit after the value when the chosen rule reads none of its own (Number, Thousands), and the headings
// of 0 BX and 0 EA never read the same; a rule that reads the sibling already says it.
const namingUnit: {
  (unit: O.Option<string>): (drawn: Drawn) => Drawn
  (drawn: Drawn, unit: O.Option<string>): Drawn
} = dual(2, (drawn: Drawn, unit: O.Option<string>): Drawn =>
  O.match(unit, {
    onNone: () => drawn,
    onSome: (found) =>
      Drawn.$is("Shown")(drawn)
        ? Drawn.Shown({ element: React.createElement(React.Fragment, null, drawn.element, ` ${found}`) })
        : drawn
  })
)

// One set of words per column, read from the chosen format
// (the decision "a yes no column offers the words its table declares"): a yes or no chosen in its table's
// declared words is said in them by the facet list and the filter menu too, as its cells, cards and group headings draw
// it. A yes-or-no rule is the one choice that names a column's words; every other keeps the column's own.
const wordsOfRule = (rule: ValueFormat): O.Option<(value: unknown) => O.Option<string>> =>
  ValueFormat.guards.Boolean(rule)
    ? O.some((value: unknown) => (P.isBoolean(value) ? O.some(value ? rule.valueIfTrue : rule.valueIfFalse) : O.none()))
    : O.none()

/**
 * The column as the view says to draw it, its cells, its total and its words: through the chosen format when its
 * catalogue offers that id, else as it opened (an id it does not offer is drawn as Default; the address read refuses it
 * with why).
 *
 * @category combinators
 */
export const withFormat: {
  /**
   * Data-last: the chosen id first, for a pipe from the column.
   *
   * **Example** (An id the column does not offer draws it as it opened)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { withFormat } from "@inventory/data-table/FormatChoice.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * pipe(column, withFormat(O.some(FormatChoiceId.make("Number.Standard")))) === column // => true
   * ```
   */
  (id: O.Option<FormatChoiceId>): <Row>(column: ResolvedColumn<Row>) => ResolvedColumn<Row>
  /**
   * Data-first: the column and the chosen id.
   *
   * **Example** (A column with no choice is kept)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { withFormat } from "@inventory/data-table/FormatChoice.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * withFormat(column, O.none()) === column // => true
   * ```
   */
  <Row>(column: ResolvedColumn<Row>, id: O.Option<FormatChoiceId>): ResolvedColumn<Row>
} = dual(2, <Row>(column: ResolvedColumn<Row>, id: O.Option<FormatChoiceId>): ResolvedColumn<Row> =>
  id.pipe(
    O.flatMap((found) => choiceOf(column.formats, found)),
    O.match({
      onNone: () => column,
      onSome: (choice) => ({
        ...column,
        draw: dual(2, (row: Row, reading: ReaderSettings): Drawn => column.drawAs(row, choice.rule, reading)),
        drawTotal: dual(
          5,
          (
            value: unknown,
            as: PropertyTypeKind,
            _rule: O.Option<ValueFormat>,
            unit: O.Option<string>,
            reading: ReaderSettings
          ): Drawn => column.drawTotal(value, as, O.some(choice.rule), unit, reading)
        ),
        drawValue: dual(
          4,
          (value: unknown, _rule: O.Option<ValueFormat>, unit: O.Option<string>, reading: ReaderSettings): Drawn =>
            namingUnit(
              column.drawValue(value, O.some(choice.rule), unit, reading),
              A.isReadonlyArrayEmpty(siblingsOf(choice.rule)) ? unit : O.none()
            )
        ),
        words: O.orElse(wordsOfRule(choice.rule), () => column.words)
      })
    })
  )
)

/**
 * Every column as the view says to draw it (`withFormat` with the format the view chose for it), for what says a
 * column's values outside its cells: the quick filters and the filter menu.
 *
 * @category combinators
 */
export const withFormats: {
  /**
   * Data-last: the view first, for a pipe from the columns.
   *
   * **Example** (Every column is kept, in its order)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { withFormats } from "@inventory/data-table/FormatChoice.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * const view = TableView.make({ columns: [ColumnView.make({ property: PropertyApiName.make("quantity") })] })
   * pipe([column], withFormats(view)).length // => 1
   * ```
   */
  (view: TableView): <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>) => ReadonlyArray<ResolvedColumn<Row>>
  /**
   * Data-first: the columns and the view.
   *
   * **Example** (A column the view chose no format for is drawn as it opened)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { withFormats } from "@inventory/data-table/FormatChoice.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * const view = TableView.make({ columns: [ColumnView.make({ property: PropertyApiName.make("quantity") })] })
   * withFormats([column], view)[0] === column // => true
   * ```
   */
  <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>, view: TableView): ReadonlyArray<ResolvedColumn<Row>>
} = dual(2, <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>, view: TableView): ReadonlyArray<ResolvedColumn<Row>> =>
  A.map(columns, (column) =>
    withFormat(
      column,
      O.flatMap(
        A.findFirst(view.columns, (viewed) => viewed.property === column.property.name),
        (viewed) => viewed.format
      )
    )
  )
)
