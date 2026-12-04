/**
 * The person's decisions the server has not taken, as one pure transition: a row that waited goes with what it may be
 * written over, and the server says when somebody decided it since; what the server may hold of a row is trimmed by
 * each answer; an answer settles only its own save; and every row has one line, of one shape, while more than one
 * answer of it is alive or one was refused: named whole when the import closes, never sent by itself while it asks,
 * and never holding this tab's ready decision for a closed tab's refused one.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import type { LineShown } from "@inventory/catalog-web/Draft/DraftHolds.rules"
import { shown } from "@inventory/catalog-web/Draft/DraftHolds.rules"
import { decisionsIn } from "@inventory/catalog-web/Draft/DraftNaming.rules"
import { waiting } from "@inventory/catalog-web/Draft/DraftSends.rules"
import { lineGroups, lineSentence, linesAsk } from "@inventory/catalog-web/Draft/LeftOver.rules"
import { keptForm, waitingFromText } from "@inventory/catalog-web/Draft/StoredWaiting.rules"
import { Keep } from "@inventory/catalog-web/Draft/values/Keep.value"
import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
import { Picture } from "@inventory/catalog-web/Draft/values/Picture.value"
import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
import { Stepped } from "@inventory/catalog-web/Draft/values/Stepped.value"
import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"

type Decision = SavedDecisions[string]

const out = decisionFromFlags({ out: true })
const kept = decisionFromFlags({ kept: true })
const nothing = decisionFromFlags({})
const accepted = decisionFromFlags({ accepted: ["unitCost"] })
const acceptedOut = decisionFromFlags({ out: true, accepted: ["unitCost"] })
const keptAccepted = decisionFromFlags({ kept: true, accepted: ["unitCost"] })
const notApplied = [StaleAccept.make({ rowId: "row-101", field: "unitCost", kind: "Accept" }, { disableChecks: true })]

/** Events one after another, from a draft: the last draft, and every effect on the way. */
const play: {
  (events: ReadonlyArray<DraftState.Message>): (from: DraftState.State) => Stepped
  (from: DraftState.State, events: ReadonlyArray<DraftState.Message>): Stepped
} = dual(2, (from: DraftState.State, events: ReadonlyArray<DraftState.Message>): Stepped =>
  A.reduce(events, Stepped.make({ state: from }, { disableChecks: true }), (before, event) => {
    const next = DraftState.update(before.state, event)
    return Stepped.make({ state: next.state, intents: [...before.intents, ...next.intents] }, { disableChecks: true })
  })
)

const view: {
  (decisions: SavedDecisions, matches: ReadonlyArray<number>): (revision: number) => DraftState.Message.ViewArrived
  (revision: number, decisions: SavedDecisions, matches: ReadonlyArray<number>): DraftState.Message.ViewArrived
} = dual(
  3,
  (revision: number, decisions: SavedDecisions, matches: ReadonlyArray<number>): DraftState.Message.ViewArrived =>
    DraftState.Message.cases.ViewArrived.make(
      { waiting: false, takenBack: [], revision, decisions, open: true, confirms: 0, matches },
      { disableChecks: true }
    )
)

/** The Review step drawn over revision 4, with these decisions stored. */
const at4 = (decisions: SavedDecisions) =>
  play(DraftState.initial, [DraftState.Message.cases.Opened.make({ kept: O.none() }), view(4, decisions, [])]).state

const decide: {
  (decision: O.Option<Decision>): (rowId: string) => DraftState.Message.Decided
  (rowId: string, decision: O.Option<Decision>): DraftState.Message.Decided
} = dual(2, (rowId: string, decision: O.Option<Decision>): DraftState.Message.Decided =>
  DraftState.Message.cases.Decided.make({ changes: { [rowId]: decision } })
)
const sends = (stepped: Stepped) => A.filter(stepped.intents, DraftState.Intent.guards.Send)
const lastSend = (stepped: Stepped) => A.last(sends(stepped))

