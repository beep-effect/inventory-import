/**
 * A table's metadata: the port's `ObjectType` as data, and beside it the same properties typed by the row. This
 * file holds the adapter half: from a row's struct schema, or from a paged query's row, to that metadata.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { SharedValueKind } from "@beep/table-schema/DataTypeValues"
import { ObjectTypeApiName, PropertyApiName } from "@beep/table-schema/Identifier"
import { ObjectType } from "@beep/table-schema/ObjectType"
import type { Presence } from "@beep/table-schema/Property"
import { PropertyDefinition } from "@beep/table-schema/Property"
import { scalarPropertyType } from "@beep/table-schema/PropertyBehavior"
import type { ColumnName } from "@beep/table-schema/TableAnnotations"
import type { DerivedProperty } from "@beep/table-schema/TableDefinition"
import { UntypedField, UntypedReason } from "@beep/table-schema/UntypedField.schema"
import type { DecodedValue } from "@beep/table-schema/ValueBehavior"
import { unsafeAssert } from "@beep/unsafe-assert"

import type { HeldField } from "./Classify.rules.ts"
import { classify, symbolKey } from "./Classify.rules.ts"
import type { Derived as DerivedProperties } from "./Derived.rules.ts"
import { defaultLabel } from "./Label.rules.ts"
import { ValueTypes } from "./ValueType.rules.ts"

/**
 * The names a table may name: the row's string keys, less an Opaque class's `brand`. A run-time row's are every
 * string.
 *
 * @category models
 */
export type { ColumnName } from "@beep/table-schema/TableAnnotations"
/**
 * The keys of a row that hold a symbol: an `S.Opaque` class's `brand`, which is a type and never a field.
 *
 * @category models
 */
export type { SymbolKeys } from "@beep/table-schema/TableAnnotations"

/**
 * The value a cell shows, absence removed: `Option<A>` gives `A`, `A | null | undefined` gives `A`.
 *
 * @category models
 */
export type Present<V> = V extends O.Option<infer Inner> ? Inner : Exclude<V, null | undefined>

/**
 * The row left when some fields are left out by name.
 *
 * @category models
 */
export type Without<Row, Omitted extends ColumnName<Row>> = [Omitted] extends [never] ? Row : Omit<Row, Omitted>

/**
 * A row of a table known only at run time: its values are raw, read through each property's guards.
 *
 * @category models
 */
export interface DynamicRow {
  readonly [name: string]: unknown
}

/**
 * One property as data: its name and the port's definition of it.
 *
 * @category models
 */
export interface PropertyDescription {
  readonly name: string
  readonly definition: PropertyDefinition
}

/**
 * How a property's value is read from a row, absence (a missing key, null, `None`) removed: as the row holds it
 * (`get`, typed by the row), and as the table reads it (`value`).
 *
 * **Details**
 *
 * The two differ only for a field whose value type reads what it holds (`ValueType.reading`): a catalog day held as
 * midnight UTC is a Day in `value`. Everything the table does with a value (draw it, sort, filter, facet, group, total,
 * search) reads `value`; an override's cell, which reads the row as it is held, receives `get`.
 *
 * @category models
 */
export interface PropertyReader<Row, A> extends PropertyDescription {
  /** The value as the row holds it. */
  readonly get: (row: Row) => O.Option<A>
  /** The value as the table reads it: what the row holds, read through the field's value type where that reads. */
  readonly value: (row: Row) => O.Option<unknown>
  /** Whether `value` reads through a value type, so the table's value is not the row's own. */
  readonly reads: boolean
}

/**
 * A property of a known row: its description, and its value typed by `Row[K]`.
 *
 * @category models
 */
export interface Property<Row, K extends ColumnName<Row>> extends PropertyReader<Row, Present<Row[K]>> {
  readonly name: K
}

// The primary key and the title property are both required options, typed by the row's names less the omitted ones, as
// the decision "key and title in the derive options" says.
/**
 * What the adapter needs besides the row: the port's primary key and title property, and the fields left out.
 *
 * @category models
 */
export interface DeriveOptions<Row, Omitted extends ColumnName<Row>> {
  readonly primaryKey: Exclude<ColumnName<Row>, Omitted>
  readonly titleProperty: Exclude<ColumnName<Row>, Omitted>
  /** Fields left out by name (decision refuse-naming-the-field): they are never read and never refused. */
  readonly omit?: ReadonlyArray<Omitted>
}

