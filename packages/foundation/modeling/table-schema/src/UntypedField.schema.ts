/**
 * Why the adapter could not give a field of a row a data type, and where the field is.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { PropertyTypeKind } from "./DataTypeValues.ts"
import { ValueTypeApiName } from "./Identifier.ts"
import { $I } from "./internal/identity.ts"

/**
 * Why the adapter could not give a field a data type.
 *
 * **Details**
 *
 * Each case says what it saw, and its line says what the person writing the table does about it.
 *
 * @see {@link UntypedReason.Encoded} for the input alternatives including `UnknownDeclaration.Encoded` and `MixedUnion.Encoded`
 * @category models
 */
export const UntypedReason = S.TaggedUnion({
  /** A declaration the adapter does not know and no value type names: name it with a value type, or leave it out. */
  UnknownDeclaration: {
    identifier: S.String.pipe(
      S.OptionFromOptionalKey,
      S.annotateKey({ description: "The declaration's identifier, when it has one" })
    )
  },
  /** A union of several kinds (not literals of one kind, not one type with null): leave it out, or give it a cell. */
  MixedUnion: { members: S.Int.pipe(S.annotateKey({ description: "How many kinds the union holds, null aside" })) },
  /** Number, bigint or boolean literals: a table has no options of those; use string literals or leave it out. */
  NonStringLiterals: {},
  /** A tuple, or an array with a fixed head that is not its rest: leave it out. */
  Tuple: {},
  /** A record with an index signature, whose keys are not known: leave it out. */
  IndexSignature: {},
  /** A recursive schema: a column cannot hold a tree; leave it out. */
  Recursive: {},
  /** `Never`, `Unknown`, `Any`, `Void`, `Null`, `Undefined`, a symbol or `object`: no column shows it; leave it out. */
  NoTableType: { astTag: S.String.pipe(S.annotateKey({ description: "The tag of the schema node no column shows" })) },
  /** A value that may be absent inside one that may be absent: a cell cannot tell the two apart; make one present. */
  NestedAbsence: {},
  /** A list whose elements may be absent: a list has no empty slots; make the elements present, or leave it out. */
  AbsentElement: {},
  /** A field keyed by a symbol: no column is named by a symbol; key it by a name, or leave it out of the schema. */
  SymbolKey: {
    description: S.String.pipe(
      S.OptionFromOptionalKey,
      S.annotateKey({ description: "The symbol's description, when it has one" })
    )
  },
  /** A field whose name is not a name (an empty one): rename it. */
  NotAName: { name: S.String.pipe(S.annotateKey({ description: "The name as the schema writes it" })) },
  /** The field's identifier names a value type its structure cannot be: fix the identifier, or the value type. */
  ValueTypeDisagrees: {
    identity: ValueTypeApiName.pipe(S.annotateKey({ description: "The value type the identifier names" })),
    declared: PropertyTypeKind.pipe(S.annotateKey({ description: "The data type the value type rests on" })),
    found: PropertyTypeKind.pipe(S.annotateKey({ description: "The data type the field's structure gives" }))
  },
  /** The primary key names a field whose type cannot identify a row: choose another primary key. */
  NotAPrimaryKey: {
    found: PropertyTypeKind.pipe(S.annotateKey({ description: "The data type of the field named as the key" }))
  },
  /** The primary key or the title names no field of the row: name one of its fields. */
  NotAField: {},
  /** The schema given is not a struct of named fields: give the row's struct schema. */
  NotARow: {}
}).pipe($I.annotate("UntypedReason", { description: "Why the adapter could not give a field a data type." }))

export type UntypedReason = typeof UntypedReason.Type

type Case<Tag extends UntypedReason["_tag"]> = Extract<UntypedReason, { readonly _tag: Tag }>

