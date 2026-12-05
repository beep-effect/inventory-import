/**
 * Which answer of a row's line the person picked.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { RowDecision as DecisionValue } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"

/**
 * Which of a row’s competing decisions the person chose
 *
 * **Details**
 *
 * Which answer of a row's line the person picked: what the server holds, or one of the sides, named by its decision.
 *
 * @category models
 */
export const Keep = S.TaggedUnion({
  Theirs: {},
  Side: { decision: S.Option(DecisionValue) }
}).pipe($I.annotate("Keep", { description: "Which of a row’s competing decisions the person chose" }))
export type Keep = typeof Keep.Type
export declare namespace Keep {
  export type Theirs = Extract<Keep, { readonly _tag: "Theirs" }>
  /**
   * The wire representation of the `Theirs` case of `Keep` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Theirs {
    /**
     * The `Theirs` case of `Keep` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Theirs"
    }
  }
  export type Side = Extract<Keep, { readonly _tag: "Side" }>
  /**
   * The wire representation of the `Side` case of `Keep` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Side {
    /**
     * The `Side` case of `Keep` in its serialized form, with `decision`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Side"
      readonly decision: O.Option<DecisionValue.Encoded>
    }
  }
  /**
   * The encoded form accepted by the `Keep` schema.
   *
   * @category models
   */
  export type Encoded = Theirs.Encoded | Side.Encoded
}