/**
 * A property written by hand in a spec: a scalar data type (an array or a struct needs a schema that says what it
 * holds) and a presence.
 *
 * @category models
 */
export interface PropertySpec {
  readonly dataType: SharedValueKind
  readonly presence: Presence
}

/**
 * The row a spec describes: the decoded value of each data type, an `Option` of it where the property may be absent.
 *
 * @category models
 */
export type RowOf<Properties extends { readonly [name: string]: PropertySpec }> = {
  readonly [K in keyof Properties]: Properties[K]["presence"] extends "Required"
    ? DecodedValue[Properties[K]["dataType"]]
    : O.Option<DecodedValue[Properties[K]["dataType"]]>
}

/**
 * Metadata written as a value, for a table that has no schema.
 *
 * @category models
 */
export interface Spec<Properties extends { readonly [name: string]: PropertySpec }> {
  readonly apiName: string
  readonly primaryKey: Extract<keyof Properties, string>
  readonly titleProperty: Extract<keyof Properties, string>
  readonly properties: Properties
}

// One field of a row: its name decoded as a property's, then its type classified; its words read from its key.
type ClassifiedField = readonly [PropertyApiName, PropertyDefinition, HeldField]

const field: {
  (
    signature: SchemaAST.PropertySignature,
    valueTypes: ValueTypes
  ): (name: string) => Result.Result<ClassifiedField, A.NonEmptyReadonlyArray<UntypedField>>
  (
    name: string,
    signature: SchemaAST.PropertySignature,
    valueTypes: ValueTypes
  ): Result.Result<ClassifiedField, A.NonEmptyReadonlyArray<UntypedField>>
} = dual(
  3,
  (
    name: string,
    signature: SchemaAST.PropertySignature,
    valueTypes: ValueTypes
  ): Result.Result<ClassifiedField, A.NonEmptyReadonlyArray<UntypedField>> =>
    O.match(decodePropertyName(name), {
      onNone: () =>
        Result.fail(A.of(UntypedField.make({ path: [name], reason: UntypedReason.cases.NotAName.make({ name }) }))),
      onSome: (apiName) =>
        Result.map(classify(signature.type, valueTypes, [name]), (classified) => {
          const words = keyAnnotations(signature)
          const definition = PropertyDefinition.make({
            dataType: classified.dataType,
            displayName: words.displayName,
            description: words.description,
            valueTypeApiName: classified.valueType,
            valueFormatting: classified.format,
            presence: SchemaAST.isOptional(signature.type) ? "Optional" : classified.presence,
            options: classified.options
          })
          return [apiName, definition, signature.type] as const
        })
    })
)

type Derived<Row> = Result.Result<Metadata<Row>, A.NonEmptyReadonlyArray<UntypedField>>

const refuse: {
  (reason: UntypedField["reason"]): <Row>(path: ReadonlyArray<string>) => Derived<Row>
  <Row>(path: ReadonlyArray<string>, reason: UntypedField["reason"]): Derived<Row>
} = dual(2, <Row>(path: ReadonlyArray<string>, reason: UntypedField["reason"]): Derived<Row> =>
  Result.fail(A.of(UntypedField.make({ path, reason })))
)

const decodePropertyName = S.decodeOption(PropertyApiName)
const decodeObjectName = S.decodeOption(ObjectTypeApiName)

// A field's key annotations: its title, when the schema gives one, is its label as written (decision
// a-fields-title-is-shown-as-written: "SKU" stays "SKU"); its description is the property's description.
const keyAnnotations = (signature: SchemaAST.PropertySignature) => {
  const annotations = O.fromUndefinedOr(signature.type.context?.annotations)
  const text = (key: "title" | "description") =>
    O.flatMap(annotations, (found) => {
      const value = found[key]
      return P.isString(value) ? O.some(value) : O.none()
    })
  return { displayName: text("title"), description: text("description") }
}

/**
 * Reads a raw field value as an `Option`, unwrapping `Option` and opening `Redacted` in the browser.
 *
 * @category getters
 */
