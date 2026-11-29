/**
 * The review's draft against a server and a network that answer in any order, as one world that commands are played in.
 * The server does what the real one does with a save: a row that waited is written only over what it names, a part made
 * before its column was matched again is not applied, and a closed import refuses. After every command the rules that a
 * wrong result would break are checked (`holds`): each decision the person made is on the server, waiting, a side of a
 * line, or named; and nothing somebody else decided is ever overwritten unasked.
 *
 * @packageDocumentation
 */
import { expect } from "@effect/vitest"
import { assertTrue, fail } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as Formatter from "effect/Formatter"
import { identity, dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/Decision.payload"
import type { DecisionDelta, SavedDecisions } from "@inventory/catalog-contract/Import/Decision.payload"
import { DraftEvent, emptyDraft, over, sameDecision, shown } from "../../src/Draft.state.ts"
import type { Draft, MadeOn, Picture, RowChanges, Several, Waiting } from "../../src/Draft.state.ts"
import { dispatchIn, isPartOf, pending, placed, rows, saveOf } from "./draftWorldParts.ts"
import { runIn } from "./draftWorldCommands.ts"
import type { Writer } from "./draftWorldCommands.ts"

export type Value = O.Option<SavedDecisions[string]>

export const out = decisionFromFlags({ out: true })
export const kept = decisionFromFlags({ kept: true })
export const accepted = decisionFromFlags({ accepted: ["unitCost"] })

const Row = S.Literals(["a", "b", "c"])
const To = S.Literals(["out", "kept", "accepted", "acceptedOut", "empty", "nothing"])
type To = typeof To.Type
/** Which of the saves out: the one the draft waits for, or an earlier one it no longer does. */
const Which = S.Literals(["first", "last"])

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
    beside: S.Literals(["no", "refused", "another"]),
    as: S.Literals(["waiting", "landed", "refused"])
  },
  Settle: { row: Row, which: S.Literals(["theirs", "first", "second"]) },
  SettleAll: { which: S.Literals(["theirs", "first"]) },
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
      readonly row: "a" | "b" | "c"
      readonly to: To
    }
  }
  export type SomeoneElse = Extract<Command, { readonly _tag: "SomeoneElse" }>
  export namespace SomeoneElse {
    export interface Encoded {
      readonly _tag: "SomeoneElse"
      readonly row: "a" | "b" | "c"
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
      readonly which: "first" | "last"
    }
  }
  export type SaveAnswers = Extract<Command, { readonly _tag: "SaveAnswers" }>
  export namespace SaveAnswers {
    export interface Encoded {
      readonly _tag: "SaveAnswers"
      readonly which: "first" | "last"
    }
  }
  export type SaveFails = Extract<Command, { readonly _tag: "SaveFails" }>
  export namespace SaveFails {
    export interface Encoded {
      readonly _tag: "SaveFails"
      readonly which: "first" | "last"
    }
  }
  export type SaveSignedOut = Extract<Command, { readonly _tag: "SaveSignedOut" }>
  export namespace SaveSignedOut {
    export interface Encoded {
      readonly _tag: "SaveSignedOut"
      readonly which: "first" | "last"
    }
  }
  export type SaveRefused = Extract<Command, { readonly _tag: "SaveRefused" }>
  export namespace SaveRefused {
    export interface Encoded {
      readonly _tag: "SaveRefused"
      readonly which: "first" | "last"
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
      readonly row: "a" | "b" | "c"
      readonly to: To
      readonly beside: "no" | "refused" | "another"
      readonly as: "waiting" | "landed" | "refused"
    }
  }
  export type Settle = Extract<Command, { readonly _tag: "Settle" }>
  export namespace Settle {
    export interface Encoded {
      readonly _tag: "Settle"
      readonly row: "a" | "b" | "c"
      readonly which: "theirs" | "first" | "second"
    }
  }
  export type SettleAll = Extract<Command, { readonly _tag: "SettleAll" }>
  export namespace SettleAll {
    export interface Encoded {
      readonly _tag: "SettleAll"
      readonly which: "theirs" | "first"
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
    out: O.some(out),
    kept: O.some(kept),
    accepted: O.some(accepted),
    acceptedOut: O.some(decisionFromFlags({ accepted: ["unitCost"], out: true })),
    empty: O.some(decisionFromFlags({})),
    nothing: O.none()
  }
  return values[to]
}

