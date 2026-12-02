/**
 * One thing the person did on the review, with its kinds and how a fix left force: the machine's input
 * (`act`, `Act.rules.ts`). Identity `ReviewDraft`, as in `ReviewDraft.rules.ts`, where it was first written.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"
import { CellText } from "./CellText.value.ts"

const $I = $ReviewId.create("ReviewDraft")

/** Whether a fix taken out of force was one made for the person (`undo`) or a proposal they turned down (`reject`). */
export const RevertHow = LiteralKit(["undo", "reject"]).pipe(
  $I.annoteSchema("RevertHow", {
    description: "How a fix left force: undone after it was made, or rejected while it was proposed."
  })
)
export type RevertHow = typeof RevertHow.Type
/** `RevertHow` as it is encoded. */
export declare namespace RevertHow {
  export type Encoded = "undo" | "reject"
}

/** The eleven things a person can do on the review. */
export const ActionType = LiteralKit([
  "accept",
  "acceptGroup",
  "chooseGroup",
  "keep",
  "leaveOut",
  "putBack",
  "edit",
  "revertGroup",
  "revert",
  "undo",
  "redo"
]).pipe($I.annoteSchema("ActionType", { description: "What a person can do on the review" }))

/** The decoded value of `ActionType`. */
export type ActionType = typeof ActionType.Type
/** `ActionType` as it is encoded. */
export declare namespace ActionType {
  export type Encoded =
    | "accept"
    | "acceptGroup"
    | "chooseGroup"
    | "keep"
    | "leaveOut"
    | "putBack"
    | "edit"
    | "revertGroup"
    | "revert"
    | "undo"
    | "redo"
}

const rowIds = S.Array(S.String).pipe(S.annotateKey({ description: "The rows it is done to" }))
const except = S.Array(S.String).pipe(
  S.annotateKey({ description: "Rows of the group the person unticked: left as they are" })
)

/**
 * One thing the person did, by `type`: an object written as it is (`{ type: "keep", rowId }`). Branch with
 * `Action.match`. `chooseGroup` is the person's own value for every row of a group: it accepts where that is the
 * proposed value and types it elsewhere. `revert` takes one fix on one row out of force: a fix made for the person
 * undone, or a proposal rejected. `redo` puts the last step taken back in force again.
 */
export const Action = ActionType.toTaggedUnion("type")({
  accept: { rowIds },
  acceptGroup: { groupId: S.String, except },
  chooseGroup: { groupId: S.String, value: CellText, except },
  keep: { rowId: S.String },
  leaveOut: { rowIds },
  putBack: { rowId: S.String },
  edit: { rowId: S.String, column: S.String, value: CellText },
  revertGroup: { groupId: S.String },
  revert: { rowId: S.String, column: S.String, how: RevertHow },
  undo: {},
  redo: {}
}).pipe($I.annoteSchema("Action", { description: "One thing the person did on the review" }))

/** The decoded value of `Action`. */
export type Action = typeof Action.Type
/** Each case of `Action`, and `Action` as it is encoded. */
export declare namespace Action {
  /** Accept the proposed fix on these rows. */
  export type Accept = Extract<Action, { readonly type: "accept" }>
  /** Accept a group's fix on every row of it but the unticked. */
  export type AcceptGroup = Extract<Action, { readonly type: "acceptGroup" }>
  /** The person's own value for every row of a group but the unticked. */
  export type ChooseGroup = Extract<Action, { readonly type: "chooseGroup" }>
  /** Keep a row over the rows that share its key. */
  export type Keep = Extract<Action, { readonly type: "keep" }>
  /** Leave these rows out. */
  export type LeaveOut = Extract<Action, { readonly type: "leaveOut" }>
  /** Put a left-out row back. */
  export type PutBack = Extract<Action, { readonly type: "putBack" }>
  /** A value the person typed into one cell. */
  export type Edit = Extract<Action, { readonly type: "edit" }>
  /** Take a group's fixes out of force. */
  export type RevertGroup = Extract<Action, { readonly type: "revertGroup" }>
  /** Take one fix on one row out of force. */
  export type Revert = Extract<Action, { readonly type: "revert" }>
  /** Take the last step back. */
  export type Undo = Extract<Action, { readonly type: "undo" }>
  /** Put the last step taken back in force again. */
  export type Redo = Extract<Action, { readonly type: "redo" }>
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
  export namespace Accept {
    export interface Encoded {
      readonly type: "accept"
      readonly rowIds: ReadonlyArray<string>
    }
  }
  export namespace AcceptGroup {
    export interface Encoded {
      readonly type: "acceptGroup"
      readonly groupId: string
      readonly except: ReadonlyArray<string>
    }
  }
  export namespace ChooseGroup {
    export interface Encoded {
      readonly type: "chooseGroup"
      readonly groupId: string
      readonly value: string
      readonly except: ReadonlyArray<string>
    }
  }
  export namespace Keep {
    export interface Encoded {
      readonly type: "keep"
      readonly rowId: string
    }
  }
  export namespace LeaveOut {
    export interface Encoded {
      readonly type: "leaveOut"
      readonly rowIds: ReadonlyArray<string>
    }
  }
  export namespace PutBack {
    export interface Encoded {
      readonly type: "putBack"
      readonly rowId: string
    }
  }
  export namespace Edit {
    export interface Encoded {
      readonly type: "edit"
      readonly rowId: string
      readonly column: string
      readonly value: string
    }
  }
  export namespace RevertGroup {
    export interface Encoded {
      readonly type: "revertGroup"
      readonly groupId: string
    }
  }
  export namespace Revert {
    export interface Encoded {
      readonly type: "revert"
      readonly rowId: string
      readonly column: string
      readonly how: RevertHow.Encoded
    }
  }
  export namespace Undo {
    export interface Encoded {
      readonly type: "undo"
    }
  }
  export namespace Redo {
    export interface Encoded {
      readonly type: "redo"
    }
  }
}