export const presentValue = (raw: unknown): O.Option<unknown> =>
  O.map(O.isOption(raw) ? raw : P.isNullish(raw) ? O.none() : O.some(raw), (value) =>
    Redacted.isRedacted(value) ? Redacted.value(value) : value
  )

/**
 * How the table reads each value a property holds: through the reading of the value type its definition names, found
 * by that value type's identity (the identifier on the field's schema, never the field's name). The one place a held
 * value becomes the table's value. A value the reading refuses is kept as held, so the table's guards say it is not
 * of the column's data type (a cell's `Mismatch`) rather than hiding it as blank.
 */
const readingOf =
  (valueTypes: ValueTypes) =>
  (definition: PropertyDefinition): O.Option<(held: unknown) => unknown> =>
    definition.valueTypeApiName.pipe(
      O.flatMap((name) => HashMap.get(valueTypes.known, name)),
      O.flatMap((type) => type.read),
      // Read, or refused and kept as held: either is the table's value, which its guards then judge.
      O.map(
        (read) => (held: unknown) =>
          read(held).pipe(
            Result.fromOption(() => held),
            Result.merge
          )
      )
    )

/**
 * Table metadata: the port's `ObjectType` (data), and beside it the same properties typed by the row, so a column
 * the row does not have is a compile error. `Property.get` takes `Row`, so `Metadata<Row>` is invariant in `Row`:
 * one row's metadata is never another row's. Made only by its static constructors.
 *
 * @category models
 */
export class Metadata<Row> {
  readonly #metadata = "Metadata"
  readonly objectType: ObjectType
  readonly properties: { readonly [K in ColumnName<Row>]: Property<Row, K> }
  /** The same properties in the object type's order, read with their values as `unknown`. */
  readonly ordered: ReadonlyArray<PropertyReader<Row, unknown>>
  /** The value types the properties were matched against: their readings, kept for the properties added later. */
  readonly valueTypes: ValueTypes
  /** The computations applied to the table's rows, in the order they were added. */
  readonly derived: ReadonlyArray<DerivedProperty>
  /** The decoded representation of fields whose held shape is declared. */
  readonly held: Readonly<Record<PropertyApiName, HeldField>>
  private constructor(
    objectType: ObjectType,
    properties: { readonly [K in ColumnName<Row>]: Property<Row, K> },
    ordered: ReadonlyArray<PropertyReader<Row, unknown>>,
    valueTypes: ValueTypes,
    derived: ReadonlyArray<DerivedProperty>,
    held: Readonly<Record<PropertyApiName, HeldField>>
  ) {
    this.objectType = objectType
    this.properties = properties
    this.ordered = ordered
    this.valueTypes = valueTypes
    this.derived = derived
    this.held = held
  }

  /** Whether a value is a `Metadata` made here. */
  static readonly is = (input: unknown): input is Metadata<unknown> => P.isReadonlyObject(input) && #metadata in input

  /**
   * The one cast of the design. The properties are built from the `ObjectType`'s names, and each reads `row[name]`
   * through `present`, so `Property<Row, K>.get` returns `Present<Row[K]>` exactly when the names are the row's own
   * keys. The checker cannot see that link: `fromSchema` keeps it by reading the names from the same schema whose
   * `Type` is `Row`, and tests hold it (the names equal the schema's fields; every sample row is drawn). Each also
   * reads its value as the table does, through its value type's reading where it has one (`readingOf`).
   */
  private static readonly unsafeOf: {
    (
      valueTypes: ValueTypes,
      derived: ReadonlyArray<DerivedProperty>,
      held: Readonly<Record<PropertyApiName, HeldField>>
    ): <Row>(objectType: ObjectType) => Metadata<Row>
    <Row>(
      objectType: ObjectType,
      valueTypes: ValueTypes,
      derived: ReadonlyArray<DerivedProperty>,
      held: Readonly<Record<PropertyApiName, HeldField>>
    ): Metadata<Row>
  } = dual(
    4,
    <Row>(
      objectType: ObjectType,
      valueTypes: ValueTypes,
      derived: ReadonlyArray<DerivedProperty>,
      held: Readonly<Record<PropertyApiName, HeldField>>
    ): Metadata<Row> => {
      const read = readingOf(valueTypes)
      const ordered = A.map(R.toEntries(objectType.properties), ([name, definition]): PropertyReader<Row, unknown> => {
        const get = (row: Row) => presentValue(P.hasProperty(row, name) ? row[name] : undefined)
        const reading = read(definition)
        // A property its value type does not read keeps its values as held.
        const value = (row: Row) =>
          O.match(reading, { onNone: () => get(row), onSome: (readValue) => O.map(get(row), readValue) })
        return { name, definition, get, value, reads: O.isSome(reading) }
      })
      const properties = R.fromEntries(A.map(ordered, (reader) => [reader.name, reader] as const))
      return new Metadata<Row>(
        objectType,
        unsafeAssert<Metadata<Row>["properties"]>(
          properties,
          "produces `Present<Row[K]>` so each column has the type of its row's field"
        ),
        ordered,
        valueTypes,
        derived,
        held
      )
    }
  )