export const change: {
  (to: To): (row: string) => RowChanges
  (row: string, to: To): RowChanges
} = dual(2, (row: string, to: To): RowChanges => ({ [row]: valueOf(to) }))

/** The import as the server has it at one revision: what a read answers with. */
export interface Snapshot extends Picture {
  readonly open: boolean
  readonly confirms: number
  readonly matchedAt: number
  readonly takenBack: ReadonlyArray<{ readonly revision: number; readonly rows: ReadonlyArray<string> }>
}

/** A save that is out: what it carries, and what the server will answer once it has taken it. */
export interface Save {
  readonly id: number
  readonly delta: DecisionDelta
  readonly madeOn: MadeOn
  readonly over: Several
  /** The rows that had not waited when it was sent, as the world itself recorded it (`waited`): its live presses. */
  readonly live: ReadonlyArray<string>
  readonly answer: O.Option<Omit<Extract<DraftEvent, { readonly notApplied: unknown }>, "_tag" | "id">>
}

/** One decision the person made that must be somewhere. */
interface Fact {
  readonly row: string
  readonly value: Value
  readonly here: boolean
}

/** The screen, the server, and what is on its way between them. */
export interface WorldState {
  readonly draft: Draft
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
    readonly answer: O.Option<"made" | "moved" | "stale">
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

const start = (decisions: SavedDecisions): World => {
  const server: Snapshot = { revision: 1, decisions, open: true, confirms: 0, matchedAt: 0, takenBack: [] }
  return MutableRef.make<WorldState>({
    draft: emptyDraft,
    server,
    history: { 1: server },
    everHeld: { a: [R.get(decisions, "a")], b: [R.get(decisions, "b")], c: [R.get(decisions, "c")] },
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
const plain = (decisions: SavedDecisions): SavedDecisions =>
  R.filter(decisions, (one) => !sameDecision(O.some(one), O.none()))

/** What the person sees in the region: its own decisions, or the draft's while it has made none. */
export const regionShows = (world: World): SavedDecisions =>
  plain(O.match(world.current.region, { onNone: () => shown(world.current.draft), onSome: identity }))

/** Nothing is on its way between the screen and the server, and nothing of the person's waits to be sent. */
const still = (world: World): boolean =>
  A.isReadonlyArrayEmpty(world.current.saves) &&
  O.isNone(world.current.read) &&
  O.isNone(world.current.confirm) &&
  A.isReadonlyArrayEmpty(world.current.late) &&
  O.isNone(world.current.draft.flight) &&
  R.isEmptyReadonlyRecord(world.current.draft.unsent)

/**
 * True once this tab's view says the import is closed, and nothing the draft was told since says it was opened again
 * (a save's answer of a later revision: the read it asks for brings the newer view).
 */
const toldClosed = (world: World): boolean =>
  O.exists(
    world.current.view,
    (view) =>
      !view.open &&
      O.match(world.current.draft.landed, {
        onNone: () => view.revision >= 0,
        onSome: (landed) => view.revision >= landed.at
      })
  )

/** Holds after every step, whatever happened before it. */
export const holds = (world: World): void => {
  const { draft } = world.current
  // A decision the person made is on the server, waiting, a side of a line, or named: never neither, whatever was lost
  // on the way and whatever page this is.
  const now = [...placed(draft), ...world.current.named]
  for (const fact of world.current.facts) {
    const somewhere =
      A.some(now, (one) => one.row === fact.row && isPartOf(fact.value, one.value)) ||
      O.exists(R.get(world.current.everHeld, fact.row), (history) =>
        A.some(history, (held) => isPartOf(fact.value, held))
      )
    expect(somewhere, `${Formatter.format(fact)} is not on the server, waiting, on a line or named`).toBe(true)
  }
  // What was named has been: it is not expected anywhere else any more.
  updateWorld(world, {
    facts: A.filter(
      world.current.facts,
      (fact) => !A.some(world.current.named, (one) => one.row === fact.row && isPartOf(fact.value, one.value))
    )
  })
  updateWorld(world, { named: [] })
  if (world.current.removed) return
  // The screen never claims a revision the server has not reached, nor one revision for another picture.
  O.map(draft.held, (held) => {
    expect(held.revision, "the screen claims a revision the server has not reached").toBeLessThanOrEqual(
      world.current.server.revision
    )
    expect(held.decisions, "the picture held is not what the server held at that revision").toEqual(
      world.current.history[held.revision]?.decisions
    )
  })
  // A row is never sent by itself while its line has an answer that can be.
  for (const [row, line] of R.toEntries(draft.lines)) {
    expect(
      R.has(draft.unsent, row) && O.isSome(draft.held) && A.some(line.sides, (side) => O.isNone(side.refused)),
      `row ${row} waits beside a line that asks which decision stands`
    ).toBe(false)
    expect(line.sides.length, "a line with nothing on it").toBeGreaterThan(0)
    // Each decision once among the closed tabs' (this tab's own may be one of them too: it is read once).
    const closed = A.filter(line.sides, (side) => !side.here)
    const each = A.dedupeWith(closed, (one, other) => sameDecision(one.decision, other.decision))
    expect(each.length, `row ${row} has the same decision of closed tabs twice on its line`).toBe(closed.length)
    expect(A.filter(line.sides, (side) => side.here).length, "two of this tab's on one line").toBeLessThanOrEqual(1)
  }
  // While the step is drawn, what it holds of the server is the view the tab holds: never ahead of it, never behind.
  // (A confirmed import keeps no draft: its screen is the result. While this screen's own confirm is out, its answer
  // says whether it is the one that closed the import.)
  if (draft.onScreen && toldClosed(world)) {
    if (draft.confirm === "out") return
    expect(
      [O.isNone(draft.held), O.isNone(draft.flight), draft.unsent, draft.lines, draft.confirm],
      "the import is closed, and the draft has not ended"
    ).toEqual([true, true, {}, {}, "idle"])
    return
  }
  // (A view older than what a save's answer said is late: the read the answer asked for brings the newer one.)
  const lateView = O.exists(world.current.view, (view) => O.exists(draft.landed, (landed) => landed.at > view.revision))
  if (draft.onScreen && !draft.ended && !lateView) {
    expect(
      O.map(draft.held, (held) => held.revision),
      "on screen, the draft holds another revision than the tab's view"
    ).toEqual(O.map(world.current.view, (view) => view.revision))
  }
  O.match(draft.held, {
    onNone: () => {},
    onSome: () => {
      const onScreen = shown(draft)
      for (const [row, value] of R.toEntries(world.current.confirmed)) {
        expect(
          sameDecision(R.get(onScreen, row), value),
          `what the server took of row ${row} is not on screen: ${Formatter.format(R.get(onScreen, row))}, not ${Formatter.format(value)}`
        ).toBe(true)
      }
    }
  })
  if (!draft.onScreen) return
  O.match(draft.held, {
    onNone: () => {},
    onSome: (held) => {
      // What the region shows is what the draft shows: the counts, the confirm button and the rows say one thing.
      expect(regionShows(world), "the region shows another thing than the draft").toEqual(plain(shown(draft)))
      if (!still(world)) return
      // With nothing on its way and nothing waiting to be sent, the screen waits for nothing: it holds no saved row over
      // a picture that lacks it (nobody would bring the newer one), it is not behind a revision it has been told of,
      // and when that revision is the server's latest, what it shows is what the server holds, but for its lines.
      expect(O.isNone(draft.landed), "a saved row still waits for a picture nobody asked for").toBe(true)
      // A pick of a decision of hers ends with it on the server, or asked about again on a line.
      if (world.current.server.open) {
        for (const [row, promise] of R.toEntries(world.current.promised)) {
          if (promise.stays || R.has(draft.lines, row)) continue
          expect(
            isPartOf(promise.value, R.get(world.current.server.decisions, row)),
            `row ${row}: she picked ${Formatter.format(promise.value)}, and the server holds ${Formatter.format(R.get(world.current.server.decisions, row))} with no line`
          ).toBe(true)
        }
      }
      expect(held.revision, "the screen is behind a revision it was told of").toBeGreaterThanOrEqual(world.current.told)
      if (world.current.told >= world.current.server.revision && R.isEmptyReadonlyRecord(draft.lines)) {
        expect(plain(shown(draft)), "the screen was told of the latest revision, and shows another thing").toEqual(
          plain(world.current.server.decisions)
        )
      }
    }
  })
}

/** Everything on its way lands, the person settles every line, and presses "Save again". */
export const quiet = (world: World): void => {
  const then = (command: Command): void => {
    runIn(world, command)
    holds(world)
  }
  if (world.current.removed) return
  then(Command.cases.ComeBack.make({}))
  for (let turn = 0; turn < 14; turn += 1) {
    then(Command.cases.SettleAll.make({ which: turn % 2 === 0 ? "first" : "theirs" }))
    then(Command.cases.SaveAgain.make({}))
    then(Command.cases.ServerTakesSave.make({ which: "first" }))
    then(Command.cases.SaveAnswers.make({ which: "first" }))
    then(Command.cases.ServerTakesConfirm.make({}))
    then(Command.cases.ConfirmAnswers.make({}))
    // A closed import refuses what is still out.
    if (!world.current.server.open) {
      then(Command.cases.SaveRefused.make({ which: "first" }))
      then(Command.cases.ConfirmFails.make({}))
    }
    for (let left = world.current.late.length; left > 0; left -= 1) then(Command.cases.OtherAnswerArrives.make({}))
    then(Command.cases.ServerTakesRead.make({}))
    then(Command.cases.ReadArrives.make({}))
  }
}

const tos = ["out", "kept", "accepted", "acceptedOut", "empty", "nothing"] as const

/** What a run may include besides deciding, saving, reading and settling lines. */
export interface Play {
  /** The person presses the confirm button. */
  readonly confirms: boolean
  /** Somebody else confirms the import, and opens it again. */
  readonly elsewhere: boolean
  /** The page is loaded again, the session ends, and closed tabs' entries are taken up. */
  readonly tabs: boolean
}

/**
 * What can happen next, by kind: the commands enabled in the world as it stands. Most do something; a few can change
 * nothing (a return to the tab while a read is already out), so a run of forty commands is up to forty things that
 * happened.
 */
const enabledIn = (world: World, may: Play): ReadonlyArray<ReadonlyArray<Command>> => {
  const { draft } = world.current
  const reading = draft.onScreen && O.isSome(draft.held)
  const seen = regionShows(world)
  const pairs = A.flatMap(rows, (row) => A.map(tos, (to) => ({ row, to })))
  const when = (condition: boolean, ...commands: ReadonlyArray<Command>): ReadonlyArray<Command> =>
    condition ? commands : []
  const decides = A.filter(pairs, ({ row, to }) => reading && !Eq.equals(over(seen, change(row, to)), seen))
  const others = A.filter(
    pairs,
    ({ row, to }) =>
      world.current.server.open &&
      !Eq.equals(over(world.current.server.decisions, change(row, to)), world.current.server.decisions)
  )
  const each = (of: (save: Save) => boolean, make: (which: "first" | "last") => Command): ReadonlyArray<Command> =>
    A.flatMap(world.current.saves.length > 1 ? (["first", "last"] as const) : (["last"] as const), (which) =>
      O.exists(saveOf(world, which), of) ? [make(which)] : []
    )
  const unanswered = (save: Save): boolean => O.isNone(save.answer)
  const C = Command.cases
  const kinds: ReadonlyArray<ReadonlyArray<Command>> = [
    A.map(decides, (pair): Command => C.Decide.make(pair)),
    A.map(others, (pair): Command => C.SomeoneElse.make(pair)),
    when(world.current.server.open, C.Match.make({})),
    world.current.server.open ? each(unanswered, (which) => C.ServerTakesSave.make({ which })) : [],
    each(
      (save) => O.isSome(save.answer),
      (which) => C.SaveAnswers.make({ which })
    ),
    each(
      () => true,
      (which) => C.SaveFails.make({ which })
    ),
    each(unanswered, (which) => C.SaveRefused.make({ which })),
    when(!R.isEmptyReadonlyRecord(draft.unsent), C.SaveAgain.make({})),
    when(draft.onScreen, C.ReturnToTab.make({})),
    when(O.exists(world.current.read, O.isNone), C.ServerTakesRead.make({})),
    when(O.exists(world.current.read, O.isSome), C.ReadArrives.make({})),
    when(world.current.late.length < 2, C.OtherAnswerSent.make({})),
    when(A.isReadonlyArrayNonEmpty(world.current.late), C.OtherAnswerArrives.make({})),
    when(draft.onScreen, C.Leave.make({})),
    when(!draft.onScreen, C.ComeBack.make({}), C.ComeBackQuickly.make({})),
    A.flatMap(R.keys(draft.lines), (row) => {
      if (!S.is(Row)(row)) return []
      return A.map(["theirs", "first", "second"] as const, (which): Command => C.Settle.make({ row, which }))
    }),
    when(R.keys(draft.lines).length > 1, C.SettleAll.make({ which: "theirs" }), C.SettleAll.make({ which: "first" })),
    when(may.tabs, C.Reload.make({})),
    may.tabs ? each(unanswered, (which) => C.SaveSignedOut.make({ which })) : [],
    may.tabs && draft.onScreen
      ? A.flatMap(pairs, (pair) =>
          A.flatMap(["no", "refused", "another"] as const, (beside) =>
            A.map(["waiting", "landed", "refused"] as const, (as): Command => C.TakeUp.make({ ...pair, beside, as }))
          )
        )
      : [],
    when(may.tabs && O.isSome(world.current.kept) && pending(draft).length > 1, C.Removed.make({})),
    when(may.confirms && reading && draft.confirm === "idle", C.PressConfirm.make({})),
    when(
      O.exists(world.current.confirm, (confirm) => O.isNone(confirm.answer)) && world.current.server.open,
      C.ServerTakesConfirm.make({})
    ),
    when(
      O.exists(world.current.confirm, (confirm) => O.isSome(confirm.answer)),
      C.ConfirmAnswers.make({})
    ),
    when(O.isSome(world.current.confirm), C.ConfirmFails.make({})),
    when(may.elsewhere && world.current.server.open, C.SomeoneConfirms.make({})),
    when(may.elsewhere && !world.current.server.open, C.SomeoneReopens.make({}))
  ]
  return A.filter(kinds, A.isReadonlyArrayNonEmpty)
}

/** The review opened on an import with these decisions, as the page opens it: the view read first, then the step. */
export const opened = (decisions: SavedDecisions): World => {
  const world = start(decisions)
  runIn(world, Command.cases.ComeBack.make({}))
  return world
}

/** The first thing that does not hold when `commands` are played from an opened review, in words; none if all holds. */
export const broken = (commands: ReadonlyArray<Command>): O.Option<string> => {
  const world = opened({})
  const one = (command: Command): void => {
    runIn(world, command)
    holds(world)
  }
  const played = (): O.Option<string> => {
    for (const command of commands) one(command)
    // Everything on its way lands.
    quiet(world)
    if (world.current.removed) return O.none()
    // A look at the server, as any return to the tab gives: an open import then shows what the server holds.
    one(Command.cases.ReturnToTab.make({}))
    one(Command.cases.ServerTakesRead.make({}))
    one(Command.cases.ReadArrives.make({}))
    expect(
      [world.current.saves.length, O.isNone(world.current.confirm), world.current.draft.confirm],
      "after everything landed, a save or a confirm is still out"
    ).toEqual([0, true, "idle"])
    expect(
      [O.isNone(world.current.draft.landed), world.current.draft.unsent, world.current.draft.lines],
      "after everything landed and every line was settled, a row of the person's still waits"
    ).toEqual([true, {}, {}])
    if (world.current.server.open) {
      expect(
        plain(shown(world.current.draft)),
        "after a look at the server, the screen shows another thing than it holds"
      ).toEqual(plain(world.current.server.decisions))
    }
    return O.none()
  }
  // What did not hold is thrown (an `expect`, or the draft refusing a step): its words are the answer.
  return Result.match(
    Result.try({ try: played, catch: (error) => (error instanceof Error ? error.message : String(error)) }),
    { onSuccess: (held) => held, onFailure: O.some }
  )
}

/** The ordering with every command left out that it still fails without: what a failure prints. */
const shortest = (commands: ReadonlyArray<Command>): ReadonlyArray<Command> => {
  const without = A.findFirst(
    A.map(commands, (_, n) => A.remove(commands, n)),
    (fewer) => O.isSome(broken(fewer))
  )
  return O.match(without, { onNone: () => commands, onSome: shortest })
}

const Choice = S.Int.check(S.isBetween({ minimum: 0, maximum: 999 }))
/** Which kind of thing happens next, and which of that kind: each drawn from what is enabled when its turn comes. */
export const Choices = S.Array(S.Tuple([Choice, Choice])).check(S.isMinLength(30), S.isMaxLength(60))
export type Choices = typeof Choices.Type
export declare namespace Choices {
  export type Encoded = ReadonlyArray<readonly [number, number]>
}

/**
 * Draws each command from what is enabled when its turn comes, then checks the whole ordering. A failure is thrown
 * under its shortest ordering, as words, with what did not hold.
 */
const playIn = (choices: Choices, may: Play): void => {
  const world = opened({})
  const commands: Array<Command> = []
  for (const [kind, which] of choices) {
    const kinds = enabledIn(world, may)
    const of = kinds[kind % Math.max(1, kinds.length)]
    const command = of?.[which % of.length]
    const proceed = O.match(O.fromUndefinedOr(command), {
      onNone: () => false,
      onSome: (command) => {
        commands.push(command)
        // The world moves on so the next draw is enabled by it; `broken` checks what must hold afterwards.
        return O.match(O.liftThrowable(runIn)(world, command), { onNone: () => false, onSome: () => true })
      }
    })
    if (!proceed) break
  }
  const failure = broken(commands)
  O.map(failure, () => {
    const ordering = shortest(commands)
    const reason = broken(ordering)
    assertTrue(O.isSome(reason), "the minimized failing ordering still fails")
    fail(
      `${A.join(
        A.map(ordering, (command) => Formatter.format(command)),
        ", "
      )}\n${reason.value}`
    )
  })
}

/** What one event does to the world: the draft steps, and the world does what it asks. */
export const dispatch: {
  (event: DraftEvent): (world: World) => void
  (world: World, event: DraftEvent): void
} = dual(2, dispatchIn)

/** One command played in the world, then everything that must hold checked. */
export const run: {
  (command: Command): (world: World) => void
  (world: World, command: Command): void
} = dual(2, runIn)

/** What can happen next, by kind. */
export const enabled: {
  (may: Play): (world: World) => ReadonlyArray<ReadonlyArray<Command>>
  (world: World, may: Play): ReadonlyArray<ReadonlyArray<Command>>
} = dual(2, enabledIn)

/** One generated ordering played and checked; a failure is thrown under its shortest ordering. */
export const play: {
  (may: Play): (choices: Choices) => void
  (choices: Choices, may: Play): void
} = dual(2, playIn)