interface Answer {
  readonly changed: boolean
  readonly decidedSince: ReadonlyArray<DecidedSince>
  readonly notApplied: ReadonlyArray<StaleAccept>
}
const answerStart: Answer = { changed: true, notApplied: [], decidedSince: [] }
const answered: {
  (revision: number, more: Answer): (id: number) => DraftState.Message.SaveAnswered
  (id: number, revision: number, more: Answer): DraftState.Message.SaveAnswered
} = dual(3, (id: number, revision: number, more: Answer): DraftState.Message.SaveAnswered =>
  DraftState.Message.cases.SaveAnswered.make({ id, revision, ...more })
)

/** One decision a closed tab kept of row "row-101": made on revision 3, over what it saw. */
const closedStart = Side.make({
  decision: O.none(),
  madeOn: 3,
  dates: {},
  seen: [O.none()],
  live: false,
  here: false,
  overtaken: false,
  refused: O.none()
})
const closed: {
  (decision: O.Option<Decision>): (parts: Side) => Side
  (parts: Side, decision: O.Option<Decision>): Side
} = dual(2, (parts: Side, decision: O.Option<Decision>): Side => Side.make({ ...parts, decision }))

/** What a closed tab kept. */
const entry = (parts: Partial<Waiting>): Waiting =>
  Waiting.make({
    rows: {},
    lines: {},
    confirms: O.some(0),
    leftOver: O.none(),
    ...parts
  })
const lineOfA = (sides: ReadonlyArray<Side>): Waiting =>
  entry({ lines: { "row-101": Line.make({ sides, theirs: O.none() }) } })
const takeUp = (kept: Waiting) => DraftState.Message.cases.TakenUp.make({ here: false, kept })
const pick = (keep: Keep) =>
  DraftState.Message.cases.Settled.make({ picks: [LinePick.make({ rowId: "row-101", keep })] })

/** Row a's line as the screen reads it: each side's decision, whether it is this tab's and refused; and theirs. */
const lineOf = (draft: DraftState.State) =>
  O.map(R.get(draft.lines, "row-101"), (line) => ({
    sides: A.map(line.sides, (side) => [side.decision, side.here, O.isSome(side.refused)] as const),
    theirs: line.theirs
  }))

