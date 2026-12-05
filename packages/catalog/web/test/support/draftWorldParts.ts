/**
 * The parts of the draft's test world that a command moves: the server and what it stores of a save, the saves and
 * pictures on their way, the draft's own events and effects, and the person's presses and picks.
 * Support code beside `draftWorld.ts`, imported for the tests through `draftWorldPlay.ts`.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as Formatter from "effect/Formatter"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { over, sameDecision } from "@inventory/catalog-web/Draft/Draft.rules"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { linesShown, shown } from "@inventory/catalog-web/Draft/DraftHolds.rules"
import { waiting } from "@inventory/catalog-web/Draft/DraftSends.rules"
import { lineGroups, lineSentence } from "@inventory/catalog-web/Draft/LeftOver.rules"
import type { DraftDelta } from "@inventory/catalog-web/Draft/values/DraftDelta.value"
import { Keep } from "@inventory/catalog-web/Draft/values/Keep.value"
import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
import { Said } from "@inventory/catalog-web/Draft/values/Said.value"
import type { Side } from "@inventory/catalog-web/Draft/values/Side.value"
import type { RowChanges } from "@inventory/catalog-web/Draft/values/State.value"

import type { Save, Snapshot, Value, World, WorldState, Writer } from "./draftWorld.ts"
import { simulatedRows, updateWorld } from "./draftWorld.ts"

/** A decision without its accept, as a match leaves it. */
export const withoutAccept = (value: Value): Value => O.map(value, (decision) => ({ ...decision, accepted: [] }))
export const hasAccept = (value: Value): boolean =>
  O.exists(value, (decision) => A.isReadonlyArrayNonEmpty(decision.accepted))

const isIn: {
  (one: Value): (values: ReadonlyArray<Value> | undefined) => boolean
  (values: ReadonlyArray<Value> | undefined, one: Value): boolean
} = dual(2, (values: ReadonlyArray<Value> | undefined, one: Value): boolean =>
  A.some(O.match(O.fromUndefinedOr(values), { onNone: A.empty, onSome: identity }), (other) => sameDecision(other, one))
)

export const rowsOf = (delta: DraftDelta): RowChanges => ({
  ...R.map(delta.set, (decision) => O.some(decision)),
  ...R.fromEntries(A.map(delta.clear, (row) => [row, O.none()] as const))
})

/** The server moves on by one. */
export const moves: {
  (next: Partial<Snapshot>): (world: World) => void
  (world: World, next: Partial<Snapshot>): void
} = dual(2, (world: World, next: Partial<Snapshot>): void => {
  updateWorld(world, { server: { ...world.current.server, ...next, revision: world.current.server.revision + 1 } })
  updateWorld(world, { history: { ...world.current.history, [world.current.server.revision]: world.current.server } })
})

/** Appends a decision and its writer to the row's history. */
export const recordWrite: {
  (row: string, value: Value, by: Writer): (world: World) => void
  (world: World, row: string, value: Value, by: Writer): void
} = dual(4, (world: World, row: string, value: Value, by: Writer): void => {
  updateWorld(world, {
    writes: R.set(world.current.writes, row, [
      ...O.match(R.get(world.current.writes, row), { onNone: A.empty, onSome: identity }),
      { value, by }
    ])
  })
})

/** The server stores one row's decision, written by this tab, another tab of the person's, or somebody else. */
export const stores: {
  (row: string, value: Value, by: Writer): (world: World) => void
  (world: World, row: string, value: Value, by: Writer): void
} = dual(4, (world: World, row: string, value: Value, by: Writer): void => {
  const byElse = by === "SomebodyElse"
  if (!sameDecision(R.get(world.current.server.decisions, row), value))
    updateWorld(world, { decidedByHer: R.set(world.current.decidedByHer, row, !byElse) })
  const history = R.get(world.current.everHeld, row)
  assertTrue(O.isSome(history), `history exists for fixture row ${row}`)
  updateWorld(world, { everHeld: R.set(world.current.everHeld, row, [...history.value, value]) })
  recordWrite(world, row, value, by)
  updateWorld(world, { byElse: R.set(world.current.byElse, row, byElse) })
  // What the person picked to stay is moot once somebody else writes the row again.
  if (byElse) updateWorld(world, { promised: R.remove(world.current.promised, row) })
  updateWorld(world, { before: R.set(world.current.before, row, []) })
  if (byElse) updateWorld(world, { confirmed: R.remove(world.current.confirmed, row) })
})

/**
 * A save or a confirm of the person's replaces what is stored: where somebody else decided that, the person could see it
 * before they pressed, or it is a live press (made on the picture held, racing with theirs). Whether it was a live press
 * is the world's own record of what waited when it was sent (`Save.live`), never what the draft sent: a row that waited
 * and went without `over` is a blind overwrite here.
 */
