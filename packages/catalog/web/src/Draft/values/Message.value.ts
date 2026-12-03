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

import { LinePick } from "./LinePick.value.ts"
import { ReturnedRows } from "./ReturnedRows.value.ts"
import { TakenBackAt } from "./TakenBackAt.value.ts"
import { Waiting } from "./Waiting.value.ts"

/** Everything that can happen to a draft. */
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
}).annotate({ description: "An event received by the review draft" })
export type Message = typeof Message.Type
export declare namespace Message {
  export type Opened = Extract<Message, { readonly _tag: "Opened" }>
  export namespace Opened {
    export interface Encoded {
      readonly _tag: "Opened"
      readonly kept: O.Option<Waiting.Encoded>
    }
  }
  export type Left = Extract<Message, { readonly _tag: "Left" }>
  export namespace Left {
    export interface Encoded {
      readonly _tag: "Left"
    }
  }
  export type TakenUp = Extract<Message, { readonly _tag: "TakenUp" }>
  export namespace TakenUp {
    export interface Encoded {
      readonly _tag: "TakenUp"
      readonly kept: Waiting.Encoded
      readonly here: boolean
    }
  }
  export type Decided = Extract<Message, { readonly _tag: "Decided" }>
  export namespace Decided {
    export interface Encoded {
      readonly _tag: "Decided"
      readonly changes: Readonly<Record<string, O.Option<DecisionValue.Encoded>>>
    }
  }
  export type SaveAnswered = Extract<Message, { readonly _tag: "SaveAnswered" }>
  export namespace SaveAnswered {
    export interface Encoded {
      readonly _tag: "SaveAnswered"
      readonly id: number
      readonly revision: number
      readonly changed: boolean
      readonly notApplied: ReadonlyArray<StaleAccept.Encoded>
      readonly decidedSince: ReadonlyArray<DecidedSince>
    }
  }
  export type SaveFailed = Extract<Message, { readonly _tag: "SaveFailed" }>
  export namespace SaveFailed {
    export interface Encoded {
      readonly _tag: "SaveFailed"
      readonly id: number
    }
  }
  export type SaveSignedOut = Extract<Message, { readonly _tag: "SaveSignedOut" }>
  export namespace SaveSignedOut {
    export interface Encoded {
      readonly _tag: "SaveSignedOut"
      readonly id: number
    }
  }
  export type SaveAgain = Extract<Message, { readonly _tag: "SaveAgain" }>
  export namespace SaveAgain {
    export interface Encoded {
      readonly _tag: "SaveAgain"
    }
  }
  export type SaveRefused = Extract<Message, { readonly _tag: "SaveRefused" }>
  export namespace SaveRefused {
    export interface Encoded {
      readonly _tag: "SaveRefused"
      readonly id: number
      readonly reason: string
    }
  }
  export type Settled = Extract<Message, { readonly _tag: "Settled" }>
  export namespace Settled {
    export interface Encoded {
      readonly _tag: "Settled"
      readonly picks: ReadonlyArray<LinePick.Encoded>
    }
  }
  export type ViewArrived = Extract<Message, { readonly _tag: "ViewArrived" }>
  export namespace ViewArrived {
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
  export type MatchStarted = Extract<Message, { readonly _tag: "MatchStarted" }>
  export namespace MatchStarted {
    export interface Encoded {
      readonly _tag: "MatchStarted"
    }
  }
  export type MatchEnded = Extract<Message, { readonly _tag: "MatchEnded" }>
  export namespace MatchEnded {
    export interface Encoded {
      readonly _tag: "MatchEnded"
    }
  }
  export type ConfirmPressed = Extract<Message, { readonly _tag: "ConfirmPressed" }>
  export namespace ConfirmPressed {
    export interface Encoded {
      readonly _tag: "ConfirmPressed"
    }
  }
  export type ConfirmDone = Extract<Message, { readonly _tag: "ConfirmDone" }>
  export namespace ConfirmDone {
    export interface Encoded {
      readonly _tag: "ConfirmDone"
      readonly revision: number
      readonly decisions: SavedDecisions.Encoded
      readonly id: number
    }
  }
  export type ConfirmMoved = Extract<Message, { readonly _tag: "ConfirmMoved" }>
  export namespace ConfirmMoved {
    export interface Encoded {
      readonly _tag: "ConfirmMoved"
      readonly id: number
      readonly revision: number
      readonly reason: string
    }
  }
  export type ConfirmFailed = Extract<Message, { readonly _tag: "ConfirmFailed" }>
  export namespace ConfirmFailed {
    export interface Encoded {
      readonly _tag: "ConfirmFailed"
      readonly id: number
    }
  }
  export type ConfirmStale = Extract<Message, { readonly _tag: "ConfirmStale" }>
  export namespace ConfirmStale {
    export interface Encoded {
      readonly _tag: "ConfirmStale"
      readonly id: number
      readonly accepts: ReadonlyArray<StaleAccept.Encoded>
    }
  }
  export type LeftOverNamed = Extract<Message, { readonly _tag: "LeftOverNamed" }>
  export namespace LeftOverNamed {
    export interface Encoded {
      readonly _tag: "LeftOverNamed"
    }
  }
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