describe("a row that waited (the server decides whether it may be written)", () => {
  it("goes with what it may be written over, and a press that never waited goes without; nothing is asked first", () => {
    const failed = play(at4({}), [decide("row-101", O.some(out)), DraftState.Message.cases.SaveFailed.make({ id: 1 })])
    expect(DraftState.update(failed.state, decide("row-102", O.some(kept))).intents).toEqual([
      DraftState.Intent.cases.Send.make(
        {
          id: 2,
          delta: DecisionDelta.make({ set: { "row-101": out, "row-102": kept }, clear: [] }, { disableChecks: true }),
          madeOn: { "row-101": 4, "row-102": 4 },
          // What the server may hold of it from this tab: what it held when she began, and the leave-out sent before.
          over: { "row-101": [O.none(), O.some(out)] }
        },
        { disableChecks: true }
      )
    ])
  })

  it("is not sent by the picture given again while the import is asked anew; the next answer sends it over what it may hold", () => {
    const failed = play(at4({}), [
      decide("row-101", O.some(out)),
      DraftState.Message.cases.SaveFailed.make({ id: 1 })
    ]).state
    const again = DraftState.update(
      failed,
      DraftState.Message.cases.ViewArrived.make(
        {
          matches: [],
          takenBack: [],
          revision: 4,
          decisions: {},
          open: true,
          confirms: 0,
          waiting: true
        },
        { disableChecks: true }
      )
    )
    expect(sends(again)).toEqual([])
    expect(
      O.map(lastSend(DraftState.update(again.state, view(5, { "row-102": kept }, []))), (send) => send.over)
    ).toEqual(O.some({ "row-101": [O.none(), O.some(out)] }))
  })

  it("decided since by somebody else, as the server answers, is a line with theirs, and is not sent again by itself", () => {
    const sent = play(at4({}), [
      decide("row-101", O.some(out)),
      DraftState.Message.cases.SaveFailed.make({ id: 1 }),
      decide("row-102", O.some(kept))
    ])
    const told = DraftState.update(
      sent.state,
      answered(2, 6, { ...answerStart, decidedSince: [DecidedSince.make({ rowId: "row-101", theirs: O.some(kept) })] })
    )
    expect(lineOf(told.state)).toEqual(O.some({ sides: [[O.some(out), true, false]], theirs: O.some(O.some(kept)) }))
    expect(shown(told.state)["row-101"]).toEqual(kept)
    expect(A.flatMap(sends(told), (send) => R.keys(send.delta.set))).toEqual([])
  })

  it("behind a save whose answer says somebody saved in between is no live press: it goes with what it may be written over", () => {
    const behind = play(at4({}), [decide("row-101", O.some(out)), decide("row-102", O.some(kept))])
    // Revision 6, two on from the picture held: somebody else saved in between.
    expect(
      O.map(lastSend(DraftState.update(behind.state, answered(1, 6, { ...answerStart }))), (send) => [
        send.delta.set,
        send.over
      ])
    ).toEqual(O.some([{ "row-102": kept }, { "row-102": [O.none()] }]))
  })

  it("over nothing, beside a picture that holds a decision with nothing in it, is not on a line: nobody decided it", () => {
    const failed = play(at4({}), [
      decide("row-101", O.some(out)),
      DraftState.Message.cases.SaveFailed.make({ id: 1 })
    ]).state
    const arrived = DraftState.update(failed, view(5, { "row-101": nothing }, []))
    expect([lineOf(arrived.state), A.length(sends(arrived))]).toEqual([O.none(), 1])
  })

  it("over a stored decision a match took part of back is not on a line: the take-back is nobody's decision", () => {
    const failed = play(at4({ "row-101": accepted }), [
      decide("row-101", O.some(keptAccepted)),
      DraftState.Message.cases.SaveFailed.make({ id: 1 })
    ])
    // The match takes the stored accept back at revision 5, and names row a.
    const taken = DraftState.Message.cases.ViewArrived.make(
      {
        waiting: false,
        revision: 5,
        decisions: { "row-101": nothing },
        open: true,
        confirms: 0,
        matches: [5],
        takenBack: [{ revision: 5, rows: ["row-101"] }]
      },
      { disableChecks: true }
    )
    const arrived = DraftState.update(failed.state, taken)
    expect([lineOf(arrived.state), A.length(sends(arrived))]).toEqual([O.none(), 1])
    // The same change with no take-back named is somebody's decision: it is said on a line.
    const elsewhere = DraftState.update(failed.state, view(5, { "row-101": nothing }, []))
    expect(O.map(lineOf(elsewhere.state), (line) => line.theirs)).toEqual(O.some(nothing).pipe(O.some, O.some))
  })
})

describe("what the server may hold of a row", () => {
  it("is trimmed to what an answer says it stored, for a decision made while that save was out", () => {
    const behind = play(at4({}), [decide("row-101", O.some(out)), decide("row-101", O.some(kept))])
    expect(
      O.map(lastSend(DraftState.update(behind.state, answered(1, 6, { ...answerStart }))), (send) => send.over)
    ).toEqual(O.some({ "row-101": [O.some(out)] }))
  })

  it("is what an answer stored, for a decision made after it", () => {
    const after = play(at4({}), [
      decide("row-101", O.some(out)),
      answered(1, 6, { ...answerStart }),
      decide("row-101", O.some(kept))
    ])
    expect(O.map(lastSend(after), (send) => send.over)).toEqual(O.some({ "row-101": [O.some(out)] }))
  })
})