  /**
   * Derives a known row's metadata from its struct schema, on the decoded side. Returns the metadata of every field
   * not left out, or every field it refused, by path. Never a guess. The options are typed by the row: data-first reads
   * the row before them, and data-last needs the row's schema named as a type argument.
   */
  static readonly fromSchema: {
    /**
     * Data-last: the value types and the options first, with the row's schema named as a type argument, for a pipe from the schema.
     *
     * **Example** (A row of two text fields)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     * import { Metadata } from "@inventory/data-table/Metadata.rules"
     * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
     *
     * const Item = S.Struct({ sku: S.String, name: S.String })
     * const derive = Metadata.fromSchema<typeof Item>(ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
     * pipe(Item, derive, Result.isSuccess) // => true
     * ```
     */
    <Sch extends S.Top & { readonly fields: S.Struct.Fields }, const Omitted extends ColumnName<Sch["Type"]> = never>(
      valueTypes: ValueTypes,
      options: DeriveOptions<Sch["Type"], Omitted>
    ): (row: Sch) => Result.Result<Metadata<Without<Sch["Type"], Omitted>>, A.NonEmptyReadonlyArray<UntypedField>>
    /**
     * Data-first: the row's schema, the value types and the options.
     *
     * **Example** (Every field becomes a property)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     * import { Metadata } from "@inventory/data-table/Metadata.rules"
     * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
     *
     * const Item = S.Struct({ sku: S.String, name: S.String })
     * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
     * Result.map(metadata, (found) => found.ordered.length) // => Result.succeed(2)
     * ```
     */
    <Sch extends S.Top & { readonly fields: S.Struct.Fields }, const Omitted extends ColumnName<Sch["Type"]> = never>(
      row: Sch,
      valueTypes: ValueTypes,
      options: DeriveOptions<Sch["Type"], Omitted>
    ): Result.Result<Metadata<Without<Sch["Type"], Omitted>>, A.NonEmptyReadonlyArray<UntypedField>>
  } = dual(
    3,
    <Sch extends S.Top & { readonly fields: S.Struct.Fields }, const Omitted extends ColumnName<Sch["Type"]> = never>(
      row: Sch,
      valueTypes: ValueTypes,
      options: DeriveOptions<Sch["Type"], Omitted>
    ): Result.Result<Metadata<Without<Sch["Type"], Omitted>>, A.NonEmptyReadonlyArray<UntypedField>> =>
      Metadata.fromAst<Without<Sch["Type"], Omitted>>(row.ast, valueTypes, options)
  )

