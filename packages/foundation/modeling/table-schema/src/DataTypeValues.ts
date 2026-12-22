/**
 * The type tags and subsets used by the table.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Every type tag used by any ontology type descriptor, across all five type universes.
 *
 * **Details**
 *
 * {@link PropertyTypeKind} and {@link ValueTypeKind} each select their tags from this list.
 *
 * **Example** (Derive a universe from the master vocabulary)
 *
 * ```ts
 * import { DataTypeKind, PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
 *
 * const sizes = [DataTypeKind.literals.length, PropertyTypeKind.literals.length]
 * sizes // => [13, 13]
 * ```
 *
 * @see {@link DataTypeKind.Encoded} for the input alternatives including `"String"` and `"Boolean"`
 * @category models
 */
export const DataTypeKind = LiteralKit([
  "Boolean",
  "Byte",
  "Short",
  "Integer",
  "Long",
  "Float",
  "Double",
  "Decimal",
  "String",
  "Date",
  "Timestamp",
  "Array",
  "Struct"
]).pipe(
  $I.annotate("DataTypeKind", {
    description: "Every type tag used by any ontology type descriptor, across all five type universes."
  })
)

export type DataTypeKind = typeof DataTypeKind.Type

export declare namespace DataTypeKind {
  /**
   * `DataTypeKind` on the wire.
   *
   * @see {@link DataTypeKind} for the schema that distinguishes the cases including `"String"` and `"Boolean"`
   * @category models
   */
  export type Encoded =
    | "String"
    | "Boolean"
    | "Byte"
    | "Short"
    | "Integer"
    | "Long"
    | "Float"
    | "Double"
    | "Decimal"
    | "Date"
    | "Timestamp"
    | "Array"
    | "Struct"
}

// -----------------------------------------------------------------------------
// Universes
// -----------------------------------------------------------------------------

/**
 * Type tags a property of an object type may have.
 *
 * **Details**
 *
 * An object property accepts these tags from {@link DataTypeKind}.
 *
 * @see {@link PropertyTypeKind.Encoded} for the input alternatives including `"String"` and `"Boolean"`
 * @category models
 */
export const PropertyTypeKind = DataTypeKind.pick([
  "Boolean",
  "Byte",
  "Short",
  "Integer",
  "Long",
  "Float",
  "Double",
  "Decimal",
  "String",
  "Date",
  "Timestamp",
  "Array",
  "Struct"
]).pipe(
  $I.annotate("PropertyTypeKind", {
    description: "Type tags a property of an object type may have."
  })
)

export type PropertyTypeKind = typeof PropertyTypeKind.Type

export declare namespace PropertyTypeKind {
  /**
   * `PropertyTypeKind` on the wire.
   *
   * @see {@link PropertyTypeKind} for the schema that distinguishes the cases including `"String"` and `"Boolean"`
   * @category models
   */
  export type Encoded =
    | "String"
    | "Boolean"
    | "Byte"
    | "Short"
    | "Integer"
    | "Long"
    | "Float"
    | "Double"
    | "Decimal"
    | "Date"
    | "Timestamp"
    | "Array"
    | "Struct"
}

/**
 * Type tags a value type may be built from.
 *
 * **Details**
 *
 * A value type constrains a reusable base type chosen from {@link DataTypeKind}.
 *
 * @see {@link ValueTypeKind.Encoded} for the input alternatives including `"String"` and `"Boolean"`
 * @category models
 */
export const ValueTypeKind = DataTypeKind.pick([
  "Boolean",
  "Byte",
  "Short",
  "Integer",
  "Long",
  "Float",
  "Double",
  "Decimal",
  "String",
  "Date",
  "Timestamp",
  "Array",
  "Struct"
]).pipe(
  $I.annotate("ValueTypeKind", {
    description: "Type tags a value type may be built from."
  })
)

export type ValueTypeKind = typeof ValueTypeKind.Type

export declare namespace ValueTypeKind {
  /**
   * `ValueTypeKind` on the wire.
   *
   * @see {@link ValueTypeKind} for the schema that distinguishes the cases including `"String"` and `"Boolean"`
   * @category models
   */
  export type Encoded =
    | "String"
    | "Boolean"
    | "Byte"
    | "Short"
    | "Integer"
    | "Long"
    | "Float"
    | "Double"
    | "Decimal"
    | "Date"
    | "Timestamp"
    | "Array"
    | "Struct"
}

/**
 * Type tags whose values are numbers for arithmetic, range comparison and numeric aggregation.
 *
 * **Details**
 *
 * The {@link DataTypeKind} tags that count as numbers for the purpose of arithmetic, range comparison and numeric aggregation.
 *
 * **Example** (Tell which numbers travel as text)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { NumericKind } from "@beep/table-schema/DataTypeValues"
 *
 * const travelsAsText = NumericKind.match({
 *   Byte: () => false,
 *   Short: () => false,
 *   Integer: () => false,
 *   Long: () => true,
 *   Float: () => false,
 *   Double: () => false,
 *   Decimal: () => true,
 * })
 * const beyondJsonNumbers = A.filter(NumericKind.literals, (kind) => travelsAsText(kind))
 * beyondJsonNumbers // => ["Long", "Decimal"]
 * ```
 *
 * @see {@link NumericKind.Encoded} for the input alternatives including `"Byte"` and `"Short"`
 * @category models
 */
export const NumericKind = DataTypeKind.pick(["Byte", "Short", "Integer", "Long", "Float", "Double", "Decimal"]).pipe(
  $I.annotate("NumericKind", {
    description: "Type tags whose values are numbers for arithmetic, range comparison and numeric aggregation."
  })
)

