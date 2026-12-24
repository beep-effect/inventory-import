/**
 * A decision's message case, saved with the undo and redo step.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RegionControl } from "../../Region/RegionControls.catalog.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The outcome of one Review decision.
 *
 * @see {@link ReviewActionNotice.Encoded} for the nine kinds of notice identified by `_tag`
 * @see {@link RegionControl} for the fields of each notice in the full set of controls
 * @category models
 */
export const ReviewActionNotice = S.Union([
  RegionControl.cases.ActionAccepted,
  RegionControl.cases.ActionKept,
  RegionControl.cases.ActionSet,
  RegionControl.cases.ActionLeftOut,
  RegionControl.cases.ActionPutBack,
  RegionControl.cases.ActionChanged,
  RegionControl.cases.ActionFixUndone,
  RegionControl.cases.ActionProposalRejected,
  RegionControl.cases.ActionFixesUndone
]).pipe(
  $I.annotate("ReviewActionNotice", { description: "The outcome of one Review decision." }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type ReviewActionNotice = typeof ReviewActionNotice.Type

export declare namespace ReviewActionNotice {
  /**
   * A Review action's message tag and its plain parameters.
   *
   * @see {@link ReviewActionNotice} for how the schema distinguishes the nine notice types and checks their fields
   * @category models
   */
  export type Encoded = Extract<
    RegionControl.Encoded,
    {
      readonly _tag:
        | "ActionAccepted"
        | "ActionKept"
        | "ActionSet"
        | "ActionLeftOut"
        | "ActionPutBack"
        | "ActionChanged"
        | "ActionFixUndone"
        | "ActionProposalRejected"
        | "ActionFixesUndone"
    }
  >
}

/**
 * A typed outcome when the saved step includes one.
 *
 * @see {@link reviewActionNoticeField.Encoded} for the notice fields before decoding
 * @see {@link ReviewActionNotice} for the possible outcomes of the action
 * @category models
 */
export const reviewActionNoticeField = ReviewActionNotice.pipe(
  S.annotateKey({ description: "The action message when this step was recorded as a case" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone),
  $I.annotate("ReviewActionNoticeField", { description: "A typed outcome when the saved step includes one." })
)

export type reviewActionNoticeField = typeof reviewActionNoticeField.Type

export declare namespace reviewActionNoticeField {
  /**
   * The saved message case and its parameters when present.
   *
   * @see {@link reviewActionNoticeField} for the schema that checks the `ReviewActionNotice.Encoded` input for reviewActionNoticeField
   * @category models
   */
  export type Encoded = ReviewActionNotice.Encoded
}