  /**
   * Derives the metadata of a paged query's row: its `success` schema, read as {@link Metadata.fromSchema} reads a
   * row. A query that is not paged does not compile; one with no `success` is refused `NotARow`.
   */
  static readonly fromQuery: {
    /**
     * Data-last: the value types and the options first, the row's schema named, for a call on the query.
     *
     * **Example** (Read the row of a paged query)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     * import { Metadata } from "@inventory/data-table/Metadata.rules"
     * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
     *
     * const Item = S.Struct({ sku: S.String, name: S.String, unit: S.String })
     * const read = Metadata.fromQuery<typeof Item>(ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
     * Result.map(read({ definition: { paged: true, success: Item } }), (found) => found.ordered.length) // => Result.succeed(3)
     * ```
     */
    <Sch extends S.Top & { readonly fields: S.Struct.Fields }, const Omitted extends ColumnName<Sch["Type"]> = never>(
      valueTypes: ValueTypes,
      options: DeriveOptions<Sch["Type"], Omitted>
    ): (query: {
      readonly definition: { readonly paged?: true; readonly success?: Sch }
    }) => Result.Result<Metadata<Without<Sch["Type"], Omitted>>, A.NonEmptyReadonlyArray<UntypedField>>
    /**
     * Data-first: the query, the value types and the options.
     *
     * **Example** (Each field of the success schema is a column)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     * import { Metadata } from "@inventory/data-table/Metadata.rules"
     * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
     *
     * const Item = S.Struct({ sku: S.String, name: S.String })
     * const metadata = Metadata.fromQuery({ definition: { paged: true, success: Item } }, ValueTypes.empty, {
     *   primaryKey: "sku",
     *   titleProperty: "name"
     * })
     * Result.map(metadata, (found) => found.ordered.length) // => Result.succeed(2)
     * ```
     */
    <Sch extends S.Top & { readonly fields: S.Struct.Fields }, const Omitted extends ColumnName<Sch["Type"]> = never>(
      query: { readonly definition: { readonly paged?: true; readonly success?: Sch } },
      valueTypes: ValueTypes,
      options: DeriveOptions<Sch["Type"], Omitted>
    ): Result.Result<Metadata<Without<Sch["Type"], Omitted>>, A.NonEmptyReadonlyArray<UntypedField>>
  } = dual(
    3,
    <Sch extends S.Top & { readonly fields: S.Struct.Fields }, const Omitted extends ColumnName<Sch["Type"]> = never>(
      query: { readonly definition: { readonly paged?: true; readonly success?: Sch } },
      valueTypes: ValueTypes,
      options: DeriveOptions<Sch["Type"], Omitted>
    ): Result.Result<Metadata<Without<Sch["Type"], Omitted>>, A.NonEmptyReadonlyArray<UntypedField>> =>
      O.match(O.fromUndefinedOr(query.definition.success), {
        onNone: () => refuse([], UntypedReason.cases.NotARow.make({})),
        onSome: (success) => Metadata.fromAst<Without<Sch["Type"], Omitted>>(success.ast, valueTypes, options)
      })
  )

  /**
   * Metadata written as a value, its row type read from the data types. The names are checked by the compiler; the
   * primary key's data type is not.
   *
   * **Gotchas**
   *
   * `ObjectType.make` runs the port's key checks and throws when the primary key's data type cannot identify a row
   * (a `Decimal` or `Float` key). A spec is written by hand, so that is a mistake in the code, not in data.
   */
  static fromSpec<const Properties extends { readonly [name: string]: PropertySpec }>(
    spec: Spec<Properties>
  ): Metadata<RowOf<Properties>> {
    return Metadata.unsafeOf<RowOf<Properties>>(
      ObjectType.make({
        apiName: ObjectTypeApiName.make(spec.apiName),
        displayName: defaultLabel(spec.apiName),
        primaryKey: PropertyApiName.make(spec.primaryKey),
        titleProperty: PropertyApiName.make(spec.titleProperty),
        properties: R.fromEntries(
          A.map(
            R.toEntries(spec.properties),
            ([name, property]) =>
              [
                PropertyApiName.make(name),
                PropertyDefinition.make({
                  dataType: scalarPropertyType(property.dataType),
                  presence: property.presence
                })
              ] as const
          )
        )
      }),
      ValueTypes.empty,
      [],
      R.fromEntries(
        A.map(
          R.toEntries(spec.properties),
          ([name, property]) =>
            [PropertyApiName.make(name), property.presence === "Required" ? "Plain" : "Option"] as const
        )
      )
    )
  }

