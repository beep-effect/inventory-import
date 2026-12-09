/**
 * The bounded wire shape of a new Review action's history label. The review UI owns the message text.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { emptyWhenLeftOut } from "@beep/schema/Wire"

import { maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"

import { $I } from "../../internal/identity.ts"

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
}).pipe(
  $I.annotate("ActionNotice", {
    description: "The message case and plain parameters recorded with a new row or group decision."
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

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

const boundedNoticeText = S.String.check(S.isMaxLength(800))

/**
 * The model's value when the wire carries no action notice.
 *
 * @category constants
 */
export const noActionNotice = ""

/**
 * Action data carried as one bounded string by the model, with the existing tagged object on the wire.
 *
 * **Details**
 *
 * The bound includes up to six JSON characters per value character, plus the tag and count.
 *
 * @category models
 */
export const ActionNoticeText = boundedNoticeText.pipe(
  S.decodeTo(S.fromJsonString(ActionNotice)),
  S.flip,
  S.decodeTo(boundedNoticeText),
  $I.annotate("ActionNoticeText", {
    description: "Action data carried as one bounded string by the model, with the existing tagged object on the wire."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    encodeEffect: S.encodeEffect(schema),
    encodeOption: S.encodeOption(schema)
  }))
)

export type ActionNoticeText = typeof ActionNoticeText.Type

export declare namespace ActionNoticeText {
  /**
   * The existing tagged object decoded at the transport boundary.
   *
   * @category models
   */
  export type Encoded = ActionNotice.Encoded
}

/**
 * A notice omitted from the wire is empty in the model. Historical records keep their saved label.
 *
 * @category models
 */
export const actionNoticeField = ActionNoticeText.pipe(
  S.annotateKey({ description: "The action label's message case and parameters, absent on older decisions" }),
  emptyWhenLeftOut({ empty: noActionNotice, isEmpty: Str.isEmpty }),
  $I.annotate("ActionNoticeField", {
    description: "A notice omitted from the wire is empty in the model. Historical records keep their saved label."
  })
)

export type actionNoticeField = typeof actionNoticeField.Type

export declare namespace actionNoticeField {
  /**
   * The tagged notice object when a decision includes its label.
   *
   * @category models
   */
  export type Encoded = ActionNoticeText.Encoded
}
