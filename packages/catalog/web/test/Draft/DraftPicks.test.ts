/**
 * What a line offers and what a pick does: nothing a pick could be undone by this tab's own save on its way, and the
 * line then follows what the server holds; a closed tab's refused decision lets the confirm go once the row is decided
 * again and saved; a member who can only view is offered nothing that sends; the confirm sends a waiting row before it
 * rides; a refused confirm's put-back; the take-back line; what an older page kept; and how many lines are drawn.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import type { LineShown } from "@inventory/catalog-web/Draft/DraftHolds.rules"
import { linesShown } from "@inventory/catalog-web/Draft/DraftHolds.rules"
import { lineGroups, lineSentence, linesDrawn, takeBackLine } from "@inventory/catalog-web/Draft/LeftOver.rules"
import { waitingFromText } from "@inventory/catalog-web/Draft/StoredWaiting.rules"
import { Keep } from "@inventory/catalog-web/Draft/values/Keep.value"
import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
import { Stepped } from "@inventory/catalog-web/Draft/values/Stepped.value"
import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"
import { noticeSentence } from "@inventory/catalog-web/Notices/Notices.rules"
import { Notice } from "@inventory/catalog-web/Notices/values/Notice.value"

type Decision = SavedDecisions[string]

const out = decisionFromFlags({ out: true })
const kept = decisionFromFlags({ kept: true })
const nothing = decisionFromFlags({})
const accepted = decisionFromFlags({ accepted: ["unitCost"] })
const acceptedOut = decisionFromFlags({ out: true, accepted: ["unitCost"] })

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
  (decisions: SavedDecisions): (revision: number) => DraftState.Message.ViewArrived
  (revision: number, decisions: SavedDecisions): DraftState.Message.ViewArrived
} = dual(2, (revision: number, decisions: SavedDecisions): DraftState.Message.ViewArrived =>
  DraftState.Message.cases.ViewArrived.make(
    { waiting: false, matches: [], takenBack: [], revision, decisions, open: true, confirms: 0 },
    { disableChecks: true }
  )
)
const at4 = (decisions: SavedDecisions) =>
  play(DraftState.initial, [DraftState.Message.cases.Opened.make({ kept: O.none() }), view(4, decisions)]).state
const decide: {
  (decision: O.Option<Decision>): (rowId: string) => DraftState.Message.Decided
  (rowId: string, decision: O.Option<Decision>): DraftState.Message.Decided
} = dual(2, (rowId: string, decision: O.Option<Decision>): DraftState.Message.Decided =>
  DraftState.Message.cases.Decided.make({ changes: { [rowId]: decision } })
)
const answered: {
  (revision: number): (id: number) => DraftState.Message.SaveAnswered
  (id: number, revision: number): DraftState.Message.SaveAnswered
} = dual(2, (id: number, revision: number): DraftState.Message.SaveAnswered =>
  DraftState.Message.cases.SaveAnswered.make({ id, revision, changed: true, notApplied: [], decidedSince: [] })
)
const sends = (stepped: Stepped) => A.filter(stepped.intents, DraftState.Intent.guards.Send)
const sideStart = Side.make({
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
const lineOfA = (sides: ReadonlyArray<Side>): Waiting =>
  Waiting.make({
    rows: {},
    lines: { "row-101": Line.make({ sides, theirs: O.none() }) },
    confirms: O.some(0),
    leftOver: O.none()
  })
const takeUp = (kept: Waiting) => DraftState.Message.cases.TakenUp.make({ here: false, kept })
const pick = (keep: Keep) =>
  DraftState.Message.cases.Settled.make({ picks: [LinePick.make({ rowId: "row-101", keep })] })
type LineWords = { readonly text: string; readonly labels: ReadonlyArray<string> }

const wordsOfA: {
  (canDecide: boolean): (draft: DraftState.State) => O.Option<LineWords>
  (draft: DraftState.State, canDecide: boolean): O.Option<LineWords>
} = dual(2, (draft: DraftState.State, canDecide: boolean): O.Option<LineWords> =>
  O.map(R.get(linesShown(draft), "row-101"), (line) => {
    const { actions, text } = lineSentence({ rowId: "row-101", line, canDecide, words: englishWords })
    return { text, labels: A.map(actions, (action) => action.label) }
  })
)

describe("a line while this tab's own decision of its row is on its way", () => {
  // This tab keeps row a (on its way); a closed tab had left it out; somebody else accepts a proposal on it meanwhile.
  const asking = play(at4({}), [
    decide("row-101", O.some(kept)),
    takeUp(lineOfA([closed({ ...sideStart }, O.some(out))])),
    view(5, { "row-101": accepted })
  ])

  it("offers no pick, and says they wait for its answer: none could be undone by it", () => {
    expect(wordsOfA(asking.state, true)).toEqual(
      O.some({
        text: "Row 101: saved now: accepted the proposal for Unit cost. This tab: kept over the other row with its SKU (being saved). Your closed tab: left out. What to keep can be picked once this tab's decision of it is saved.",
        labels: []
      })
    )
    // A press made anyway (a button drawn a moment before) does nothing.
    const pressed = DraftState.update(asking.state, pick(Keep.cases.Theirs.make({})))
    expect([pressed.state.lines, sends(pressed)]).toEqual([asking.state.lines, []])
  })

  it("then follows what the server holds: this tab's saved decision against the closed tab's, said as this tab's", () => {
    const saved = DraftState.update(asking.state, answered(1, 6))
    expect(wordsOfA(saved.state, true)).toEqual(
      O.some({
        text: "Row 101: This tab: kept over the other row with its SKU. Your closed tab: left out.",
        labels: ["Keep this tab's", "Use the closed tab's"]
      })
    )
  })

  it("is left out of a press for many, which says how many it covers", () => {
    const line = (going: O.Option<O.Option<Decision>>): LineShown => ({
      sides: [closed({ ...sideStart, here: true, overtaken: true }, O.some(out))],
      theirs: O.some(kept).pipe(O.some),
      going,
      since: true
    })
    const groups = lineGroups({
      words: englishWords,
      lines: { "row-1": line(O.none()), "row-2": line(O.none()), "row-3": line(O.some(kept).pipe(O.some)) },
      canDecide: true
    })
    expect(
      A.map(groups, (group) => A.map(group.all, (all) => [all.label, A.map(all.picks, (one) => one.rowId)]))
    ).toEqual([
      [
        ["Use mine for all 2", ["row-1", "row-2"]],
        ["Keep theirs for all 2", ["row-1", "row-2"]]
      ]
    ])
  })
})

describe("a closed tab's refused decision of a row", () => {
  it("lets the confirm go once she has decided that row again and it is saved", () => {
    const refused = closed({ ...sideStart, refused: O.some("Your role was changed.") }, O.some(out))
    const decided = play(at4({}), [takeUp(lineOfA([refused])), decide("row-101", O.some(kept))])
    // While her decision is on its way the refused one is still on the line: she sees it as she decides.
    expect(R.has(decided.state.lines, "row-101")).toBe(true)
    const saved = DraftState.update(decided.state, answered(1, 5))
    expect(saved.state.lines).toEqual({})
    expect(
      A.some(
        DraftState.update(saved.state, DraftState.Message.cases.ConfirmPressed.make({})).intents,
        DraftState.Intent.guards.Confirm
      )
    ).toBe(true)
  })

  it("decided again and refused in this tab too: both are on the line, nothing is sent, the confirm waits", () => {
    const refused = closed({ ...sideStart, refused: O.some("Your role was changed.") }, O.some(out))
    const decided = play(at4({}), [takeUp(lineOfA([refused])), decide("row-101", O.some(kept))])
    const again = DraftState.update(
      decided.state,
      DraftState.Message.cases.SaveRefused.make({ id: 1, reason: "Your role was changed." })
    )
    expect(O.map(R.get(again.state.lines, "row-101"), (line) => A.map(line.sides, (side) => side.decision))).toEqual(
      O.some([O.some(kept)])
    )
    expect(
      A.some(
        DraftState.update(again.state, DraftState.Message.cases.ConfirmPressed.make({})).intents,
        DraftState.Intent.guards.Confirm
      )
    ).toBe(false)
  })
})

describe("a member who can only view", () => {
  it("is offered no pick of a closed tab's decision, nor of this tab's, nor one press that sends many", () => {
    const line: LineShown = {
      sides: [closed({ ...sideStart, here: true }, O.some(kept)), closed({ ...sideStart }, O.some(out))],
      theirs: O.some(O.some(accepted)),
      going: O.none(),
      since: true
    }
    expect(
      A.map(lineSentence({ rowId: "row-1", line, canDecide: false, words: englishWords }).actions, (one) => one.label)
    ).toEqual(["Keep theirs"])
    const groups = lineGroups({ lines: { "row-1": line, "row-2": line }, canDecide: false, words: englishWords })
    expect(A.flatMap(groups, (group) => A.map(group.all, (all) => all.label))).toEqual(["Keep theirs for all 2"])
  })
})

describe("the confirm and a row that waits", () => {
  it("sends the row first where what it stands over is not the picture the confirm names, and confirms after", () => {
    // Her kept of row-1 waits over an accept a match took back since: the picture holds what the match left (left
    // out), which the screen explains, but the server must judge the row before a confirm names that picture.
    const side = Side.make({
      ...closed(Side.make({ ...sideStart, seen: [O.some(acceptedOut)] }), O.some(kept)),
      here: true
    })
    const draft = DraftState.State.make({
      ...at4({ "row-1": out }),
      matches: [4],
      takenBack: [{ revision: 4, rows: ["row-1"] }],
      unsent: { "row-1": side }
    })
    const pressed = DraftState.update(draft, DraftState.Message.cases.ConfirmPressed.make({}))
    expect([
      A.map(pressed.intents, DraftState.Intent.guards.Send),
      pressed.state.confirm,
      A.map(sends(pressed), (send) => send.over)
    ]).toEqual([[true], "Waiting", [{ "row-1": [O.some(acceptedOut)] }]])
  })

  it("refused for an accept taken back, a row left with nothing goes as a put-back where the server holds more", () => {
    // Row row-1 is kept on the server; she accepted a proposal on it instead, and the confirm carried that.
    const side = Side.make({
      ...closed(Side.make({ ...sideStart, seen: [O.some(kept)], madeOn: 4 }), O.some(accepted)),
      here: true,
      live: true
    })
    const confirmed = DraftState.update(
      DraftState.State.make({ ...at4({ "row-1": kept }), unsent: { "row-1": side } }),
      DraftState.Message.cases.ConfirmPressed.make({})
    )
    expect(A.map(confirmed.intents, DraftState.Intent.guards.Confirm)).toEqual([true])
    const stale = DraftState.update(
      confirmed.state,
      DraftState.Message.cases.ConfirmStale.make({
        id: confirmed.state.lastId,
        accepts: [
          StaleAccept.make({ rowId: "row-1", field: "unitCost", kind: "Accept" as const }, { disableChecks: true })
        ]
      })
    )
    expect(A.map(sends(stale), (send) => send.delta)).toEqual([{ set: { "row-1": nothing }, clear: [] }])
  })
})

describe("the line that names what a match took back", () => {
  const taken = MatchTakeBack.make({
    matched: O.none(),
    reads: O.none(),
    saved: O.none(),
    revision: 7,
    by: "Marcus Oyelaran",
    field: "unitCost",
    kind: "Accept",
    count: 3,
    rows: [RowId.make("row-4"), RowId.make("row-9"), RowId.make("row-12")]
  })

  it("names the rows not decided again, and tells only somebody who can decide to decide again", () => {
    const decisions = { "row-9": accepted }
    expect([
      takeBackLine({ taken, decisions, canDecide: true, words: englishWords }),
      takeBackLine({ taken, decisions, canDecide: false, words: englishWords })
    ]).toEqual([
      O.some(
        "Marcus Oyelaran matched Unit cost again: 2 accepted proposals were taken back, on rows 4 and 12. Each row shows what it reads now, to decide again."
      ),
      O.some(
        "Marcus Oyelaran matched Unit cost again: 2 accepted proposals were taken back, on rows 4 and 12. Each row shows what it reads now."
      )
    ])
  })

  it("is gone once every row of it was decided again", () => {
    const decisions = { "row-4": accepted, "row-9": accepted, "row-12": acceptedOut }
    expect(takeBackLine({ taken, decisions, canDecide: true, words: englishWords })).toEqual(O.none())
  })
})

describe("what an older page kept", () => {
  const older: {
    (rows: object): (held: object) => O.Option<Waiting>
    (held: object, rows: object): O.Option<Waiting>
  } = dual(2, (held: object, rows: object): O.Option<Waiting> =>
    waitingFromText(
      O.some(Formatter.formatJson({ madeOn: { "row-12": 4 }, leftOver: false, rows, held: { "row-12": held } }))
    )
  )
  const read = (kept: O.Option<Waiting>) =>
    O.map(kept, (waits) =>
      R.map(waits.lines, (line) => ({
        sides: A.map(line.sides, (side) => [side.decision, side.here, side.overtaken] as const),
        theirs: line.theirs
      }))
    )

  it("reads a row held as decided elsewhere as this tab's decision against theirs", () => {
    expect(
      read(older({ mine: { out: true }, madeOn: 3, why: { kind: "elsewhere", theirs: { kept: true } } }, {}))
    ).toEqual(O.some({ "row-12": { sides: [[O.some(out), true, true]], theirs: O.some(O.some(kept)) } }))
  })

  it("reads a row held for closed tabs, with no decision of this tab's named, as the closed tabs' line alone", () => {
    const closedOnes = [{ decision: { out: true }, madeOn: 3, seen: null, refused: null }]
    expect(
      read(
        older(
          { mine: { kept: true }, madeOn: 3, why: { kind: "othertab" }, closed: closedOnes },
          { "row-12": { kept: true } }
        )
      )
    ).toEqual(O.some({ "row-12": { sides: [[O.some(out), false, false]], theirs: O.none() } }))
  })
})

describe("what a tab is told of its decisions taken up", () => {
  it("names rows that were only to be named as not part of the import, and the others as taken up", () => {
    const at = DateTime.makeUnsafe(0)
    const of = { importId: "imp_1", fileName: O.some("items_messy.csv"), rows: ["row-12"], at }
    expect([
      noticeSentence(Notice.cases.TakenUp.make({ ...of, named: true })).text,
      noticeSentence(Notice.cases.TakenUp.make(of)).text
    ]).toEqual([
      "Row 12 of items_messy.csv: your decision was not part of the import that was confirmed, and another tab of yours names it now.",
      "Row 12 of items_messy.csv: another tab of yours has your decision now, and this tab no longer does."
    ])
  })
})

describe("the lines of one kind", () => {
  it("are drawn ten at first, the rest behind a press that says how many are left", () => {
    const lines = A.makeBy(23, (n) => `row-${n}`)
    const first = linesDrawn({ lines, drawn: 10, words: englishWords })
    const expectedSome1 = first.more
    assertTrue(O.isSome(expectedSome1), "expected first.more")
    const next = linesDrawn({ lines, drawn: expectedSome1.value.drawn, words: englishWords })
    const expectedSome2 = next.more
    assertTrue(O.isSome(expectedSome2), "expected next.more")
    const last = linesDrawn({ lines, drawn: expectedSome2.value.drawn, words: englishWords })
    expect([
      first.shown.length,
      O.map(first.more, (more) => more.label),
      next.shown.length,
      O.map(next.more, (more) => more.label),
      last.shown.length,
      last.more
    ]).toEqual([10, O.some("Show more of the 13 rows left"), 20, O.some("Show more of the 3 rows left"), 23, O.none()])
  })
})