export declare namespace UntypedReason {
  /**
   * A declaration no value type names.
   *
   * @category models
   */
  export type UnknownDeclaration = Case<"UnknownDeclaration">
  /**
   * The wire form of the `UnknownDeclaration` case.
   *
   * @category models
   */
  export namespace UnknownDeclaration {
    /**
     * `UntypedReason.UnknownDeclaration` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownDeclaration"
      readonly identifier?: string
    }
  }
  /**
   * A union of several kinds.
   *
   * @category models
   */
  export type MixedUnion = Case<"MixedUnion">
  /**
   * The wire form of the `MixedUnion` case.
   *
   * @category models
   */
  export namespace MixedUnion {
    /**
     * `UntypedReason.MixedUnion` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MixedUnion"
      readonly members: number
    }
  }
  /**
   * Literals that are not strings.
   *
   * @category models
   */
  export type NonStringLiterals = Case<"NonStringLiterals">
  /**
   * The wire form of the `NonStringLiterals` case.
   *
   * @category models
   */
  export namespace NonStringLiterals {
    /**
     * `UntypedReason.NonStringLiterals` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NonStringLiterals"
    }
  }
  /**
   * A tuple.
   *
   * @category models
   */
  export type Tuple = Case<"Tuple">
  /**
   * The wire form of the `Tuple` case.
   *
   * @category models
   */
  export namespace Tuple {
    /**
     * `UntypedReason.Tuple` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Tuple"
    }
  }
  /**
   * An index signature.
   *
   * @category models
   */
  export type IndexSignature = Case<"IndexSignature">
  /**
   * The wire form of the `IndexSignature` case.
   *
   * @category models
   */
  export namespace IndexSignature {
    /**
     * `UntypedReason.IndexSignature` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "IndexSignature"
    }
  }
  /**
   * A recursive schema.
   *
   * @category models
   */
  export type Recursive = Case<"Recursive">
  /**
   * The wire form of the `Recursive` case.
   *
   * @category models
   */
  export namespace Recursive {
    /**
     * `UntypedReason.Recursive` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Recursive"
    }
  }
  /**
   * A node no column shows.
   *
   * @category models
   */
  export type NoTableType = Case<"NoTableType">
  /**
   * The wire form of the `NoTableType` case.
   *
   * @category models
   */
  export namespace NoTableType {
    /**
     * `UntypedReason.NoTableType` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoTableType"
      readonly astTag: string
    }
  }
  /**
   * An absence inside an absence.
   *
   * @category models
   */
  export type NestedAbsence = Case<"NestedAbsence">
  /**
   * The wire form of the `NestedAbsence` case.
   *
   * @category models
   */
  export namespace NestedAbsence {
    /**
     * `UntypedReason.NestedAbsence` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NestedAbsence"
    }
  }
  /**
   * A list whose elements may be absent.
   *
   * @category models
   */
  export type AbsentElement = Case<"AbsentElement">
  /**
   * The wire form of the `AbsentElement` case.
   *
   * @category models
   */
  export namespace AbsentElement {
    /**
     * `UntypedReason.AbsentElement` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AbsentElement"
    }
  }
  /**
   * A field keyed by a symbol.
   *
   * @category models
   */
  export type SymbolKey = Case<"SymbolKey">
  /**
   * The wire form of the `SymbolKey` case.
   *
   * @category models
   */
  export namespace SymbolKey {
    /**
     * `UntypedReason.SymbolKey` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SymbolKey"
      readonly description?: string
    }
  }
  /**
   * A field whose name is not a name.
   *
   * @category models
   */
  export type NotAName = Case<"NotAName">
  /**
   * The wire form of the `NotAName` case.
   *
   * @category models
   */
  export namespace NotAName {
    /**
     * `UntypedReason.NotAName` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAName"
      readonly name: string
    }
  }
  /**
   * An identifier naming a value type the structure cannot be.
   *
   * @category models
   */
  export type ValueTypeDisagrees = Case<"ValueTypeDisagrees">
  /**
   * The wire form of the `ValueTypeDisagrees` case.
   *
   * @category models
   */
  export namespace ValueTypeDisagrees {
    /**
     * `UntypedReason.ValueTypeDisagrees` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ValueTypeDisagrees"
      readonly identity: ValueTypeApiName.Encoded
      readonly declared: PropertyTypeKind.Encoded
      readonly found: PropertyTypeKind.Encoded
    }
  }
  /**
   * A primary key that cannot identify a row.
   *
   * @category models
   */
  export type NotAPrimaryKey = Case<"NotAPrimaryKey">
  /**
   * The wire form of the `NotAPrimaryKey` case.
   *
   * @category models
   */
  export namespace NotAPrimaryKey {
    /**
     * `UntypedReason.NotAPrimaryKey` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAPrimaryKey"
      readonly found: PropertyTypeKind.Encoded
    }
  }
  /**
   * A primary key or title that names no field.
   *
   * @category models
   */
  export type NotAField = Case<"NotAField">
  /**
   * The wire form of the `NotAField` case.
   *
   * @category models
   */
  export namespace NotAField {
    /**
     * `UntypedReason.NotAField` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAField"
    }
  }
  /**
   * Not a struct of named fields.
   *
   * @category models
   */
  export type NotARow = Case<"NotARow">
  /**
   * The wire form of the `NotARow` case.
   *
   * @category models
   */
  export namespace NotARow {
    /**
     * `UntypedReason.NotARow` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotARow"
    }
  }
  /**
   * `UntypedReason` on the wire.
   *
   * @see {@link UntypedReason} for the schema that distinguishes the cases including `UnknownDeclaration.Encoded` and `MixedUnion.Encoded`
   * @category models
   */
  export type Encoded =
    | UnknownDeclaration.Encoded
    | MixedUnion.Encoded
    | NonStringLiterals.Encoded
    | Tuple.Encoded
    | IndexSignature.Encoded
    | Recursive.Encoded
    | NoTableType.Encoded
    | NestedAbsence.Encoded
    | AbsentElement.Encoded
    | SymbolKey.Encoded
    | NotAName.Encoded
    | ValueTypeDisagrees.Encoded
    | NotAPrimaryKey.Encoded
    | NotAField.Encoded
    | NotARow.Encoded
}

/**
 * A field the adapter could not give a data type.
 *
 * **Details**
 *
 * A field the adapter refused: its path from the row (`["vendors", "[]", "unitCost"]`, an array element is `[]`) and the {@link UntypedReason} that explains why.
 *
 * @see {@link UntypedField.Encoded} for the `path` and `reason` fields
 * @category models
 */
export class UntypedField extends S.Opaque<UntypedField, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The field's path from the row; an array element is []" })
    ),
    reason: UntypedReason.pipe(S.annotateKey({ description: "Why the field has no data type" }))
  }).pipe($I.annotate("UntypedField", { description: "A field the adapter could not give a data type." }))
) {}

export declare namespace UntypedField {
  /**
   * `UntypedField` on the wire.
   *
   * @see {@link UntypedField} for the schema that checks the `path` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly path: ReadonlyArray<string>
    readonly reason: UntypedReason.Encoded
  }
}
