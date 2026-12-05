/**
 * Value types: a domain value (a cost, a SKU, a day) said once by the package that owns its schema, and the table of
 * them the adapter and a kit read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import { ValueTypeApiName } from "../core/Identifier/Identifier.model.ts"
import type { AdmittedValue } from "../core/Value/Value.behavior.ts"
import { maximumDecimalScale } from "../core/Value/Value.model.ts"
import type { ValueFormat } from "../core/ValueFormat/ValueFormat.model.ts"
import { $I } from "../internal/identity.ts"

/**
 * Refuses `any`: `S.Any` would satisfy every tag, and its cell could read anything.
 *
 * @category type-level
 */
export type NotAny<A> = 0 extends 1 & A ? "a value type's schema cannot be any" : unknown

type UnionToIntersection<U> = (U extends unknown ? (u: U) => void : never) extends (i: infer I) => void ? I : never

/**
 * Refuses a union of data types: a value type rests on one, so its entry's offers are bounded by one policy row. A
 * value type upcast to a wider data type (`ValueType<Sku, PropertyTypeKind>`) is refused here too, by `Kit.valueType`.
 *
 * @category type-level
 */
export type OneDataType<T> = [T] extends [UnionToIntersection<T>] ? unknown : "a value type rests on one data type"

/**
 * What an owner says of its value type besides the schema: the data type it rests on, and how it is written.
 *
 * @category models
 */
export interface ValueTypeOptions<T extends PropertyTypeKind> {
  readonly dataType: T
  readonly format?: ValueFormat
}

/**
 * How a value type's owner reads what a person types into a cell's box: the value, or none where the text is not one;
 * how a value is written in the box; and the sentence said of a text it does not read, naming the column.
 *
 * @category models
 */
export interface ValueReading<A> {
  read(text: string): O.Option<A>
  show(value: A): string
  unread(column: string): string
}

const decodeIdentity = S.decodeOption(ValueTypeApiName)

// The most decimals a value of a decimal schema may hold, read from the schema's own guard: the last number of decimals
// at which a value (2, 1.1, 1.01, ...) is still one of its values. None when it admits a value at the table's bound on a
// decimal's scale (it bounds none), when it refuses 2 (its guard says nothing of decimals this way), or for any other
// data type.
const decimalsOf: {
  (schema: S.Schema<unknown>): (dataType: PropertyTypeKind) => O.Option<number>
  (dataType: PropertyTypeKind, schema: S.Schema<unknown>): O.Option<number>
} = dual(2, (dataType: PropertyTypeKind, schema: S.Schema<unknown>): O.Option<number> => {
  if (dataType !== "Decimal") return O.none()
  const is = S.is(schema)
  const admits = (decimals: number): boolean => is(BigDecimal.make(10n ** BigInt(decimals) + 1n, decimals))
  return admits(maximumDecimalScale) || !admits(0)
    ? O.none()
    : A.findFirst(A.range(0, maximumDecimalScale), (decimals) => !admits(decimals + 1))
})

/**
 * A named value type: a schema, the data type it rests on, and its identity, read from the schema's `identifier`
 * annotation. `A extends AdmittedValue[T]` keeps the floor honest: a SKU may rest on `String`, never on `Integer`.
 *
 * **Gotchas**
 *
 * A bare `S.brand` leaves no identifier in the AST, so a branded schema becomes a value type only through an
 * identifier. A schema with none gives `identity: None`: {@link ValueTypes} lists it as `Unidentified`, and it never
 * matches a field.
 *
 * @category models
 */
