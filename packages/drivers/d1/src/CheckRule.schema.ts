/**
 * What a column's check holds, as data: the rule the check helper (`@beep/d1/DrizzleCheck`) derives from a column's
 * schema, or is given by hand, before it is written as SQL. A column's rule is a choice of values (each typed, and
 * perhaps a list of literals, a range and a length), with or without NULL; the check accepts a stored value when it
 * is NULL and the column takes NULL, or when one of the choices holds it.
 *
 * **Details**
 *
 * The rule is never stricter than the schema it comes from (TB-7): where a schema says something SQL cannot hold
 * exactly, the rule says less, never more.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * What typeof() answers for a stored value: text, integer or real
 *
 * **Details**
 *
 * What SQLite's `typeof()` answers for a stored value a column may hold: text, an integer or a real.
 *
 * @see {@link StoredType.Encoded} for the input alternatives including `"text"` and `"integer"`
 * @category models
 */
// literal-case: SQLite storage classes.
export const StoredType = LiteralKit(["text", "integer", "real"]).pipe(
  $I.annotate("StoredType", { description: "What typeof() answers for a stored value: text, integer or real" })
)

export type StoredType = typeof StoredType.Type

export declare namespace StoredType {
  /**
   * SQLite's storage-class name for a supported column value.
   *
   * @see {@link StoredType} for the schema that distinguishes the cases including `"text"` and `"integer"`
   * @category models
   */
  export type Encoded = "text" | "integer" | "real"
}

/**
 * What SQLite does to a value of a column before storing it
 *
 * **Details**
 *
 * A column's affinity, which SQLite reads from its declared type: what it does to a value before a check reads it. An
 * INTEGER or NUMERIC column stores a whole real as an integer, a REAL column stores an integer as a real, a TEXT column
 * stores a number as text, a BLOB column keeps a value as it was bound.
 *
 * @see {@link Affinity.Encoded} for the input alternatives including `"integer"` and `"text"`
 * @category models
 */
// literal-case: SQLite column affinities.
export const Affinity = LiteralKit(["integer", "text", "blob", "real", "numeric"]).pipe(
  $I.annotate("Affinity", { description: "What SQLite does to a value of a column before storing it" })
)

export type Affinity = typeof Affinity.Type

export declare namespace Affinity {
  /**
   * The SQLite affinity assigned to a column declaration.
   *
   * @see {@link Affinity} for the schema that distinguishes the cases including `"integer"` and `"text"`
   * @category models
   */
  export type Encoded = "integer" | "text" | "blob" | "real" | "numeric"
}

/**
 * One literal a check's list may hold
 *
 * **Details**
 *
 * One value a list of literals may hold: text, a finite number, or a boolean, which SQLite stores as 1 or 0.
 *
 * @see {@link CheckLiteral.Encoded} for the input alternatives including `string` and `number`
 * @category models
 */
export const CheckLiteral = S.Union([
  S.String.pipe(S.annotateKey({ description: "A text literal" })),
  S.Finite.pipe(S.annotateKey({ description: "A number literal" })),
  S.Boolean.pipe(S.annotateKey({ description: "A boolean literal, stored as 1 or 0" }))
]).pipe($I.annotate("CheckLiteral", { description: "One literal a check's list may hold" }))

export type CheckLiteral = typeof CheckLiteral.Type

export declare namespace CheckLiteral {
  /**
   * A literal value accepted by a derived column predicate.
   *
   * @see {@link CheckLiteral} for the schema that distinguishes the cases including `string` and `number`
   * @category models
   */
  export type Encoded = string | number | boolean
}

/**
 * One end of a range of numbers
 *
 * **Details**
 *
 * One end of a range: a finite number, and whether the range stops short of it.
 *
 * @see {@link Bound.Encoded} for the `value` and `exclusive` fields
 * @category models
 */
export class Bound extends S.Opaque<Bound, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.Finite.pipe(S.annotateKey({ description: "Where the range ends" })),
    exclusive: S.Boolean.pipe(S.annotateKey({ description: "Whether the value itself is outside the range" }))
  }).pipe($I.annotate("Bound", { description: "One end of a range of numbers" }))
) {}

