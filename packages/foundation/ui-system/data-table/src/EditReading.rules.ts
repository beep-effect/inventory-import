/**
 * How what a person types into a cell's box becomes a value of its column: three levels, the most specific winning,
 * as the match is (decision three-levels-of-match). The column's own reading, which a table names; the value type's,
 * which its owner says; and the floor, by the column's data type, through the reader the filter's boxes already use.
 * Each is one codec from the box's text to the column's value and back, so what a box shows reads as the value it
 * showed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CalendarDay } from "@beep/schema/LocalDate"
import { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import { EditValue } from "@beep/table-schema/Edit"
import { Presence, PropertyType } from "@beep/table-schema/Property"
import { DecimalText, formatPlainDecimal } from "@beep/table-schema/Value"
import { isValue } from "@beep/table-schema/ValueBehavior"

import { fieldCodec } from "@inventory/form/Form.rules"

import { editorOf } from "./EditPolicy.rules.ts"
import { checkWords, unreadWords } from "./EditWords.data.ts"
import type { Kit } from "./Kit.rules.ts"
import type { Metadata, PropertyDescription } from "./Metadata.rules.ts"
import { operandOf } from "./QueryEdit.rules.ts"
import { isBlankText } from "./Text.rules.ts"
import type { ValueReading, ValueType } from "./ValueType.rules.ts"
import { BoxText } from "./values/BoxText.value.ts"

/**
 * One level's reading of a cell's box: the box's text read as the column's value, or the sentence said of it; and a
 * value written as the box shows it.
 *
 * @category models
 */
export interface ColumnReading {
  read(text: string): Result.Result<EditValue, string>
  show(value: EditValue): string
}

/**
 * The column a reading is for: its property, and its heading, which every sentence names.
 *
 * @category models
 */
export interface ReadColumn {
  readonly property: PropertyDescription
  readonly label: string
}

/**
 * A cell's box as a codec: decoding reads the text as the column's value or refuses with the sentence, encoding writes
 * a value as the box shows it.
 *
 * @category models
 */
export type EditReading = S.Codec<EditValue, string>

/**
 * What a box says of a text its column cannot read: the column's heading, then its editor's words.
 *
 * @category formatting
 */
export const unreadSentence = (column: ReadColumn): string =>
  `${column.label} ${unreadWords[editorOf(column.property.definition)]}`

/**
 * What a box says when it is empty and its column needs a value.
 *
 * @category formatting
 */
export const emptySentence = (column: ReadColumn): string => `${column.label} ${checkWords.empty}`

/**
 * What a box says of a whole number below 0 in a column that counts from 0.
 *
 * @category formatting
 */
export const belowZeroSentence = (column: ReadColumn): string => `${column.label} ${checkWords.belowZero}`

/**
 * A value of the column's data type as the edit's value: none for a value not of that type, or of a type that does
 * not edit.
 *
 * @category converting
 */
export const editValueOf: {
  /**
   * Data-last: the value first, for a pipe from the column's data type.
   *
   * **Example** (A whole number edits as one)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { editValueOf } from "@inventory/data-table/EditReading.rules"
   *
   * pipe("Integer" as const, editValueOf(8)) // => O.some(EditValue.cases.Integer.make({ value: 8 }))
   * ```
   */
  (value: unknown): (kind: PropertyTypeKind) => O.Option<EditValue>
  /**
   * Data-first: the column's data type and the value.
   *
   * **Example** (A float does not edit)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { editValueOf } from "@inventory/data-table/EditReading.rules"
   *
   * editValueOf("Float", 2.5) // => O.none()
   * ```
   */
  (kind: PropertyTypeKind, value: unknown): O.Option<EditValue>
} = dual(2, (kind: PropertyTypeKind, value: unknown): O.Option<EditValue> =>
  PropertyTypeKind.match(kind, {
    Boolean: () => (isValue.Boolean(value) ? O.some(EditValue.cases.Boolean.make({ value })) : O.none()),
    Integer: () => (isValue.Integer(value) ? O.some(EditValue.cases.Integer.make({ value })) : O.none()),
    Decimal: () => (isValue.Decimal(value) ? O.some(EditValue.cases.Decimal.make({ value })) : O.none()),
    String: () => (isValue.String(value) ? O.some(EditValue.cases.String.make({ value })) : O.none()),
    Date: () => (isValue.Date(value) ? O.some(EditValue.cases.Date.make({ value })) : O.none()),
    Byte: () => O.none(),
    Short: () => O.none(),
    Long: () => O.none(),
    Float: () => O.none(),
    Double: () => O.none(),
    Timestamp: () => O.none(),
    Array: () => O.none(),
    Struct: () => O.none()
  })
)

