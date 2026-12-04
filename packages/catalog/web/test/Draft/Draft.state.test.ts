/**
 * The review's draft against a server and a network that answer in any order (`support/draftWorld.ts`): the person
 * decides, somebody else saves or matches a column, a save is taken by the server and answered late or out of order,
 * fails or is refused, reads and other answers arrive out of turn, the person leaves the Review step and comes back,
 * reloads, settles lines, takes up a closed tab's rows. Each rule here is one where a wrong result loses a decision
 * without a word, or writes over one somebody else made unasked.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { changesBetween, notSaved, over } from "@inventory/catalog-web/Draft/Draft.rules"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { shown } from "@inventory/catalog-web/Draft/DraftHolds.rules"
import { waiting } from "@inventory/catalog-web/Draft/DraftSends.rules"
import { Keep } from "@inventory/catalog-web/Draft/values/Keep.value"
import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
import { Said } from "@inventory/catalog-web/Draft/values/Said.value"
import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"

import type { World } from "../support/draftWorld.ts"
import { Choices, Command, accepted, kept, out, regionShows, simulatedRows } from "../support/draftWorld.ts"
import { broken, dispatch, holds, opened, play, quiet, run } from "../support/draftWorldPlay.ts"

const sentRows = (delta: DecisionDelta): ReadonlyArray<string> => [...R.keys(delta.set), ...delta.clear]

/** One decision of a row that waits: made on `madeOn`, over what the server may hold of it (`seen`). */
const waits: {
  (
    madeOn: number,
    seen: ReadonlyArray<O.Option<SavedDecisions[string]>>
  ): (decision: O.Option<SavedDecisions[string]>) => Side
  (
    decision: O.Option<SavedDecisions[string]>,
    madeOn: number,
    seen: ReadonlyArray<O.Option<SavedDecisions[string]>>
  ): Side
} = dual(
  3,
  (
    decision: O.Option<SavedDecisions[string]>,
    madeOn: number,
    seen: ReadonlyArray<O.Option<SavedDecisions[string]>>
  ): Side =>
    Side.make({
      decision,
      madeOn,
      dates: {},
      seen,
      live: false,
      here: true,
      overtaken: false,
      refused: O.none()
    })
)

/** What the server holds once the import is closed: none while it is open. */
const closedAs = (world: World): O.Option<SavedDecisions> =>
  world.current.server.open ? O.none() : O.some(world.current.server.decisions)

/** How many orderings each property plays in the suite; raised to 20_000 for a long run by hand. */
const runs = 1000

/**
 * Each property's limit, above the shared 30 s, by its run count: the slowest of the four took 9.6 s for 1,000 runs
 * alone on two pinned cores (the stand-in for CI's runner), so 120 ms a run is twelve times that. 120 s in the suite;
 * a long run by hand at 20,000 gets 40 minutes. A hang in the suite fails inside the job's 15 minutes.
 */
const limit = runs * 120

// Each run draws 30 to 60 picks, each one enabled when it is drawn (`enabledIn` in support/draftWorldPlay.ts). A run ends early when nothing is enabled
// any more. The seed is new on every run: a failure is printed under its shortest ordering, which plays it again.
// That ordering is what is kept, pinned by name below ("orderings the properties met, pinned"), never the seed: a
// seed replays a thousand runs to reach one ordering, and draws another once the world's commands change.
/** Some rows of an import, each with one of three decisions: what a screen showed at one moment. */
const shownRows = [...simulatedRows, "row-104"] as const
const ShownDecisions = S.Array(
  S.Tuple([S.Literals(shownRows), S.Literals(["Out", "Kept", "Accepted"])])
)
type ShownDecisions = typeof ShownDecisions.Type
const decisionsOf = (shown: ShownDecisions): SavedDecisions =>
  R.fromEntries(A.map(shown, ([rowId, name]) => [rowId, { Out: out, Kept: kept, Accepted: accepted }[name]] as const))

describe("the changes between two pictures", () => {
  it.prop(
    "laid over the first give the second",
    { before: ShownDecisions, after: ShownDecisions },
    ({ before, after }) => {
      const pair = { before: decisionsOf(before), after: decisionsOf(after) }
      expect(over(pair.before, changesBetween(pair))).toEqual(pair.after)
    }
  )
})

describe("the review's draft, whatever order things happen in", () => {
  it.prop(
    "sends only the person's own rows, never writes over what somebody else decided unasked, and every decision of hers is on the server, waiting, on a line or named",
    { choices: Choices },
    ({ choices }) => play(choices, { confirms: false, elsewhere: false, tabs: false }),
    { timeout: limit, arbitrary: { runs, size: 60 } }
  )

  it.prop(
    "with the person confirming: a confirm the server makes writes what its screen showed, and nothing is sent beside it",
    { choices: Choices },
    ({ choices }) => play(choices, { confirms: true, elsewhere: false, tabs: false }),
    { timeout: limit, arbitrary: { runs, size: 60 } }
  )

  it.prop(
    "with reloads, sign-outs and closed tabs taken up: nothing the person decided is lost or sent blind",
    { choices: Choices },
    ({ choices }) => play(choices, { confirms: false, elsewhere: false, tabs: true }),
    { timeout: limit, arbitrary: { runs, size: 60 } }
  )

  it.prop(
    "with somebody else confirming, reopening or removing the import: a step that knows it is closed sends nothing to it, and the rows left over are named",
    { choices: Choices },
    ({ choices }) => play(choices, { confirms: true, elsewhere: true, tabs: true }),
    { timeout: limit, arbitrary: { runs, size: 60 } }
  )
})