describe("an answer belongs to its save", () => {
  it("of another id settles nothing", () => {
    const sent = DraftState.update(at4({}), decide("row-101", O.some(out))).state
    for (const event of [
      answered(9, 5, { ...answerStart }),
      DraftState.Message.cases.SaveFailed.make({ id: 9 }),
      DraftState.Message.cases.SaveRefused.make({ id: 9, reason: "No." })
    ]) {
      expect(DraftState.update(sent, event).state).toEqual(sent)
    }
  })

  it("of a save sent before the draft started again settles nothing of the next one, whose id is new", () => {
    const sent = DraftState.update(at4({}), decide("row-101", O.some(out))).state
    // Somebody confirms and opens the import again while the save is out: the draft starts again.
    const reopened = play(sent, [
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 5,
          decisions: {},
          open: false,
          confirms: 1
        },
        { disableChecks: true }
      ),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 6,
          decisions: {},
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      ),
      decide("row-102", O.some(kept))
    ])
    expect(O.map(lastSend(reopened), (send) => send.id)).toEqual(O.some(2))
    expect(
      O.map(DraftState.update(reopened.state, answered(1, 7, { ...answerStart })).state.flight, (flight) => flight.id)
    ).toEqual(O.some(2))
  })
})

describe("one line per row", () => {
  /** This tab decided row a and the server has it; then a closed tab's left-out of it, over nothing, is taken up. */
  // (As that tab kept it, the decision was its own: here it is a closed tab's.)
  const takenUp = play(at4({}), [
    decide("row-101", O.some(kept)),
    answered(1, 5, { ...answerStart }),
    takeUp(entry({ rows: { "row-101": closed({ ...closedStart, here: true }, O.some(out)) } }))
  ])

  it("follows what the server holds: theirs follows each picture, and a side the server comes to hold goes", () => {
    expect(lineOf(takenUp.state)).toEqual(
      O.some({ sides: [[O.some(out), false, false]], theirs: O.some(O.some(kept)) })
    )
    const moved = DraftState.update(takenUp.state, view(6, { "row-101": acceptedOut }, []))
    expect(O.map(lineOf(moved.state), (line) => line.theirs)).toEqual(O.some(acceptedOut).pipe(O.some, O.some))
    // The server holds the closed tab's: the line goes, and nothing is sent again for it.
    const held = DraftState.update(moved.state, view(7, { "row-101": out }, []))
    expect([lineOf(held.state), sends(held)]).toEqual([O.none(), []])
  })

  it("is named whole when somebody else confirms the import: each side, and theirs", () => {
    const ended = DraftState.update(
      takenUp.state,
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 6,
          decisions: { "row-101": kept },
          open: false,
          confirms: 1
        },
        { disableChecks: true }
      )
    )
    expect(ended.state.leftOver).toEqual(
      O.some({ rows: { "row-101": O.some(out) }, beside: {}, theirs: { "row-101": O.some(kept) } })
    )
  })

  it("with this tab's and a closed tab's decisions is named whole when the import closes, is removed, or outlives a confirm", () => {
    // This tab kept row a and the save failed; a closed tab's left-out of it is taken up beside it.
    const asks = play(at4({}), [
      decide("row-101", O.some(kept)),
      DraftState.Message.cases.SaveFailed.make({ id: 1 }),
      takeUp(entry({ rows: { "row-101": closed({ ...closedStart }, O.some(out)) } }))
    ]).state
    expect(lineOf(asks)).toEqual(
      O.some({
        sides: [
          [O.some(kept), true, false],
          [O.some(out), false, false]
        ],
        theirs: O.none()
      })
    )
    const whole = { rows: { "row-101": O.some(kept) }, beside: { "row-101": [O.some(out)] }, theirs: {} }
    expect(
      DraftState.update(
        asks,
        DraftState.Message.cases.ViewArrived.make(
          {
            waiting: false,
            matches: [],
            takenBack: [],
            revision: 5,
            decisions: {},
            open: false,
            confirms: 1
          },
          { disableChecks: true }
        )
      ).state.leftOver
    ).toEqual(O.some(whole))
    // Removed: what this browser keeps of it is named, whole.
    expect(O.map(waiting(asks), decisionsIn)).toEqual(O.some(whole))
    // Confirmed and opened again: said, whole, and not sent into it.
    const outlived = DraftState.update(
      asks,
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 6,
          decisions: {},
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      )
    )
    expect([
      A.filter(outlived.intents, DraftState.Intent.guards.Say).length,
      A.length(sends(outlived)),
      outlived.state.lines
    ]).toEqual([1, 0, {}])
  })

  it("takes up a closed tab's decision of a row that has a line as another side of it", () => {
    const two = play(at4({}), [
      takeUp(lineOfA([closed({ ...closedStart }, O.some(out)), closed({ ...closedStart }, O.some(kept))])),
      takeUp(entry({ rows: { "row-101": closed({ ...closedStart }, O.some(accepted)) } }))
    ])
    expect(lineOf(two.state)).toEqual(
      O.some({
        sides: [
          [O.some(out), false, false],
          [O.some(kept), false, false],
          [O.some(accepted), false, false]
        ],
        theirs: O.none()
      })
    )
  })

  it("reads two closed tabs' same decision, an empty one and none included, as one side", () => {
    // Over the row as stored (kept), so neither is what the server holds.
    const over = { ...closedStart, seen: [O.some(kept)] }
    const both = play(at4({ "row-101": kept }), [
      takeUp(lineOfA([closed(over, O.some(nothing)), closed(over, O.some(out))])),
      takeUp(entry({ rows: { "row-101": closed(over, O.none()) } }))
    ])
    expect(O.map(lineOf(both.state), (line) => line.sides.length)).toEqual(O.some(2))
  })

  it("never holds this tab's ready decision for a closed tab's refused one: this tab's goes, the refused one stays to be dismissed", () => {
    const refused = closed({ ...closedStart, refused: O.some("Your role was changed.") }, O.some(out))
    const decided = play(at4({}), [takeUp(lineOfA([refused])), decide("row-101", O.some(kept))])
    expect(O.map(lastSend(decided), (send) => send.delta.set)).toEqual(O.some({ "row-101": kept }))
    expect(lineOf(decided.state)).toEqual(O.some({ sides: [[O.some(out), false, true]], theirs: O.none() }))
  })

  it("picking a closed tab's side sends it over what that tab, and the side she lets go, may have put there; never what another tab only saw", () => {
    // Closed tab 1 left row a out over nothing; closed tab 2 kept it over what it saw, sent that, and never heard back.
    const saw = O.some(decisionFromFlags({ edits: { name: "Rope" } }))
    const sides = [
      closed({ ...closedStart }, O.some(out)),
      closed({ ...closedStart, seen: [saw, O.some(kept)] }, O.some(kept))
    ]
    const picked = play(at4({}), [takeUp(lineOfA(sides)), pick(Keep.cases.Side.make({ decision: O.some(out) }))])
    expect(O.map(lastSend(picked), (send) => [send.delta.set, send.over, send.madeOn])).toEqual(
      O.some([{ "row-101": out }, { "row-101": [O.none(), O.some(kept)] }, { "row-101": 3 }])
    )
  })

  it("never sends a refused side by a pick; picking theirs lets every side go and sends nothing", () => {
    const taken = DraftState.update(
      at4({}),
      takeUp(
        lineOfA([
          closed({ ...closedStart, refused: O.some("No.") }, O.some(out)),
          closed({ ...closedStart }, O.some(kept))
        ])
      )
    )
    expect(sends(DraftState.update(taken.state, pick(Keep.cases.Side.make({ decision: O.some(out) }))))).toEqual([])
    const theirs = DraftState.update(taken.state, pick(Keep.cases.Theirs.make({})))
    expect([sends(theirs), theirs.state.lines]).toEqual([[], {}])
  })
})

