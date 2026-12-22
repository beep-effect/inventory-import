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
 * A value type the table of value types did not take.
 *
 * **Details**
 *
 * What the table of value types (`ValueTypes`) or a kit could not take. A table of value types, and every kit, is tested to have none.
 *
 * @see {@link ValueTypeProblem.Encoded} for the input alternatives including `Unidentified.Encoded` and `DuplicateIdentity.Encoded`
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

export type ValueTypeProblem = typeof ValueTypeProblem.Type

export declare namespace ValueTypeProblem {
  /**
   * A value type with no identifier.
   *
   * @category models
   */
  export type Unidentified = Extract<ValueTypeProblem, { readonly _tag: "Unidentified" }>
  /**
   * The forms of a `Unidentified` problem outside the program.
   *
   * @category models
   */
  export namespace Unidentified {
    /**
     * `Unidentified` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unidentified"
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /**
   * A second value type of an identity already taken.
   *
   * @category models
   */
  export type DuplicateIdentity = Extract<ValueTypeProblem, { readonly _tag: "DuplicateIdentity" }>
  /**
   * The forms of a `DuplicateIdentity` problem outside the program.
   *
   * @category models
   */
  export namespace DuplicateIdentity {
    /**
     * `DuplicateIdentity` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DuplicateIdentity"
      readonly identity: ValueTypeApiName.Encoded
    }
  }
  /**
   * An entry's offers its data type's policy row forbids.
   *
   * @category models
   */
  export type OffersOutsidePolicy = Extract<ValueTypeProblem, { readonly _tag: "OffersOutsidePolicy" }>
  /**
   * The forms of a `OffersOutsidePolicy` problem outside the program.
   *
   * @category models
   */
  export namespace OffersOutsidePolicy {
    /**
     * `OffersOutsidePolicy` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OffersOutsidePolicy"
      readonly identity?: ValueTypeApiName.Encoded
      readonly dataType: PropertyTypeKind.Encoded
      readonly offers: readonly [string, ...ReadonlyArray<string>]
    }
  }
  /**
   * `ValueTypeProblem` on the wire.
   *
   * @see {@link ValueTypeProblem} for the schema that distinguishes the cases including `Unidentified.Encoded` and `DuplicateIdentity.Encoded`
   * @category models
   */
  export type Encoded = Unidentified.Encoded | DuplicateIdentity.Encoded | OffersOutsidePolicy.Encoded
}
