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
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { SharedValueKind } from "../core/DataType/DataType.values.ts"
import { ObjectTypeApiName, PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { ObjectType } from "../core/ObjectType/ObjectType.model.ts"
import { scalarPropertyType } from "../core/Property/Property.behavior.ts"
import type { Presence } from "../core/Property/Property.model.ts"
import { PropertyDefinition } from "../core/Property/Property.model.ts"
import type { DecodedValue } from "../core/Value/Value.behavior.ts"
import type { HeldField } from "./Classify.rules.ts"
import { classify, symbolKey } from "./Classify.rules.ts"
import type { Derived as DerivedProperties } from "./Derived.ts"
import { defaultLabel } from "./Label.rules.ts"
import type { DerivedProperty } from "./TableDefinition.ts"
import { UntypedField, UntypedReason } from "./UntypedField.schema.ts"
import { ValueTypes } from "./ValueType.ts"

/**
 * The keys of a row that hold a symbol: an `S.Opaque` class's `brand`, which is a type and never a field.
 *
 * @category type-level
 */
export type SymbolKeys<Row> = { readonly [K in keyof Row]-?: Row[K] extends symbol ? K : never }[keyof Row]

/**
 * The names a table may name: the row's string keys, less an Opaque class's `brand`. Written over the decoded row,
 * not the schema's fields, so an unknown name's error lists the real names. A run-time row's are every string.
 *
 * @category type-level
 */
export type ColumnName<Row> = Exclude<Extract<keyof Row, string>, SymbolKeys<Row>>

/**
 * The value a cell shows, absence removed: `Option<A>` gives `A`, `A | null | undefined` gives `A`.
 *
 * @category type-level
 */
export type Present<V> = V extends O.Option<infer Inner> ? Inner : Exclude<V, null | undefined>

/**
 * The row left when some fields are left out by name.
 *
 * @category type-level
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
 * @category type-level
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
          const words = wordsOfKey(signature)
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
const wordsOfKey = (signature: SchemaAST.PropertySignature) => {
  const annotations = O.fromUndefinedOr(signature.type.context?.annotations)
  const text = (key: "title" | "description") =>
    O.flatMap(annotations, (found) => {
      const value = found[key]
      return P.isString(value) ? O.some(value) : O.none()
    })
  return { displayName: text("title"), description: text("description") }
}

function present<Value>(raw: Value): O.Option<Present<Value>>
function present(raw: unknown): O.Option<unknown> {
  return O.isOption(raw) ? raw : P.isNullish(raw) ? O.none() : O.some(raw)
}

/**
 * How the table reads each value a property holds: through the reading of the value type its definition names, found
 * by that value type's identity (the identifier on the field's schema, never the field's name). The one place a held
 * value becomes the table's value. A value the reading refuses is kept as held, so the table's guards say it is not
 * of the column's data type (a cell's `Mismatch`) rather than hiding it as blank.
 */
const readingOf =
  (valueTypes: ValueTypes) =>
  (definition: PropertyDefinition): O.Option<(held: unknown) => O.Option<unknown>> =>
    definition.valueTypeApiName.pipe(
      O.flatMap((name) => HashMap.get(valueTypes.known, name)),
      O.flatMap((type) => type.read)
    )

/**
 * Table metadata: the port's `ObjectType` (data), and beside it the same properties typed by the row, so a column
 * the row does not have is a compile error. `Property.get` takes `Row`, so `Metadata<Row>` is invariant in `Row`:
 * one row's metadata is never another row's. Made only by its static constructors.
 *
 * @category models
 */
export class Metadata<Row> {
  #metadata() {
    // Its presence identifies instances in the static guard.
  }
  readonly objectType: ObjectType
  readonly properties: R.ReadonlyRecord<string, PropertyReader<Row, unknown>>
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
    properties: R.ReadonlyRecord<string, PropertyReader<Row, unknown>>,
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

  /** Read a named property with its value type linked to the supplied key. */
  property<Key extends ColumnName<Row>>(name: Key): Property<Row, Key> {
    const reader = O.getOrThrowWith(R.get(this.properties, name), () => new Error(`No metadata for property ${name}`))
    return { ...reader, name, get: (row) => present(row[name]) }
  }

  /** Build the dynamic property table in the order declared by its object type. */
  private static fromProperties<Row>({
    objectType,
    valueTypes,
    derived,
    held
  }: {
    readonly objectType: ObjectType
    readonly valueTypes: ValueTypes
    readonly derived: ReadonlyArray<DerivedProperty>
    readonly held: Readonly<Record<PropertyApiName, HeldField>>
  }): Metadata<Row> {
    const read = readingOf(valueTypes)
    const ordered = A.map(R.toEntries(objectType.properties), ([name, definition]): PropertyReader<Row, unknown> => {
      const get = (row: Row) => present(P.hasProperty(row, name) ? row[name] : undefined)
      const reading = read(definition)
      return {
        name,
        definition,
        get,
        value: (row) => {
          const stored = get(row)
          return reading.pipe(
            O.flatMap((decode) => O.flatMap(stored, decode)),
            O.orElse(() => stored)
          )
        },
        reads: O.isSome(reading)
      }
    })
    const properties = R.fromEntries(A.map(ordered, (reader) => [reader.name, reader] as const))
    return new Metadata<Row>(objectType, properties, ordered, valueTypes, derived, held)
  }

  /**
   * Derives a known row's metadata from its struct schema, on the decoded side. Returns the metadata of every field
   * not left out, or every field it refused, by path. Never a guess. The options are typed by the row.
   */
  static readonly fromSchema: {
    <Sch extends S.Top & { readonly fields: S.Struct.Fields }, const Omitted extends ColumnName<Sch["Type"]> = never>(
      valueTypes: ValueTypes,
      options: DeriveOptions<Sch["Type"], Omitted>
    ): (row: Sch) => Result.Result<Metadata<Without<Sch["Type"], Omitted>>, A.NonEmptyReadonlyArray<UntypedField>>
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
    <Sch extends S.Top & { readonly fields: S.Struct.Fields }, const Omitted extends ColumnName<Sch["Type"]> = never>(
      valueTypes: ValueTypes,
      options: DeriveOptions<Sch["Type"], Omitted>
    ): (query: {
      readonly definition: { readonly paged?: true; readonly success?: Sch }
    }) => Result.Result<Metadata<Without<Sch["Type"], Omitted>>, A.NonEmptyReadonlyArray<UntypedField>>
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
    return Metadata.fromProperties<RowOf<Properties>>({
      objectType: ObjectType.make({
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
      valueTypes: ValueTypes.empty,
      derived: [],
      held: R.fromEntries(
        A.map(
          R.toEntries(spec.properties),
          ([name, property]) =>
            [PropertyApiName.make(name), property.presence === "Required" ? "Plain" : "Option"] as const
        )
      )
    })
  }

  /**
   * The metadata with a table's derived properties added after its stored ones: each a property of its declared data
   * type and presence, read from the row by its name, as a stored one is (decision a-table-may-add-a-derived-property).
   * The rows are given their values where they are held (`Derived.row`). A derived name that is already a field of the
   * row does not compile.
   */
  static readonly withDerived: {
    <Row, Source, const Properties extends { readonly [name: string]: PropertySpec }>(
      derived: DerivedProperties<Source, Properties> &
        ([Extract<keyof Properties, ColumnName<Row>>] extends [never]
          ? unknown
          : { readonly nameTaken: Extract<keyof Properties, ColumnName<Row>> })
    ): (metadata: Metadata<Row>) => Metadata<Row & RowOf<Properties>>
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
      return Metadata.fromProperties<Row & RowOf<Properties>>({
        objectType: ObjectType.make(
          Struct.assign(metadata.objectType, {
            properties: { ...metadata.objectType.properties, ...added }
          })
        ),
        valueTypes: metadata.valueTypes,
        derived: A.appendAll(metadata.derived, derived.entries),
        held: {
          ...metadata.held,
          ...R.map(added, (property): HeldField => (property.presence === "Required" ? "Plain" : "Option"))
        }
      })
    }
  )

  /**
   * The metadata of an object type known only at run time: its row's values are raw, read through the guards, and
   * through the reading of a value type the given ones name (none by default).
   */
  static readonly fromObjectType: {
    (valueTypes: ValueTypes): (objectType: ObjectType) => Metadata<DynamicRow>
    (objectType: ObjectType, valueTypes?: ValueTypes): Metadata<DynamicRow>
  } = dual(
    (args) => args.length >= 2 || S.is(ObjectType)(args[0]),
    (objectType: ObjectType, valueTypes?: ValueTypes): Metadata<DynamicRow> =>
      O.match(O.fromUndefinedOr(valueTypes), {
        onNone: () =>
          Metadata.fromProperties<DynamicRow>({ objectType, valueTypes: ValueTypes.empty, derived: [], held: {} }),
        onSome: (known) => Metadata.fromProperties<DynamicRow>({ objectType, valueTypes: known, derived: [], held: {} })
      })
  )

  private static readonly fromAst: {
    <Row>(
      valueTypes: ValueTypes,
      options: {
        readonly primaryKey: string
        readonly titleProperty: string
        readonly omit?: ReadonlyArray<string>
      }
    ): (rowAst: SchemaAST.AST) => Derived<Row>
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
      const omitted = O.fromUndefinedOr(options.omit)
      const leavesOut = (name: string) => O.exists(omitted, (names) => A.contains(names, name))
      const results = A.flatMap(
        ast.propertySignatures,
        (signature): ReadonlyArray<Result.Result<ClassifiedField, A.NonEmptyReadonlyArray<UntypedField>>> =>
          P.isSymbol(signature.name)
            ? [symbolKey(signature.name, [])]
            : P.isString(signature.name) && !leavesOut(signature.name)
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
      const name = O.flatMap(O.fromUndefinedOr(SchemaAST.resolveIdentifier(ast)), decodeObjectName)
      return pipe(
        O.all({
          primaryKey: O.filter(decodePropertyName(options.primaryKey), (name) => R.has(properties, name)),
          titleProperty: O.filter(decodePropertyName(options.titleProperty), (name) => R.has(properties, name))
        }),
        O.flatMap(({ primaryKey, titleProperty }) => {
          const make = (apiName: ObjectTypeApiName): O.Option<ObjectType> =>
            ObjectType.makeOption({
              apiName,
              // An identifier is `<package>/<Name>`; its last part is the row name.
              displayName: defaultLabel(pipe(apiName, Str.split("/"), A.lastNonEmpty)),
              primaryKey,
              titleProperty,
              properties
            })
          return O.match(name, { onNone: () => make(ObjectTypeApiName.make("Row")), onSome: make })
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
          onSome: (objectType) =>
            Result.succeed(Metadata.fromProperties<Row>({ objectType, valueTypes, derived: [], held }))
        })
      )
    }
  )
}