describe("the confirm while a line asks", () => {
  const asks = DraftState.update(
    at4({}),
    takeUp(lineOfA([closed({ ...closedStart, refused: O.some("No.") }, O.some(out))]))
  ).state

  it("imports nothing: each press is counted, to take the person to the lines, and a dismissed line frees it", () => {
    const once = DraftState.update(asks, DraftState.Message.cases.ConfirmPressed.make({}))
    const twice = DraftState.update(once.state, DraftState.Message.cases.ConfirmPressed.make({}))
    expect([A.some(twice.intents, DraftState.Intent.guards.Confirm), once.state.stopped, twice.state.stopped]).toEqual([
      false,
      1,
      2
    ])
    const dismissed = DraftState.update(twice.state, pick(Keep.cases.Theirs.make({})))
    expect(dismissed.state.stopped).toBe(0)
    expect(
      A.some(
        DraftState.update(dismissed.state, DraftState.Message.cases.ConfirmPressed.make({})).intents,
        DraftState.Intent.guards.Confirm
      )
    ).toBe(true)
  })
})

describe("the lines as they are said", () => {
  const ownStart: Omit<Side, "decision"> = { ...closedStart, here: true }
  const own: {
    (parts: Omit<Side, "decision">): (decision: O.Option<Decision>) => Side
    (decision: O.Option<Decision>, parts: Omit<Side, "decision">): Side
  } = dual(2, (decision: O.Option<Decision>, parts: Omit<Side, "decision">): Side => Side.make({ ...parts, decision }))
  const since = (decision: Decision): LineShown => ({
    sides: [own(O.some(decision), { ...ownStart })],
    theirs: O.some(O.some(kept)),
    going: O.none(),
    since: true
  })
  const refusedLine: LineShown = {
    sides: [own(O.some(out), { ...ownStart, refused: O.some("No.") })],
    theirs: O.none(),
    going: O.none(),
    since: false
  }

  it("offer one press for every line that offers the same pick, never sending a refused one, and say how many", () => {
    const groups = lineGroups({
      words: englishWords,
      lines: { "row-1": since(out), "row-2": since(out), "row-3": refusedLine },
      canDecide: true
    })
    expect(A.map(groups, (group) => [group.asked, A.map(group.all, (all) => [all.label, all.picks.length])])).toEqual([
      [
        "Since",
        [
          ["Use mine for all 2", 2],
          ["Keep theirs for all 2", 2]
        ]
      ],
      ["Refused", []]
    ])
    expect(linesAsk(groups)).toBe(
      "2 rows were decided since by someone else or another tab: pick whose decision stands. 1 row could not be saved: decide it again in the review, or dismiss the line."
    )
  })

  it("offer a member who can only view the picks that send nothing", () => {
    const { actions } = lineSentence({ rowId: "row-1", line: since(out), canDecide: false, words: englishWords })
    expect(A.map(actions, (action) => action.label)).toEqual(["Keep theirs"])
  })

  it("say a row taken up from closed tabs as theirs, never as this tab's", () => {
    const line: LineShown = {
      sides: [closed({ ...closedStart }, O.some(out)), closed({ ...closedStart }, O.some(kept))],
      theirs: O.none(),
      going: O.none(),
      since: false
    }
    const { text } = lineSentence({ rowId: "row-4", line, canDecide: true, words: englishWords })
    expect([
      Str.includes("This tab")(text),
      Str.includes("Your closed tab 1")(text),
      Str.includes("Your closed tab 2")(text)
    ]).toEqual([false, true, true])
  })

  it("read a closed tab's decision that is this tab's too once", () => {
    const line: LineShown = {
      sides: [
        own(O.some(kept), { ...ownStart }),
        closed({ ...closedStart }, O.some(kept)),
        closed({ ...closedStart }, O.some(out))
      ],
      theirs: O.none(),
      going: O.none(),
      since: false
    }
    const { text } = lineSentence({ rowId: "row-4", line, canDecide: true, words: englishWords })
    expect([
      Str.includes("This tab")(text),
      Str.includes("Your closed tab:")(text),
      Str.includes("closed tab 2")(text)
    ]).toEqual([true, true, false])
  })
})