export type NumericKind = typeof NumericKind.Type

export declare namespace NumericKind {
  /**
   * `NumericKind` on the wire.
   *
   * @see {@link NumericKind} for the schema that distinguishes the cases including `"Byte"` and `"Short"`
   * @category models
   */
  export type Encoded = "Byte" | "Short" | "Integer" | "Long" | "Float" | "Double" | "Decimal"
}

/**
 * Type tags whose values are points in time: a calendar date or an instant.
 *
 * **Details**
 *
 * The {@link DataTypeKind} tags for points in time include a calendar date or an instant.
 *
 * **Example** (Refuse the generated client's name for a date)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TemporalKind } from "@beep/table-schema/DataTypeValues"
 *
 * const isTemporal = S.is(TemporalKind)
 * const verdicts = [isTemporal("Date"), isTemporal("Timestamp"), isTemporal("datetime")]
 * verdicts // => [true, true, false]
 * ```
 *
 * @see {@link TemporalKind.Encoded} for the input alternatives `"Date"` and `"Timestamp"`
 * @category models
 */
export const TemporalKind = DataTypeKind.pick(["Date", "Timestamp"]).pipe(
  $I.annotate("TemporalKind", {
    description: "Type tags whose values are points in time: a calendar date or an instant."
  })
)

export type TemporalKind = typeof TemporalKind.Type

export declare namespace TemporalKind {
  /**
   * `TemporalKind` on the wire.
   *
   * @see {@link TemporalKind} for the schema that distinguishes the cases `"Date"` and `"Timestamp"`
   * @category models
   */
  export type Encoded = "Date" | "Timestamp"
}

/**
 * Type tags a primary key property may have.
 *
 * **Details**
 *
 * A primary key accepts these tags from {@link PropertyTypeKind}.
 *
 * This is the union of the two sources that constrain primary keys: the typed
 * wire primary key values (date, string, timestamp, boolean, integer, double,
 * long) and the generated-client contract (which adds short and byte). Composite
 * and reference-like tags are never keys.
 *
 * **Example** (Find the numbers that can never be a key)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { NumericKind, PrimaryKeyKind } from "@beep/table-schema/DataTypeValues"
 *
 * const neverKeys = A.difference(NumericKind.literals, PrimaryKeyKind.literals)
 * neverKeys // => ["Float", "Decimal"]
 * ```
 *
 * @see {@link PrimaryKeyKind.Encoded} for the input alternatives including `"String"` and `"Boolean"`
 * @category models
 */
export const PrimaryKeyKind = DataTypeKind.pick([
  "String",
  "Integer",
  "Long",
  "Short",
  "Byte",
  "Double",
  "Boolean",
  "Date",
  "Timestamp"
]).pipe(
  $I.annotate("PrimaryKeyKind", {
    description: "Type tags a primary key property may have."
  })
)

export type PrimaryKeyKind = typeof PrimaryKeyKind.Type

export declare namespace PrimaryKeyKind {
  /**
   * `PrimaryKeyKind` on the wire.
   *
   * @see {@link PrimaryKeyKind} for the schema that distinguishes the cases including `"String"` and `"Boolean"`
   * @category models
   */
  export type Encoded = "String" | "Boolean" | "Byte" | "Short" | "Integer" | "Long" | "Double" | "Date" | "Timestamp"
}

/**
 * Type tags whose values every universe that has the tag reads with the same codec.
 *
 * **Details**
 *
 * Wherever these tags occur, including in {@link PropertyTypeKind} and {@link ValueTypeKind}, the same codec reads their values.
 *
 * A `long` is a 64-bit integer written as text whether it is a property, an
 * argument, a query result or an agent value. The same holds for every scalar
 * tag and for three reference-valued ones: a cipher text, a media reference
 * and a geometry. These tags key the one table of value codecs
 * (`sharedCodec` of the `Value` concept), which every projection from a type
 * to a codec reads; a universe writes a row of its own only for the tags that
 * are not here. `attachment` is the tag that keeps it honest: a property holds
 * a reference record and an argument the bare identifier, so it is absent.
 *
 * **Example** (Find the property tags a universe has to read for itself)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { PropertyTypeKind, SharedValueKind } from "@beep/table-schema/DataTypeValues"
 *
 * const ownRows = A.difference(PropertyTypeKind.literals, SharedValueKind.literals)
 * ownRows // => ["Array", "Struct"]
 * ```
 *
 * @see {@link SharedValueKind.Encoded} for the input alternatives including `"String"` and `"Boolean"`
 * @category models
 */
export const SharedValueKind = DataTypeKind.pick([
  "Boolean",
  "Byte",
  "Short",
  "Integer",
  "Long",
  "Float",
  "Double",
  "Decimal",
  "String",
  "Date",
  "Timestamp"
]).pipe(
  $I.annotate("SharedValueKind", {
    description: "Type tags whose values every universe that has the tag reads with the same codec."
  })
)

export type SharedValueKind = typeof SharedValueKind.Type

export declare namespace SharedValueKind {
  /**
   * `SharedValueKind` on the wire.
   *
   * @see {@link SharedValueKind} for the schema that distinguishes the cases including `"String"` and `"Boolean"`
   * @category models
   */
  export type Encoded =
    | "String"
    | "Boolean"
    | "Byte"
    | "Short"
    | "Integer"
    | "Long"
    | "Float"
    | "Double"
    | "Decimal"
    | "Date"
    | "Timestamp"
}

// -----------------------------------------------------------------------------
// Literal domains carried by type tags
// -----------------------------------------------------------------------------