describe("the orderings that lost or hid a decision", () => {
  it("remembers its own unacknowledged save after picking a closed tab's side and reloading", () => {
    const C = Command.cases
    expect(
      broken([
        C.Decide.make({ row: "row-102", to: "Out" }),
        C.ServerTakesSave.make({ which: "Last" }),
        C.SaveFails.make({ which: "Last" }),
        C.SaveAgain.make({}),
        C.SaveRefused.make({ which: "Last" }),
        C.Settle.make({ row: "row-102", which: "Theirs" }),
        C.TakeUp.make({ row: "row-102", to: "Out", beside: "Another", as: "Refused" }),
        C.Settle.make({ row: "row-102", which: "Theirs" }),
        C.Reload.make({})
      ])
    ).toEqual(O.none())
  })

  it("dismissing a closed tab's refused leave-out keeps the origin of its waiting leave-out with an accepted fix", () => {
    const C = Command.cases
    expect(
      broken([
        C.TakeUp.make({ row: "row-101", to: "Out", beside: "Refused", as: "Waiting" }),
        C.SomeoneConfirms.make({}),
        C.TakeUp.make({ row: "row-103", to: "AcceptedOut", beside: "Refused", as: "Waiting" }),
        C.SomeoneReopens.make({}),
        C.Leave.make({}),
        C.OtherAnswerSent.make({}),
        C.Settle.make({ row: "row-103", which: "Theirs" }),
        C.SaveSignedOut.make({ which: "Last" }),
        C.SaveAgain.make({}),
        C.OtherAnswerArrives.make({}),
        C.ServerTakesSave.make({ which: "Last" }),
        C.SaveFails.make({ which: "Last" }),
        C.ComeBackQuickly.make({}),
        C.TakeUp.make({ row: "row-103", to: "Accepted", beside: "Another", as: "Waiting" })
      ])
    ).toEqual(O.none())
  })

  it("her decision of a row, sent while somebody confirmed and landed after they reopened, is this tab's after a reload", () => {
    // Found on CI (run 47059909650). Somebody confirms while her "out" of row b is on its way: the closed picture ends
    // the draft, and that save is no longer waited for (a stray). Somebody reopens, and the server takes the stray
    // save after all. She empties the row on the reopened picture and reloads, so the stray's answer never comes. Her
    // "empty" stood only over what the reopened picture showed, not over what the stray may have stored, so the server
    // judged it decided since and the line said her own "out" was someone else's. A decision now stands over what a
    // save still out but no longer waited for carried of the row (`deciding`, in src/Draft/DraftPresses.rules.ts).
    const C = Command.cases
    expect(
      broken([
        C.SomeoneConfirms.make({}),
        C.Decide.make({ row: "row-102", to: "Out" }),
        C.OtherAnswerSent.make({}),
        C.OtherAnswerArrives.make({}),
        C.SomeoneReopens.make({}),
        C.OtherAnswerSent.make({}),
        C.ServerTakesSave.make({ which: "Last" }),
        C.OtherAnswerArrives.make({}),
        C.Decide.make({ row: "row-102", to: "Empty" }),
        C.Reload.make({})
      ])
    ).toEqual(O.none())
  })

  it("an earlier save that landed after somebody confirmed is still this tab's when the reopened import is read", () => {
    const C = Command.cases
    expect(
      broken([
        C.SomeoneConfirms.make({}),
        C.Decide.make({ row: "row-101", to: "Empty" }),
        C.SaveRefused.make({ which: "Last" }),
        C.Decide.make({ row: "row-102", to: "Out" }),
        C.SomeoneReopens.make({}),
        C.ServerTakesRead.make({}),
        C.ServerTakesSave.make({ which: "Last" }),
        C.SaveFails.make({ which: "Last" }),
        C.ReadArrives.make({}),
        C.PressConfirm.make({}),
        C.Decide.make({ row: "row-102", to: "Kept" })
      ])
    ).toEqual(O.none())
  })

  it("a match's remainder of a sent decision kept from a line is still this tab's", () => {
    const C = Command.cases
    expect(
      broken([
        C.Reload.make({}),
        C.TakeUp.make({ row: "row-103", to: "AcceptedOut", beside: "Refused", as: "Waiting" }),
        C.OtherAnswerSent.make({}),
        C.OtherAnswerArrives.make({}),
        C.SettleAll.make({ which: "First" }),
        C.ServerTakesSave.make({ which: "Last" }),
        C.Decide.make({ row: "row-101", to: "Kept" }),
        C.SaveFails.make({ which: "Last" }),
        C.Decide.make({ row: "row-101", to: "Nothing" }),
        C.SaveRefused.make({ which: "Last" }),
        C.Match.make({}),
        C.Decide.make({ row: "row-102", to: "AcceptedOut" }),
        C.Decide.make({ row: "row-103", to: "Accepted" })
      ])
    ).toEqual(O.none())
  })

  it("a row decided otherwise since, while an earlier decision of it was on its way, comes back after a reload on a line, and its earlier copy is not sent", () => {
    const world = opened({})
    for (const command of [
      Command.cases.SomeoneElse.make({ row: "row-102", to: "Out" }),
      Command.cases.Decide.make({ row: "row-102", to: "Kept" }),
      Command.cases.SaveFails.make({ which: "Last" }),
      Command.cases.Decide.make({ row: "row-101", to: "Out" }),
      Command.cases.OtherAnswerSent.make({}),
      Command.cases.Decide.make({ row: "row-102", to: "Nothing" }),
      Command.cases.OtherAnswerArrives.make({}),
      Command.cases.Reload.make({}),
      // After the reload the rows wait. The picture read shows row b decided otherwise since: it is put on a line for the
      // person to see (the server would refuse it anyway); row a goes, over what the server may hold of it.
      Command.cases.ServerTakesRead.make({}),
      Command.cases.ReadArrives.make({}),
      Command.cases.ServerTakesRead.make({}),
      Command.cases.ReadArrives.make({})
    ])
      run(world, command)
    expect([
      R.keys(world.current.draft.lines),
      O.map(A.last(world.current.saves), (save) => sentRows(save.delta))
    ]).toEqual([["row-102"], O.some(["row-101"])])
  })

  it("back on Review with a decision unsaved, another person's rows are still followed and never sent over", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    run(world, Command.cases.Leave.make({}))
    run(world, Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.ComeBack.make({}))
    // The row goes at once, as one that waited: written only over what the server may hold of it. Nothing is judged
    // before it goes; the server does that.
    expect(O.map(A.last(world.current.saves), (save) => [save.delta, save.over])).toEqual(
      O.some([{ set: { "row-101": out }, clear: [] }, { "row-101": [O.none(), O.some(out)] }])
    )
    quiet(world)
    // Both are on the server and on screen: theirs, and the person's own.
    expect([world.current.server.decisions, shown(world.current.draft)]).toEqual([
      { "row-101": out, "row-102": kept },
      { "row-101": out, "row-102": kept }
    ])
  })

  it("a quick return after the region was started again starts from what is shown, and the next decision clears nothing", () => {
    const world = opened({ "row-101": out })
    run(world, Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.ReturnToTab.make({}))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect(world.current.restarts).toBe(1)
    run(world, Command.cases.Decide.make({ row: "row-103", to: "Out" }))
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    run(world, Command.cases.SaveAnswers.make({ which: "Last" }))
    run(world, Command.cases.Leave.make({}))
    run(world, Command.cases.ComeBackQuickly.make({}))
    // Back within the idle time: the region is not the one it was, it is what the draft shows.
    expect([shown(world.current.draft), regionShows(world)]).toEqual([
      { "row-101": out, "row-102": kept, "row-103": out },
      { "row-101": out, "row-102": kept, "row-103": out }
    ])
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Nothing" }))
    expect(O.map(A.last(world.current.saves), (save) => save.delta)).toEqual(O.some({ set: {}, clear: ["row-101"] }))
    quiet(world)
    expect(world.current.server.decisions).toEqual({ "row-102": kept, "row-103": out })
  })

  it("an answer from another request that lands after a later save keeps the decision just saved on screen", () => {
    const world = opened({})
    // A match is taken by the server; its answer is slow.
    run(world, Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.OtherAnswerSent.make({}))
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    // The save's answer is two revisions on: the import is asked again.
    run(world, Command.cases.SaveAnswers.make({ which: "Last" }))
    assertTrue(O.isSome(world.current.read))
    // The match's answer lands now, without the person's row in it.
    run(world, Command.cases.OtherAnswerArrives.make({}))
    expect(shown(world.current.draft)).toEqual({ "row-101": out, "row-102": kept })
    // The ask is still out, and its answer is the newer picture.
    assertTrue(O.isSome(world.current.read))
    quiet(world)
    expect(shown(world.current.draft)).toEqual({ "row-101": out, "row-102": kept })
  })

  it("a decision the server refused is held with the reason on the next visit, not shown as standing, and not sent with the next one", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SaveRefused.make({ which: "Last" }))
    run(world, Command.cases.Leave.make({}))
    run(world, Command.cases.ComeBack.make({}))
    expect(shown(world.current.draft)).toEqual({})
    expect(
      R.map(world.current.draft.lines, (line) => A.map(line.sides, (side) => [side.decision, side.refused] as const))
    ).toEqual({ "row-101": [[O.some(out), O.some("The import was already imported.")]] })
    run(world, Command.cases.Decide.make({ row: "row-102", to: "Kept" }))
    expect(O.map(A.last(world.current.saves), (save) => save.delta)).toEqual(
      O.some({ set: { "row-102": kept }, clear: [] })
    )
    expect(R.keys(world.current.draft.lines)).toEqual(["row-101"])
  })

  it("a save waiting for Save again does not stop a newer draft from being followed", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    run(world, Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.ReturnToTab.make({}))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect(shown(world.current.draft)).toEqual({ "row-101": out, "row-102": kept })
    expect(world.current.restarts).toBe(1)
  })

  it("a save answered after the person left is the person's own: the view moves on, and the return starts nothing again", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.Leave.make({}))
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    run(world, Command.cases.SaveAnswers.make({ which: "Last" }))
    expect(O.map(world.current.view, (view) => view.revision)).toEqual(O.some(2))
    run(world, Command.cases.ComeBack.make({}))
    expect(shown(world.current.draft)).toEqual({ "row-101": out })
    expect(world.current.restarts).toBe(0)
  })

  it("a save the server counts as no change is not taken for the person's own next revision", () => {
    const world = opened({})
    // The person leaves a row out and takes that back while the save is out; the save fails and waits.
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Nothing" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    // "Save again" sends the clear at once, written only where the server holds what may be hers: what it held when
    // she began (nothing), and the leave-out that failed.
    run(world, Command.cases.SaveAgain.make({}))
    expect(O.map(A.last(world.current.saves), (save) => [save.delta, save.over])).toEqual(
      O.some([{ set: {}, clear: ["row-101"] }, { "row-101": [O.none(), O.some(out)] }])
    )
    // Somebody else decides another row before the server takes it. It holds nothing of row a, which is what the clear
    // asks for: nothing changes, at the other person's revision.
    run(world, Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    expect(O.flatMap(A.last(world.current.saves), (save) => save.answer)).toEqual(
      O.some({ revision: 2, changed: false, notApplied: [], decidedSince: [] })
    )
    run(world, Command.cases.SaveAnswers.make({ which: "Last" }))
    // The screen does not claim revision 2 for a picture without the other person's row: it holds what it read,
    // and has asked for the import again, at once.
    holds(world)
    expect(O.map(world.current.draft.held, (held) => held.revision)).toEqual(O.some(1))
    assertTrue(O.isSome(world.current.read))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect(shown(world.current.draft)).toEqual({ "row-102": kept })
  })

  it("a row somebody else accepted, taken up from a closed tab and matched again, still shows what the server took", () => {
    const C = Command.cases
    expect(
      broken([
        C.Decide.make({ row: "row-101", to: "Kept" }),
        C.ServerTakesSave.make({ which: "Last" }),
        C.SomeoneElse.make({ row: "row-102", to: "Accepted" }),
        C.Decide.make({ row: "row-102", to: "Accepted" }),
        C.Match.make({}),
        C.Decide.make({ row: "row-101", to: "Out" }),
        C.SaveAnswers.make({ which: "Last" }),
        C.ServerTakesSave.make({ which: "Last" }),
        C.TakeUp.make({ row: "row-102", to: "Accepted", beside: "Refused", as: "Landed" }),
        C.OtherAnswerSent.make({}),
        C.OtherAnswerArrives.make({}),
        C.Match.make({})
      ])
    ).toEqual(O.none())
  })
})