export const replaces: {
  (write: {
    readonly row: string
    readonly value: Value
    readonly named: O.Option<ReadonlyArray<Value>>
    readonly isLive: boolean
  }): (world: World) => void
  (
    world: World,
    write: {
      readonly row: string
      readonly value: Value
      readonly named: O.Option<ReadonlyArray<Value>>
      readonly isLive: boolean
    }
  ): void
} = dual(
  2,
  (
    world: World,
    write: {
      readonly row: string
      readonly value: Value
      readonly named: O.Option<ReadonlyArray<Value>>
      readonly isLive: boolean
    }
  ): void => {
    const { isLive, named, row, value } = write
    const stored = R.get(world.current.server.decisions, row)
    // Promised to stay by a pick of the person's: no write of hers may change it.
    O.map(R.get(world.current.promised, row), (promise) => {
      if (!promise.stays) return
      expect(
        sameDecision(value, stored) || isPartOf(promise.value, value),
        `row ${row}: after the person kept ${Formatter.format(promise.value)}, a save of hers wrote ${Formatter.format(value)} over it`
      ).toBe(true)
    })
    if (world.current.byElse[row] !== true || sameDecision(stored, value) || sameDecision(stored, O.none()) || isLive)
      return
    const saw = A.flatMap(
      A.filter(
        world.current.pressedOver,
        (press: WorldState["pressedOver"][number]) => press.row === row && isPartOf(press.value, value)
      ),
      (press: WorldState["pressedOver"][number]) => press.saw
    )
    // The one thing the server cannot tell: what is stored is a decision the save names (or what a match after the row's
    // revision left of one), and the person knew that decision (she saw it, or a tab of hers sent it), but somebody else
    // wrote it back since. `over` names values, not writers or revisions, so the server writes hers over it. Allowed here
    // and nowhere else; a value she never knew of, or a row that waited and named nothing, is a blind overwrite.
    const knew = (one: Value): boolean => isIn(saw, one) || isIn(world.current.sentByHer[row], one)
    const told = O.exists(named, (values) =>
      A.some(values, (one) => knew(one) && (sameDecision(stored, one) || sameDecision(stored, withoutAccept(one))))
    )
    if (told) return
    expect(
      A.some([stored, ...O.match(R.get(world.current.before, row), { onNone: A.empty, onSome: identity })], (one) =>
        isIn(saw, one)
      ),
      `row ${row}: somebody else's ${Formatter.format(stored)} was replaced by ${Formatter.format(value)} unasked (the person had seen ${Formatter.format(saw)})`
    ).toBe(true)
  }
)

/** A pick's promise that her decision is written is kept once the server stores it. */
export const keeps: {
  (row: string, written: Value): (world: World) => void
  (world: World, row: string, written: Value): void
} = dual(
  3,
  (world: World, row: string, written: Value): void =>
    void O.map(R.get(world.current.promised, row), (promise) => {
      if (!promise.stays && isPartOf(promise.value, written))
        updateWorld(world, { promised: R.remove(world.current.promised, row) })
    })
)

/** Every row of a save or a confirm is a decision a tab of hers sent. */
const sent: {
  (rows: RowChanges): (world: World) => void
  (world: World, rows: RowChanges): void
} = dual(2, (world: World, rows: RowChanges): void => {
  for (const [row, value] of R.toEntries(rows))
    updateWorld(world, {
      sentByHer: R.set(world.current.sentByHer, row, [
        ...O.match(R.get(world.current.sentByHer, row), { onNone: A.empty, onSome: identity }),
        value
      ])
    })
})

/** True when the decision sent is the one made, or what is left of it without its accept. */
export const isPartOf: {
  (sent: Value): (made: Value) => boolean
  (made: Value, sent: Value): boolean
} = dual(2, (made: Value, sent: Value): boolean => sameDecision(made, sent) || sameDecision(withoutAccept(made), sent))

/**
 * The server takes rows of a save: what it stores of each, what it does not apply, and what was decided since. A row
 * that waited is judged as the server's `decidedSince` (`Waited.rules.ts`) judges it: written while what is stored is
 * what the save leaves of it, one of the decisions named, or one of those without the accept a match took back: a match
 * after the row's revision, or, where a tab of hers decided what the match took from and nobody else saved the row
 * since, even unchanged, any match since that write.
 */