/**
 * The value a row shows in a column, as an edit's value: blank when absent, and the words its cell says (`NotOwn`) when
 * it is not of the column's data type. What an editor opens on and what a conflict says is stored.
 *
 * @category converting
 */
export const rowValueOf: {
  /**
   * Data-last: the column and the row first, for a pipe from the metadata.
   *
   * **Example** (The value the table holds)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { heldOf, rowValueOf } from "@inventory/data-table/EditReading.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * Result.map(metadata, (found) =>
   *   heldOf(pipe(found, rowValueOf({ property: found.properties.name, label: "Name" }, { sku: "A-1", name: "Bolt" })))
   * ) // => Result.succeed(O.some("Bolt"))
   * ```
   */
  <Row>(column: ReadColumn, row: Row): (metadata: Metadata<Row>) => EditValue
  /**
   * Data-first: the metadata, the column and the row.
   *
   * **Example** (A text the editor opens on)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { rowValueOf } from "@inventory/data-table/EditReading.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * Result.map(metadata, (found) =>
   *   rowValueOf(found, { property: found.properties.name, label: "Name" }, { sku: "A-1", name: "Bolt" })
   * ) // => Result.succeed(EditValue.cases.String.make({ value: "Bolt" }))
   * ```
   */
  <Row>(metadata: Metadata<Row>, column: ReadColumn, row: Row): EditValue
} = dual(3, <Row>(metadata: Metadata<Row>, column: ReadColumn, row: Row): EditValue => {
  const reader = A.findFirst(metadata.ordered, (property) => property.name === column.property.name)
  return reader.pipe(
    O.flatMap((property) => property.value(row)),
    O.match({
      onNone: () => EditValue.cases.Blank.make({}),
      // A value of the column's own data type, or one that is not, shown as written.
      onSome: (value) =>
        editValueOf(column.property.definition.dataType.type, value).pipe(
          Result.fromOption(() => EditValue.cases.NotOwn.make({ shown: String(value) })),
          Result.merge
        )
    })
  )
})

/**
 * The value an edit holds, as the table holds it: none for a blank, and for a value not of the column's own.
 *
 * @category converting
 */
export const heldOf: (value: EditValue) => O.Option<unknown> = EditValue.match({
  Blank: () => O.none(),
  NotOwn: () => O.none(),
  Boolean: ({ value }) => O.some(value),
  Integer: ({ value }) => O.some(value),
  Decimal: ({ value }) => O.some(value),
  String: ({ value }) => O.some(value),
  Date: ({ value }) => O.some(value)
})

// Every level writes a blank as an empty box and a value not of the column's own as the words its cell said, so the
// editor opens on what the person saw.
const shownBy =
  (own: (value: unknown) => string) =>
  (value: EditValue): string =>
    EditValue.match(value, {
      Blank: () => "",
      NotOwn: ({ shown }) => shown,
      Boolean: ({ value: held }) => own(held),
      Integer: ({ value: held }) => own(held),
      Decimal: ({ value: held }) => own(held),
      String: ({ value: held }) => own(held),
      Date: ({ value: held }) => own(held)
    })

// An empty box reads as blank where the column may be empty, and is refused where it may not. A text is empty only
// when nothing is typed: its spaces are the person's (decision typed-text-is-trimmed-only-where-its-column-says).
const orBlank: {
  (
    read: (text: string) => Result.Result<EditValue, string>
  ): (column: ReadColumn) => (text: string) => Result.Result<EditValue, string>
  (
    column: ReadColumn,
    read: (text: string) => Result.Result<EditValue, string>
  ): (text: string) => Result.Result<EditValue, string>
} = dual(
  2,
  (
    column: ReadColumn,
    read: (text: string) => Result.Result<EditValue, string>
  ): ((text: string) => Result.Result<EditValue, string>) =>
    (text: string): Result.Result<EditValue, string> => {
      const kind = column.property.definition.dataType.type
      const empty = PropertyTypeKind.is.String(kind) ? Str.isEmpty(text) : isBlankText(text)
      return !empty
        ? read(text)
        : Presence.is.Required(column.property.definition.presence)
          ? Result.fail(emptySentence(column))
          : Result.succeed(EditValue.cases.Blank.make({}))
    }
)

const decodeDecimal = S.decodeUnknownOption(DecimalText)
const decodeDay = S.decodeUnknownOption(CalendarDay)

