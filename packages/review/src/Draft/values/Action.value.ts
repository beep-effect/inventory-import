/**
 * One thing the person did on the review, with its kinds and how a fix left force: the machine's input
 * (`act`, `Act.rules.ts`). Identity `ReviewDraft`, as in `ReviewDraft.rules.ts`, where it was first written.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { CellText } from "./CellText.value.ts"

/**
 * How a fix left force: undone after it was made, or rejected while it was proposed.
 *
 * **Details**
 *
 * Whether a fix taken out of force was one made for the person (`Undo`) or a proposal they turned down (`Reject`).
 *
 * @see {@link RevertHow.Encoded} for the input alternatives `"Undo"` and `"Reject"`
 * @category models
 */
export const RevertHow = LiteralKit(["Undo", "Reject"]).pipe(
  $I.annotate("RevertHow", {
    description: "How a fix left force: undone after it was made, or rejected while it was proposed."
  })
)
export type RevertHow = typeof RevertHow.Type
export declare namespace RevertHow {
  /**
   * `RevertHow` as it is encoded.
   *
   * @see {@link RevertHow} for the schema that distinguishes the cases `"Undo"` and `"Reject"`
   * @category models
   */
  export type Encoded = "Undo" | "Reject"
}

/**
 * What a person can do on the review
 *
 * **Details**
 *
 * The eleven things a person can do on the review.
 *
 * @see {@link ActionType.Encoded} for the input alternatives including `"Accept"` and `"AcceptGroup"`
 * @category models
 */
export const ActionType = LiteralKit([
  "Accept",
  "AcceptGroup",
  "ChooseGroup",
  "Keep",
  "LeaveOut",
  "PutBack",
  "Edit",
  "RevertGroup",
  "Revert",
  "Undo",
  "Redo"
]).pipe($I.annotate("ActionType", { description: "What a person can do on the review" }))

export type ActionType = typeof ActionType.Type
export declare namespace ActionType {
  /**
   * `ActionType` as it is encoded.
   *
   * @see {@link ActionType} for the schema that distinguishes the cases including `"Accept"` and `"AcceptGroup"`
   * @category models
   */
  export type Encoded =
    | "Accept"
    | "AcceptGroup"
    | "ChooseGroup"
    | "Keep"
    | "LeaveOut"
    | "PutBack"
    | "Edit"
    | "RevertGroup"
    | "Revert"
    | "Undo"
    | "Redo"
}

const rowIds = S.Array(S.String).pipe(S.annotateKey({ description: "The rows it is done to" }))
const except = S.Array(S.String).pipe(
  S.annotateKey({ description: "Rows of the group the person unticked: left as they are" })
)

/**
 * One thing the person did on the review
 *
 * **Details**
 *
 * One thing the person did, by `type`: an object written as it is (`{ type: "Keep", rowId }`). Branch with
 * `Action.match`. `ChooseGroup` is the person's own value for every row of a group: it accepts where that is the
 * proposed value and types it elsewhere. `Revert` takes one fix on one row out of force: a fix made for the person
 * undone, or a proposal rejected. `Redo` puts the last step taken back in force again.
 *
 * @see {@link Action.Encoded} for the input alternatives including `Accept.Encoded` and `AcceptGroup.Encoded`
 * @see {@link ActionType} for the full list of action types
 * @see {@link RevertHow} for the two ways to reverse a change
 * @category models
 */
