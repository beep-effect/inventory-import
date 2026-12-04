/**
 * The review's draft against a server and a network that answer in any order, as one world that commands are played in.
 * The server does what the real one does with a save: a row that waited is written only over what it names, a part made
 * before its column was matched again is not applied, and a closed import refuses. After every command the rules that a
 * wrong result would break are checked (`holds`, in `draftWorldPlay.ts`): each decision the person made is on the server, waiting, a side of a
 * line, or named; and nothing somebody else decided is ever overwritten unasked.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { sameDecision } from "@inventory/catalog-web/Draft/Draft.rules"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { shown } from "@inventory/catalog-web/Draft/DraftHolds.rules"
import type { Picture } from "@inventory/catalog-web/Draft/values/Picture.value"
import type { MadeOn, RowChanges, Several } from "@inventory/catalog-web/Draft/values/State.value"
import type { TakenBackAt } from "@inventory/catalog-web/Draft/values/TakenBackAt.value"
import type { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"

import { $I } from "../../src/internal/identity.ts"

export type Value = O.Option<SavedDecisions[string]>

export const out = decisionFromFlags({ out: true })
export const kept = decisionFromFlags({ kept: true })
export const accepted = decisionFromFlags({ accepted: ["unitCost"] })

export const simulatedRows = ["row-101", "row-102", "row-103"] as const
const Row = LiteralKit(simulatedRows).pipe(
  $I.annotate("OracleRow", { description: "A row of the simulated import" })
)
/** True for one of the world's rows. */
export const isRow = S.is(Row)
const To = LiteralKit(["Out", "Kept", "Accepted", "AcceptedOut", "Empty", "Nothing"]).pipe(
  $I.annotate("OracleTo", {
    description: "A decision the model can make on a row"
  })
)
type To = typeof To.Type
/** Which of the saves out: the one the draft waits for, or an earlier one it no longer does. */
const Which = LiteralKit(["First", "Last"]).pipe(
  $I.annotate("OracleWhich", { description: "Which in-flight save the simulated server sees" })
)

