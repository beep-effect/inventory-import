/**
 * Why the adapter could not give a field of a row a data type, and where the field is.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as S from "effect/Schema"

import { $ScratchpadId } from "@beep/identity/packages"

import { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import { ValueTypeApiName } from "../core/Identifier/Identifier.model.ts"

const $I = $ScratchpadId.create("experiments/data-table/table/UntypedField")

/**
 * Why the adapter could not give a field a data type. Each case says what it saw, and its line says what the person
 * writing the table does about it.
 *
 * @category models
 * @since 0.0.0
 */
export const UntypedReason = S.TaggedUnion({
  /** A declaration the adapter does not know and no value type names: name it with a value type, or leave it out. */
  UnknownDeclaration: { identifier: S.OptionFromOptionalKey(S.String) },
  /** A union of several kinds (not literals of one kind, not one type with null): leave it out, or give it a cell. */
  MixedUnion: { members: S.Int },
  /** Number, bigint or boolean literals: a table has no options of those; use string literals or leave it out. */
  NonStringLiterals: {},
  /** A tuple, or an array with a fixed head that is not its rest: leave it out. */
  Tuple: {},
  /** A record with an index signature, whose keys are not known: leave it out. */
  IndexSignature: {},
  /** A recursive schema: a column cannot hold a tree; leave it out. */
  Recursive: {},
  /** `Never`, `Unknown`, `Any`, `Void`, `Null`, `Undefined`, a symbol or `object`: no column shows it; leave it out. */
  NoTableType: { astTag: S.String },
  /** The field's identifier names a value type its structure cannot be: fix the identifier, or the value type. */
  ValueTypeDisagrees: { identity: ValueTypeApiName, declared: PropertyTypeKind, found: PropertyTypeKind },
  /** The primary key names a field whose type cannot identify a row: choose another primary key. */
  NotAPrimaryKey: { found: PropertyTypeKind },
  /** The schema given is not a struct of named fields: give the row's struct schema. */
  NotARow: {}
}).pipe($I.annoteSchema("UntypedReason", { description: "Why the adapter could not give a field a data type." }))

/**
 * Runtime type of {@link UntypedReason}.
 *
 * @category models
 * @since 0.0.0
 */
export type UntypedReason = typeof UntypedReason.Type

/**
 * Companion namespace for {@link UntypedReason}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace UntypedReason {
  /**
   * Encoded form of {@link UntypedReason}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof UntypedReason.Encoded
}

/**
 * A field the adapter refused: its path from the row (`["vendors", "[]", "unitCost"]`, an array element is `[]`) and
 * why.
 *
 * @category models
 * @since 0.0.0
 */
export class UntypedField extends S.Opaque<UntypedField, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The field's path from the row; an array element is []" })
    ),
    reason: UntypedReason.pipe(S.annotateKey({ description: "Why the field has no data type" }))
  }).pipe($I.annoteSchema("UntypedField", { description: "A field the adapter could not give a data type." }))
) {}

/**
 * Companion namespace for {@link UntypedField}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace UntypedField {
  /**
   * Encoded form of {@link UntypedField}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly path: ReadonlyArray<string>
    readonly reason: UntypedReason.Encoded
  }
}