export class ValueType<A, T extends PropertyTypeKind> {
  #valueType() {
    // Its presence identifies instances in the static guard.
  }
  readonly identity: O.Option<ValueTypeApiName>
  readonly dataType: T
  readonly schema: S.Schema<A>
  readonly format: O.Option<ValueFormat>
  /**
   * The most decimals a value of it may hold, read from its schema: a cost's, for one. `None` for a value type of
   * another data type than `Decimal`, and for a decimal whose schema bounds none.
   */
  readonly decimals: O.Option<number>
  /**
   * How a value a row holds is read as the table's value, for a value type made by {@link ValueType.reading}: the
   * codec's decoding, `None` where it refuses the held value. `None` for a value type whose schema's value is what the
   * row holds.
   */
  readonly read: O.Option<(held: unknown) => O.Option<A>>
  /**
   * How a table's value is written back as the row holds it, for a value type made by {@link ValueType.reading}: the
   * codec's encoding, `None` where it refuses the value (a value not of the type). `None` for a value type whose value
   * is what the row holds.
   */
  readonly write: O.Option<(value: unknown) => O.Option<unknown>>
  /** How a person's typing in a cell's box is read, where the owner says ({@link ValueType.withReading}). */
  readonly reading: O.Option<ValueReading<A>>
  private constructor(
    identity: O.Option<ValueTypeApiName>,
    dataType: T,
    schema: S.Schema<A>,
    format: O.Option<ValueFormat>,
    read: O.Option<(held: unknown) => O.Option<A>>,
    write: O.Option<(value: unknown) => O.Option<unknown>>,
    reading: O.Option<ValueReading<A>>
  ) {
    this.identity = identity
    this.dataType = dataType
    this.schema = schema
    this.format = format
    this.decimals = decimalsOf(dataType, schema)
    this.read = read
    this.write = write
    this.reading = reading
  }

  /** The same value type, with how a person's typing in a cell's box is read. */
  withReading(reading: ValueReading<A>): ValueType<A, T> {
    return new ValueType(this.identity, this.dataType, this.schema, this.format, this.read, this.write, O.some(reading))
  }

  /** Whether a value is a `ValueType` made by {@link ValueType.of}. */
  static readonly is = (input: unknown): input is ValueType<unknown, PropertyTypeKind> =>
    P.isReadonlyObject(input) && #valueType in input

  /** Names a value type: `ValueType.of(UnitCost, { dataType: "Decimal" })`, or in a pipe. */
  static readonly of: {
    <T extends PropertyTypeKind>(
      options: ValueTypeOptions<T> & OneDataType<NoInfer<T>>
    ): <A extends AdmittedValue[T]>(schema: S.Schema<A> & NotAny<A>) => ValueType<A, T>
    <A extends AdmittedValue[T], T extends PropertyTypeKind>(
      schema: S.Schema<A> & NotAny<A>,
      options: ValueTypeOptions<T> & OneDataType<NoInfer<T>>
    ): ValueType<A, T>
  } = dual(
    2,
    <A extends AdmittedValue[T], T extends PropertyTypeKind>(
      schema: S.Schema<A>,
      options: ValueTypeOptions<T>
    ): ValueType<A, T> =>
      new ValueType(
        O.flatMap(O.fromNullishOr(SchemaAST.resolveIdentifier(schema.ast)), decodeIdentity),
        options.dataType,
        schema,
        O.fromUndefinedOr(options.format),
        O.none(),
        O.none(),
        O.none()
      )
  )

  /**
   * Names a value type whose fields hold a value other than the table's: `codec` decodes what the row holds (its
   * encoded side) to the table's value (its decoded side, of the data type). The identity is read from the codec, so
   * it carries the identifier of the schema whose fields it reads; the adapter matches a field by that identifier and
   * reads each value the field holds through the codec (`Metadata`), and the table's guards check the decoded value.
   *
   * @example ValueType.reading(CatalogDay, { dataType: "Date" }) // a catalog day held as midnight UTC, read as a Day
   */
  static readonly reading: {
    <T extends PropertyTypeKind>(
      options: ValueTypeOptions<T> & OneDataType<NoInfer<T>>
    ): <A extends AdmittedValue[T], I>(codec: S.Codec<A, I> & NotAny<A>) => ValueType<A, T>
    <A extends AdmittedValue[T], I, T extends PropertyTypeKind>(
      codec: S.Codec<A, I> & NotAny<A>,
      options: ValueTypeOptions<T> & OneDataType<NoInfer<T>>
    ): ValueType<A, T>
  } = dual(
    2,
    <A extends AdmittedValue[T], I, T extends PropertyTypeKind>(
      codec: S.Codec<A, I>,
      options: ValueTypeOptions<T>
    ): ValueType<A, T> => {
      const decode = S.decodeUnknownOption(codec)
      const encode = S.encodeUnknownOption(codec)
      return new ValueType(
        O.flatMap(O.fromNullishOr(SchemaAST.resolveIdentifier(codec.ast)), decodeIdentity),
        options.dataType,
        S.toType(codec),
        O.fromUndefinedOr(options.format),
        O.some(decode),
        O.some(encode),
        O.none()
      )
    }
  )
}

/**
 * What {@link ValueTypes} or a kit could not take. A table of value types, and every kit, is tested to have none.
 *
 * @category models
 */
export const ValueTypeProblem = S.TaggedUnion({
  /** A value type whose schema has no identifier: it can never match a field. Give its schema an identifier. */
  Unidentified: {
    dataType: PropertyTypeKind.pipe(S.annotateKey({ description: "The data type the unnamed value type rests on" }))
  },
  /** A second value type with an identity already taken: the first stays. Rename one of the two. */
  DuplicateIdentity: {
    identity: ValueTypeApiName.pipe(S.annotateKey({ description: "The identity two value types share" }))
  },
  /** An entry offered what its data type's policy row forbids: those offers were dropped. Remove them from the entry. */
  OffersOutsidePolicy: {
    identity: ValueTypeApiName.pipe(
      S.OptionFromOptionalKey,
      S.annotateKey({ description: "The value type whose entry offered them, when it has an identity" })
    ),
    dataType: PropertyTypeKind.pipe(S.annotateKey({ description: "The data type whose policy row was read" })),
    offers: S.String.pipe(
      S.NonEmptyArray,
      S.annotateKey({ description: "The filter inputs, metrics and groupings dropped, in the entry's order" })
    )
  }
}).pipe($I.annotate("ValueTypeProblem", { description: "A value type the table of value types did not take." }))