describe("a confirm", () => {
  const sent = (world: World) => O.map(world.current.confirm, (confirm) => [confirm.revision, confirm.delta] as const)

  it("made on a picture somebody has changed since is refused, writes nothing, and the next one is on their row too", () => {
    const world = opened({ "row-101": out })
    run(world, Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.PressConfirm.make({}))
    expect(sent(world)).toEqual(O.some([1, { set: {}, clear: [] }]))
    run(world, Command.cases.ServerTakesConfirm.make({}))
    expect([world.pipe(closedAs, O.isNone), world.current.server.decisions]).toEqual([
      true,
      { "row-101": out, "row-102": kept }
    ])
    run(world, Command.cases.ConfirmAnswers.make({}))
    // Not made, and said so; the newer picture is asked for, and the button waits for it.
    expect([world.current.draft.confirm, world.current.draft.heldBack, O.isSome(world.current.read)]).toEqual([
      "Idle",
      O.some({ read: false, apart: 0, accepts: [], said: O.none() }),
      true
    ])
    run(world, Command.cases.PressConfirm.make({}))
    assertNone(world.current.confirm)
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    // Their row is on screen now, counted, and the region was started again from it.
    expect([shown(world.current.draft), world.current.draft.heldBack, world.current.restarts]).toEqual([
      { "row-101": out, "row-102": kept },
      O.some({ read: true, apart: 1, accepts: [], said: O.none() }),
      1
    ])
    run(world, Command.cases.PressConfirm.make({}))
    expect([sent(world), world.current.draft.heldBack]).toEqual([O.some([2, { set: {}, clear: [] }]), O.none()])
    run(world, Command.cases.ServerTakesConfirm.make({}))
    expect(closedAs(world)).toEqual(O.some({ "row-101": out, "row-102": kept }))
  })

  it("goes after Review again, though the Result step's leaving is told after the Review step was drawn", () => {
    const picture = ({ revision, open }: { readonly revision: number; readonly open: boolean }) =>
      DraftState.Message.cases.ViewArrived.make(
        { waiting: false, matches: [], takenBack: [], revision, decisions: {}, open, confirms: 1 },
        { disableChecks: true }
      )
    // The Result step is drawn on the confirmed import, which is taken back and opened again from there. The Review
    // step is drawn on the reopened import before the Result step's leaving is told: each follows the draft on its own.
    const events = [
      DraftState.Message.cases.Opened.make({ kept: O.none() }),
      picture({ revision: 5, open: false }),
      picture({ revision: 7, open: true }),
      DraftState.Message.cases.Opened.make({ kept: O.none() }),
      picture({ revision: 7, open: true }),
      DraftState.Message.cases.Left.make({})
    ]
    const drawn = A.reduce(events, DraftState.initial, (draft, event) => DraftState.update(draft, event).state)
    expect([drawn.onScreen, O.map(drawn.held, (held) => held.revision)]).toEqual([true, O.some(7)])
    const pressed = DraftState.update(drawn, DraftState.Message.cases.ConfirmPressed.make({}))
    expect([
      pressed.state.confirm,
      A.map(A.filter(pressed.intents, DraftState.Intent.guards.Confirm), (confirm) => confirm.revision)
    ]).toEqual(["Out", [7]])
    // Once the Review step leaves too, nothing draws the draft: it is let go as before.
    expect(DraftState.update(drawn, DraftState.Message.cases.Left.make({})).state.onScreen).toBe(false)
  })

  it("waits for the save that is out, then carries only the rows not sent yet, with no save beside it", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.Decide.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.PressConfirm.make({}))
    expect([world.current.draft.confirm, O.isNone(world.current.confirm)]).toEqual(["Waiting", true])
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    run(world, Command.cases.SaveAnswers.make({ which: "Last" }))
    // Row a is saved at revision 2; the confirm names that revision and carries row b alone.
    expect([sent(world), O.isNone(A.last(world.current.saves))]).toEqual([
      O.some([2, { set: { "row-102": kept }, clear: [] }]),
      true
    ])
    run(world, Command.cases.ServerTakesConfirm.make({}))
    expect(closedAs(world)).toEqual(O.some({ "row-101": out, "row-102": kept }))
    run(world, Command.cases.ConfirmAnswers.make({}))
    // Ended on the confirmed picture, with nothing left over: both rows are in it.
    // Its ids carry on: none is used twice in the page.
    expect(world.current.draft).toEqual({
      ...DraftState.initial,
      onScreen: true,
      screens: 1,
      epoch: 1,
      lastId: 2,
      ended: true,
      endedOn: { "row-101": out, "row-102": kept }
    })
  })

  it("that waits is held back when its save's answer says somebody else saved in between", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.PressConfirm.make({}))
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    run(world, Command.cases.SaveAnswers.make({ which: "Last" }))
    // Two revisions on from the picture held: no confirm goes, the newer picture is asked for.
    expect([
      world.current.draft.confirm,
      world.current.draft.heldBack,
      O.isNone(world.current.confirm),
      O.isSome(world.current.read)
    ]).toEqual(["Idle", O.some({ read: false, apart: 0, accepts: [], said: O.none() }), true, true])
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect([shown(world.current.draft), world.current.draft.heldBack]).toEqual([
      { "row-101": out, "row-102": kept },
      O.some({ read: true, apart: 1, accepts: [], said: O.none() })
    ])
  })

  it("that waits is held back by a newer picture that arrives before its save is answered", () => {
    const world = opened({})
    run(world, Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.ReturnToTab.make({}))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.PressConfirm.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect([world.current.draft.confirm, world.current.draft.heldBack]).toEqual([
      "Idle",
      O.some({ read: true, apart: 1, accepts: [], said: O.none() })
    ])
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    run(world, Command.cases.SaveAnswers.make({ which: "Last" }))
    assertNone(world.current.confirm)
  })

  it("carries the clear of a decision the person took back and the server never heard of", () => {
    const world = opened({ "row-101": out })
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Nothing" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    run(world, Command.cases.PressConfirm.make({}))
    expect(sent(world)).toEqual(O.some([1, { set: {}, clear: ["row-101"] }]))
    run(world, Command.cases.ServerTakesConfirm.make({}))
    // Without the clear the import would be confirmed with row a left out, as nobody on this screen saw it.
    expect(closedAs(world)).toEqual(O.some({}))
  })

  it("that did not get through sends nothing and offers no Save again before the import is read; a read that says it is open sends the rows", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    run(world, Command.cases.PressConfirm.make({}))
    run(world, Command.cases.ConfirmFails.make({}))
    // Nothing is sent and nothing offered as a save: the import may be closed. The import is asked for.
    expect([
      world.current.draft.confirm,
      O.isNone(A.last(world.current.saves)),
      O.isSome(world.current.read),
      notSaved(world.current.draft) > 0
    ]).toEqual(["Idle", true, true, false])
    // A Save again pressed from an earlier note asks for the import, and sends nothing.
    const again = DraftState.update(world.current.draft, DraftState.Message.cases.SaveAgain.make({}))
    expect(again.intents).toEqual([DraftState.Intent.cases.Ask.make({})])
    // It wrote nothing: the read answers the revision held, open, and that is the answer: the rows go by themselves.
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect(O.map(A.last(world.current.saves), (save) => save.delta)).toEqual(
      O.some({ set: { "row-101": out }, clear: [] })
    )
    // Decisions made after it are sent as any are: nothing waits for a picture any more.
    quiet(world)
    expect(world.current.server.decisions).toEqual({ "row-101": out })
  })

  it("that did not get through, then the step drawn again: the view given again is not the answer, and the next read is", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    run(world, Command.cases.PressConfirm.make({}))
    run(world, Command.cases.ConfirmFails.make({}))
    run(world, Command.cases.Leave.make({}))
    // Back: the view the tab held is given again, and the import is asked for behind it.
    run(world, Command.cases.ComeBackQuickly.make({}))
    expect([world.current.draft.waitsForPicture, O.isNone(A.last(world.current.saves))]).toEqual([true, true])
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect([world.current.draft.waitsForPicture, O.map(A.last(world.current.saves), (save) => save.delta)]).toEqual([
      false,
      O.some({ set: { "row-101": out }, clear: [] })
    ])
  })
})

describe("rows that wait, kept in the browser", () => {
  /** Row a left out on revision 4, over nothing, never known to be sent. */
  const waitingA: O.Option<Waiting> = O.some(
    Waiting.make({
      rows: { "row-101": waits(O.some(out), 4, [O.none<SavedDecisions[string]>()]) },
      lines: {},
      confirms: O.some(0),
      leftOver: O.none()
    })
  )

  it("come back after a reload over what the server holds, and are sent as made on their revision, over what it may hold", () => {
    const back = DraftState.update(DraftState.initial, DraftState.Message.cases.Opened.make({ kept: waitingA }))
    // Nothing is sent before the import's picture has arrived: it says whether the import can still be decided.
    expect([back.intents, R.keys(back.state.unsent)]).toEqual([[], ["row-101"]])
    // The picture the step finds goes straight to the server with the row: nothing is judged before it goes.
    const found = DraftState.update(
      back.state,
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 9,
          decisions: { "row-102": kept },
          open: true,
          confirms: 0
        },
        { disableChecks: true }
      )
    )
    expect(shown(found.state)).toEqual({ "row-101": out, "row-102": kept })
    expect(A.filter(found.intents, DraftState.Intent.guards.Send)).toEqual([
      DraftState.Intent.cases.Send.make(
        {
          id: 1,
          delta: DecisionDelta.make({ set: { "row-101": out }, clear: [] }, { disableChecks: true }),
          madeOn: { "row-101": 4 },
          over: { "row-101": [O.none()] }
        },
        { disableChecks: true }
      )
    ])
  })

  it("are sent again when a picture arrives after a save that failed, and the failure is said once", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    expect([world.current.said, notSaved(world.current.draft) > 0, O.isNone(A.last(world.current.saves))]).toEqual([
      1,
      true,
      true
    ])
    // An answer of a save nobody waits for (another id) says nothing and changes nothing.
    const stray = DraftState.update(world.current.draft, DraftState.Message.cases.SaveFailed.make({ id: 7 }))
    expect([stray.intents, stray.state]).toEqual([[], world.current.draft])
    expect(
      DraftState.update(world.current.draft, DraftState.Message.cases.SaveRefused.make({ id: 7, reason: "No." })).state
    ).toEqual(world.current.draft)
    run(world, Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.ReturnToTab.make({}))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect(O.map(A.last(world.current.saves), (save) => [save.delta, save.over])).toEqual(
      O.some([{ set: { "row-101": out }, clear: [] }, { "row-101": [O.none(), O.some(out)] }])
    )
  })

  it("are named and never sent when somebody else confirms the import, and kept until the result has named them", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    run(world, Command.cases.SomeoneConfirms.make({}))
    run(world, Command.cases.ReturnToTab.make({}))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    const named = O.some({ rows: { "row-101": O.some(out) }, beside: {}, theirs: {} })
    expect([world.current.draft.ended, world.current.draft.leftOver, O.isNone(A.last(world.current.saves))]).toEqual([
      true,
      named,
      true
    ])
    expect(world.current.kept).toEqual(O.some({ rows: {}, lines: {}, confirms: O.none(), leftOver: named }))
    // A reload before the result was left: the rows come back as left over, and are named again, not sent.
    run(world, Command.cases.Reload.make({}))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect([world.current.draft.leftOver, O.isNone(A.last(world.current.saves))]).toEqual([named, true])
    dispatch(world, DraftState.Message.cases.LeftOverNamed.make({}))
    expect([world.current.draft.leftOver, world.current.kept]).toEqual([O.none(), O.none()])
  })

  it("that the confirm already wrote are not named: only what the confirmed import does not say", () => {
    const world = opened({ "row-101": out })
    run(world, Command.cases.Decide.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    // The server took row b; its answer is lost on the way, and somebody else confirms.
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    run(world, Command.cases.SomeoneConfirms.make({}))
    run(world, Command.cases.ReturnToTab.make({}))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect([world.current.draft.ended, world.current.draft.leftOver]).toEqual([true, O.none()])
  })
})

describe("a save that names what it was made on", () => {
  const accept = decisionFromFlags({ accepted: ["unitCost"], edits: { name: "Steel Tube 1in" } })
  // The Review step is drawn, and holds revision 5.
  const held = DraftState.update(
    DraftState.update(DraftState.initial, DraftState.Message.cases.Opened.make({ kept: O.none() })).state,
    DraftState.Message.cases.ViewArrived.make(
      {
        waiting: false,
        matches: [],
        takenBack: [],
        revision: 5,
        decisions: {},
        open: true,
        confirms: 0
      },
      { disableChecks: true }
    )
  ).state

  it("names the revision the earliest waiting row was decided on, whatever was read since", () => {
    const first = DraftState.update(
      held,
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(out) } })
    )
    expect(first.intents).toEqual([
      DraftState.Intent.cases.Send.make(
        {
          id: 1,
          delta: DecisionDelta.make({ set: { "row-101": out }, clear: [] }, { disableChecks: true }),
          madeOn: { "row-101": 5 },
          over: {}
        },
        { disableChecks: true }
      )
    ])
    // The save fails; a newer picture arrives (somebody matched a column): the row is sent again as made on 5.
    const failed = DraftState.update(
      first.state,
      DraftState.Message.cases.SaveFailed.make({ id: first.state.lastId })
    ).state
    const newer = DraftState.update(
      failed,
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 8,
          decisions: {},
          open: true,
          confirms: 0
        },
        { disableChecks: true }
      )
    )
    expect(A.filter(newer.intents, DraftState.Intent.guards.Send)).toEqual([
      DraftState.Intent.cases.Send.make(
        {
          id: 2,
          delta: DecisionDelta.make({ set: { "row-101": out }, clear: [] }, { disableChecks: true }),
          madeOn: { "row-101": 5 },
          over: { "row-101": [O.none(), O.some(out)] }
        },
        { disableChecks: true }
      )
    ])
  })

  it("takes out the accepts the server did not apply, keeps the rest of the row, and says which", () => {
    const sent = DraftState.update(
      held,
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(accept) } })
    ).state
    const stale = [StaleAccept.make({ rowId: "row-101", field: "unitCost", kind: "Accept" }, { disableChecks: true })]
    const answered = DraftState.update(
      sent,
      DraftState.Message.cases.SaveAnswered.make({
        id: sent.lastId,
        revision: 6,
        changed: true,
        notApplied: stale,
        decidedSince: []
      })
    )
    const saved = decisionFromFlags({ edits: { name: "Steel Tube 1in" } })
    expect(shown(answered.state)).toEqual({ "row-101": saved })
    expect(answered.intents).toEqual([
      DraftState.Intent.cases.Put.make({ revision: 6, decisions: { "row-101": saved } }, { disableChecks: true }),
      DraftState.Intent.cases.Say.make({ what: Said.cases.AcceptsTakenBack.make({ accepts: stale }) }),
      // The region is drawn again from the row as it was saved, and not told of "another screen".
      DraftState.Intent.cases.Restart.make({ announce: false })
    ])
  })

  it("asks which items are already there only once the server has the SKU that was typed", () => {
    const sku = decisionFromFlags({ edits: { sku: "X-1" } })
    const first = DraftState.update(
      held,
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(out) } })
    ).state
    // Typed while the first save is out: it waits behind it.
    const typed = DraftState.update(
      first,
      DraftState.Message.cases.Decided.make({ changes: { "row-102": O.some(sku) } })
    ).state
    const one = DraftState.update(
      typed,
      DraftState.Message.cases.SaveAnswered.make({
        id: typed.lastId,
        revision: 6,
        changed: true,
        notApplied: [],
        decidedSince: []
      })
    )
    const kinds = A.map(
      DraftState.Intent.match({
        Send: () => "send",
        Say: () => "say",
        Ask: () => "ask",
        Put: () => "put",
        Restart: () => "restart",
        Confirm: () => "confirm"
      })
    )
    // The first save's answer sends the SKU, and asks nothing yet: the server does not have it.
    expect(kinds(one.intents)).toEqual(["put", "send"])
    const two = DraftState.update(
      one.state,
      DraftState.Message.cases.SaveAnswered.make({
        id: one.state.lastId,
        revision: 7,
        changed: true,
        notApplied: [],
        decidedSince: []
      })
    )
    expect(kinds(two.intents)).toEqual(["put", "ask"])
  })
})