export const takes: {
  (save: Pick<Save, "delta" | "madeOn" | "over" | "live">): (world: World) => Save["answer"]
  (world: World, save: Pick<Save, "delta" | "madeOn" | "over" | "live">): Save["answer"]
} = dual(2, (world: World, save: Pick<Save, "delta" | "madeOn" | "over" | "live">): Save["answer"] => {
  const decisions: Record<string, SavedDecisions[string]> = { ...world.current.server.decisions }
  const [applied, decidedSince] = A.partition(
    R.toEntries(rowsOf(save.delta)),
    ([row, value]): Result.Result<O.Option<StaleAccept>, DecidedSince> => {
      const stored = R.get(world.current.server.decisions, row)
      const names = R.get(save.over, row)
      const matchedSince = O.match(R.get(save.madeOn, row), {
        onNone: () => world.current.server.matchedAt > 0,
        onSome: (revision) => revision < world.current.server.matchedAt
      })
      const stale = hasAccept(value) && matchedSince
      const written = stale ? withoutAccept(value) : value
      // What a match took from a decision a tab of hers decided and last saved, as the server credits both: `before` holds
      // what each match since the last write took from. `byElse` and `decidedByHer` may both be set, when somebody else turns
      // an empty decision into none or back (`stores` reads them as the same decision), but `before` is then empty: a
      // store empties it and a match adds only a row with an accept, which an empty decision or none is not, so `byElse`
      // decides nothing here.
      const takenFromHers = (one: Value): boolean =>
        world.current.decidedByHer[row] === true &&
        world.current.byElse[row] !== true &&
        isIn(world.current.before[row], one)
      const leftOf = (one: Value): boolean =>
        sameDecision(stored, one) || ((matchedSince || takenFromHers(one)) && sameDecision(stored, withoutAccept(one)))
      if (O.exists(names, (values) => !sameDecision(stored, written) && !A.some(values, leftOf))) {
        return Result.fail(
          DecidedSince.make({ rowId: row, theirs: O.filter(stored, (one) => !sameDecision(O.some(one), O.none())) })
        )
      }
      // A row key of the test's own: not checked.
      const applied = Result.succeed(
        stale
          ? O.some(StaleAccept.make({ rowId: row, field: "unitCost", kind: "Accept" }, { disableChecks: true }))
          : O.none()
      )
      replaces(world, { row, value: written, named: names, isLive: A.contains(save.live, row) })
      keeps(world, row, written)
      updateWorld(world, {
        sentByHer: R.set(world.current.sentByHer, row, [
          ...O.match(R.get(world.current.sentByHer, row), { onNone: A.empty, onSome: identity }),
          written
        ])
      })
      // A closed tab's decision this tab took up and sent is that tab's: the line may say another tab decided it.
      const by: Writer = A.some(
        world.current.facts,
        (fact) => fact.row === row && !fact.here && isPartOf(fact.value, written)
      )
        ? "AnotherTab"
        : "ThisTab"
      // Saved as it already was: what is stored stays, and so does whom the server credits with deciding it
      // (`decidedByHer`); this save's writer is who saved it last.
      const unchanged = Eq.equals(stored, written)
      stores(world, row, written, by)
      if (unchanged) return applied
      O.match(written, {
        onNone: () => {
          delete decisions[row]
        },
        onSome: (written) => {
          decisions[row] = written
        }
      })
      return applied
    }
  )
  const changed = !Eq.equals(decisions, world.current.server.decisions)
  if (changed) moves(world, { decisions })
  return O.some({
    revision: world.current.server.revision,
    changed,
    notApplied: A.getSomes(applied),
    decidedSince
  })
})

/** A view reaches the step that is drawn. `waiting`: it is given while a read of it is out. */
export const arrive: {
  (view: Snapshot, isWaiting: boolean): (world: World) => void
  (world: World, view: Snapshot, isWaiting: boolean): void
} = dual(3, (world: World, view: Snapshot, isWaiting: boolean): void => {
  // The server moved on since the picture the screen holds, or says the same revision otherwise: somebody (or a save of
  // hers whose answer is still out) saved since what waits or is on its way was pressed, and none of it is a live press
  // any more, nor is what she presses over a row on its way. Her screen showed her own decision there, never what the
  // picture holds, and whoever saved that is the server's to judge.
  const moved = O.exists(
    world.current.draft.held,
    (held) =>
      view.revision > held.revision || (view.revision === held.revision && !Eq.equals(view.decisions, held.decisions))
  )
  if (moved) {
    for (const row of R.keys(world.current.draft.unsent))
      updateWorld(world, { waited: R.set(world.current.waited, row, true) })
    O.map(world.current.draft.flight, (flight) => {
      for (const row of R.keys(flight.rows)) updateWorld(world, { waited: R.set(world.current.waited, row, true) })
    })
  }
  sees(world, view.decisions)
  dispatchIn(
    world,
    DraftState.Message.cases.ViewArrived.make(
      {
        revision: view.revision,
        decisions: view.decisions,
        open: view.open,
        confirms: view.confirms,
        waiting: isWaiting,
        matches: [view.matchedAt],
        takenBack: view.takenBack
      },
      { disableChecks: true }
    )
  )
})

