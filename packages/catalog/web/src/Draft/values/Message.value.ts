/**
 * The events a review draft can receive from the page or the server.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import type { RowDecision as DecisionValue } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"

import { $I } from "../../internal/identity.ts"
import { LinePick } from "./LinePick.value.ts"
import { ReturnedRows } from "./ReturnedRows.value.ts"
import { TakenBackAt } from "./TakenBackAt.value.ts"
import { Waiting } from "./Waiting.value.ts"

/**
 * An event received by the review draft
 *
 * @category models
 */
export const Message = S.TaggedUnion({
  /**
   * A step of the import that follows its draft is drawn, the first time or again. `kept`: what this browser kept from
   * before a reload, read when the step is drawn.
   */
  Opened: { kept: S.Option(Waiting) },
  /** A step of the import that follows its draft left the screen. */
  Left: {},
  /**
   * What a tab of the person's that is gone (closed or crashed) kept for this import, taken up by this tab; or, with
   * `here`, what this tab itself kept, read after its step had opened.
   */
  TakenUp: { kept: Waiting, here: S.Boolean },
  /** The person changed these rows. */
  Decided: { changes: ReturnedRows },
  /**
   * The server answered the save of this id: the draft is at `revision`, and `changed` says whether this save is
   * what moved it there. When it changed nothing (the server already held every row as sent), `revision` is not the
   * person's own next one: it is wherever the draft had got to, with whatever others decided on the way.
   */
  SaveAnswered: {
    id: S.Int,
    revision: S.Int,
    changed: S.Boolean,
    notApplied: S.Array(StaleAccept),
    decidedSince: DecidedSince.pipe(S.toType, S.Array)
  },
  /** The save did not get through (the network, a server error): the rows are not lost, and wait. */
  SaveFailed: { id: S.Int },
  /**
   * The save was not taken because nobody is signed in: not a refusal. The rows wait, kept in this browser, and are
   * sent after the person signs in again.
   */
  SaveSignedOut: { id: S.Int },
  /** The person pressed "Save again". */
  SaveAgain: {},
  /**
   * The server refused the rows (the import was confirmed or removed meanwhile, the role was taken away), with its
   * sentence for the person.
   */
  SaveRefused: { id: S.Int, reason: S.String },
  /** The person settled lines: which answer of each row stands. A refused decision is never sent by it. */
  Settled: { picks: S.Array(LinePick) },
  /**
   * A picture of the import arrived: a read, a match's answer, a card's Continue. `open`: whether the import can
   * still be decided; a picture of one that cannot ends the draft.
   */
  ViewArrived: {
    revision: S.Int,
    decisions: SavedDecisions,
    open: S.Boolean,
    confirms: S.Int,
    waiting: S.Boolean,
    matches: S.Array(S.Int),
    takenBack: S.Array(TakenBackAt)
  },
  MatchStarted: {},
  MatchEnded: {},
  /** The person pressed the confirm button. */
  ConfirmPressed: {},
  /**
   * The server made the confirm, and answered with the import as it now is: closed, with these decisions. Rows the
   * person decided while it was out were not part of it.
   */
  ConfirmDone: { revision: S.Int, decisions: SavedDecisions, id: S.Int },
  /**
   * The server refused the confirm and wrote nothing: the draft is at another revision than the one it named, or, at
   * that same `revision`, a stored item the confirm compares with changed, which its `reason` names.
   */
  ConfirmMoved: { id: S.Int, revision: S.Int, reason: S.String },
  /**
   * The confirm did not get through, or was refused for another reason (the import is closed): what was written is
   * not known until the import is read again.
   */
  ConfirmFailed: { id: S.Int },
  /** The server refused the confirm and wrote nothing: it carried accepts made before their column was matched again. */
  ConfirmStale: { id: S.Int, accepts: S.Array(StaleAccept) },
  /** The result screen has shown the rows that were left over. */
  LeftOverNamed: {}
}).pipe($I.annotate("Message", { description: "An event received by the review draft" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * The review step appeared, with any draft this tab kept before reloading.
   *
   * @category models
   */
  export type Opened = Extract<Message, { readonly _tag: "Opened" }>
  /**
   * The encoded payload type for the `Opened` case.
   *
   * @category models
   */
  export namespace Opened {
    /**
     * The open event with an optional encoded draft kept by this tab.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Opened"
      readonly kept: O.Option<Waiting.Encoded>
    }
  }
  /**
   * The review step left the screen.
   *
   * @category models
   */
  export type Left = Extract<Message, { readonly _tag: "Left" }>
  /**
   * The encoded payload type for the `Left` case.
   *
   * @category models
   */
  export namespace Left {
    /**
     * A departure event identified by its tag alone.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Left"
    }
  }
  /**
   * This tab recovered a draft from a disappeared tab or from its own saved state.
   *
   * @category models
   */
  export type TakenUp = Extract<Message, { readonly _tag: "TakenUp" }>
  /**
   * The encoded payload type for the `TakenUp` case.
   *
   * @category models
   */
  export namespace TakenUp {
    /**
     * The recovered draft and a flag identifying recovery from this same tab.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TakenUp"
      readonly kept: Waiting.Encoded
      readonly here: boolean
    }
  }
  /**
   * The person changed one or more row decisions.
   *
   * @category models
   */
  export type Decided = Extract<Message, { readonly _tag: "Decided" }>
  /**
   * The encoded payload type for the `Decided` case.
   *
   * @category models
   */
  export namespace Decided {
    /**
     * The changed row keys and their encoded decisions or removals.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Decided"
      readonly changes: Readonly<Record<string, O.Option<DecisionValue.Encoded>>>
    }
  }
  /**
   * The server answered a save with its resulting revision and any rows it did not apply.
   *
   * @category models
   */
  export type SaveAnswered = Extract<Message, { readonly _tag: "SaveAnswered" }>
  /**
   * The encoded payload type for the `SaveAnswered` case.
   *
   * @category models
   */
  export namespace SaveAnswered {
    /**
     * The correlated save answer, including the revision, whether it advanced and the decisions reported by the server.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SaveAnswered"
      readonly id: number
      readonly revision: number
      readonly changed: boolean
      readonly notApplied: ReadonlyArray<StaleAccept.Encoded>
      readonly decidedSince: ReadonlyArray<DecidedSince>
    }
  }
  /**
   * A save could not reach the server or returned a server error. The rows can be sent again.
   *
   * @category models
   */
  export type SaveFailed = Extract<Message, { readonly _tag: "SaveFailed" }>
  /**
   * The encoded payload type for the `SaveFailed` case.
   *
   * @category models
   */
  export namespace SaveFailed {
    /**
     * The failed save's correlation ID.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SaveFailed"
      readonly id: number
    }
  }
  /**
   * A save needs the person to sign in again before its rows can be sent.
   *
   * @category models
   */
  export type SaveSignedOut = Extract<Message, { readonly _tag: "SaveSignedOut" }>
  /**
   * The encoded payload type for the `SaveSignedOut` case.
   *
   * @category models
   */
  export namespace SaveSignedOut {
    /**
     * The correlation ID of the save that requires sign-in.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SaveSignedOut"
      readonly id: number
    }
  }
  /**
   * The person asked to retry saving the waiting rows.
   *
   * @category models
   */
  export type SaveAgain = Extract<Message, { readonly _tag: "SaveAgain" }>
  /**
   * The encoded payload type for the `SaveAgain` case.
   *
   * @category models
   */
  export namespace SaveAgain {
    /**
     * A save retry identified by its tag alone.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SaveAgain"
    }
  }
  /**
   * The server refused the save, with a reason the person can read.
   *
   * @category models
   */
  export type SaveRefused = Extract<Message, { readonly _tag: "SaveRefused" }>
  /**
   * The encoded payload type for the `SaveRefused` case.
   *
   * @category models
   */
  export namespace SaveRefused {
    /**
     * The refused save's correlation ID and the server's reason.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SaveRefused"
      readonly id: number
      readonly reason: string
    }
  }
  /**
   * The person chose which decision stands on each row under review.
   *
   * @category models
   */
  export type Settled = Extract<Message, { readonly _tag: "Settled" }>
  /**
   * The encoded payload type for the `Settled` case.
   *
   * @category models
   */
  export namespace Settled {
    /**
     * The selected row decisions in their encoded form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Settled"
      readonly picks: ReadonlyArray<LinePick.Encoded>
    }
  }
  /**
   * The server view arrived with its decisions and whether the import is still open.
   *
   * @category models
   */
  export type ViewArrived = Extract<Message, { readonly _tag: "ViewArrived" }>
  /**
   * The encoded payload type for the `ViewArrived` case.
   *
   * @category models
   */
  export namespace ViewArrived {
    /**
     * The revision, encoded row decisions and review status received in a server view.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ViewArrived"
      readonly revision: number
      readonly decisions: SavedDecisions.Encoded
      readonly open: boolean
      readonly confirms: number
      readonly waiting: boolean
      readonly matches: ReadonlyArray<number>
      readonly takenBack: ReadonlyArray<TakenBackAt.Encoded>
    }
  }
  /**
   * Column matching began for the import.
   *
   * @category models
   */
  export type MatchStarted = Extract<Message, { readonly _tag: "MatchStarted" }>
  /**
   * The encoded payload type for the `MatchStarted` case.
   *
   * @category models
   */
  export namespace MatchStarted {
    /**
     * A match start identified by its tag alone.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MatchStarted"
    }
  }
  /**
   * Column matching finished for the import.
   *
   * @category models
   */
  export type MatchEnded = Extract<Message, { readonly _tag: "MatchEnded" }>
  /**
   * The encoded payload type for the `MatchEnded` case.
   *
   * @category models
   */
  export namespace MatchEnded {
    /**
     * A match end identified by its tag alone.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MatchEnded"
    }
  }
  /**
   * The person pressed confirm on the review draft.
   *
   * @category models
   */
  export type ConfirmPressed = Extract<Message, { readonly _tag: "ConfirmPressed" }>
  /**
   * The encoded payload type for the `ConfirmPressed` case.
   *
   * @category models
   */
  export namespace ConfirmPressed {
    /**
     * A confirm press identified by its tag alone.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConfirmPressed"
    }
  }
  /**
   * The server confirmed the import and returned its final decisions.
   *
   * @category models
   */
  export type ConfirmDone = Extract<Message, { readonly _tag: "ConfirmDone" }>
  /**
   * The encoded payload type for the `ConfirmDone` case.
   *
   * @category models
   */
  export namespace ConfirmDone {
    /**
     * The completed confirm's correlation ID, final revision and encoded decisions.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConfirmDone"
      readonly revision: number
      readonly decisions: SavedDecisions.Encoded
      readonly id: number
    }
  }
  /**
   * The server refused to confirm because the draft or a stored item it compared had changed.
   *
   * @category models
   */
  export type ConfirmMoved = Extract<Message, { readonly _tag: "ConfirmMoved" }>
  /**
   * The encoded payload type for the `ConfirmMoved` case.
   *
   * @category models
   */
  export namespace ConfirmMoved {
    /**
     * The refused confirm's correlation ID, reported revision and reason.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConfirmMoved"
      readonly id: number
      readonly revision: number
      readonly reason: string
    }
  }
  /**
   * A confirm failed and the draft must be read again to learn what the server wrote.
   *
   * @category models
   */
  export type ConfirmFailed = Extract<Message, { readonly _tag: "ConfirmFailed" }>
  /**
   * The encoded payload type for the `ConfirmFailed` case.
   *
   * @category models
   */
  export namespace ConfirmFailed {
    /**
     * The failed confirm's correlation ID.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConfirmFailed"
      readonly id: number
    }
  }
  /**
   * A confirm carried accepts made before their columns were matched again, and the server refused it.
   *
   * @category models
   */
  export type ConfirmStale = Extract<Message, { readonly _tag: "ConfirmStale" }>
  /**
   * The encoded payload type for the `ConfirmStale` case.
   *
   * @category models
   */
  export namespace ConfirmStale {
    /**
     * The refused confirm's correlation ID and the encoded accepts that were taken back.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConfirmStale"
      readonly id: number
      readonly accepts: ReadonlyArray<StaleAccept.Encoded>
    }
  }
  /**
   * The result screen showed the rows left over after confirmation.
   *
   * @category models
   */
  export type LeftOverNamed = Extract<Message, { readonly _tag: "LeftOverNamed" }>
  /**
   * The encoded payload type for the `LeftOverNamed` case.
   *
   * @category models
   */
  export namespace LeftOverNamed {
    /**
     * An acknowledgment of the result screen identified by its tag alone.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LeftOverNamed"
    }
  }
  /**
   * The full set of draft events with their payloads in encoded form.
   *
   * @category models
   */
  export type Encoded =
    | Opened.Encoded
    | Left.Encoded
    | TakenUp.Encoded
    | Decided.Encoded
    | SaveAnswered.Encoded
    | SaveFailed.Encoded
    | SaveSignedOut.Encoded
    | SaveAgain.Encoded
    | SaveRefused.Encoded
    | Settled.Encoded
    | ViewArrived.Encoded
    | MatchStarted.Encoded
    | MatchEnded.Encoded
    | ConfirmPressed.Encoded
    | ConfirmDone.Encoded
    | ConfirmMoved.Encoded
    | ConfirmFailed.Encoded
    | ConfirmStale.Encoded
    | LeftOverNamed.Encoded
}