describe("a confirm and the rows around it (his answers 4 and 5)", () => {
  it("made while the person decided another row: the draft ends on the confirmed picture and that row is named", () => {
    const world = opened({})
    run(world, Command.cases.PressConfirm.make({}))
    run(world, Command.cases.ServerTakesConfirm.make({}))
    // The commit takes seconds on a large file; the region stays live.
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.ConfirmAnswers.make({}))
    const named = O.some({ rows: { "row-101": O.some(out) }, beside: {}, theirs: {} })
    expect([world.current.draft.ended, world.current.draft.leftOver, world.current.kept]).toEqual([
      true,
      named,
      O.some({ rows: {}, lines: {}, confirms: O.none(), leftOver: named })
    ])
  })

  it("refused because somebody else confirmed it sends nothing: the import is read, and its rows are named", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    run(world, Command.cases.SomeoneConfirms.make({}))
    run(world, Command.cases.PressConfirm.make({}))
    // The server answers AlreadyImported.
    run(world, Command.cases.ConfirmFails.make({}))
    expect([O.isNone(A.last(world.current.saves)), O.isSome(world.current.read)]).toEqual([true, true])
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect([O.isNone(A.last(world.current.saves)), world.current.draft.ended, world.current.draft.leftOver]).toEqual([
      true,
      true,
      O.some({ rows: { "row-101": O.some(out) }, beside: {}, theirs: {} })
    ])
  })

  it("made, with its answer lost on the way back: nothing is sent, and the closed picture names nothing it wrote", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.SaveFails.make({ which: "Last" }))
    run(world, Command.cases.PressConfirm.make({}))
    run(world, Command.cases.ServerTakesConfirm.make({}))
    expect(closedAs(world)).toEqual(O.some({ "row-101": out }))
    run(world, Command.cases.ConfirmFails.make({}))
    assertNone(A.last(world.current.saves))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect([O.isNone(A.last(world.current.saves)), world.current.draft.ended, world.current.draft.leftOver]).toEqual([
      true,
      true,
      O.none()
    ])
  })

  it("kept from before a reload, of an import confirmed and opened again since: named once, and not sent into it", () => {
    const kept: O.Option<Waiting> = O.some(
      Waiting.make({
        rows: { "row-101": waits(O.some(out), 4, [O.none<SavedDecisions[string]>()]) },
        lines: {},
        confirms: O.some(0),
        leftOver: O.none()
      })
    )
    const back = DraftState.update(
      { ...DraftState.initial, onScreen: true },
      DraftState.Message.cases.Opened.make({ kept })
    )
    const arrived = DraftState.update(
      back.state,
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 9,
          decisions: {},
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      )
    )
    expect(A.some(arrived.intents, DraftState.Intent.guards.Send)).toBe(false)
    expect(A.filter(arrived.intents, DraftState.Intent.guards.Say)).toEqual([
      DraftState.Intent.cases.Say.make({
        what: Said.cases.Outlived.make(Named.make({ rows: { "row-101": O.some(out) }, beside: {}, theirs: {} }))
      })
    ])
    expect([arrived.state.unsent, waiting(arrived.state)]).toEqual([{}, O.none()])
  })
})

describe("what a save and a confirm name", () => {
  const atFour = DraftState.update(
    DraftState.initial,
    DraftState.Message.cases.ViewArrived.make(
      {
        waiting: false,
        matches: [],
        takenBack: [],
        revision: 4,
        decisions: {},
        open: true,
        confirms: 0
      },
      { disableChecks: true }
    )
  ).state

  it("names each row's own revision: a row waiting from long ago never dates a newer one", () => {
    const sent = DraftState.update(
      atFour,
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(out) } })
    )
    const failed = DraftState.update(sent.state, DraftState.Message.cases.SaveFailed.make({ id: sent.state.lastId }))
    // A newer picture: the resend of row a goes, and fails again.
    const resent = DraftState.update(
      failed.state,
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 5,
          decisions: {},
          open: true,
          confirms: 0
        },
        { disableChecks: true }
      )
    )
    const again = DraftState.update(resent.state, DraftState.Message.cases.SaveFailed.make({ id: resent.state.lastId }))
    // Row b goes with it, made on 5; row a keeps 4, and goes over what the server may hold of it (nothing, or the
    // leave-out sent twice).
    const both = DraftState.update(
      again.state,
      DraftState.Message.cases.Decided.make({ changes: { "row-102": O.some(kept) } })
    )
    expect(A.filter(both.intents, DraftState.Intent.guards.Send)).toEqual([
      DraftState.Intent.cases.Send.make(
        {
          id: 3,
          delta: DecisionDelta.make({ set: { "row-101": out, "row-102": kept }, clear: [] }, { disableChecks: true }),
          madeOn: { "row-101": 4, "row-102": 5 },
          over: { "row-101": [O.none(), O.some(out)] }
        },
        { disableChecks: true }
      )
    ])
  })

  it("decided and undone before anything of it was sent: the entry goes, and no clear is sent", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-102", to: "Kept" }))
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Nothing" }))
    expect(world.current.draft.unsent).toEqual({})
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    run(world, Command.cases.SaveAnswers.make({ which: "Last" }))
    assertNone(A.last(world.current.saves))
  })

  it("a row decided again behind a save whose accept was not applied loses that accept too", () => {
    const accepted = decisionFromFlags({ accepted: ["unitCost"] })
    const named = decisionFromFlags({ accepted: ["unitCost"], edits: { name: "Bolt" } })
    const out1 = DraftState.update(
      atFour,
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(accepted) } })
    )
    const behind = DraftState.update(
      out1.state,
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(named) } })
    )
    const answered = DraftState.update(
      behind.state,
      DraftState.Message.cases.SaveAnswered.make({
        id: behind.state.lastId,
        revision: 5,
        changed: true,
        notApplied: [
          StaleAccept.make({ rowId: "row-101", field: "unitCost", kind: "Accept" as const }, { disableChecks: true })
        ],
        decidedSince: []
      })
    )
    expect(A.filter(answered.intents, DraftState.Intent.guards.Send)).toEqual([
      DraftState.Intent.cases.Send.make(
        {
          id: 2,
          delta: DecisionDelta.make(
            { set: { "row-101": decisionFromFlags({ edits: { name: "Bolt" } }) }, clear: [] },
            { disableChecks: true }
          ),
          madeOn: { "row-101": 4 },
          over: {}
        },
        { disableChecks: true }
      )
    ])
  })
})

