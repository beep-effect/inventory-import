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

import { Picture } from "./Picture.value.ts"
import { RevisionByRow } from "./RevisionByRow.value.ts"
import { Said } from "./Said.value.ts"
import type { MadeOn } from "./State.value.ts"

const SeveralRows = S.Record(S.String, DecisionValue.pipe(S.Option, S.Array))

/** What the transition asks of whoever runs it. */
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
}).annotate({ description: "Work a draft transition asks its caller to perform" })
export type Intent = typeof Intent.Type
export declare namespace Intent {
  export type Send = Extract<Intent, { readonly _tag: "Send" }>
  export namespace Send {
    export interface Encoded {
      readonly _tag: "Send"
      readonly id: number
      readonly delta: DecisionDelta.Encoded
      readonly madeOn: MadeOn
      readonly over: Readonly<Record<string, ReadonlyArray<O.Option<DecisionValue.Encoded>>>>
    }
  }
  export type Say = Extract<Intent, { readonly _tag: "Say" }>
  export namespace Say {
    export interface Encoded {
      readonly _tag: "Say"
      readonly what: Said.Encoded
    }
  }
  export type Ask = Extract<Intent, { readonly _tag: "Ask" }>
  export namespace Ask {
    export interface Encoded {
      readonly _tag: "Ask"
    }
  }
  export type Put = Extract<Intent, { readonly _tag: "Put" }>
  export namespace Put {
    export interface Encoded {
      readonly _tag: "Put"
      readonly revision: number
      readonly decisions: SavedDecisions.Encoded
    }
  }
  export type Restart = Extract<Intent, { readonly _tag: "Restart" }>
  export namespace Restart {
    export interface Encoded {
      readonly _tag: "Restart"
      readonly announce: boolean
    }
  }
  export type Confirm = Extract<Intent, { readonly _tag: "Confirm" }>
  export namespace Confirm {
    export interface Encoded {
      readonly _tag: "Confirm"
      readonly id: number
      readonly delta: DecisionDelta.Encoded
      readonly madeOn: MadeOn
      readonly revision: number
    }
  }
  export type Encoded = Send.Encoded | Say.Encoded | Ask.Encoded | Put.Encoded | Restart.Encoded | Confirm.Encoded
}
