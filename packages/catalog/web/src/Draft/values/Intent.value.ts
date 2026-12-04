/**
 * The ordered work a review draft can ask its caller to perform.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { RowDecision as DecisionValue } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { $I } from "../../internal/identity.ts"
import { Picture } from "./Picture.value.ts"
import { RevisionByRow } from "./RevisionByRow.value.ts"
import { Said } from "./Said.value.ts"
import type { MadeOn } from "./State.value.ts"

const SeveralRows = S.Record(S.String, DecisionValue.pipe(S.Option, S.Array))

/**
 * Work a draft transition asks its caller to perform
 *
 * @category models
 */
export const Intent = S.TaggedUnion({
  /**
   * Send these rows to the server, each made on the revision `madeOn` names and, where it waited, to be written over
   * what `over` names only; say how it went with `SaveAnswered`, `SaveFailed`, `SaveSignedOut` or `SaveRefused`, and
   * this id.
   */
  Send: { id: S.Int, delta: DecisionDelta, madeOn: RevisionByRow, over: SeveralRows },
  /** Tell the person. */
  Say: { what: Said },
  /** Ask the server for the import again. */
  Ask: {},
  /** The person's own save moved the draft on by one: put that into the view held, with no request. */
  Put: Picture.fields,
  /** The decisions under the region changed: draw it again from what is shown now. `announce`: say it was elsewhere. */
  Restart: { announce: S.Boolean },
  /**
   * Confirm the import as the screen shows it: the picture of `revision`, with the person's rows the server has not
   * been sent. Sent once; say how it went with `ConfirmDone`, `ConfirmMoved`, `ConfirmStale` or `ConfirmFailed`, and
   * this id.
   */
  Confirm: { id: S.Int, delta: DecisionDelta, madeOn: RevisionByRow, revision: S.Int }
}).pipe($I.annotate("Intent", { description: "Work a draft transition asks its caller to perform" }))
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * A save of the changed rows at the revisions they were decided on.
   *
   * @category models
   */
  export type Send = Extract<Intent, { readonly _tag: "Send" }>
  /**
   * The encoded payload type for the `Send` case.
   *
   * @category models
   */
  export namespace Send {
    /**
     * The save request's correlation ID, row changes and permitted prior decisions in encoded form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Send"
      readonly id: number
      readonly delta: DecisionDelta.Encoded
      readonly madeOn: MadeOn
      readonly over: Readonly<Record<string, ReadonlyArray<O.Option<DecisionValue.Encoded>>>>
    }
  }
  /**
   * A notice for the person reviewing the draft.
   *
   * @category models
   */
  export type Say = Extract<Intent, { readonly _tag: "Say" }>
  /**
   * The encoded payload type for the `Say` case.
   *
   * @category models
   */
  export namespace Say {
    /**
     * The notice the caller should show, in its encoded form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Say"
      readonly what: Said.Encoded
    }
  }
  /**
   * A request for a fresh server view of the import.
   *
   * @category models
   */
  export type Ask = Extract<Intent, { readonly _tag: "Ask" }>
  /**
   * The encoded payload type for the `Ask` case.
   *
   * @category models
   */
  export namespace Ask {
    /**
     * A request for the latest view, identified by its tag alone.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ask"
    }
  }
  /**
   * A server picture advanced by the person's own save.
   *
   * @category models
   */
  export type Put = Extract<Intent, { readonly _tag: "Put" }>
  /**
   * The encoded payload type for the `Put` case.
   *
   * @category models
   */
  export namespace Put {
    /**
     * The saved revision and encoded decisions to put into the view.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Put"
      readonly revision: number
      readonly decisions: SavedDecisions.Encoded
    }
  }
  /**
   * A request to rebuild the review region from the decisions now shown.
   *
   * @category models
   */
  export type Restart = Extract<Intent, { readonly _tag: "Restart" }>
  /**
   * The encoded payload type for the `Restart` case.
   *
   * @category models
   */
  export namespace Restart {
    /**
     * The restart request and its flag for announcing an outside change.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Restart"
      readonly announce: boolean
    }
  }
  /**
   * A request to confirm the import at the revision currently shown, together with the person's unsent changes.
   *
   * @category models
   */
  export type Confirm = Extract<Intent, { readonly _tag: "Confirm" }>
  /**
   * The encoded payload type for the `Confirm` case.
   *
   * @category models
   */
  export namespace Confirm {
    /**
     * The confirm request's correlation ID, encoded row changes and the server revision it names.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Confirm"
      readonly id: number
      readonly delta: DecisionDelta.Encoded
      readonly madeOn: MadeOn
      readonly revision: number
    }
  }
  /**
   * The actions a draft transition can return, with each case's encoded payload.
   *
   * @category models
   */
  export type Encoded = Send.Encoded | Say.Encoded | Ask.Encoded | Put.Encoded | Restart.Encoded | Confirm.Encoded
}
