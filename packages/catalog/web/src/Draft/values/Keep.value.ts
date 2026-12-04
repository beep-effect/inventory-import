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
  export namespace Theirs {
    export interface Encoded {
      readonly _tag: "Theirs"
    }
  }
  export type Side = Extract<Keep, { readonly _tag: "Side" }>
  export namespace Side {
    export interface Encoded {
      readonly _tag: "Side"
      readonly decision: O.Option<DecisionValue.Encoded>
    }
  }
  export type Encoded = Theirs.Encoded | Side.Encoded
}