const showFloor = (held: unknown): string => (isValue.Decimal(held) ? formatPlainDecimal(held) : String(held))

/**
 * The floor's reading of a column, by its data type: what is typed read as the filter's boxes read it (`operandOf`,
 * so "4.50" keeps its digits and "21.5" is not a whole number), then held as the data type holds it; a text with a
 * list of values reads only one of them, and a text is kept as typed. A column of a type that does not edit refuses
 * everything typed.
 *
 * @category constructors
 */
export const floorReading = (column: ReadColumn): ColumnReading => {
  const definition = column.property.definition
  const unread = Result.fail(unreadSentence(column))
  const operand = (text: string) => Result.getSuccess(operandOf(column, text))
  const read = (text: string): Result.Result<EditValue, string> =>
    PropertyType.matchOrElse(
      definition.dataType,
      {
        String: () =>
          O.match(definition.options, {
            onNone: () => Result.succeed(EditValue.cases.String.make({ value: text })),
            onSome: (options) =>
              A.contains(options, text) ? Result.succeed(EditValue.cases.String.make({ value: text })) : unread
          }),
        Decimal: () =>
          operand(text).pipe(
            O.flatMap(decodeDecimal),
            O.match({
              onNone: () => unread,
              onSome: (value) => Result.succeed(EditValue.cases.Decimal.make({ value }))
            })
          ),
        Date: () =>
          operand(text).pipe(
            O.flatMap(decodeDay),
            O.match({
              onNone: () => unread,
              onSome: (value) => Result.succeed(EditValue.cases.Date.make({ value }))
            })
          )
      },
      ({ type }) =>
        operand(text).pipe(
          O.flatMap((value) => editValueOf(type, value)),
          O.match({
            onNone: () => unread,
            onSome: Result.succeed
          })
        )
    )
  return { read: orBlank(column, read), show: shownBy(showFloor) }
}

/**
 * A value type's reading of a column, where its owner says one: what is typed read by the owner's reader and refused
 * in the owner's sentence, naming the column.
 *
 * @category constructors
 */
export const valueTypeReading: {
  /**
   * Data-last: the owner's reading first, for a pipe from the column.
   *
   * **Example** (A blank is written as an empty box)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { valueTypeReading } from "@inventory/data-table/EditReading.rules"
   *
   * const column = { property: { name: "sku", definition: PropertyDefinition.make({ dataType: StringType.make({}) }) }, label: "Sku" }
   * const codes = {
   *   read: (text: string) => O.some(Str.toUpperCase(text)),
   *   show: (value: unknown) => String(value),
   *   unread: (label: string) => `${label} is not a code`
   * }
   * valueTypeReading(codes)(column).show(EditValue.cases.Blank.make({})) // => ""
   * ```
   */
  (reading: ValueReading<unknown>): (column: ReadColumn) => ColumnReading
  /**
   * Data-first: the column and the owner's reading.
   *
   * **Example** (The owner's reader reads what is typed)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as Str from "effect/String"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { valueTypeReading } from "@inventory/data-table/EditReading.rules"
   *
   * const column = { property: { name: "sku", definition: PropertyDefinition.make({ dataType: StringType.make({}) }) }, label: "Sku" }
   * const codes = {
   *   read: (text: string) => O.some(Str.toUpperCase(text)),
   *   show: (value: unknown) => String(value),
   *   unread: (label: string) => `${label} is not a code`
   * }
   * valueTypeReading(column, codes).read("abc") // => Result.succeed(EditValue.cases.String.make({ value: "ABC" }))
   * ```
   */
  (column: ReadColumn, reading: ValueReading<unknown>): ColumnReading
} = dual(2, (column: ReadColumn, reading: ValueReading<unknown>): ColumnReading => {
  const kind = column.property.definition.dataType.type
  const read = (text: string): Result.Result<EditValue, string> =>
    reading.read(text).pipe(
      O.flatMap((value) => editValueOf(kind, value)),
      O.match({
        onNone: () => Result.fail(reading.unread(column.label)),
        onSome: Result.succeed
      })
    )
  return { read: orBlank(column, read), show: shownBy((held) => reading.show(held)) }
})

const kitReading: {
  (column: ReadColumn): (kit: Kit) => O.Option<ColumnReading>
  (kit: Kit, column: ReadColumn): O.Option<ColumnReading>
} = dual(2, (kit: Kit, column: ReadColumn): O.Option<ColumnReading> =>
  column.property.definition.valueTypeApiName.pipe(
    O.flatMap((name) => HashMap.get(kit.valueTypes.known, name)),
    O.flatMap((type: ValueType<unknown, PropertyTypeKind>) => type.reading),
    O.map((reading) => valueTypeReading(column, reading))
  )
)

