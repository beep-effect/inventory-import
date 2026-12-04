/**
 * Why the adapter could not give a field of a row a data type, and where the field is.
 *
 * @packageDocumentation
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
}).pipe($I.annoteSchema("UntypedReason", { description: "Why the adapter could not give a field a data type." }))

/**
 * Runtime type of {@link UntypedReason}.
 *
 * @category models
 */
export type UntypedReason = typeof UntypedReason.Type

type Case<Tag extends UntypedReason["_tag"]> = Extract<UntypedReason, { readonly _tag: Tag }>

/**
 * Each case of {@link UntypedReason}, and its encoded value written out.
 *
 * @category type-level
 */
export declare namespace UntypedReason {
  /** A declaration no value type names. */
  export type UnknownDeclaration = Case<"UnknownDeclaration">
  export namespace UnknownDeclaration {
    export interface Encoded {
      readonly _tag: "UnknownDeclaration"
      readonly identifier?: string
    }
  }
  /** A union of several kinds. */
  export type MixedUnion = Case<"MixedUnion">
  export namespace MixedUnion {
    export interface Encoded {
      readonly _tag: "MixedUnion"
      readonly members: number
    }
  }
  /** Literals that are not strings. */
  export type NonStringLiterals = Case<"NonStringLiterals">
  export namespace NonStringLiterals {
    export interface Encoded {
      readonly _tag: "NonStringLiterals"
    }
  }
  /** A tuple. */
  export type Tuple = Case<"Tuple">
  export namespace Tuple {
    export interface Encoded {
      readonly _tag: "Tuple"
    }
  }
  /** An index signature. */
  export type IndexSignature = Case<"IndexSignature">
  export namespace IndexSignature {
    export interface Encoded {
      readonly _tag: "IndexSignature"
    }
  }
  /** A recursive schema. */
  export type Recursive = Case<"Recursive">
  export namespace Recursive {
    export interface Encoded {
      readonly _tag: "Recursive"
    }
  }
  /** A node no column shows. */
  export type NoTableType = Case<"NoTableType">
  export namespace NoTableType {
    export interface Encoded {
      readonly _tag: "NoTableType"
      readonly astTag: string
    }
  }
  /** An absence inside an absence. */
  export type NestedAbsence = Case<"NestedAbsence">
  export namespace NestedAbsence {
    export interface Encoded {
      readonly _tag: "NestedAbsence"
    }
  }
  /** A list whose elements may be absent. */
  export type AbsentElement = Case<"AbsentElement">
  export namespace AbsentElement {
    export interface Encoded {
      readonly _tag: "AbsentElement"
    }
  }
  /** A field keyed by a symbol. */
  export type SymbolKey = Case<"SymbolKey">
  export namespace SymbolKey {
    export interface Encoded {
      readonly _tag: "SymbolKey"
      readonly description?: string
    }
  }
  /** A field whose name is not a name. */
  export type NotAName = Case<"NotAName">
  export namespace NotAName {
    export interface Encoded {
      readonly _tag: "NotAName"
      readonly name: string
    }
  }
  /** An identifier naming a value type the structure cannot be. */
  export type ValueTypeDisagrees = Case<"ValueTypeDisagrees">
  export namespace ValueTypeDisagrees {
    export interface Encoded {
      readonly _tag: "ValueTypeDisagrees"
      readonly identity: ValueTypeApiName.Encoded
      readonly declared: PropertyTypeKind.Encoded
      readonly found: PropertyTypeKind.Encoded
    }
  }
  /** A primary key that cannot identify a row. */
  export type NotAPrimaryKey = Case<"NotAPrimaryKey">
  export namespace NotAPrimaryKey {
    export interface Encoded {
      readonly _tag: "NotAPrimaryKey"
      readonly found: PropertyTypeKind.Encoded
    }
  }
  /** A primary key or title that names no field. */
  export type NotAField = Case<"NotAField">
  export namespace NotAField {
    export interface Encoded {
      readonly _tag: "NotAField"
    }
  }
  /** Not a struct of named fields. */
  export type NotARow = Case<"NotARow">
  export namespace NotARow {
    export interface Encoded {
      readonly _tag: "NotARow"
    }
  }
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
 * A field the adapter refused: its path from the row (`["vendors", "[]", "unitCost"]`, an array element is `[]`) and
 * why.
 *
 * @category models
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
 */
export declare namespace UntypedField {
  /**
   * Encoded form of {@link UntypedField}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly path: ReadonlyArray<string>
    readonly reason: UntypedReason.Encoded
  }
}