/** The person can see these decisions from now on. */
const sees: {
  (decisions: SavedDecisions): (world: World) => void
  (world: World, decisions: SavedDecisions): void
} = dual(2, (world: World, decisions: SavedDecisions): void => {
  for (const row of ["row-101", "row-102", "row-103"]) {
    updateWorld(world, {
      couldSee: R.set(world.current.couldSee, row, [
        ...O.match(R.get(world.current.couldSee, row), { onNone: A.empty, onSome: identity }),
        R.get(decisions, row)
      ])
    })
  }
})

/** A view is put into the tab's: never one of an earlier revision, and an ask that is out is issued again. */
export const put: {
  (view: Snapshot): (world: World) => void
  (world: World, view: Snapshot): void
} = dual(2, (world: World, view: Snapshot): void => {
  if (O.exists(world.current.view, (held) => held.revision > view.revision)) return
  updateWorld(world, { view: O.some(view) })
  updateWorld(world, { told: Math.max(world.current.told, view.revision) })
  updateWorld(world, { read: O.map(world.current.read, () => O.none()) })
  if (world.current.draft.onScreen) arrive(world, view, O.isSome(world.current.read))
})

/** Only decisions the person made are sent, each as they made it or without a part the server took back. */
const ownRows: {
  (rows: RowChanges): (world: World) => void
  (world: World, rows: RowChanges): void
} = dual(2, (world: World, rows: RowChanges): void => {
  for (const [row, value] of R.toEntries(rows)) {
    expect(
      A.some(O.match(R.get(world.current.made, row), { onNone: A.empty, onSome: identity }), (made) =>
        isPartOf(made, value)
      ),
      `row ${row} is sent as ${Formatter.format(value)}, which the person never decided`
    ).toBe(true)
    // Sent as a refused decision only when nothing else she made explains it: a decision of hers that the server
    // trims (a part a match took back) to what a closed tab was refused is still hers, and goes; so is this tab's own
    // send of the same decision whose answer never came back, which goes again.
    const isUnanswered = O.exists(R.get(world.current.unanswered, row), (values) => isIn(values, value))
    expect(
      A.some(
        world.current.refused,
        (one) =>
          one.row === row &&
          sameDecision(one.value, value) &&
          !isUnanswered &&
          !A.some(
            O.match(R.get(world.current.made, row), { onNone: A.empty, onSome: identity }),
            (made) => isPartOf(made, value) && !sameDecision(made, one.value)
          )
      ),
      `row ${row} is sent as the server refused it`
    ).toBe(false)
    expect(
      A.some(
        O.match(O.fromUndefinedOr(world.current.draft.lines[row]?.sides), { onNone: A.empty, onSome: identity }),
        (side) => O.isNone(side.refused)
      ),
      `row ${row} is sent while its line asks`
    ).toBe(false)
  }
})