/**
 * The reading of a column's box: the column's own, where its table names one, else its value type's, where the owner
 * says one, else the floor's. One codec: decoding reads the box, encoding writes a value as the box shows it.
 *
 * @category constructors
 */
export const readingOf: {
  /**
   * Data-last: the column and its own reading first, for a pipe from the kit.
   *
   * **Example** (A required box left empty is refused)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { readingOf } from "@inventory/data-table/EditReading.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const reading = pipe(floorKit, readingOf({ property: quantity, label: "Quantity" }, O.none()))
   * Result.isFailure(S.decodeResult(reading)("")) // => true
   * ```
   */
  (column: ReadColumn, own: O.Option<ColumnReading>): (kit: Kit) => EditReading
  /**
   * Data-first: the kit, the column and its own reading.
   *
   * **Example** (The floor reads a whole number)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { readingOf } from "@inventory/data-table/EditReading.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const reading = readingOf(floorKit, { property: quantity, label: "Quantity" }, O.none())
   * S.decodeResult(reading)("12") // => Result.succeed(EditValue.cases.Integer.make({ value: 12 }))
   * ```
   */
  (kit: Kit, column: ReadColumn, own: O.Option<ColumnReading>): EditReading
} = dual(3, (kit: Kit, column: ReadColumn, own: O.Option<ColumnReading>): EditReading => {
  const codecOf = (reading: ColumnReading): EditReading =>
    fieldCodec(S.toType(EditValue))({ read: (text) => reading.read(text), show: (value) => reading.show(value) })
  // The column's own reading, else its value type's in the kit, else the floor its data type gives.
  return own.pipe(
    O.orElse(() => kitReading(kit, column)),
    O.match({ onNone: () => codecOf(floorReading(column)), onSome: codecOf })
  )
})

/**
 * A value as a column's box writes it through the column's reading, or `Unwritten` where that reading cannot write it
 * (a value of another type than the column reads).
 *
 * @category converting
 */
export const boxTextOf: {
  /**
   * Data-last: the value first, for writing it through each reading.
   *
   * **Example** (A blank is an empty box)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { boxTextOf, readingOf } from "@inventory/data-table/EditReading.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { BoxText } from "@inventory/data-table/values/BoxText.value"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const reading = readingOf(floorKit, { property: quantity, label: "Quantity" }, O.none())
   * boxTextOf(EditValue.cases.Blank.make({}))(reading) // => BoxText.cases.Written.make({ text: "" })
   * ```
   */
  (value: EditValue): (reading: EditReading) => BoxText
  /**
   * Data-first: the reading and the value.
   *
   * **Example** (Write a whole number in its box)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { boxTextOf, readingOf } from "@inventory/data-table/EditReading.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { BoxText } from "@inventory/data-table/values/BoxText.value"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const reading = readingOf(floorKit, { property: quantity, label: "Quantity" }, O.none())
   * boxTextOf(reading, EditValue.cases.Integer.make({ value: 12 })) // => BoxText.cases.Written.make({ text: "12" })
   * ```
   */
  (reading: EditReading, value: EditValue): BoxText
} = dual(2, (reading: EditReading, value: EditValue): BoxText =>
  Result.match(S.encodeResult(reading)(value), {
    onSuccess: (text) => BoxText.cases.Written.make({ text }),
    onFailure: () => BoxText.cases.Unwritten.make({})
  })
)

/**
 * The column's own reading, written once: from the value the reader gives to the edit's value, and back to the text.
 * Where `emptyReadsBlank`, a box left empty (or holding only spaces) reads blank before the reader sees it; otherwise
 * the reader is given it, and says what an empty box means for its column.
 *
 * @category constructors
 */
export const ownReading = <V>(reading: {
  readonly read: (text: string) => Result.Result<V, string>
  readonly show: (value: V) => string
  readonly as: (value: V) => EditValue
  readonly from: (value: EditValue) => O.Option<V>
  readonly emptyReadsBlank: boolean
}): ColumnReading => ({
  read: (text) =>
    reading.emptyReadsBlank && isBlankText(text)
      ? Result.succeed(EditValue.cases.Blank.make({}))
      : Result.map(reading.read(text), reading.as),
  show: (value) => O.match(reading.from(value), { onNone: () => shownBy(String)(value), onSome: reading.show })
})
