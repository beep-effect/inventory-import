/**
 * Why a value type could not be registered.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import { ValueTypeApiName } from "@beep/table-schema/Identifier"

import { $I } from "../internal/identity.ts"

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