export const Action = ActionType.toTaggedUnion("type")({
  Accept: { rowIds },
  AcceptGroup: { groupId: S.String, except },
  ChooseGroup: { groupId: S.String, value: CellText, except },
  Keep: { rowId: S.String },
  LeaveOut: { rowIds },
  PutBack: { rowId: S.String },
  Edit: { rowId: S.String, column: S.String, value: CellText },
  RevertGroup: { groupId: S.String },
  Revert: { rowId: S.String, column: S.String, how: RevertHow },
  Undo: {},
  Redo: {}
}).pipe(
  $I.annotate("Action", { description: "One thing the person did on the review" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type Action = typeof Action.Type
export declare namespace Action {
  /**
   * Accept the proposed fix on these rows.
   *
   * @category models
   */
  export type Accept = Extract<Action, { readonly type: "Accept" }>
  /**
   * Accept a group's fix on every row of it but the unticked.
   *
   * @category models
   */
  export type AcceptGroup = Extract<Action, { readonly type: "AcceptGroup" }>
  /**
   * The person's own value for every row of a group but the unticked.
   *
   * @category models
   */
  export type ChooseGroup = Extract<Action, { readonly type: "ChooseGroup" }>
  /**
   * Keep a row over the rows that share its key.
   *
   * @category models
   */
  export type Keep = Extract<Action, { readonly type: "Keep" }>
  /**
   * Leave these rows out.
   *
   * @category models
   */
  export type LeaveOut = Extract<Action, { readonly type: "LeaveOut" }>
  /**
   * Put a left-out row back.
   *
   * @category models
   */
  export type PutBack = Extract<Action, { readonly type: "PutBack" }>
  /**
   * A value the person typed into one cell.
   *
   * @category models
   */
  export type Edit = Extract<Action, { readonly type: "Edit" }>
  /**
   * Take a group's fixes out of force.
   *
   * @category models
   */
  export type RevertGroup = Extract<Action, { readonly type: "RevertGroup" }>
  /**
   * Take one fix on one row out of force.
   *
   * @category models
   */
  export type Revert = Extract<Action, { readonly type: "Revert" }>
  /**
   * Take the last step back.
   *
   * @category models
   */
  export type Undo = Extract<Action, { readonly type: "Undo" }>
  /**
   * Put the last step taken back in force again.
   *
   * @category models
   */
  export type Redo = Extract<Action, { readonly type: "Redo" }>
  /**
   * The encoded form accepted by the `Action` schema.
   *
   * @see {@link Action} for the schema that distinguishes the cases including `Accept.Encoded` and `AcceptGroup.Encoded`
   * @category models
   */
  export type Encoded =
    | Accept.Encoded
    | AcceptGroup.Encoded
    | ChooseGroup.Encoded
    | Keep.Encoded
    | LeaveOut.Encoded
    | PutBack.Encoded
    | Edit.Encoded
    | RevertGroup.Encoded
    | Revert.Encoded
    | Undo.Encoded
    | Redo.Encoded
  /**
   * The serialized Accept case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace Accept {
    /**
     * The `Accept` case of `Action` in its serialized form, with `type`, `rowIds`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Accept"
      readonly rowIds: ReadonlyArray<string>
    }
  }
  /**
   * The serialized AcceptGroup case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace AcceptGroup {
    /**
     * The `AcceptGroup` case of `Action` in its serialized form, with `type`, `groupId`, `except`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "AcceptGroup"
      readonly groupId: string
      readonly except: ReadonlyArray<string>
    }
  }
  /**
   * The serialized ChooseGroup case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace ChooseGroup {
    /**
     * The `ChooseGroup` case of `Action` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "ChooseGroup"
      readonly groupId: string
      readonly value: string
      readonly except: ReadonlyArray<string>
    }
  }
  /**
   * The serialized Keep case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace Keep {
    /**
     * The `Keep` case of `Action` in its serialized form, with `type`, `rowId`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Keep"
      readonly rowId: string
    }
  }
  /**
   * The serialized LeaveOut case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace LeaveOut {
    /**
     * The `LeaveOut` case of `Action` in its serialized form, with `type`, `rowIds`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "LeaveOut"
      readonly rowIds: ReadonlyArray<string>
    }
  }
  /**
   * The serialized PutBack case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace PutBack {
    /**
     * The `PutBack` case of `Action` in its serialized form, with `type`, `rowId`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "PutBack"
      readonly rowId: string
    }
  }
  /**
   * The serialized Edit case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace Edit {
    /**
     * The `Edit` case of `Action` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Edit"
      readonly rowId: string
      readonly column: string
      readonly value: string
    }
  }
  /**
   * The serialized RevertGroup case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace RevertGroup {
    /**
     * The `RevertGroup` case of `Action` in its serialized form, with `type`, `groupId`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "RevertGroup"
      readonly groupId: string
    }
  }
  /**
   * The serialized Revert case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace Revert {
    /**
     * The `Revert` case of `Action` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Revert"
      readonly rowId: string
      readonly column: string
      readonly how: RevertHow.Encoded
    }
  }
  /**
   * The serialized Undo case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace Undo {
    /**
     * The `Undo` case of `Action` in its serialized form, with `type`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Undo"
    }
  }
  /**
   * The serialized Redo case of Action, available as `Encoded`.
   *
   * @category models
   */
  export namespace Redo {
    /**
     * The `Redo` case of `Action` in its serialized form, with `type`.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Redo"
    }
  }
}
