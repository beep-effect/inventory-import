/**
 * The bounded wire shape of a new Review action's history label. The review UI owns the message text.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"

const count = S.Natural.check(S.isLessThanOrEqualTo(maxStagedRows)).annotateKey({
  description: "The number of rows reported by the action, bounded by the largest staged import"
})

const value = S.String.check(S.isMaxLength(120)).annotateKey({
  description: "The clipped spelling shown in the action label, at most 120 characters"
})

/**
 * The message case and plain parameters recorded with a new row or group decision.
 *
 * @category models
 */
export const ActionNotice = S.TaggedUnion({
  ActionAccepted: { count },
  ActionKept: { count },
  ActionSet: { count, value },
  ActionLeftOut: { count },
  ActionPutBack: {},
  ActionChanged: {},
  ActionFixUndone: {},
  ActionProposalRejected: {},
  ActionFixesUndone: { count }
}).annotate({ description: "The message case and plain parameters recorded with a new row or group decision." })

export type ActionNotice = typeof ActionNotice.Type

export declare namespace ActionNotice {
  /**
   * The case and parameters stored with an action.
   *
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "ActionAccepted"; readonly count: number }
    | { readonly _tag: "ActionKept"; readonly count: number }
    | { readonly _tag: "ActionSet"; readonly count: number; readonly value: string }
    | { readonly _tag: "ActionLeftOut"; readonly count: number }
    | { readonly _tag: "ActionPutBack" }
    | { readonly _tag: "ActionChanged" }
    | { readonly _tag: "ActionFixUndone" }
    | { readonly _tag: "ActionProposalRejected" }
    | { readonly _tag: "ActionFixesUndone"; readonly count: number }
}

/**
 * A recorded action's optional notice. Historical records without it keep their saved label.
 *
 * @category models
 */
export const actionNoticeField = ActionNotice.pipe(
  absentAsNone({ description: "The action label's message case and parameters, absent on older decisions" }),
  S.withConstructorDefault(Effect.succeedNone)
)