  /**
   * The metadata with a table's derived properties added after its stored ones: each a property of its declared data
   * type and presence, read from the row by its name, as a stored one is (decision a-table-may-add-a-derived-property).
   * The rows are given their values where they are held (`Derived.row`). A derived name that is already a field of the
   * row does not compile.
   */
  static readonly withDerived: {
    /**
     * Data-last: the derived properties first, for a pipe from the metadata.
     *
     * **Example** (A derived property is one more column)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     * import type { Derived } from "@inventory/data-table/Derived.rules"
     * import { Metadata } from "@inventory/data-table/Metadata.rules"
     * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
     *
     * const Item = S.Struct({ sku: S.String, name: S.String, quantity: S.Finite })
     * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
     * const properties = { inStock: { dataType: "Boolean", presence: "Required" } } as const
     * const inStock: Derived<{ readonly quantity: number }, typeof properties> = {
     *   properties,
     *   entries: [],
     *   reads: ["quantity"],
     *   row: (source) => ({ ...source, inStock: source.quantity > 0 })
     * }
     * const withStock = Result.map(metadata, (found) => pipe(found, Metadata.withDerived(inStock)))
     * Result.map(withStock, (found) => found.ordered.length) // => Result.succeed(4)
     * ```
     */
    <Row, Source, const Properties extends { readonly [name: string]: PropertySpec }>(
      derived: DerivedProperties<Source, Properties> &
        ([Extract<keyof Properties, ColumnName<Row>>] extends [never]
          ? unknown
          : { readonly nameTaken: Extract<keyof Properties, ColumnName<Row>> })
    ): (metadata: Metadata<Row>) => Metadata<Row & RowOf<Properties>>
    /**
     * Data-first: the metadata and the derived properties.
     *
     * **Example** (The derived column comes after the stored ones)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     * import type { Derived } from "@inventory/data-table/Derived.rules"
     * import { Metadata } from "@inventory/data-table/Metadata.rules"
     * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
     *
     * const Item = S.Struct({ sku: S.String, name: S.String, quantity: S.Finite })
     * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
     * const properties = { inStock: { dataType: "Boolean", presence: "Required" } } as const
     * const inStock: Derived<{ readonly quantity: number }, typeof properties> = {
     *   properties,
     *   entries: [],
     *   reads: ["quantity"],
     *   row: (source) => ({ ...source, inStock: source.quantity > 0 })
     * }
     * pipe(
     *   metadata,
     *   Result.getSuccess,
     *   O.map((found) => Metadata.withDerived(found, inStock)),
     *   O.flatMap((found) => A.last(found.ordered)),
     *   O.map((reader) => reader.name)
     * ) // => O.some("inStock")
     * ```
     */
    <Row, Source, const Properties extends { readonly [name: string]: PropertySpec }>(
      metadata: Metadata<Row>,
      derived: DerivedProperties<Source, Properties> &
        ([Extract<keyof Properties, ColumnName<Row>>] extends [never]
          ? unknown
          : { readonly nameTaken: Extract<keyof Properties, ColumnName<Row>> })
    ): Metadata<Row & RowOf<Properties>>
  } = dual(
    2,
    <Row, Source, const Properties extends { readonly [name: string]: PropertySpec }>(
      metadata: Metadata<Row>,
      derived: DerivedProperties<Source, Properties> &
        ([Extract<keyof Properties, ColumnName<Row>>] extends [never]
          ? unknown
          : { readonly nameTaken: Extract<keyof Properties, ColumnName<Row>> })
    ): Metadata<Row & RowOf<Properties>> => {
      const added = R.fromEntries(
        A.map(
          R.toEntries(derived.properties),
          ([name, property]) =>
            [
              PropertyApiName.make(name),
              PropertyDefinition.make({ dataType: scalarPropertyType(property.dataType), presence: property.presence })
            ] as const
        )
      )
      return Metadata.unsafeOf<Row & RowOf<Properties>>(
        ObjectType.make(
          Struct.assign(metadata.objectType, { properties: { ...metadata.objectType.properties, ...added } })
        ),
        metadata.valueTypes,
        A.appendAll(metadata.derived, derived.entries),
        {
          ...metadata.held,
          ...R.map(added, (property): HeldField => (property.presence === "Required" ? "Plain" : "Option"))
        }
      )
    }
  )

  /**
   * The metadata of an object type known only at run time: its row's values are raw, read through the guards, and
   * through the reading of a value type the given ones name (none by default).
   */
  static readonly fromObjectType: {
    (objectType: ObjectType): Metadata<DynamicRow>
    (objectType: ObjectType, valueTypes: ValueTypes): Metadata<DynamicRow>
  } = (objectType: ObjectType, valueTypes?: ValueTypes): Metadata<DynamicRow> =>
    O.match(O.fromUndefinedOr(valueTypes), {
      onNone: () => Metadata.unsafeOf<DynamicRow>(objectType, ValueTypes.empty, [], {}),
      onSome: (given) => Metadata.unsafeOf<DynamicRow>(objectType, given, [], {})
    })