const perform: {
  (effect: DraftState.Intent): (world: World) => void
  (world: World, effect: DraftState.Intent): void
} = dual(2, (world: World, effect: DraftState.Intent): void =>
  DraftState.Intent.match(effect, {
    Say: ({ what }) => {
      updateWorld(world, { said: world.current.said + 1 })
      if (Said.guards.Outlived(what)) names(world, Named.make(what))
    },
    Send: ({ delta, id, madeOn, over: names }) => {
      // One save at a time, never beside a confirm, under an id of its own, of the person's own rows.
      assertTrue(O.isNone(world.current.confirm), "a save beside a confirm")
      expect(
        A.some(world.current.saves, (save) => save.id === id),
        "two saves under one id"
      ).toBe(false)
      const rows = rowsOf(delta)
      ownRows(world, rows)
      for (const row of R.keys(rows)) {
        expect(hasWaited(world, row) && !R.has(names, row), `row ${row} waited and goes as a live press`).toBe(false)
        expect(
          O.match(R.get(names, row), { onNone: () => true, onSome: (names) => names.length <= 50 }),
          "more decisions named than the contract takes"
        ).toBe(true)
      }
      // What it names of each row the person knew of: she saw it, or a tab of hers sent it.
      for (const [row, named] of R.toEntries(names)) {
        const knew = [
          ...O.match(R.get(world.current.couldSee, row), { onNone: A.empty, onSome: identity }),
          ...A.flatMap(
            A.filter(world.current.pressedOver, (press: WorldState["pressedOver"][number]) => press.row === row),
            (press: WorldState["pressedOver"][number]) => press.saw
          ),
          ...O.match(R.get(world.current.sentByHer, row), { onNone: A.empty, onSome: identity })
        ]
        for (const one of named) {
          expect(isIn(knew, one), `row ${row} names ${Formatter.format(one)}, which the person never knew of`).toBe(
            true
          )
        }
      }
      sent(world, rows)
      const live = A.filter(R.keys(rows), (row) => !hasWaited(world, row))
      updateWorld(world, {
        saves: [...world.current.saves, { id, delta, madeOn, over: names, live, answer: O.none() }]
      })
    },
    Ask: () => {
      updateWorld(world, { read: O.some(O.none()) })
    },
    Put: ({ decisions, revision }) => {
      // The person's own save moves the view on, never back. Off screen the draft does not follow the view, so a save
      // answered then may be behind it: the runner keeps the later one.
      if (world.current.draft.onScreen) {
        expect(
          O.exists(world.current.view, (view) => view.revision > revision),
          "the person's own save moved the view back"
        ).toBe(false)
      }
      O.map(world.current.view, (view) => put(world, { ...view, decisions, revision }))
    },
    Restart: ({ announce }) => {
      // Counted when the person is there to see it: a draft let go while nobody looked restarts the region too.
      if (world.current.draft.onScreen) updateWorld(world, { restarts: world.current.restarts + 1 })
      if (announce) updateWorld(world, { announced: world.current.announced + 1 })
      updateWorld(world, { region: O.none() })
    },
    Confirm: ({ delta, id, madeOn, revision }) => {
      expect(
        A.some(world.current.saves, (save) => O.exists(world.current.draft.flight, (flight) => flight.id === save.id)),
        "a confirm beside a save"
      ).toBe(false)
      expect(world.current.draft.lines, "a confirm is sent while a line asks").toEqual({})
      const rows = rowsOf(delta)
      ownRows(world, rows)
      sent(world, rows)
      const live = A.filter(R.keys(rows), (row) => !hasWaited(world, row))
      updateWorld(world, {
        confirm: O.some({ id, revision, delta, madeOn, shown: shown(world.current.draft), live, answer: O.none() })
      })
    }
  })
)

/** Decisions the person is told are let go. */
export const names: {
  (named: Named): (world: World) => void
  (world: World, named: Named): void
} = dual(2, (world: World, named: Named): void => {
  // A pick of a row named is not sent: what it promised is let go with it.
  for (const row of [...R.keys(named.rows), ...R.keys(named.beside)])
    updateWorld(world, { promised: R.remove(world.current.promised, row) })
  updateWorld(world, {
    named: [
      ...world.current.named,
      ...A.map(R.toEntries(named.rows), ([row, value]) => ({ row, value })),
      ...A.flatMap(R.toEntries(named.beside), ([row, values]) => A.map(values, (value) => ({ row, value })))
    ]
  })
})

export const elsewhere = DraftState.Message.match({
  Opened: () => false,
  Left: () => false,
  TakenUp: () => true,
  Decided: () => false,
  SaveAnswered: () => true,
  SaveFailed: () => true,
  SaveSignedOut: () => true,
  SaveAgain: () => true,
  SaveRefused: () => false,
  Settled: () => false,
  ViewArrived: () => true,
  MatchStarted: () => false,
  MatchEnded: () => false,
  ConfirmPressed: () => false,
  ConfirmDone: () => false,
  ConfirmMoved: () => true,
  ConfirmFailed: () => true,
  ConfirmStale: () => true,
  LeftOverNamed: () => false
})