/** Everything that can happen, in any order. */
export const Command = S.TaggedUnion({
  Decide: { row: Row, to: To },
  SomeoneElse: { row: Row, to: To },
  /** Somebody matches the column the accepts rest on: the stored ones are taken back. */
  Match: {},
  ServerTakesSave: { which: Which },
  SaveAnswers: { which: Which },
  SaveFails: { which: Which },
  SaveSignedOut: { which: Which },
  SaveRefused: { which: Which },
  SaveAgain: {},
  ReturnToTab: {},
  ServerTakesRead: {},
  ReadArrives: {},
  OtherAnswerSent: {},
  OtherAnswerArrives: {},
  Leave: {},
  ComeBack: {},
  ComeBackQuickly: {},
  Reload: {},
  /** A closed tab's entry is taken up: a decision of one row (and of it refused, or landed on the server), or a line. */
  TakeUp: {
    row: Row,
    to: To,
    beside: S.Literals(["No", "Refused", "Another"]),
    as: S.Literals(["Waiting", "Landed", "Refused"])
  },
  Settle: { row: Row, which: S.Literals(["Theirs", "First", "Second"]) },
  SettleAll: { which: S.Literals(["Theirs", "First"]) },
  SomeoneConfirms: {},
  SomeoneReopens: {},
  PressConfirm: {},
  ServerTakesConfirm: {},
  ConfirmAnswers: {},
  ConfirmFails: {},
  /** The import is removed: what the person had of it is named, and that is the end. */
  Removed: {}
})
export type Command = typeof Command.Type
export declare namespace Command {
  export type Decide = Extract<Command, { readonly _tag: "Decide" }>
  export namespace Decide {
    export interface Encoded {
      readonly _tag: "Decide"
      readonly row: "row-101" | "row-102" | "row-103"
      readonly to: To
    }
  }
  export type SomeoneElse = Extract<Command, { readonly _tag: "SomeoneElse" }>
  export namespace SomeoneElse {
    export interface Encoded {
      readonly _tag: "SomeoneElse"
      readonly row: "row-101" | "row-102" | "row-103"
      readonly to: To
    }
  }
  export type Match = Extract<Command, { readonly _tag: "Match" }>
  export namespace Match {
    export interface Encoded {
      readonly _tag: "Match"
    }
  }
  export type ServerTakesSave = Extract<Command, { readonly _tag: "ServerTakesSave" }>
  export namespace ServerTakesSave {
    export interface Encoded {
      readonly _tag: "ServerTakesSave"
      readonly which: "First" | "Last"
    }
  }
  export type SaveAnswers = Extract<Command, { readonly _tag: "SaveAnswers" }>
  export namespace SaveAnswers {
    export interface Encoded {
      readonly _tag: "SaveAnswers"
      readonly which: "First" | "Last"
    }
  }
  export type SaveFails = Extract<Command, { readonly _tag: "SaveFails" }>
  export namespace SaveFails {
    export interface Encoded {
      readonly _tag: "SaveFails"
      readonly which: "First" | "Last"
    }
  }
  export type SaveSignedOut = Extract<Command, { readonly _tag: "SaveSignedOut" }>
  export namespace SaveSignedOut {
    export interface Encoded {
      readonly _tag: "SaveSignedOut"
      readonly which: "First" | "Last"
    }
  }
  export type SaveRefused = Extract<Command, { readonly _tag: "SaveRefused" }>
  export namespace SaveRefused {
    export interface Encoded {
      readonly _tag: "SaveRefused"
      readonly which: "First" | "Last"
    }
  }
  export type SaveAgain = Extract<Command, { readonly _tag: "SaveAgain" }>
  export namespace SaveAgain {
    export interface Encoded {
      readonly _tag: "SaveAgain"
    }
  }
  export type ReturnToTab = Extract<Command, { readonly _tag: "ReturnToTab" }>
  export namespace ReturnToTab {
    export interface Encoded {
      readonly _tag: "ReturnToTab"
    }
  }
  export type ServerTakesRead = Extract<Command, { readonly _tag: "ServerTakesRead" }>
  export namespace ServerTakesRead {
    export interface Encoded {
      readonly _tag: "ServerTakesRead"
    }
  }
  export type ReadArrives = Extract<Command, { readonly _tag: "ReadArrives" }>
  export namespace ReadArrives {
    export interface Encoded {
      readonly _tag: "ReadArrives"
    }
  }
  export type OtherAnswerSent = Extract<Command, { readonly _tag: "OtherAnswerSent" }>
  export namespace OtherAnswerSent {
    export interface Encoded {
      readonly _tag: "OtherAnswerSent"
    }
  }
  export type OtherAnswerArrives = Extract<Command, { readonly _tag: "OtherAnswerArrives" }>
  export namespace OtherAnswerArrives {
    export interface Encoded {
      readonly _tag: "OtherAnswerArrives"
    }
  }
  export type Leave = Extract<Command, { readonly _tag: "Leave" }>
  export namespace Leave {
    export interface Encoded {
      readonly _tag: "Leave"
    }
  }
  export type ComeBack = Extract<Command, { readonly _tag: "ComeBack" }>
  export namespace ComeBack {
    export interface Encoded {
      readonly _tag: "ComeBack"
    }
  }
  export type ComeBackQuickly = Extract<Command, { readonly _tag: "ComeBackQuickly" }>
  export namespace ComeBackQuickly {
    export interface Encoded {
      readonly _tag: "ComeBackQuickly"
    }
  }
  export type Reload = Extract<Command, { readonly _tag: "Reload" }>
  export namespace Reload {
    export interface Encoded {
      readonly _tag: "Reload"
    }
  }
  export type TakeUp = Extract<Command, { readonly _tag: "TakeUp" }>
  export namespace TakeUp {
    export interface Encoded {
      readonly _tag: "TakeUp"
      readonly row: "row-101" | "row-102" | "row-103"
      readonly to: To
      readonly beside: "No" | "Refused" | "Another"
      readonly as: "Waiting" | "Landed" | "Refused"
    }
  }
  export type Settle = Extract<Command, { readonly _tag: "Settle" }>
  export namespace Settle {
    export interface Encoded {
      readonly _tag: "Settle"
      readonly row: "row-101" | "row-102" | "row-103"
      readonly which: "Theirs" | "First" | "Second"
    }
  }
  export type SettleAll = Extract<Command, { readonly _tag: "SettleAll" }>
  export namespace SettleAll {
    export interface Encoded {
      readonly _tag: "SettleAll"
      readonly which: "Theirs" | "First"
    }
  }
  export type SomeoneConfirms = Extract<Command, { readonly _tag: "SomeoneConfirms" }>
  export namespace SomeoneConfirms {
    export interface Encoded {
      readonly _tag: "SomeoneConfirms"
    }
  }
  export type SomeoneReopens = Extract<Command, { readonly _tag: "SomeoneReopens" }>
  export namespace SomeoneReopens {
    export interface Encoded {
      readonly _tag: "SomeoneReopens"
    }
  }
  export type PressConfirm = Extract<Command, { readonly _tag: "PressConfirm" }>
  export namespace PressConfirm {
    export interface Encoded {
      readonly _tag: "PressConfirm"
    }
  }
  export type ServerTakesConfirm = Extract<Command, { readonly _tag: "ServerTakesConfirm" }>
  export namespace ServerTakesConfirm {
    export interface Encoded {
      readonly _tag: "ServerTakesConfirm"
    }
  }
  export type ConfirmAnswers = Extract<Command, { readonly _tag: "ConfirmAnswers" }>
  export namespace ConfirmAnswers {
    export interface Encoded {
      readonly _tag: "ConfirmAnswers"
    }
  }
  export type ConfirmFails = Extract<Command, { readonly _tag: "ConfirmFails" }>
  export namespace ConfirmFails {
    export interface Encoded {
      readonly _tag: "ConfirmFails"
    }
  }
  export type Removed = Extract<Command, { readonly _tag: "Removed" }>
  export namespace Removed {
    export interface Encoded {
      readonly _tag: "Removed"
    }
  }
  export type Encoded =
    | Decide.Encoded
    | SomeoneElse.Encoded
    | Match.Encoded
    | ServerTakesSave.Encoded
    | SaveAnswers.Encoded
    | SaveFails.Encoded
    | SaveSignedOut.Encoded
    | SaveRefused.Encoded
    | SaveAgain.Encoded
    | ReturnToTab.Encoded
    | ServerTakesRead.Encoded
    | ReadArrives.Encoded
    | OtherAnswerSent.Encoded
    | OtherAnswerArrives.Encoded
    | Leave.Encoded
    | ComeBack.Encoded
    | ComeBackQuickly.Encoded
    | Reload.Encoded
    | TakeUp.Encoded
    | Settle.Encoded
    | SettleAll.Encoded
    | SomeoneConfirms.Encoded
    | SomeoneReopens.Encoded
    | PressConfirm.Encoded
    | ServerTakesConfirm.Encoded
    | ConfirmAnswers.Encoded
    | ConfirmFails.Encoded
    | Removed.Encoded
}

