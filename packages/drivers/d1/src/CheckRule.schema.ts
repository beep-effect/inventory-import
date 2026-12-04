/**
 * What a column's check holds, as data: the rule the check helper (`@beep/d1/DrizzleCheck`) derives from a column's
 * schema, or is given by hand, before it is written as SQL. A column's rule is a choice of values (each typed, and
 * perhaps a list of literals, a range and a length), with or without NULL; the check accepts a stored value when it
 * is NULL and the column takes NULL, or when one of the choices holds it.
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
 * @category models
 */
// literal-case: SQLite storage classes.
export const StoredType = LiteralKit(["text", "integer", "real"]).pipe(
  $I.annotate("StoredType", { description: "What typeof() answers for a stored value: text, integer or real" })
)

/**
 * The decoded value of `StoredType`.
 *
 * @category models
 */
export type StoredType = typeof StoredType.Type

/**
 * `StoredType` as it is written.
 *
 * @category models
 */
export declare namespace StoredType {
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
 * @category models
 */
// literal-case: SQLite column affinities.
export const Affinity = LiteralKit(["integer", "text", "blob", "real", "numeric"]).pipe(
  $I.annotate("Affinity", { description: "What SQLite does to a value of a column before storing it" })
)

/**
 * The decoded value of `Affinity`.
 *
 * @category models
 */
export type Affinity = typeof Affinity.Type

/**
 * `Affinity` as it is written.
 *
 * @category models
 */
export declare namespace Affinity {
  export type Encoded = "integer" | "text" | "blob" | "real" | "numeric"
}

/**
 * One literal a check's list may hold
 *
 * **Details**
 *
 * One value a list of literals may hold: text, a finite number, or a boolean, which SQLite stores as 1 or 0.
 *
 * @category models
 */
export const CheckLiteral = S.Union([
  S.String.pipe(S.annotateKey({ description: "A text literal" })),
  S.Finite.pipe(S.annotateKey({ description: "A number literal" })),
  S.Boolean.pipe(S.annotateKey({ description: "A boolean literal, stored as 1 or 0" }))
]).pipe($I.annotate("CheckLiteral", { description: "One literal a check's list may hold" }))

/**
 * The decoded value of `CheckLiteral`.
 *
 * @category models
 */
export type CheckLiteral = typeof CheckLiteral.Type

/**
 * `CheckLiteral` as it is written.
 *
 * @category models
 */
export declare namespace CheckLiteral {
  export type Encoded = string | number | boolean
}

/**
 * One end of a range of numbers
 *
 * **Details**
 *
 * One end of a range: a finite number, and whether the range stops short of it.
 *
 * @category models
 */
export class Bound extends S.Opaque<Bound, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.Finite.pipe(S.annotateKey({ description: "Where the range ends" })),
    exclusive: S.Boolean.pipe(S.annotateKey({ description: "Whether the value itself is outside the range" }))
  }).pipe($I.annotate("Bound", { description: "One end of a range of numbers" }))
) {}

/**
 * `Bound` as data.
 *
 * @category schemas
 */
export declare namespace Bound {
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

/**
 * `ValueRule` as data.
 *
 * @category schemas
 */
export declare namespace ValueRule {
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

/**
 * `ColumnRule` as data.
 *
 * @category schemas
 */
export declare namespace ColumnRule {
  export interface Encoded {
    readonly nullable: boolean
    readonly values: ReadonlyArray<ValueRule.Encoded>
  }
}