export const dispatchIn: {
  (event: DraftState.Message): (world: World) => void
  (world: World, event: DraftState.Message): void
} = dual(2, (world: World, event: DraftState.Message): void => {
  const before = world.current.draft
  const stepped = DraftState.update(before, event)
  // Whenever what the screen shows changes and the person did not do it, the region is told to start again: its own
  // state would otherwise go on saying what it said. (The first view of a visit starts the region itself.)
  O.match(O.all([before.held, stepped.state.held]), {
    onNone: () => {},
    onSome: () => {
      if (
        !DraftState.Message.guards.Decided(event) &&
        before.onScreen &&
        stepped.state.onScreen &&
        !Eq.equals(shown(before), shown(stepped.state))
      ) {
        expect(
          A.some(stepped.intents, DraftState.Intent.guards.Restart),
          `what the screen shows changed without the person (${Formatter.format(event)}), and the region was not told`
        ).toBe(true)
      }
    }
  })
  // "Updated with what changed on another screen" is said only of another's change: never of a refusal, a close, the
  // person's own pick or confirm, or a draft let go while nobody looked.
  for (const effect of stepped.intents) {
    if (DraftState.Intent.guards.Restart(effect) && effect.announce) {
      expect(elsewhere(event) && O.isSome(stepped.state.held), `${Formatter.format(event)} was said as elsewhere`).toBe(
        true
      )
    }
  }
  expect(stepped.state.lastId, "an id was used twice").toBeGreaterThanOrEqual(before.lastId)
  // The import was confirmed since the person's picks: what they promised outlived it, and is named or was part of it.
  if (O.exists(before.confirms, (was) => O.exists(stepped.state.confirms, (now) => now > was)))
    updateWorld(world, { promised: {} })
  updateWorld(world, { draft: stepped.state })
  // A pick of a decision of hers is kept once the screen reads the server holding it, with nothing of the row waiting:
  // what anybody decides of the row after that picture is theirs to say.
  for (const [row, promise] of R.toEntries(world.current.promised)) {
    const waits = A.contains(pending(world.current.draft), row) || R.has(world.current.draft.lines, row)
    if (!promise.stays && !waits && isPartOf(promise.value, R.get(shownOfServer(world), row)))
      updateWorld(world, { promised: R.remove(world.current.promised, row) })
  }
  // A line says a row was decided since by somebody else or another tab only where one of them wrote what it says is
  // stored (or that, as a match left it). This tab's own earlier write is never said as theirs.
  for (const [row, line] of R.toEntries(linesShown(world.current.draft))) {
    const { text } = lineSentence({ rowId: row, line, canDecide: true, words: englishWords })
    O.map(
      O.filter(line.theirs, () => Str.includes("decided since by someone else")(text)),
      (theirs) =>
        void expect(
          A.some(
            O.match(R.get(world.current.writes, row), { onNone: A.empty, onSome: identity }),
            (one) => one.by !== "ThisTab" && sameDecision(one.value, theirs)
          ),
          `row ${row}: the line says ${Formatter.format(theirs)} was decided since by someone else or another tab, and only this tab wrote it`
        ).toBe(true)
    )
  }
  for (const [row, line] of R.toEntries(world.current.draft.lines)) {
    // What a line says somebody decided since can be seen.
    O.map(line.theirs, (value) => {
      updateWorld(world, {
        couldSee: R.set(world.current.couldSee, row, [
          ...O.match(R.get(world.current.couldSee, row), { onNone: A.empty, onSome: identity }),
          value
        ])
      })
    })
  }
  for (const effect of stepped.intents) perform(world, effect)
  // What waits is kept in the browser as it changes, so a reload finds it.
  updateWorld(world, { kept: waiting(world.current.draft) })
})

/** The rows of the person's that wait, or are on their way. */
export const pending = (draft: DraftState.State): ReadonlyArray<string> => [
  ...R.keys(draft.unsent),
  ...O.match(draft.flight, { onNone: A.empty, onSome: (flight) => R.keys(flight.rows) })
]

/** True when what goes of a row is no live press: it waited, or a closed tab's decision beside it did. */
const hasWaited: {
  (row: string): (world: World) => boolean
  (world: World, row: string): boolean
} = dual(
  2,
  (world: World, row: string): boolean => world.current.waited[row] === true || world.current.besideWaited[row] === true
)

/** Every row that waits is no live press from now on. */
export const allWaited = (world: World): void => {
  for (const row of pending(world.current.draft)) updateWorld(world, { waited: R.set(world.current.waited, row, true) })
}

/** The person's press of one decision: what they could see then is what it may replace. */
export const presses: {
  (row: string, value: Value, more: ReadonlyArray<Value>): (world: World) => void
  (world: World, row: string, value: Value, more: ReadonlyArray<Value>): void
} = dual(4, (world: World, row: string, value: Value, more: ReadonlyArray<Value>): void => {
  const own = A.filter(world.current.pressedOver, (press: WorldState["pressedOver"][number]) => press.row === row)
  // Decided over their own earlier decision: what that one may replace, and itself.
  const saw = [
    ...O.match(R.get(world.current.couldSee, row), { onNone: A.empty, onSome: identity }),
    ...more,
    ...A.flatMap(own, (press: WorldState["pressedOver"][number]) => press.saw),
    ...A.map(own, (p) => p.value)
  ]
  updateWorld(world, { pressedOver: [...world.current.pressedOver, { row, value, saw }] })
  updateWorld(world, {
    made: R.set(world.current.made, row, [
      ...O.match(R.get(world.current.made, row), { onNone: A.empty, onSome: identity }),
      value
    ])
  })
})