export const valueOf = (to: To): Value => {
  const values: Record<To, Value> = {
    Out: O.some(out),
    Kept: O.some(kept),
    Accepted: O.some(accepted),
    AcceptedOut: O.some(decisionFromFlags({ accepted: ["unitCost"], out: true })),
    Empty: O.some(decisionFromFlags({})),
    Nothing: O.none()
  }
  return values[to]
}

export const change: {
  (to: To): (row: string) => RowChanges
  (row: string, to: To): RowChanges
} = dual(2, (row: string, to: To): RowChanges => ({ [row]: valueOf(to) }))

/** Who wrote a decision the server holds. */
export const Writer = LiteralKit(["ThisTab", "AnotherTab", "SomebodyElse"]).pipe(
  $I.annotate("OracleWriter", {
    description: "Who wrote the decision in the model"
  })
)
export type Writer = typeof Writer.Type
export declare namespace Writer {
  export type Encoded = "ThisTab" | "AnotherTab" | "SomebodyElse"
}
class WriterStart extends S.Opaque<WriterStart, { readonly brand: unique symbol }>()(
  S.Struct({
    by: Writer.pipe(
      S.withConstructorDefault(Effect.succeed<Writer>("SomebodyElse")),
      S.withDecodingDefaultTypeKey(Effect.succeed<Writer>("SomebodyElse"))
    )
  }).pipe($I.annotate("WriterStart", { description: "The oracle's attribution before it recorded a writer" }))
) {}

/** Who wrote a decision when nothing says who did: the oracle's attribution before it recorded a writer. */
export const writerAtStart = (): Writer => WriterStart.make({}).by

