/** The type tags and subsets used by the table. */
import { $ScratchpadId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $ScratchpadId.create("experiments/data-table/core/DataType/DataType.values")

/**
 * Every `type` tag used by any ontology type descriptor.
 *
 * **Example** (Derive a universe from the master vocabulary)
 *
 * ```ts import.meta.vitest name="Derive a universe from the master vocabulary"
 * import { DataTypeKind, PropertyTypeKind } from "./index.ts"
 *
 * const sizes = [DataTypeKind.literals.length, PropertyTypeKind.literals.length]
 * sizes // => [44, 22]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const DataTypeKind = LiteralKit([
  "boolean",
  "byte",
  "short",
  "integer",
  "long",
  "float",
  "double",
  "decimal",
  "string",
  "date",
  "timestamp",
  "array",
  "struct"
]).pipe(
  $I.annoteSchema("DataTypeKind", {
    description: "Every type tag used by any ontology type descriptor, across all five type universes."
  })
)

/**
 * Runtime type of {@link DataTypeKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type DataTypeKind = typeof DataTypeKind.Type

/**
 * Companion namespace for {@link DataTypeKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DataTypeKind {
  /**
   * Encoded form of {@link DataTypeKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof DataTypeKind.Encoded
}

// -----------------------------------------------------------------------------
// Universes
// -----------------------------------------------------------------------------

/**
 * Tags a property of an object type may have.
 *
 * **Example** (Find the tags only a property can carry)
 *
 * ```ts import.meta.vitest name="Find the tags only a property can carry"
 * import * as A from "effect/Array"
 * import {
 *   ActionParameterTypeKind,
 *   PropertyTypeKind,
 *   QueryDataTypeKind,
 * } from "./index.ts"
 *
 * const passedToCode = A.union(ActionParameterTypeKind.literals, QueryDataTypeKind.literals)
 * const propertyOnly = A.difference(PropertyTypeKind.literals, passedToCode)
 * propertyOnly // => ["byte", "short", "cipherText", "geopoint", "geotimeSeriesReference", "timeseries"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const PropertyTypeKind = DataTypeKind.pick([
  "boolean",
  "byte",
  "short",
  "integer",
  "long",
  "float",
  "double",
  "decimal",
  "string",
  "date",
  "timestamp",
  "array",
  "struct"
]).pipe(
  $I.annoteSchema("PropertyTypeKind", {
    description: "Type tags a property of an object type may have."
  })
)

/**
 * Runtime type of {@link PropertyTypeKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type PropertyTypeKind = typeof PropertyTypeKind.Type

/**
 * Companion namespace for {@link PropertyTypeKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyTypeKind {
  /**
   * Encoded form of {@link PropertyTypeKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof PropertyTypeKind.Encoded
}

/**
 * Tags a value type (a reusable constrained base type) may be built from.
 *
 * @category models
 * @since 0.0.0
 */
export const ValueTypeKind = DataTypeKind.pick([
  "boolean",
  "byte",
  "short",
  "integer",
  "long",
  "float",
  "double",
  "decimal",
  "string",
  "date",
  "timestamp",
  "array",
  "struct"
]).pipe(
  $I.annoteSchema("ValueTypeKind", {
    description: "Type tags a value type may be built from."
  })
)

/**
 * Runtime type of {@link ValueTypeKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type ValueTypeKind = typeof ValueTypeKind.Type

/**
 * Companion namespace for {@link ValueTypeKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeKind {
  /**
   * Encoded form of {@link ValueTypeKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof ValueTypeKind.Encoded
}

/**
 * Tags whose values are numbers for the purpose of arithmetic, range comparison and numeric aggregation.
 *
 * **Example** (Tell which numbers travel as text)
 *
 * ```ts import.meta.vitest name="Tell which numbers travel as text"
 * import * as A from "effect/Array"
 * import { NumericKind } from "./index.ts"
 *
 * const travelsAsText = NumericKind.match({
 *   byte: () => false,
 *   short: () => false,
 *   integer: () => false,
 *   long: () => true,
 *   float: () => false,
 *   double: () => false,
 *   decimal: () => true,
 * })
 * const beyondJsonNumbers = A.filter(NumericKind.literals, travelsAsText)
 * beyondJsonNumbers // => ["long", "decimal"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const NumericKind = DataTypeKind.pick(["byte", "short", "integer", "long", "float", "double", "decimal"]).pipe(
  $I.annoteSchema("NumericKind", {
    description: "Type tags whose values are numbers for arithmetic, range comparison and numeric aggregation."
  })
)

/**
 * Runtime type of {@link NumericKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type NumericKind = typeof NumericKind.Type

/**
 * Companion namespace for {@link NumericKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace NumericKind {
  /**
   * Encoded form of {@link NumericKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof NumericKind.Encoded
}

/**
 * Tags whose values are points in time: a calendar date or an instant.
 *
 * **Example** (Refuse the generated client's name for a date)
 *
 * ```ts import.meta.vitest name="Refuse the generated client's name for a date"
 * import * as S from "effect/Schema"
 * import { TemporalKind } from "./index.ts"
 *
 * const isTemporal = S.is(TemporalKind)
 * const verdicts = [isTemporal("date"), isTemporal("timestamp"), isTemporal("datetime")]
 * verdicts // => [true, true, false]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const TemporalKind = DataTypeKind.pick(["date", "timestamp"]).pipe(
  $I.annoteSchema("TemporalKind", {
    description: "Type tags whose values are points in time: a calendar date or an instant."
  })
)

/**
 * Runtime type of {@link TemporalKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type TemporalKind = typeof TemporalKind.Type

/**
 * Companion namespace for {@link TemporalKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace TemporalKind {
  /**
   * Encoded form of {@link TemporalKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof TemporalKind.Encoded
}

/**
 * Tags a primary key property may have.
 *
 * **Details**
 *
 * This is the union of the two sources that constrain primary keys: the typed
 * wire primary key values (date, string, timestamp, boolean, integer, double,
 * long) and the generated-client contract (which adds short and byte). Composite
 * and reference-like tags are never keys.
 *
 * **Example** (Find the numbers that can never be a key)
 *
 * ```ts import.meta.vitest name="Find the numbers that can never be a key"
 * import * as A from "effect/Array"
 * import { NumericKind, PrimaryKeyKind } from "./index.ts"
 *
 * const neverKeys = A.difference(NumericKind.literals, PrimaryKeyKind.literals)
 * neverKeys // => ["float", "decimal"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const PrimaryKeyKind = DataTypeKind.pick([
  "string",
  "integer",
  "long",
  "short",
  "byte",
  "double",
  "boolean",
  "date",
  "timestamp"
]).pipe(
  $I.annoteSchema("PrimaryKeyKind", {
    description: "Type tags a primary key property may have."
  })
)

/**
 * Runtime type of {@link PrimaryKeyKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type PrimaryKeyKind = typeof PrimaryKeyKind.Type

/**
 * Companion namespace for {@link PrimaryKeyKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PrimaryKeyKind {
  /**
   * Encoded form of {@link PrimaryKeyKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof PrimaryKeyKind.Encoded
}

/**
 * Tags whose values every universe that has the tag reads with the same codec.
 *
 * **Details**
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
 * ```ts import.meta.vitest name="Find the property tags a universe has to read for itself"
 * import * as A from "effect/Array"
 * import { PropertyTypeKind, SharedValueKind } from "./index.ts"
 *
 * const ownRows = A.difference(PropertyTypeKind.literals, SharedValueKind.literals)
 * ownRows // => ["attachment", "geopoint", "geotimeSeriesReference", "timeseries", "vector", "array", "struct"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const SharedValueKind = DataTypeKind.pick([
  "boolean",
  "byte",
  "short",
  "integer",
  "long",
  "float",
  "double",
  "decimal",
  "string",
  "date",
  "timestamp"
]).pipe(
  $I.annoteSchema("SharedValueKind", {
    description: "Type tags whose values every universe that has the tag reads with the same codec."
  })
)

/**
 * Runtime type of {@link SharedValueKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type SharedValueKind = typeof SharedValueKind.Type

/**
 * Companion namespace for {@link SharedValueKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace SharedValueKind {
  /**
   * Encoded form of {@link SharedValueKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof SharedValueKind.Encoded
}

// -----------------------------------------------------------------------------
// Literal domains carried by type tags
// -----------------------------------------------------------------------------