/** Where the person's decisions are now: waiting, on their way, on a line, or left over to be named. */
export const placed = (draft: DraftState.State): ReadonlyArray<{ readonly row: string; readonly value: Value }> => {
  const inRows = (rows: Readonly<Record<string, Side>>) =>
    A.map(R.toEntries(rows), ([row, side]) => ({ row, value: side.decision }))
  const leftOver = O.match(draft.leftOver, {
    onNone: A.empty,
    onSome: (named) => [
      ...A.map(R.toEntries(named.rows), ([row, value]) => ({ row, value })),
      ...A.flatMap(R.toEntries(named.beside), ([row, values]) => A.map(values, (value) => ({ row, value })))
    ]
  })
  return [
    ...O.match(draft.flight, { onNone: A.empty, onSome: (flight) => inRows(flight.rows) }),
    ...inRows(draft.unsent),
    ...A.flatMap(R.toEntries(draft.lines), ([row, line]) =>
      A.map(line.sides, (side) => ({ row, value: side.decision }))
    ),
    ...leftOver
  ]
}

/** The save a command is about: none where there is none of that kind. */
export const saveOf: {
  (which: "First" | "Last"): (world: World) => O.Option<Save>
  (world: World, which: "First" | "Last"): O.Option<Save>
} = dual(2, (world: World, which: "First" | "Last"): O.Option<Save> =>
  which === "First" ? A.head(world.current.saves) : A.last(world.current.saves)
)

export const replaceSave: {
  (save: Save): (world: World) => void
  (world: World, save: Save): void
} = dual(2, (world: World, save: Save): void => {
  updateWorld(world, { saves: A.map(world.current.saves, (one) => (one.id === save.id ? save : one)) })
})
export const dropSave: {
  (save: Save): (world: World) => void
  (world: World, save: Save): void
} = dual(2, (world: World, save: Save): void => {
  updateWorld(world, { saves: A.filter(world.current.saves, (one) => one.id !== save.id) })
})
/** Something newer is known of a row than a save of this tab's whose answer never came back. */
export const forget: {
  (row: string): (world: World) => void
  (world: World, row: string): void
} = dual(2, (world: World, row: string): void => {
  updateWorld(world, { unanswered: R.remove(world.current.unanswered, row) })
})

/** A save of this tab's whose answer never comes back: what it carried is this tab's, and may go again. */
export const lost: {
  (save: Save): (world: World) => void
  (world: World, save: Save): void
} = dual(2, (world: World, save: Save): void => {
  for (const [row, value] of R.toEntries(rowsOf(save.delta))) {
    updateWorld(world, {
      unanswered: R.set(
        world.current.unanswered,
        row,
        O.match(R.get(world.current.unanswered, row), {
          onNone: () => [value],
          onSome: (values) => [...values, value]
        })
      )
    })
  }
})
export const isCurrent: {
  (save: Save): (world: World) => boolean
  (world: World, save: Save): boolean
} = dual(
  2,
  (world: World, save: Save): boolean =>
    O.exists(world.current.draft.flight, (flight) => flight.id === save.id) && world.current.draft.confirm !== "Out"
)

/**
 * The Review step is drawn again: it reads the view it finds, as the runner gives it (`followDraft` subscribes with
 * the view the tab holds at once).
 */
export const comeBack = (world: World): void => {
  dispatchIn(world, DraftState.Message.cases.Opened.make({ kept: O.none() }))
  O.map(world.current.view, (view) => arrive(world, view, O.isSome(world.current.read)))
}

/**
 * The person picks on lines: what the others on each say is let go, and what stands is theirs. Each pick is held to
 * what its words say (`World.promised`): what is saved stays after a pick of it, and a decision of hers picked is
 * written, or asked about again.
 */