/** The import as the server has it at one revision: what a read answers with. */
export interface Snapshot extends Pick<Picture, "revision" | "decisions"> {
  readonly open: boolean
  readonly confirms: number
  readonly matchedAt: number
  readonly takenBack: ReadonlyArray<TakenBackAt>
}

/** A save that is out: what it carries, and what the server will answer once it has taken it. */
export interface Save {
  readonly id: number
  readonly delta: DecisionDelta
  readonly madeOn: MadeOn
  readonly over: Several
  /** The rows that had not waited when it was sent, as the world itself recorded it (`waited`): its live presses. */
  readonly live: ReadonlyArray<string>
  readonly answer: O.Option<Omit<Extract<DraftState.Message, { readonly notApplied: unknown }>, "_tag" | "id">>
}

/** One decision the person made that must be somewhere. */
interface Fact {
  readonly row: string
  readonly value: Value
  readonly here: boolean
}

/** The screen, the server, and what is on its way between them. */
export interface WorldState {
  readonly draft: DraftState.State
  readonly server: Snapshot
  /** Every state the server has been in, by revision. */
  readonly history: Record<number, Snapshot>
  /** Every decision the server has held of each row. */
  readonly everHeld: Record<string, ReadonlyArray<Value>>
  /** The rows whose stored decision somebody else wrote. */
  readonly byElse: Record<string, boolean>
  /**
   * The rows whose stored decision a tab of the person's decided, as the server credits it: a save that changes what is
   * stored is its decider's, and one that sends it unchanged leaves the decider as it was, whoever sent it.
   */
  readonly decidedByHer: Record<string, boolean>
  /**
   * Every decision written of each row, and who wrote it: this tab, another tab of the person's, or somebody else. What
   * a match left of one is written by whoever wrote that one. A line that says somebody decided a row since is held to
   * it (`holds`).
   */
  readonly writes: Record<string, ReadonlyArray<{ readonly value: Value; readonly by: Writer }>>
  /**
   * Every decision of each row a tab of the person's sent, whatever became of it, and what the server stored of each:
   * `over` names values, not writers, so the server cannot tell a colleague's decision equal to one of these from hers
   * (see `replaces`).
   */
  readonly sentByHer: Record<string, ReadonlyArray<Value>>
  /**
   * What a pick on a line promised of a row: that what the server held then stays (Keep theirs, Keep what is saved),
   * or that the person's decision is written or asked about again (Use mine, Keep this tab's). Held until the person
   * decides the row again.
   */
  readonly promised: Record<string, { readonly stays: boolean; readonly value: Value }>
  /** What a stored decision was before a match took part of it back: it counts as that still. */
  readonly before: Record<string, ReadonlyArray<Value>>
  /** The import's view as the tab holds it: what every screen of the import reads. */
  readonly view: O.Option<Snapshot>
  /** The saves out, oldest first: the last is the draft's, unless it ended or was let go since. */
  readonly saves: ReadonlyArray<Save>
  /** The read that is out: on its way, or taken by the server with what it will answer. */
  readonly read: O.Option<O.Option<Snapshot>>
  /** Views on their way from other requests (a match, a card's Continue), oldest first. */
  readonly late: ReadonlyArray<Snapshot>
  /** The confirm that is out, what the screen showed when it was sent, and what the server did with it. */
  readonly confirm: O.Option<{
    readonly id: number
    readonly revision: number
    readonly delta: DecisionDelta
    readonly madeOn: MadeOn
    readonly shown: SavedDecisions
    readonly live: ReadonlyArray<string>
    readonly answer: O.Option<"Made" | "Moved" | "Stale">
  }>
  /** The person's decisions, each to be found somewhere. */
  readonly facts: ReadonlyArray<Fact>
  /** Every decision the person made of each row, in any tab: nothing else is ever sent. */
  readonly made: Record<string, ReadonlyArray<Value>>
  /** The decisions the person could see of each row (the screen's, a line's, a closed tab's own) before they pressed. */
  readonly couldSee: Record<string, ReadonlyArray<Value>>
  /** The same, for each decision of theirs that may be sent: as it was when they pressed. */
  readonly pressedOver: ReadonlyArray<{
    readonly row: string
    readonly value: Value
    readonly saw: ReadonlyArray<Value>
  }>
  /** The rows that are not a live press any more: they waited, or somebody saved since. */
  readonly waited: Record<string, boolean>
  /**
   * The rows whose line a closed tab's decision was taken up onto, beside this tab's own press (waiting or on its way),
   * which is as it was: that decision waited, and is never sent as a live press. Let go when the person decides the row
   * again with no decision of that tab's, not refused, standing on the line: what goes of the row is then this tab's
   * own, live or not as it was. With no press of this tab's beside it, the row itself waited (`waited`).
   */
  readonly besideWaited: Record<string, boolean>
  /** The decisions the server refused, until the person makes them again. */
  readonly refused: ReadonlyArray<{ readonly row: string; readonly value: Value }>
  /**
   * The decisions of each row this tab sent whose save's answer never came back (lost with a reload, or signed out), until
   * something newer is known of the row: she decides it or picks on its line, a save carrying it is answered or refused,
   * a confirm's answer says it was made, or a closed tab's decision of it is taken up. A row sent again as one of these is not counted as
   * sent as the server refused it: the check compares values, so a refused decision of the same value goes unflagged
   * while the entry stands.
   */
  readonly unanswered: Record<string, ReadonlyArray<Value>>
  /** The rows the server confirmed for the person, until somebody else changes the row or the person does again. */
  readonly confirmed: Record<string, Value>
  readonly restarts: number
  /** How many times the person was told that something changed on another screen. */
  readonly announced: number
  /** How many times the person was told something. */
  readonly said: number
  /** What the person was told of decisions let go. */
  readonly named: ReadonlyArray<{ readonly row: string; readonly value: Value }>
  readonly kept: O.Option<Waiting>
  /** The latest revision this tab has been told of: by a view put in place, or by a save's answer. */
  readonly told: number
  /** What the review region holds for itself: its decisions since it was last started, or none while it made none. */
  readonly region: O.Option<SavedDecisions>
  readonly removed: boolean
}