describe("a confirm held back (the line that says nothing was imported)", () => {
  const atFour = DraftState.update(
    DraftState.initial,
    DraftState.Message.cases.ViewArrived.make(
      {
        waiting: false,
        matches: [],
        takenBack: [],
        revision: 4,
        decisions: {},
        open: true,
        confirms: 0
      },
      { disableChecks: true }
    )
  ).state

  it("that waits for its save goes on the save's own picture, read before the save's answer", () => {
    const world = opened({})
    run(world, Command.cases.Decide.make({ row: "row-101", to: "Out" }))
    run(world, Command.cases.PressConfirm.make({}))
    run(world, Command.cases.ServerTakesSave.make({ which: "Last" }))
    // The read taken after the save brings the person's own row back before the save's answer does.
    run(world, Command.cases.ReturnToTab.make({}))
    run(world, Command.cases.ServerTakesRead.make({}))
    run(world, Command.cases.ReadArrives.make({}))
    expect([world.current.draft.confirm, world.current.draft.heldBack]).toEqual(["Waiting", O.none()])
    run(world, Command.cases.SaveAnswers.make({ which: "Last" }))
    expect(O.map(world.current.confirm, (confirm) => confirm.revision)).toEqual(O.some(2))
  })

  it("that waits is held back by a picture later than its save's, even one that changes nothing shown", () => {
    const sending = DraftState.update(
      atFour,
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(out) } })
    )
    const waits = DraftState.update(sending.state, DraftState.Message.cases.ConfirmPressed.make({}))
    // A match elsewhere (no decision changed) and then the person's row, read at 6.
    const later = DraftState.update(
      waits.state,
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 6,
          decisions: { "row-101": out },
          open: true,
          confirms: 0
        },
        { disableChecks: true }
      )
    )
    expect(later.state.confirm).toBe("Waiting")
    const answered = DraftState.update(
      later.state,
      DraftState.Message.cases.SaveAnswered.make({
        id: later.state.lastId,
        revision: 5,
        changed: true,
        notApplied: [],
        decidedSince: []
      })
    )
    expect([A.some(answered.intents, DraftState.Intent.guards.Confirm), answered.state.heldBack]).toEqual([
      false,
      O.some({ read: true, apart: 0, accepts: [], said: O.none() })
    ])
  })

  it("refused for an accept taken back is held back with that accept, read at once, and the person can confirm again", () => {
    const accepted = decisionFromFlags({ accepted: ["unitCost"] })
    const decided = DraftState.update(atFour, DraftState.Message.cases.SaveFailed.make({ id: atFour.lastId }))
    const withRow = DraftState.update(
      decided.state,
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(accepted) } })
    )
    const failed = DraftState.update(
      withRow.state,
      DraftState.Message.cases.SaveFailed.make({ id: withRow.state.lastId })
    )
    const pressed = DraftState.update(failed.state, DraftState.Message.cases.ConfirmPressed.make({}))
    expect(pressed.state.confirm).toBe("Out")
    const stale = DraftState.update(
      pressed.state,
      DraftState.Message.cases.ConfirmStale.make({
        id: pressed.state.lastId,
        accepts: [
          StaleAccept.make({ rowId: "row-101", field: "unitCost", kind: "Accept" as const }, { disableChecks: true })
        ]
      })
    )
    // The server checked the revision before the accepts: the screen holds the picture the confirm named, so there is
    // nothing newer to read and the button is free at once (it stayed waiting for a picture nobody would bring).
    expect([stale.state.heldBack, A.some(stale.intents, DraftState.Intent.guards.Ask)]).toEqual([
      O.some({
        read: true,
        apart: 0,
        accepts: [{ rowId: "row-101", field: "unitCost", kind: "Accept" as const }],
        said: O.none()
      }),
      true
    ])
    expect(DraftState.update(stale.state, DraftState.Message.cases.ConfirmPressed.make({})).state.confirm).not.toBe(
      "Idle"
    )
    // The row's only decision was the accept: without it, it is a decision the person never made, and nothing is
    // sent or kept for it.
    expect([A.filter(stale.intents, DraftState.Intent.guards.Send), stale.state.unsent, waiting(stale.state)]).toEqual([
      [],
      {},
      O.none()
    ])
  })

  it("refused for an accept taken back keeps the rest of a row that had more than the accept", () => {
    const named = decisionFromFlags({ accepted: ["unitCost"], edits: { name: "Bolt" } })
    const failed = DraftState.update(
      DraftState.update(atFour, DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(named) } })).state,
      DraftState.Message.cases.SaveFailed.make({ id: 1 })
    )
    const pressed = DraftState.update(failed.state, DraftState.Message.cases.ConfirmPressed.make({}))
    const stale = DraftState.update(
      pressed.state,
      DraftState.Message.cases.ConfirmStale.make({
        id: pressed.state.lastId,
        accepts: [
          StaleAccept.make({ rowId: "row-101", field: "unitCost", kind: "Accept" as const }, { disableChecks: true })
        ]
      })
    )
    // Sent again at once, without the accept.
    expect(O.map(stale.state.flight, (flight) => R.map(flight.rows, (side) => side.decision))).toEqual(
      O.some({ "row-101": O.some(decisionFromFlags({ edits: { name: "Bolt" } })) })
    )
  })
})