export declare namespace Bound {
  /**
   * A limit and whether the check includes the limit itself.
   *
   * @see {@link Bound} for the schema that checks the `value` and `exclusive` fields
   * @category models
   */
  export interface Encoded {
    readonly value: number
    readonly exclusive: boolean
  }
}

/**
 * One kind of value a column may hold, and its bounds
 *
 * **Details**
 *
 * One kind of value a column may hold: its stored types, and the literals, the range and the length that bound it.
 * A length counts what JavaScript counts (UTF-16 code units), as the schema's `isMinLength` and `isMaxLength` do.
 *
 * @see {@link ValueRule.Encoded} for fields such as `types` and `oneOf`
 * @category models
 */
export class ValueRule extends S.Opaque<ValueRule, { readonly brand: unique symbol }>()(
  S.Struct({
    types: S.NonEmptyArray(StoredType.pipe(S.annotateKey({ description: "One type typeof() may answer" }))).pipe(
      S.annotateKey({ description: "The types the stored value may have" })
    ),
    oneOf: CheckLiteral.pipe(
      S.annotateKey({ description: "One value the column may hold" }),
      S.NonEmptyArray,
      S.Option,
      S.annotateKey({ description: "The only values the column may hold. None: any value of its types" })
    ),
    minimum: S.Option(Bound).pipe(S.annotateKey({ description: "The lowest number. None: no lower end" })),
    maximum: S.Option(Bound).pipe(S.annotateKey({ description: "The highest number. None: no upper end" })),
    minLength: S.Option(S.Natural).pipe(
      S.annotateKey({ description: "The fewest UTF-16 code units of a text. None: no fewest" })
    ),
    maxLength: S.Option(S.Natural).pipe(
      S.annotateKey({ description: "The most UTF-16 code units of a text. None: no most" })
    )
  }).pipe($I.annotate("ValueRule", { description: "One kind of value a column may hold, and its bounds" }))
) {}

export declare namespace ValueRule {
  /**
   * The stored type, literals and bounds one branch of a column check accepts.
   *
   * @see {@link ValueRule} for the schema that checks fields such as `types` and `oneOf`
   * @category models
   */
  export interface Encoded {
    readonly types: readonly [StoredType.Encoded, ...ReadonlyArray<StoredType.Encoded>]
    readonly oneOf: O.Option<readonly [CheckLiteral.Encoded, ...ReadonlyArray<CheckLiteral.Encoded>]>
    readonly minimum: O.Option<Bound.Encoded>
    readonly maximum: O.Option<Bound.Encoded>
    readonly minLength: O.Option<number>
    readonly maxLength: O.Option<number>
  }
}

/**
 * What a column's check holds
 *
 * **Details**
 *
 * What a column's check holds: whether NULL is allowed, and the kinds of value that are. A value is accepted when it
 * is NULL and `nullable` is true, or when one of `values` holds it; with no `values` only NULL is.
 *
 * @see {@link ColumnRule.Encoded} for the `nullable` and `values` fields
 * @category models
 */
export class ColumnRule extends S.Opaque<ColumnRule, { readonly brand: unique symbol }>()(
  S.Struct({
    nullable: S.Boolean.pipe(S.annotateKey({ description: "Whether the column may hold NULL" })),
    values: S.Array(ValueRule).pipe(
      S.annotateKey({ description: "The kinds of value the column may hold, any one of them" })
    )
  }).pipe($I.annotate("ColumnRule", { description: "What a column's check holds" }))
) {}

export declare namespace ColumnRule {
  /**
   * The column's allowed stored alternatives and whether they include null.
   *
   * @see {@link ColumnRule} for the schema that checks the `nullable` and `values` fields
   * @category models
   */
  export interface Encoded {
    readonly nullable: boolean
    readonly values: ReadonlyArray<ValueRule.Encoded>
  }
}