/** A stable test world whose state is replaced after each simulated step. */
export type World = MutableRef.MutableRef<WorldState>

export const updateWorld: {
  (patch: Partial<WorldState>): (world: World) => void
  (world: World, patch: Partial<WorldState>): void
} = dual(2, (world: World, patch: Partial<WorldState>): void => {
  world.current = { ...world.current, ...patch }
})

/** A world over an import with these decisions, before the review has opened. */
export const start = (decisions: SavedDecisions): World => {
  const server: Snapshot = { revision: 1, decisions, open: true, confirms: 0, matchedAt: 0, takenBack: [] }
  return MutableRef.make<WorldState>({
    draft: DraftState.initial,
    server,
    history: { 1: server },
    everHeld: {
      "row-101": [R.get(decisions, "row-101")],
      "row-102": [R.get(decisions, "row-102")],
      "row-103": [R.get(decisions, "row-103")]
    },
    byElse: {},
    decidedByHer: {},
    writes: {},
    sentByHer: {},
    promised: {},
    before: {},
    view: O.some(server),
    saves: [],
    read: O.none(),
    late: [],
    confirm: O.none(),
    facts: [],
    made: {},
    couldSee: {},
    pressedOver: [],
    waited: {},
    besideWaited: {},
    refused: [],
    unanswered: {},
    confirmed: {},
    restarts: 0,
    announced: 0,
    said: 0,
    named: [],
    kept: O.none(),
    told: 1,
    region: O.none(),
    removed: false
  })
}

/** Decisions as the person reads them: a row decided with nothing in it reads as one not decided. */
export const plain = (decisions: SavedDecisions): SavedDecisions =>
  R.filter(decisions, (one) => !sameDecision(O.some(one), O.none()))

/** What the person sees in the region: its own decisions, or the draft's while it has made none. */
export const regionShows = (world: World): SavedDecisions =>
  plain(O.match(world.current.region, { onNone: () => shown(world.current.draft), onSome: identity }))

const Choice = S.Int.check(S.isBetween({ minimum: 0, maximum: 999 }))
/** Which kind of thing happens next, and which of that kind: each drawn from what is enabled when its turn comes. */
export const Choices = S.Array(S.Tuple([Choice, Choice])).check(S.isMinLength(30), S.isMaxLength(60))
export type Choices = typeof Choices.Type
export declare namespace Choices {
  export type Encoded = ReadonlyArray<readonly [number, number]>
}