/**
 * Runtime type of {@link ValueTypeProblem}.
 *
 * @category models
 */
export type ValueTypeProblem = typeof ValueTypeProblem.Type

/**
 * Each case of {@link ValueTypeProblem}, and its encoded value written out.
 *
 * @category type-level
 */
export declare namespace ValueTypeProblem {
  /** A value type with no identifier. */
  export type Unidentified = Extract<ValueTypeProblem, { readonly _tag: "Unidentified" }>
  export namespace Unidentified {
    export interface Encoded {
      readonly _tag: "Unidentified"
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /** A second value type of an identity already taken. */
  export type DuplicateIdentity = Extract<ValueTypeProblem, { readonly _tag: "DuplicateIdentity" }>
  export namespace DuplicateIdentity {
    export interface Encoded {
      readonly _tag: "DuplicateIdentity"
      readonly identity: ValueTypeApiName.Encoded
    }
  }
  /** An entry's offers its data type's policy row forbids. */
  export type OffersOutsidePolicy = Extract<ValueTypeProblem, { readonly _tag: "OffersOutsidePolicy" }>
  export namespace OffersOutsidePolicy {
    export interface Encoded {
      readonly _tag: "OffersOutsidePolicy"
      readonly identity?: ValueTypeApiName.Encoded
      readonly dataType: PropertyTypeKind.Encoded
      readonly offers: readonly [string, ...ReadonlyArray<string>]
    }
  }
  export type Encoded = Unidentified.Encoded | DuplicateIdentity.Encoded | OffersOutsidePolicy.Encoded
}

/**
 * The value types a table knows, by identity, and the ones it refused. A plain value, composed and passed in:
 * nothing is registered globally. The adapter matches a field's identifier against `known`.
 *
 * @category models
 */
export class ValueTypes {
  #valueTypes() {
    // Its presence identifies instances in the static guard.
  }
  readonly known: HashMap.HashMap<ValueTypeApiName, ValueType<unknown, PropertyTypeKind>>
  readonly problems: ReadonlyArray<ValueTypeProblem>
  private constructor(
    known: HashMap.HashMap<ValueTypeApiName, ValueType<unknown, PropertyTypeKind>>,
    problems: ReadonlyArray<ValueTypeProblem>
  ) {
    this.known = known
    this.problems = problems
  }

  /** Whether a value is a `ValueTypes` made here. */
  static readonly is = (input: unknown): input is ValueTypes => P.isReadonlyObject(input) && #valueTypes in input

  /** No value types: every field is typed by its structure alone. */
  static readonly empty: ValueTypes = new ValueTypes(HashMap.empty(), [])

  // The first value type of an identity wins, and a later one of that identity, or one with none, is listed as a problem
  // at run time.
  /** Adds one value type; `taken` says whether it was added or listed as a problem. */
  static readonly add: {
    (
      type: ValueType<unknown, PropertyTypeKind>
    ): (self: ValueTypes) => { readonly valueTypes: ValueTypes; readonly taken: boolean }
    (
      self: ValueTypes,
      type: ValueType<unknown, PropertyTypeKind>
    ): { readonly valueTypes: ValueTypes; readonly taken: boolean }
  } = dual(
    2,
    (
      self: ValueTypes,
      type: ValueType<unknown, PropertyTypeKind>
    ): { readonly valueTypes: ValueTypes; readonly taken: boolean } =>
      O.match(type.identity, {
        onNone: () => ({
          valueTypes: new ValueTypes(
            self.known,
            A.append(self.problems, ValueTypeProblem.cases.Unidentified.make({ dataType: type.dataType }))
          ),
          taken: false
        }),
        onSome: (identity) =>
          HashMap.has(self.known, identity)
            ? {
                valueTypes: new ValueTypes(
                  self.known,
                  A.append(self.problems, ValueTypeProblem.cases.DuplicateIdentity.make({ identity }))
                ),
                taken: false
              }
            : { valueTypes: new ValueTypes(HashMap.set(self.known, identity, type), self.problems), taken: true }
      })
  )

  /** The value types given, added in order: the first of an identity wins (P4). */
  static readonly make = (types: ReadonlyArray<ValueType<unknown, PropertyTypeKind>>): ValueTypes =>
    A.reduce(types, ValueTypes.empty, (acc, type) => ValueTypes.add(acc, type).valueTypes)
}