describe("a decision whose parts a match took back", () => {
  it("emptied by what was not applied goes as a put-back when the server holds more of the row than nothing", () => {
    const more = play(at4({}), [
      decide("row-101", O.some(keptAccepted)),
      decide("row-101", O.some(nothing)),
      answered(1, 5, { ...answerStart, notApplied })
    ])
    expect(O.map(lastSend(more), (send) => send.delta.set)).toEqual(O.some({ "row-101": nothing }))
  })

  it("made on a column matched since is dated to the picture it was made on", () => {
    // Row a left out on 4; somebody matches the column the accept rests on (revision 6); she accepts on the new column.
    const behind = play(at4({}), [
      decide("row-101", O.some(out)),
      view(6, {}, [6]),
      decide("row-101", O.some(acceptedOut))
    ])
    expect(
      O.map(lastSend(DraftState.update(behind.state, answered(1, 7, { ...answerStart }))), (send) => [
        send.delta.set,
        send.madeOn
      ])
    ).toEqual(O.some([{ "row-101": acceptedOut }, { "row-101": 6 }]))
  })
})

describe("what an older page kept", () => {
  /** A value as the browser keeps it, written by an older page: text of its own, not through this page's schema. */
  const older = (held: object): O.Option<Waiting> =>
    waitingFromText(
      O.some(
        Formatter.formatJson({
          madeOn: { "row-12": 4 },
          leftOver: false,
          rows: { "row-12": { kept: true } },
          held: { "row-12": held }
        })
      )
    )
  /** What it reads as: this tab's decision waiting, and the closed tab's on the row's line. */
  const read = (kept: O.Option<Waiting>) =>
    O.map(kept, (waits) => ({
      rows: R.map(waits.rows, (side) => [side.decision, side.here, side.madeOn] as const),
      lines: R.map(waits.lines, (line) =>
        A.map(line.sides, (side) => [side.decision, side.here, side.madeOn, side.refused] as const)
      )
    }))
  const asIs = (refused: O.Option<string>) =>
    O.some({
      rows: { "row-12": [O.some(kept), true, 4] },
      lines: { "row-12": [[O.some(out), false, 3, refused]] }
    })

  it("reads a closed tab's decision held beside this tab's as that line, with or without this tab's named, and refused", () => {
    expect([
      read(older({ mine: { out: true }, madeOn: 3, why: { kind: "othertab", thisTab: { kept: true } } })),
      read(older({ mine: { out: true }, madeOn: 3, why: { kind: "othertab" } })),
      read(older({ mine: { out: true }, madeOn: 3, why: { kind: "refused", reason: "No." } }))
    ]).toEqual([asIs(O.none()), asIs(O.none()), asIs(O.some("No."))])
  })

  it("comes back after a reload as the draft kept it, every side of every line included", () => {
    const sides = [
      closed({ ...closedStart }, O.some(out)),
      closed({ ...closedStart, seen: [O.none(), O.some(kept)], refused: O.some("No.") }, O.some(kept))
    ]
    const kept1 = waiting(play(at4({}), [takeUp(lineOfA(sides))]).state)
    expect(keptForm(kept1)).toEqual(kept1)
  })
})