describe("orderings the properties met, pinned", () => {
  // Each is played as the properties play an ordering, and every rule they check after it is checked here too.
  it("a closed tab's refused decision equal to a save of hers whose answer was lost, after she decided the row again or picked on its line, is not sent", () => {
    // Whatever she did of the row since, the lost save is not what goes: the refused one taken up after stays refused.
    const C = Command.cases
    const refusedOut = C.TakeUp.make({ row: "row-102", to: "Out", beside: "No", as: "Refused" })
    const orderings: ReadonlyArray<ReadonlyArray<Command>> = [
      [
        C.Decide.make({ row: "row-102", to: "Out" }),
        C.SaveFails.make({ which: "Last" }),
        C.Decide.make({ row: "row-102", to: "Kept" }),
        C.ServerTakesSave.make({ which: "Last" }),
        C.SaveAnswers.make({ which: "Last" }),
        C.SomeoneElse.make({ row: "row-102", to: "Accepted" }),
        refusedOut
      ],
      [
        C.Decide.make({ row: "row-102", to: "Out" }),
        C.Reload.make({}),
        C.ServerTakesRead.make({}),
        C.ReadArrives.make({}),
        C.ServerTakesSave.make({ which: "Last" }),
        C.SaveAnswers.make({ which: "Last" }),
        C.Decide.make({ row: "row-102", to: "Kept" }),
        C.ServerTakesSave.make({ which: "Last" }),
        C.SaveAnswers.make({ which: "Last" }),
        C.SomeoneElse.make({ row: "row-102", to: "Accepted" }),
        refusedOut
      ],
      [
        C.Decide.make({ row: "row-102", to: "Out" }),
        C.SomeoneElse.make({ row: "row-102", to: "Kept" }),
        C.Reload.make({}),
        C.OtherAnswerSent.make({}),
        C.OtherAnswerArrives.make({}),
        C.Settle.make({ row: "row-102", which: "Theirs" }),
        C.SomeoneElse.make({ row: "row-102", to: "Accepted" }),
        refusedOut
      ],
      [
        C.TakeUp.make({ row: "row-101", to: "Kept", beside: "No", as: "Waiting" }),
        C.SaveSignedOut.make({ which: "Last" }),
        C.TakeUp.make({ row: "row-101", to: "Out", beside: "No", as: "Landed" }),
        C.SomeoneElse.make({ row: "row-103", to: "Accepted" }),
        C.TakeUp.make({ row: "row-101", to: "Kept", beside: "No", as: "Refused" }),
        C.Reload.make({})
      ]
    ]
    expect(A.map(orderings, broken)).toEqual([O.none(), O.none(), O.none(), O.none()])
  })

  it("her decision made again over her own on its way, after a match took a part of that one, is stored with no line", () => {
    // What the newer picture holds of the row is what the match left of her own decision: nobody decided it since.
    const ordering = [
      Command.cases.Decide.make({ row: "row-101", to: "AcceptedOut" }),
      Command.cases.ServerTakesSave.make({ which: "Last" }),
      Command.cases.Match.make({}),
      Command.cases.ReturnToTab.make({}),
      Command.cases.ServerTakesRead.make({}),
      Command.cases.ReadArrives.make({}),
      Command.cases.Decide.make({ row: "row-101", to: "Kept" }),
      Command.cases.SaveAnswers.make({ which: "Last" }),
      Command.cases.ServerTakesSave.make({ which: "Last" }),
      Command.cases.SaveAnswers.make({ which: "Last" })
    ]
    const world = opened({})
    for (const command of ordering) run(world, command)
    expect([R.get(world.current.server.decisions, "row-101"), world.current.draft.lines]).toEqual([O.some(kept), {}])
    expect(broken(ordering)).toEqual(O.none())
  })

  it("her own decision on its way, its answer lost with a reload, goes again though a closed tab was refused the same", () => {
    // Her later decision of the row was let go when the import turned out confirmed and opened again: the one on its
    // way is hers again, and the closed tab's refusal is not hers.
    expect(
      broken([
        Command.cases.TakeUp.make({ row: "row-101", to: "Accepted", beside: "Another", as: "Refused" }),
        Command.cases.SomeoneConfirms.make({}),
        Command.cases.SomeoneReopens.make({}),
        Command.cases.Settle.make({ row: "row-101", which: "First" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.Decide.make({ row: "row-101", to: "Accepted" }),
        Command.cases.TakeUp.make({ row: "row-101", to: "Out", beside: "No", as: "Refused" }),
        Command.cases.OtherAnswerArrives.make({}),
        Command.cases.Reload.make({})
      ])
    ).toEqual(O.none())
  })

  it("her decision made again over her own on its way, after a picture showed somebody else's since, is no live press: she is asked", () => {
    // Her screen showed her own decision on its way, never the other one: a live press would write over it unasked.
    const ordering = [
      Command.cases.Decide.make({ row: "row-101", to: "Out" }),
      Command.cases.ServerTakesSave.make({ which: "Last" }),
      Command.cases.SomeoneElse.make({ row: "row-101", to: "Kept" }),
      Command.cases.ReturnToTab.make({}),
      Command.cases.ServerTakesRead.make({}),
      Command.cases.ReadArrives.make({}),
      Command.cases.Decide.make({ row: "row-101", to: "Accepted" }),
      Command.cases.SaveAnswers.make({ which: "Last" }),
      Command.cases.ServerTakesSave.make({ which: "Last" }),
      Command.cases.SaveAnswers.make({ which: "Last" })
    ]
    const world = opened({})
    for (const command of ordering) run(world, command)
    expect([R.get(world.current.server.decisions, "row-101"), R.has(world.current.draft.lines, "row-101")]).toEqual([
      O.some(kept),
      true
    ])
    expect(broken(ordering)).toEqual(O.none())
  })

  it("her decision made again over her own on its way, after somebody else saved what a match left of hers, is asked", () => {
    // The picture holds what a match would leave of her decision, but he saved it: the server, which knows who, asks.
    const C = Command.cases
    const orderings: ReadonlyArray<ReadonlyArray<Command>> = [
      [
        C.Decide.make({ row: "row-101", to: "AcceptedOut" }),
        C.ServerTakesSave.make({ which: "Last" }),
        C.Match.make({}),
        C.SomeoneElse.make({ row: "row-101", to: "Kept" }),
        C.SomeoneElse.make({ row: "row-101", to: "Out" }),
        C.ReturnToTab.make({}),
        C.ServerTakesRead.make({}),
        C.ReadArrives.make({}),
        C.Decide.make({ row: "row-101", to: "Kept" }),
        C.SaveAnswers.make({ which: "Last" }),
        C.ServerTakesSave.make({ which: "Last" }),
        C.SaveAnswers.make({ which: "Last" })
      ],
      [
        C.SomeoneElse.make({ row: "row-101", to: "AcceptedOut" }),
        C.ReturnToTab.make({}),
        C.ServerTakesRead.make({}),
        C.ReadArrives.make({}),
        C.Decide.make({ row: "row-101", to: "Kept" }),
        C.ServerTakesSave.make({ which: "Last" }),
        C.SomeoneElse.make({ row: "row-101", to: "Accepted" }),
        C.Match.make({}),
        C.SomeoneElse.make({ row: "row-101", to: "Out" }),
        C.ReturnToTab.make({}),
        C.ServerTakesRead.make({}),
        C.ReadArrives.make({}),
        C.Decide.make({ row: "row-101", to: "Accepted" }),
        C.SaveAnswers.make({ which: "Last" }),
        C.ServerTakesSave.make({ which: "Last" })
      ]
    ]
    const ends = A.map(orderings, (ordering) => {
      const world = opened({})
      for (const command of ordering) run(world, command)
      return [R.get(world.current.server.decisions, "row-101"), R.has(world.current.draft.lines, "row-101")] as const
    })
    expect(ends).toEqual([
      [O.some(out), true],
      [O.some(out), true]
    ])
    expect(A.map(orderings, broken)).toEqual([O.none(), O.none()])
  })

  it("her decision made again over her own on its way, after somebody saved again what it went over, is asked", () => {
    // The picture holds what her press on its way went over, but Marcus saved it again after her save: not hers.
    const C = Command.cases
    const ordering = [
      C.SomeoneElse.make({ row: "row-101", to: "Kept" }),
      C.ReturnToTab.make({}),
      C.ServerTakesRead.make({}),
      C.ReadArrives.make({}),
      C.Decide.make({ row: "row-101", to: "Out" }),
      C.ServerTakesSave.make({ which: "Last" }),
      C.SomeoneElse.make({ row: "row-101", to: "Kept" }),
      C.ReturnToTab.make({}),
      C.ServerTakesRead.make({}),
      C.ReadArrives.make({}),
      C.Decide.make({ row: "row-101", to: "Accepted" }),
      C.SaveAnswers.make({ which: "Last" }),
      C.ServerTakesSave.make({ which: "Last" }),
      C.SaveAnswers.make({ which: "Last" })
    ]
    const world = opened({})
    for (const command of ordering) run(world, command)
    expect([R.get(world.current.server.decisions, "row-101"), R.has(world.current.draft.lines, "row-101")]).toEqual([
      O.some(kept),
      true
    ])
    expect(broken(ordering)).toEqual(O.none())
  })

  it("her decision made again over her own on its way, after a picture showed only another row saved since, is stored with no line", () => {
    const C = Command.cases
    const ordering = [
      C.Decide.make({ row: "row-101", to: "Out" }),
      C.ServerTakesSave.make({ which: "Last" }),
      C.SomeoneElse.make({ row: "row-102", to: "Kept" }),
      C.ReturnToTab.make({}),
      C.ServerTakesRead.make({}),
      C.ReadArrives.make({}),
      C.Decide.make({ row: "row-101", to: "Accepted" }),
      C.SaveAnswers.make({ which: "Last" }),
      C.ServerTakesSave.make({ which: "Last" }),
      C.SaveAnswers.make({ which: "Last" })
    ]
    const world = opened({})
    for (const command of ordering) run(world, command)
    expect([R.get(world.current.server.decisions, "row-101"), world.current.draft.lines]).toEqual([
      O.some(accepted),
      {}
    ])
    expect(broken(ordering)).toEqual(O.none())
  })

  it("her save of what somebody else decided, sent unchanged, then taken from by a match: his still, and her decision made again is asked", () => {
    // The server credits the decision to whoever changed it, not to an unchanged save after; the same against the
    // real server is in DraftServer.test.ts.
    const C = Command.cases
    const ordering = [
      C.Decide.make({ row: "row-101", to: "AcceptedOut" }),
      C.SomeoneElse.make({ row: "row-101", to: "AcceptedOut" }),
      C.ServerTakesSave.make({ which: "Last" }),
      C.Match.make({}),
      C.ReturnToTab.make({}),
      C.ServerTakesRead.make({}),
      C.ReadArrives.make({}),
      C.Decide.make({ row: "row-101", to: "Kept" }),
      C.SaveAnswers.make({ which: "Last" }),
      C.ServerTakesSave.make({ which: "Last" }),
      C.SaveAnswers.make({ which: "Last" })
    ]
    const world = opened({})
    for (const command of ordering) run(world, command)
    expect([R.get(world.current.server.decisions, "row-101"), R.has(world.current.draft.lines, "row-101")]).toEqual([
      O.some(out),
      true
    ])
    expect(broken(ordering)).toEqual(O.none())
  })

  it("her decision made again while somebody else's answer showed theirs since, behind her own press, is no live press", () => {
    expect(
      broken([
        Command.cases.Decide.make({ row: "row-101", to: "Kept" }),
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Out" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.OtherAnswerArrives.make({}),
        Command.cases.Decide.make({ row: "row-101", to: "Out" })
      ])
    ).toEqual(O.none())
  })

  it("her decision of a row, made again over her own press on its way after a closed tab's same decision beside it was found saved, is no live press once a newer picture came", () => {
    const ordering = [
      Command.cases.ReturnToTab.make({}),
      Command.cases.Decide.make({ row: "row-101", to: "Out" }),
      Command.cases.TakeUp.make({ row: "row-101", to: "Out", beside: "Refused", as: "Waiting" }),
      Command.cases.ServerTakesSave.make({ which: "Last" }),
      Command.cases.ServerTakesRead.make({}),
      Command.cases.ReadArrives.make({}),
      Command.cases.Decide.make({ row: "row-101", to: "Kept" }),
      Command.cases.SaveAnswers.make({ which: "Last" })
    ]
    const world = opened({})
    for (const command of ordering) run(world, command)
    // The press of Keep goes once the one on its way answered: over the decision she knew of, not as a live press.
    expect(
      A.map(world.current.saves, ({ over, live }) => [R.get(over, "row-101"), A.contains(live, "row-101")])
    ).toEqual([[O.some([O.some(out)]), false]])
    expect(broken(ordering)).toEqual(O.none())
  })

  it("a closed tab's decisions taken up with no press of this tab's beside them: what she decides of the row after waited", () => {
    expect(
      broken([
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Out" }),
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Kept" }),
        Command.cases.TakeUp.make({ row: "row-101", to: "AcceptedOut", beside: "Another", as: "Waiting" }),
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Out" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.OtherAnswerArrives.make({}),
        Command.cases.Decide.make({ row: "row-101", to: "Kept" }),
        Command.cases.ServerTakesSave.make({ which: "Last" }),
        Command.cases.SaveAnswers.make({ which: "Last" }),
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Accepted" }),
        Command.cases.ServerTakesSave.make({ which: "Last" })
      ])
    ).toEqual(O.none())
  })

  it("a closed tab's refused decision, beside the one this tab took up and sent, is settled when she decides the row again: nothing of it is owed", () => {
    expect(
      broken([
        Command.cases.TakeUp.make({ row: "row-101", to: "Out", beside: "No", as: "Waiting" }),
        Command.cases.Decide.make({ row: "row-101", to: "AcceptedOut" }),
        Command.cases.TakeUp.make({ row: "row-101", to: "AcceptedOut", beside: "Refused", as: "Waiting" }),
        Command.cases.Decide.make({ row: "row-101", to: "Accepted" }),
        Command.cases.Decide.make({ row: "row-101", to: "AcceptedOut" }),
        Command.cases.Reload.make({})
      ])
    ).toEqual(O.none())
  })

  it("her own decision trimmed by a match to what a closed tab was refused is still hers, and goes", () => {
    expect(
      broken([
        Command.cases.Decide.make({ row: "row-101", to: "Accepted" }),
        Command.cases.Match.make({}),
        Command.cases.Decide.make({ row: "row-101", to: "AcceptedOut" }),
        Command.cases.TakeUp.make({ row: "row-101", to: "Out", beside: "Refused", as: "Refused" })
      ])
    ).toEqual(O.none())
  })

  it("a row decided again behind a failed save, beside somebody else's answer, does not wait for nothing after a confirm", () => {
    expect(
      broken([
        Command.cases.Decide.make({ row: "row-101", to: "Out" }),
        Command.cases.ServerTakesSave.make({ which: "Last" }),
        Command.cases.SomeoneElse.make({ row: "row-103", to: "Out" }),
        Command.cases.Decide.make({ row: "row-103", to: "Kept" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.SaveFails.make({ which: "Last" }),
        Command.cases.OtherAnswerArrives.make({}),
        Command.cases.Decide.make({ row: "row-101", to: "Nothing" }),
        Command.cases.PressConfirm.make({})
      ])
    ).toEqual(O.none())
  })
  it("a pick sent behind a confirm whose answer ends the draft, refused as decided since, comes back as a line: never dropped with the draft it went out from", () => {
    expect(
      broken([
        Command.cases.SomeoneElse.make({ row: "row-102", to: "AcceptedOut" }),
        Command.cases.Match.make({}),
        Command.cases.SomeoneConfirms.make({}),
        Command.cases.PressConfirm.make({}),
        Command.cases.TakeUp.make({ row: "row-102", to: "Accepted", beside: "Another", as: "Landed" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.SomeoneReopens.make({}),
        Command.cases.SomeoneElse.make({ row: "row-102", to: "Accepted" }),
        Command.cases.SettleAll.make({ which: "Theirs" })
      ])
    ).toEqual(O.none())
  })

  it("that line does not count her as having seen what was decided since: a colleague's later decision is not written over unasked", () => {
    expect(
      broken([
        Command.cases.SomeoneConfirms.make({}),
        Command.cases.PressConfirm.make({}),
        Command.cases.TakeUp.make({ row: "row-102", to: "Accepted", beside: "Another", as: "Landed" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.SomeoneReopens.make({}),
        Command.cases.SomeoneElse.make({ row: "row-102", to: "Kept" })
      ])
    ).toEqual(O.none())
  })

  it("a pick let go because a late closed picture holds the same value is named when the import, opened again, holds another", () => {
    expect(
      broken([
        Command.cases.SomeoneElse.make({ row: "row-102", to: "AcceptedOut" }),
        Command.cases.Match.make({}),
        Command.cases.SomeoneConfirms.make({}),
        Command.cases.PressConfirm.make({}),
        Command.cases.ConfirmFails.make({}),
        Command.cases.TakeUp.make({ row: "row-102", to: "Accepted", beside: "Another", as: "Landed" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.SomeoneReopens.make({}),
        Command.cases.SomeoneElse.make({ row: "row-102", to: "Accepted" }),
        Command.cases.SettleAll.make({ which: "Theirs" })
      ])
    ).toEqual(O.none())
  })

  it("a closed tab's decision picked beside hers whose answer was lost, refused as decided since, is not said as someone else's before a picture says what a match took back", () => {
    expect(
      broken([
        Command.cases.Match.make({}),
        Command.cases.Decide.make({ row: "row-101", to: "AcceptedOut" }),
        Command.cases.ServerTakesSave.make({ which: "Last" }),
        Command.cases.SaveFails.make({ which: "Last" }),
        Command.cases.TakeUp.make({ row: "row-101", to: "Kept", beside: "No", as: "Waiting" }),
        Command.cases.Settle.make({ row: "row-101", which: "Theirs" })
      ])
    ).toEqual(O.none())
  })

  it("her decision the screen reads as saved leaves its line remembering the save of hers whose answer was lost: what that save wrote is not said as someone else's", () => {
    expect(
      broken([
        Command.cases.SomeoneElse.make({ row: "row-103", to: "AcceptedOut" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.Decide.make({ row: "row-103", to: "Empty" }),
        Command.cases.Match.make({}),
        Command.cases.Decide.make({ row: "row-103", to: "Out" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.ServerTakesSave.make({ which: "Last" }),
        Command.cases.SaveFails.make({ which: "Last" }),
        Command.cases.OtherAnswerArrives.make({}),
        Command.cases.OtherAnswerArrives.make({}),
        Command.cases.Decide.make({ row: "row-103", to: "AcceptedOut" }),
        Command.cases.SaveFails.make({ which: "Last" })
      ])
    ).toEqual(O.none())
  })

  it("what an answer said of a row is known as of that answer, not a later one: her own saved decision, matched since, is never said as decided by someone else", () => {
    expect(
      broken([
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Out" }),
        Command.cases.Decide.make({ row: "row-103", to: "AcceptedOut" }),
        Command.cases.ServerTakesSave.make({ which: "Last" }),
        Command.cases.SaveAnswers.make({ which: "Last" }),
        Command.cases.Match.make({}),
        Command.cases.Match.make({}),
        Command.cases.TakeUp.make({ row: "row-101", to: "AcceptedOut", beside: "Another", as: "Waiting" }),
        Command.cases.Settle.make({ row: "row-101", which: "Theirs" }),
        Command.cases.TakeUp.make({ row: "row-103", to: "Nothing", beside: "Another", as: "Refused" })
      ])
    ).toEqual(O.none())
  })

  it("on that ordering, her pick of the closed tab's decision goes at once: what an answer said of the row before the matches does not hold it on a line", () => {
    const world = opened({})
    for (const command of [
      Command.cases.SomeoneElse.make({ row: "row-101", to: "Out" }),
      Command.cases.Decide.make({ row: "row-103", to: "AcceptedOut" }),
      Command.cases.ServerTakesSave.make({ which: "Last" }),
      Command.cases.SaveAnswers.make({ which: "Last" }),
      Command.cases.Match.make({}),
      Command.cases.Match.make({}),
      Command.cases.TakeUp.make({ row: "row-101", to: "AcceptedOut", beside: "Another", as: "Waiting" }),
      Command.cases.Settle.make({ row: "row-101", which: "Theirs" }),
      Command.cases.TakeUp.make({ row: "row-103", to: "Nothing", beside: "Another", as: "Refused" }),
      // She picks the other tab's leave-out of row c; the save of row a out before it is answered.
      Command.cases.SettleAll.make({ which: "First" }),
      Command.cases.ServerTakesSave.make({ which: "Last" }),
      Command.cases.SaveAnswers.make({ which: "Last" })
    ])
      run(world, command)
    expect([
      R.keys(world.current.draft.lines),
      O.map(world.current.draft.flight, (flight) => R.keys(flight.rows))
    ]).toEqual([[], O.some(["row-103"])])
  })

  it("a decision the server refused is not sent again unasked because a closed tab taken up afterwards had the same one", () => {
    expect(
      broken([
        Command.cases.TakeUp.make({ row: "row-101", to: "Accepted", beside: "Another", as: "Landed" }),
        Command.cases.Leave.make({}),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Out" }),
        Command.cases.OtherAnswerArrives.make({}),
        Command.cases.Settle.make({ row: "row-101", which: "First" }),
        Command.cases.ComeBack.make({}),
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Kept" }),
        Command.cases.TakeUp.make({ row: "row-101", to: "Accepted", beside: "No", as: "Waiting" }),
        Command.cases.SaveRefused.make({ which: "Last" })
      ])
    ).toEqual(O.none())
  })

  it("a confirm pressed while she decided, or after a save that failed and somebody else's answer, leaves no row of hers waiting once everything has landed", () => {
    // Found by seeds 369148268449177 and -2416120108841983 on the machine before its rewrite (518babdb), where each
    // failed with "after everything landed, a row of the person's still waits". That world kept one save out at a
    // time: its saves are the one the draft waits for here (`which: "Last"`).
    const C = Command.cases
    const orderings: ReadonlyArray<ReadonlyArray<Command>> = [
      [
        C.PressConfirm.make({}),
        C.Decide.make({ row: "row-101", to: "Kept" }),
        C.SomeoneElse.make({ row: "row-103", to: "Kept" }),
        C.OtherAnswerSent.make({}),
        C.ServerTakesConfirm.make({}),
        C.OtherAnswerArrives.make({}),
        C.Decide.make({ row: "row-102", to: "Out" }),
        C.ConfirmAnswers.make({}),
        C.SomeoneElse.make({ row: "row-101", to: "Out" }),
        C.Decide.make({ row: "row-103", to: "Nothing" }),
        C.PressConfirm.make({}),
        C.ServerTakesSave.make({ which: "Last" }),
        C.Leave.make({}),
        C.ServerTakesRead.make({}),
        C.ReadArrives.make({})
      ],
      [
        C.Decide.make({ row: "row-101", to: "Out" }),
        C.Decide.make({ row: "row-102", to: "Out" }),
        C.SaveFails.make({ which: "Last" }),
        C.SomeoneElse.make({ row: "row-101", to: "Out" }),
        C.SomeoneElse.make({ row: "row-102", to: "Kept" }),
        C.OtherAnswerSent.make({}),
        C.OtherAnswerArrives.make({}),
        C.PressConfirm.make({}),
        C.Decide.make({ row: "row-101", to: "Kept" })
      ]
    ]
    expect(A.map(orderings, broken)).toEqual([O.none(), O.none()])
  })

  it("her decision of a row, made over a closed tab's taken up after she dismissed her own refused one, still counts what she wrote: it is never said as someone else's", () => {
    // Found on CI (run 46259366904): she keeps a closed tab's "kept", its answer is lost, Save again is refused; she
    // dismisses that line, takes up another closed tab's decision and decides the row again. Her "kept" on the server
    // was said as decided since by someone else or another tab.
    expect(
      broken([
        Command.cases.TakeUp.make({ row: "row-102", to: "Out", beside: "Another", as: "Waiting" }),
        Command.cases.Settle.make({ row: "row-102", which: "Theirs" }),
        Command.cases.ServerTakesSave.make({ which: "Last" }),
        Command.cases.SaveFails.make({ which: "Last" }),
        Command.cases.SaveAgain.make({}),
        Command.cases.SaveRefused.make({ which: "Last" }),
        Command.cases.Settle.make({ row: "row-102", which: "First" }),
        Command.cases.TakeUp.make({ row: "row-102", to: "Accepted", beside: "No", as: "Waiting" }),
        Command.cases.Decide.make({ row: "row-102", to: "AcceptedOut" })
      ])
    ).toEqual(O.none())
  })

  it("a closed tab's decision taken up and sent, then refused in another closed tab taken up while it was out, is asked when somebody decided the row since: it is never let go as refused", () => {
    // Found on a branch: somebody else leaves row a out; a closed tab's "kept" is taken up and sent, and another closed
    // tab's same "kept", refused there, is taken up while it is out. The answer says the row was decided since, and the
    // line took the refused one's word for both: deciding the row again let her "kept" go without a word.
    expect(
      broken([
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Out" }),
        Command.cases.TakeUp.make({ row: "row-101", to: "Kept", beside: "No", as: "Landed" }),
        Command.cases.ServerTakesSave.make({ which: "Last" }),
        Command.cases.TakeUp.make({ row: "row-101", to: "Kept", beside: "No", as: "Refused" }),
        Command.cases.SaveAnswers.make({ which: "Last" }),
        Command.cases.Decide.make({ row: "row-101", to: "Empty" })
      ])
    ).toEqual(O.none())
  })

  it("her save whose answer was lost, kept only on a refused decision of the row that leaves its line as held, is never said as somebody else's", () => {
    // Found on CI of #161: she clears row a and the server writes it, but the answer is lost; her next decision of the
    // row, sent with another, is refused, and an older picture that holds the same as the refused one takes it off the
    // line. What she cleared went with it, so when she decided the row again the line said "decided since by someone
    // else or another tab: no decision", which was her own.
    expect(
      broken([
        Command.cases.SomeoneElse.make({ row: "row-101", to: "Out" }),
        Command.cases.OtherAnswerSent.make({}),
        Command.cases.Decide.make({ row: "row-101", to: "Empty" }),
        Command.cases.ServerTakesSave.make({ which: "Last" }),
        Command.cases.Decide.make({ row: "row-101", to: "Out" }),
        Command.cases.SaveFails.make({ which: "Last" }),
        Command.cases.Decide.make({ row: "row-103", to: "Empty" }),
        Command.cases.SaveRefused.make({ which: "Last" }),
        Command.cases.Decide.make({ row: "row-102", to: "Accepted" }),
        Command.cases.OtherAnswerArrives.make({}),
        Command.cases.Decide.make({ row: "row-101", to: "Kept" })
      ])
    ).toEqual(O.none())
  })
})

describe("a save's answer that comes after its draft closed", () => {
  const acceptName = decisionFromFlags({ accepted: ["name"] })
  /** The events played from nothing: the draft they leave, and everything they asked for, in order. */
  const played = (events: ReadonlyArray<DraftState.Message>) =>
    A.reduce(events, { state: DraftState.initial, intents: A.empty<DraftState.Intent>() }, (before, event) => {
      const next = DraftState.update(before.state, event)
      return { state: next.state, intents: [...before.intents, ...next.intents] }
    })
  const sends = (effects: ReadonlyArray<DraftState.Intent>) => A.filter(effects, DraftState.Intent.guards.Send)
  const answer: {
    (revision: number, decidedSince: ReadonlyArray<DecidedSince>): (id: number) => DraftState.Message.SaveAnswered
    (id: number, revision: number, decidedSince: ReadonlyArray<DecidedSince>): DraftState.Message.SaveAnswered
  } = dual(
    3,
    (id: number, revision: number, decidedSince: ReadonlyArray<DecidedSince>): DraftState.Message.SaveAnswered =>
      DraftState.Message.cases.SaveAnswered.make({ id, revision, changed: false, notApplied: [], decidedSince })
  )
  it("keeps both decoded disputed decisions in a save answer", () => {
    const disputes = [
      DecidedSince.make({ rowId: "row-1", theirs: O.some(kept) }),
      DecidedSince.make({ rowId: "row-2", theirs: O.none() })
    ]
    const event = answer(2, 9, disputes)
    expect(event.decidedSince).toEqual(disputes)
  })

  /** Row a left out on revision 4, its save failed and sent again (id 2), and the import closed at 6 while it was out. */
  const closedWithSaveOut = (closedHolds: SavedDecisions): ReadonlyArray<DraftState.Message> => [
    DraftState.Message.cases.Opened.make({ kept: O.none() }),
    DraftState.Message.cases.ViewArrived.make(
      {
        waiting: false,
        matches: [],
        takenBack: [],
        revision: 4,
        decisions: {},
        open: true,
        confirms: 0
      },
      { disableChecks: true }
    ),
    DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(out) } }),
    DraftState.Message.cases.SaveFailed.make({ id: 1 }),
    DraftState.Message.cases.SaveAgain.make({}),
    DraftState.Message.cases.ViewArrived.make(
      {
        waiting: false,
        matches: [],
        takenBack: [],
        revision: 6,
        decisions: closedHolds,
        open: false,
        confirms: 1
      },
      { disableChecks: true }
    )
  ]

  it("does not bring her refused pick back against her own newer decision of the row, saved and answered since", () => {
    // The closed picture named row a (it held another decision): the late answer adds nothing.
    const named = played([
      ...closedWithSaveOut({ "row-101": kept }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 7,
          decisions: {},
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      ),
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(acceptName) } }),
      DraftState.Message.cases.SaveAnswered.make({
        id: 3,
        revision: 8,
        changed: true,
        notApplied: [],
        decidedSince: []
      }),
      answer(2, 5, [DecidedSince.make({ rowId: "row-101", theirs: O.some(kept) })])
    ])
    expect([named.state.lines, shown(named.state)]).toEqual([{}, { "row-101": acceptName }])
    // The closed picture held her decision, so nothing named it; she decided the row again in the reopened import, and
    // that is saved: what the late answer calls decided since is hers.
    const held = played([
      ...closedWithSaveOut({ "row-101": out }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 7,
          decisions: { "row-101": out },
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      ),
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(acceptName) } }),
      DraftState.Message.cases.SaveAnswered.make({
        id: 3,
        revision: 8,
        changed: true,
        notApplied: [],
        decidedSince: []
      }),
      answer(2, 8, [DecidedSince.make({ rowId: "row-101", theirs: O.some(acceptName) })])
    ])
    expect([held.state.lines, shown(held.state)]).toEqual([{}, { "row-101": acceptName }])
  })

  it("brings her refused pick back on the revision it was made on: a pick of it is sent with that revision", () => {
    const events = [
      DraftState.Message.cases.Opened.make({ kept: O.none() }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 4,
          decisions: {},
          open: true,
          confirms: 0
        },
        { disableChecks: true }
      ),
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(accepted) } }),
      // Closed holding her decision, opened again, and somebody decides the row: then her save is judged.
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 5,
          decisions: { "row-101": accepted },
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
          revision: 7,
          decisions: { "row-101": kept },
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      ),
      answer(1, 7, [DecidedSince.make({ rowId: "row-101", theirs: O.some(kept) })])
    ]
    const before = played(events)
    expect(
      A.map(
        O.match(O.fromUndefinedOr(before.state.lines["row-101"]?.sides), { onNone: A.empty, onSome: identity }),
        (side) => side.madeOn
      )
    ).toEqual([4])
    const picked = DraftState.update(
      before.state,
      DraftState.Message.cases.Settled.make({
        picks: [LinePick.make({ rowId: "row-101", keep: Keep.cases.Side.make({ decision: O.some(accepted) }) })]
      })
    )
    expect(A.map(sends(picked.intents), (send) => send.madeOn)).toEqual([{ "row-101": 4 }])
  })

  it("does not name a row a second time, nor put on a line one already said not to be sent, when its draft named it closing", () => {
    // Named by the result, then the late answer: not named again (whatever revision it says).
    for (const revision of [5, 7]) {
      const named = played([
        ...closedWithSaveOut({ "row-101": kept }),
        DraftState.Message.cases.LeftOverNamed.make({}),
        answer(2, revision, [DecidedSince.make({ rowId: "row-101", theirs: O.some(kept) })])
      ])
      expect(named.state.leftOver).toEqual(O.none())
    }
    // Said as outlived when the import opened again, then the late answer: not offered to be sent.
    const reopened = played([
      ...closedWithSaveOut({ "row-101": kept }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 7,
          decisions: { "row-101": kept },
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      )
    ])
    expect(
      A.filter(reopened.intents, (effect) => DraftState.Intent.guards.Say(effect) && Said.guards.Outlived(effect.what))
    ).toHaveLength(1)
    const late = DraftState.update(
      reopened.state,
      answer(2, 8, [DecidedSince.make({ rowId: "row-101", theirs: O.some(kept) })])
    )
    expect([late.state.lines, late.state.unsent]).toEqual([{}, {}])
  })

  it("keeps the line of a pick refused in the reopened import while the picture the answer names is read", () => {
    const events = [
      DraftState.Message.cases.Opened.make({ kept: O.none() }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 4,
          decisions: {},
          open: true,
          confirms: 0
        },
        { disableChecks: true }
      ),
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(out) } }),
      // Closed holding her decision, so nothing named it; opened again and held at 7.
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 6,
          decisions: { "row-101": out },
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
          revision: 7,
          decisions: { "row-101": out },
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      ),
      // Her save was judged at 9: somebody had decided the row since.
      answer(1, 9, [DecidedSince.make({ rowId: "row-101", theirs: O.some(kept) })])
    ]
    const gap = played(events)
    expect([R.keys(gap.state.lines), R.keys(gap.state.unsent), R.get(shown(gap.state), "row-101")]).toEqual([
      ["row-101"],
      [],
      O.some(kept)
    ])
    // A save sent in the gap does not carry her refused pick.
    const other = DraftState.update(
      gap.state,
      DraftState.Message.cases.Decided.make({ changes: { "row-102": O.some(kept) } })
    )
    expect(A.map(sends(other.intents), (send) => R.keys(send.delta.set))).toEqual([["row-102"]])
  })

  it("puts no line over a row the closed picture held as hers when the answer was judged before that picture", () => {
    // The answer is from revision 5, before the import closed at 6 holding her decision: what it calls decided since
    // is older than the picture that held hers.
    const late = played([
      ...closedWithSaveOut({ "row-101": out }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 7,
          decisions: { "row-101": out },
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      ),
      answer(2, 5, [DecidedSince.make({ rowId: "row-101", theirs: O.some(kept) })])
    ])
    expect([late.state.lines, late.state.unsent]).toEqual([{}, {}])
  })

  it("brings her refused pick back beside a closed tab's decision of the row taken up and sent since", () => {
    // Left out here and held as sent by the closed picture; in the import opened again her closed tab's "keep" (made
    // over "left out") is taken up and sent. A colleague accepts the row, and the first save's answer says so while
    // the second is out: "left out" is a side of the row's line, never dropped because another decision of the row
    // is on its way. The second, refused the same way, is the other side.
    const events = [
      DraftState.Message.cases.Opened.make({ kept: O.none() }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 4,
          decisions: {},
          open: true,
          confirms: 0
        },
        { disableChecks: true }
      ),
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(out) } }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 6,
          decisions: { "row-101": out },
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
          revision: 7,
          decisions: { "row-101": out },
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      ),
      DraftState.Message.cases.TakenUp.make({
        here: false,
        kept: {
          rows: {
            "row-101": Side.make({
              decision: O.some(kept),
              madeOn: 7,
              dates: {},
              seen: [O.some(out)],
              live: false,
              here: false,
              overtaken: false,
              refused: O.none()
            })
          },
          lines: {},
          confirms: O.some(1),
          leftOver: O.none()
        }
      }),
      answer(1, 9, [DecidedSince.make({ rowId: "row-101", theirs: O.some(accepted) })])
    ]
    const late = played(events)
    const sides = (draft: DraftState.State) =>
      A.map(
        O.match(O.fromUndefinedOr(draft.lines["row-101"]?.sides), { onNone: A.empty, onSome: identity }),
        (side) => side.decision
      )
    expect([A.map(sends(late.intents), (send) => send.id), sides(late.state)]).toEqual([[1, 2], [O.some(out)]])
    const both = played([...events, answer(2, 9, [DecidedSince.make({ rowId: "row-101", theirs: O.some(accepted) })])])
    expect([sides(both.state), both.state.unsent]).toEqual([[O.some(kept), O.some(out)], {}])
  })

  it("names once a row whose later decision of hers waited behind the save when its draft closed", () => {
    // Left out, sent, then kept while that save was out: the closed picture holds the first, and the second was named
    // closing. The late answer of the first adds neither a line nor a row to send.
    const waited = played([
      DraftState.Message.cases.Opened.make({ kept: O.none() }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 4,
          decisions: {},
          open: true,
          confirms: 0
        },
        { disableChecks: true }
      ),
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(out) } }),
      DraftState.Message.cases.Decided.make({ changes: { "row-101": O.some(kept) } }),
      DraftState.Message.cases.ViewArrived.make(
        {
          waiting: false,
          matches: [],
          takenBack: [],
          revision: 6,
          decisions: { "row-101": out },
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
          revision: 7,
          decisions: { "row-101": accepted },
          open: true,
          confirms: 1
        },
        { disableChecks: true }
      ),
      answer(1, 7, [DecidedSince.make({ rowId: "row-101", theirs: O.some(accepted) })])
    ])
    expect([waited.state.lines, waited.state.unsent]).toEqual([{}, {}])
  })
})