  private static readonly fromAst: {
    (
      valueTypes: ValueTypes,
      options: {
        readonly primaryKey: string
        readonly titleProperty: string
        readonly omit?: ReadonlyArray<string>
      }
    ): <Row>(rowAst: SchemaAST.AST) => Derived<Row>
    <Row>(
      rowAst: SchemaAST.AST,
      valueTypes: ValueTypes,
      options: {
        readonly primaryKey: string
        readonly titleProperty: string
        readonly omit?: ReadonlyArray<string>
      }
    ): Derived<Row>
  } = dual(
    3,
    <Row>(
      rowAst: SchemaAST.AST,
      valueTypes: ValueTypes,
      options: {
        readonly primaryKey: string
        readonly titleProperty: string
        readonly omit?: ReadonlyArray<string>
      }
    ): Derived<Row> => {
      const ast = SchemaAST.toType(rowAst)
      if (!SchemaAST.isObjects(ast)) {
        return refuse([], UntypedReason.cases.NotARow.make({}))
      }
      const omitted = (name: string): boolean => O.exists(O.fromUndefinedOr(options.omit), A.contains(name))
      const results = A.flatMap(
        ast.propertySignatures,
        (signature): ReadonlyArray<Result.Result<ClassifiedField, A.NonEmptyReadonlyArray<UntypedField>>> =>
          P.isSymbol(signature.name)
            ? [symbolKey(signature.name, [])]
            : P.isString(signature.name) && !omitted(signature.name)
              ? [field(signature.name, signature, valueTypes)]
              : []
      )
      const refused = A.flatten(A.getFailures(results))
      if (A.isReadonlyArrayNonEmpty(refused)) {
        return Result.fail(refused)
      }
      const fields = A.getSuccesses(results)
      const properties = R.fromEntries(A.map(fields, ([name, definition]) => [name, definition] as const))
      const held = R.fromEntries(A.map(fields, ([name, , representation]) => [name, representation] as const))
      // The row's name from its schema's identifier; a schema with none names its row "Row".
      const identified = O.fromUndefinedOr(SchemaAST.resolveIdentifier(ast)).pipe(O.flatMap(decodeObjectName))
      return pipe(
        O.all({
          primaryKey: O.filter(decodePropertyName(options.primaryKey), (name) => R.has(properties, name)),
          titleProperty: O.filter(decodePropertyName(options.titleProperty), (name) => R.has(properties, name))
        }),
        O.flatMap(({ primaryKey, titleProperty }) => {
          const named = (apiName: ObjectTypeApiName) =>
            ObjectType.makeOption({
              apiName,
              // An identifier is `<package>/<Name>`: its last part names the row.
              displayName: defaultLabel(pipe(apiName, Str.split("/"), A.lastNonEmpty)),
              primaryKey,
              titleProperty,
              properties
            })
          return O.match(identified, { onNone: () => named(ObjectTypeApiName.make("Row")), onSome: named })
        }),
        O.match({
          // The names are typed by the row's type, which can hold a name the schema has no field of (a getter): each
          // name is checked here, the title first, and a key that is a field fails only on its type.
          onNone: () => {
            const fieldOf = (name: string) => O.flatMap(decodePropertyName(name), (key) => R.get(properties, key))
            return O.isNone(fieldOf(options.titleProperty))
              ? refuse<Row>([options.titleProperty], UntypedReason.cases.NotAField.make({}))
              : O.match(fieldOf(options.primaryKey), {
                  onNone: () => refuse<Row>([options.primaryKey], UntypedReason.cases.NotAField.make({})),
                  onSome: (definition) =>
                    refuse<Row>(
                      [options.primaryKey],
                      UntypedReason.cases.NotAPrimaryKey.make({ found: definition.dataType.type })
                    )
                })
          },
          onSome: (objectType) => Result.succeed(Metadata.unsafeOf<Row>(objectType, valueTypes, [], held))
        })
      )
    }
  )
}