describe("pictures that come late or show what she saw", () => {
  it("a closed picture older than a save's answer ends nothing: the import was opened again since", () => {
    const answeredLater = play(at4({}), [
      decide("row-101", O.some(out)),
      answered(1, 7, { ...answerStart }),
      decide("row-102", O.some(kept))
    ])
    const late = DraftState.update(
      answeredLater.state,
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 5,
          decisions: {},
          open: false,
          confirms: 1
        },
        { disableChecks: true }
      )
    )
    expect([late.state.ended, O.isSome(late.state.flight)]).toEqual([false, true])
  })

  it("a decision pressed on a screen that showed what the server holds stands over it: she saw it, and is not asked", () => {
    // Her own kept of row row-2, never sent, waits beside a picture that holds the same (somebody kept it too).
    const own = Side.make({
      ...closed({ ...closedStart }, O.some(kept)),
      here: true,
      madeOn: 4,
      seen: [O.none(), O.some(accepted)]
    })
    const draft = DraftState.State.make({
      ...at4({}),
      held: O.some(Picture.make({ revision: 5, decisions: { "row-2": kept } }, { disableChecks: true })),
      unsent: { "row-2": own }
    })
    const pressed = DraftState.update(draft, decide("row-2", O.some(accepted)))
    expect([R.has(pressed.state.lines, "row-2"), O.map(lastSend(pressed), (send) => send.over)]).toEqual([
      false,
      O.some({ "row-2": [O.none(), O.some(accepted), O.some(kept)] })
    ])
  })
})