describe("what this tab sent whose answer never came back, as the properties' world keeps it", () => {
  // A row sent again as one of these is not counted as sent as the server refused it (`World.unanswered`), so each
  // rule that marks or forgets one is held here: a rule left out leaves the check off, or on, where it should not be.
  const D = Command.cases
  const after = (ordering: ReadonlyArray<Command>): ReadonlyArray<string> => {
    const world = opened({})
    for (const command of ordering) run(world, command)
    return R.keys(world.current.unanswered)
  }
  const lostOnItsWay = [D.Decide.make({ row: "row-101", to: "Out" }), D.SaveSignedOut.make({ which: "Last" })]

  it("a save lost with a reload, or signed out, is kept", () => {
    expect([after([D.Decide.make({ row: "row-101", to: "Out" }), D.Reload.make({})]), after(lostOnItsWay)]).toEqual([
      ["row-101"],
      ["row-101"]
    ])
  })

  it("is forgotten when she decides the row again", () => {
    expect(after([...lostOnItsWay, D.Decide.make({ row: "row-101", to: "Kept" })])).toEqual([])
  })

  it("is forgotten when she picks on the row's line", () => {
    const lined = [
      D.Decide.make({ row: "row-102", to: "Out" }),
      D.SomeoneElse.make({ row: "row-102", to: "Kept" }),
      D.Reload.make({}),
      D.OtherAnswerSent.make({}),
      D.OtherAnswerArrives.make({})
    ]
    expect([after(lined), after([...lined, D.Settle.make({ row: "row-102", which: "Theirs" })])]).toEqual([
      ["row-102"],
      []
    ])
  })

  it("is forgotten when a save carrying the row is answered, or refused", () => {
    const again = [...lostOnItsWay, D.SaveAgain.make({})]
    expect([
      after([...again, D.ServerTakesSave.make({ which: "Last" }), D.SaveAnswers.make({ which: "Last" })]),
      after([...again, D.SaveRefused.make({ which: "Last" })])
    ]).toEqual([[], []])
  })

  it("is forgotten when a closed tab's decision of the row is taken up", () => {
    expect(
      after([...lostOnItsWay, D.TakeUp.make({ row: "row-101", to: "Kept", beside: "No", as: "Waiting" })])
    ).toEqual([])
  })

  it("is forgotten when a confirm is made", () => {
    const confirming = [...lostOnItsWay, D.PressConfirm.make({}), D.ServerTakesConfirm.make({})]
    expect([after(confirming), after([...confirming, D.ConfirmAnswers.make({})])]).toEqual([["row-101"], []])
  })
})