export const settles: {
  (picks: ReadonlyArray<LinePick>): (world: World) => void
  (world: World, picks: ReadonlyArray<LinePick>): void
} = dual(2, (world: World, picks: ReadonlyArray<LinePick>): void => {
  // Lines are drawn over a picture: before one is held, the machine takes no pick.
  O.map(world.current.draft.held, () => {
    for (const { keep, rowId } of picks) {
      O.map(R.get(world.current.draft.lines, rowId), (line) => {
        // This tab's decision of the row is on its way: the machine takes no pick of the row until it is answered.
        if (O.exists(world.current.draft.flight, (flight) => R.has(flight.rows, rowId))) return
        const on = (value: Value): boolean => A.some(line.sides, (side) => isPartOf(value, side.decision))
        Keep.match(keep, {
          Theirs: () => {
            // Dismissing a refusal leaves the row waiting beside it. The refused side can equal that decision
            // without its accept, so matching the line alone would forget which tab made the waiting decision.
            const waiting = R.get(world.current.draft.unsent, rowId)
            updateWorld(world, {
              facts: A.filter(
                world.current.facts,
                (fact) =>
                  fact.row !== rowId ||
                  !on(fact.value) ||
                  O.exists(waiting, (side) => side.here === fact.here && isPartOf(fact.value, side.decision))
              )
            })
            // Picked over a decision of hers that could be sent, what is saved stays; a refused one dismissed promises
            // nothing of what else of hers waits.
            if (A.some(line.sides, (side) => O.isNone(side.refused))) {
              updateWorld(world, {
                promised: R.set(world.current.promised, rowId, {
                  stays: true,
                  value: R.get(shownOfServer(world), rowId)
                })
              })
            } else updateWorld(world, { promised: R.remove(world.current.promised, rowId) })
          },
          Side: ({ decision }) => {
            O.map(
              A.findFirst(line.sides, (one) => sameDecision(one.decision, decision)),
              (side) => {
                // The one picked is hers from this tab now, whichever tab made it; the others on the line are let go.
                updateWorld(world, {
                  facts: A.map(
                    A.filter(
                      world.current.facts,
                      (fact) => fact.row !== rowId || !on(fact.value) || isPartOf(fact.value, decision)
                    ),
                    (fact) => (fact.row === rowId && isPartOf(fact.value, decision) ? { ...fact, here: true } : fact)
                  )
                })
                // What the line shows the server to hold is what the pick stands over.
                const theirs = [
                  R.get(shownOfServer(world), rowId),
                  ...O.match(line.theirs, { onNone: A.empty, onSome: A.of })
                ]
                // A refused decision is never sent by a pick: nothing of hers waits for it.
                O.match(side.refused, {
                  onNone: () => {
                    presses(world, rowId, decision, theirs)
                    updateWorld(world, { waited: R.set(world.current.waited, rowId, true) })
                    // Picked as a decision that can be sent (another tab had it, not refused there): no refusal of it stands.
                    updateWorld(world, {
                      refused: A.filter(
                        world.current.refused,
                        (one) => !(one.row === rowId && sameDecision(one.value, decision))
                      )
                    })
                    // Picked as what the screen knows the server holds, it is a pick of what is saved: that stays.
                    const isSaved = sameDecision(decision, R.get(shownOfServer(world), rowId))
                    updateWorld(world, {
                      promised: R.set(world.current.promised, rowId, { stays: isSaved, value: decision })
                    })
                  },
                  onSome: () => {
                    updateWorld(world, { promised: R.remove(world.current.promised, rowId) })
                  }
                })
              }
            )
          }
        })
        updateWorld(world, { confirmed: R.remove(world.current.confirmed, rowId) })
        forget(world, rowId)
      })
    }
  })
  dispatchIn(world, DraftState.Message.cases.Settled.make({ picks }))
})

/** What the draft knows the server to hold. */
export const shownOfServer = (world: World): SavedDecisions =>
  over(
    O.match(world.current.draft.held, { onNone: (): SavedDecisions => ({}), onSome: (held) => held.decisions }),
    O.match(world.current.draft.landed, { onNone: (): RowChanges => ({}), onSome: (landed) => landed.rows })
  )

/**
 * The press a command names on one line, of those the line offers as the screen draws it (an editor's): the first, the
 * second, or the last (`theirs`). None where the line offers no such press.
 */
export const pickOn: {
  (row: string, which: "Theirs" | "First" | "Second"): (world: World) => ReadonlyArray<LinePick>
  (world: World, row: string, which: "Theirs" | "First" | "Second"): ReadonlyArray<LinePick>
} = dual(3, (world: World, row: string, which: "Theirs" | "First" | "Second"): ReadonlyArray<LinePick> =>
  O.match(R.get(linesShown(world.current.draft), row), {
    onNone: A.empty,
    onSome: (line) => {
      const { actions } = lineSentence({ rowId: row, line, canDecide: true, words: englishWords })
      const action = which === "Theirs" ? A.last(actions) : A.get(actions, which === "First" ? 0 : 1)
      return O.match(action, { onNone: A.empty, onSome: (one) => [LinePick.make({ rowId: row, keep: one.keep })] })
    }
  })
)

/**
 * The presses that settle many lines at once, as the screen offers them: of each kind of line, the first such press or
 * the last; a line of a kind with none of them is settled by its own press of the same place.
 */
export const pickOnAll: {
  (which: "Theirs" | "First"): (world: World) => ReadonlyArray<LinePick>
  (world: World, which: "Theirs" | "First"): ReadonlyArray<LinePick>
} = dual(2, (world: World, which: "Theirs" | "First"): ReadonlyArray<LinePick> =>
  A.flatMap(lineGroups({ lines: linesShown(world.current.draft), canDecide: true, words: englishWords }), (group) =>
    O.match(which === "Theirs" ? A.last(group.all) : A.head(group.all), {
      onSome: (all) => all.picks,
      onNone: () => A.flatMap(group.lines, (line) => pickOn(world, line.rowId, which))
    })
  )
)

export const rows = simulatedRows
