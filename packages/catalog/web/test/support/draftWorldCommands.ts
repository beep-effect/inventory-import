/**
 * What each command does to the draft's test world: the one table `run` in `draftWorldPlay.ts` plays.
 * Support code beside `draftWorld.ts`, imported for the tests through `draftWorldPlay.ts`.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { over, sameDecision } from "@inventory/catalog-web/Draft/Draft.rules"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { decisionsIn } from "@inventory/catalog-web/Draft/DraftNaming.rules"
import { keptForm } from "@inventory/catalog-web/Draft/StoredWaiting.rules"
import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
import { TakenBackAt } from "@inventory/catalog-web/Draft/values/TakenBackAt.value"
import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"

import type { Value, World } from "./draftWorld.ts"
import { Command, change, regionShows, updateWorld, valueOf, writerAtStart } from "./draftWorld.ts"
import {
  allWaited,
  arrive,
  comeBack,
  dispatchIn,
  dropSave,
  forget,
  hasAccept,
  isCurrent,
  isPartOf,
  keeps,
  lost,
  moves,
  names,
  pending,
  pickOn,
  pickOnAll,
  placed,
  presses,
  put,
  recordWrite,
  replaceSave,
  replaces,
  rowsOf,
  saveOf,
  settles,
  shownOfServer,
  stores,
  takes,
  withoutAccept
} from "./draftWorldParts.ts"

const staleOn: {
  (madeOn: O.Option<number>): (world: World) => boolean
  (world: World, madeOn: O.Option<number>): boolean
} = dual(2, (world: World, madeOn: O.Option<number>): boolean =>
  O.match(madeOn, {
    onNone: () => world.current.server.matchedAt > 0,
    onSome: (revision) => revision < world.current.server.matchedAt
  })
)

export const runIn: {
  (command: Command): (world: World) => void
  (world: World, command: Command): void
} = dual(2, (world: World, command: Command): void => {
  if (world.current.removed) return
  Command.match(command, {
    PressConfirm: () => {
      if (world.current.draft.onScreen)
        O.map(world.current.draft.held, () => dispatchIn(world, DraftState.Message.cases.ConfirmPressed.make({})))
    },
    ServerTakesConfirm: () =>
      void O.map(world.current.confirm, (confirm) => {
        O.match(confirm.answer, {
          onSome: () => {},
          onNone: () => {
            if (!world.current.server.open) return
            // Made on another revision than the draft is at: the server writes nothing.
            if (confirm.revision !== world.current.server.revision) {
              updateWorld(world, { confirm: O.some({ ...confirm, answer: O.some("Moved") }) })
              return
            }
            const rows = rowsOf(confirm.delta)
            if (R.some(rows, (value, row) => hasAccept(value) && staleOn(world, R.get(confirm.madeOn, row)))) {
              updateWorld(world, { confirm: O.some({ ...confirm, answer: O.some("Stale") }) })
              return
            }
            for (const [row, value] of R.toEntries(rows)) {
              replaces(world, { row, value, named: O.none(), isLive: A.contains(confirm.live, row) })
              keeps(world, row, value)
              if (!Eq.equals(R.get(world.current.server.decisions, row), value)) stores(world, row, value, "ThisTab")
            }
            const written = over(world.current.server.decisions, rows)
            // The rule: what a confirm writes is what its screen showed. No decision it had not shown, none missing.
            expect(written, "a confirm wrote another thing than its screen showed").toEqual(confirm.shown)
            moves(world, { decisions: written, open: false, confirms: world.current.server.confirms + 1 })
            updateWorld(world, { confirm: O.some({ ...confirm, answer: O.some("Made") }) })
          }
        })
      }),
    ConfirmAnswers: () =>
      void O.map(world.current.confirm, (confirm) => {
        O.map(confirm.answer, (received) => {
          updateWorld(world, { confirm: O.none() })
          const { id } = confirm
          if (received === "Made") {
            // The answer is the closed import, put into the tab's view first, as the runner does (`putConfirmed`).
            updateWorld(world, { confirmed: {} })
            updateWorld(world, { region: O.none() })
            for (const row of R.keys(world.current.unanswered)) forget(world, row)
            const madeAt = O.fromUndefinedOr(world.current.history[confirm.revision + 1])
            assertTrue(O.isSome(madeAt), "a completed confirm has its written revision in history")
            const made = madeAt.value
            if (!O.exists(world.current.view, (view) => view.revision > made.revision))
              updateWorld(world, { view: O.some(made) })
            updateWorld(world, { told: Math.max(world.current.told, made.revision) })
            dispatchIn(
              world,
              DraftState.Message.cases.ConfirmDone.make(
                { id, revision: made.revision, decisions: made.decisions },
                { disableChecks: true }
              )
            )
            return
          }
          const accepts = A.map(
            A.filter(
              R.toEntries(rowsOf(confirm.delta)),
              ([row, value]) => hasAccept(value) && staleOn(world, R.get(confirm.madeOn, row))
            ),
            ([row]) => StaleAccept.make({ rowId: row, field: "unitCost", kind: "Accept" }, { disableChecks: true })
          )
          // Nothing was written: the rows wait.
          allWaited(world)
          dispatchIn(
            world,
            received === "Moved"
              ? DraftState.Message.cases.ConfirmMoved.make({
                  id,
                  revision: world.current.server.revision,
                  reason: "Someone else changed this import."
                })
              : DraftState.Message.cases.ConfirmStale.make({ id, accepts })
          )
        })
      }),
    // Lost on its way to the server (nothing was written), or its answer lost on the way back (made, or refused):
    // either way the screen does not know what was written.
    ConfirmFails: () =>
      void O.map(world.current.confirm, ({ id }) => {
        updateWorld(world, { confirm: O.none() })
        allWaited(world)
        dispatchIn(world, DraftState.Message.cases.ConfirmFailed.make({ id }))
      }),
    Decide: ({ row, to }) => {
      if (!world.current.draft.onScreen) return
      O.map(world.current.draft.held, () => {
        // The person acts on what the region shows, and what is sent is what that action changed there.
        const before = regionShows(world)
        const after = over(before, change(row, to))
        if (Eq.equals(after, before)) return
        const value = valueOf(to)
        const showed = R.get(before, row)
        const wasPending = A.contains(pending(world.current.draft), row)
        const own = A.filter(
          O.match(O.fromUndefinedOr(world.current.draft.lines[row]?.sides), { onNone: A.empty, onSome: identity }),
          (side) => side.here
        )
        // Their earlier decision of the row, shown on the screen or this tab's on its line, is replaced by this one.
        updateWorld(world, {
          facts: A.filter(
            world.current.facts,
            (fact) =>
              fact.row !== row ||
              !(
                (wasPending && isPartOf(fact.value, showed)) ||
                // A closed tab's decision equal to this tab's is one with it (read once, sent once): replaced with it.
                A.some(own, (side) => isPartOf(fact.value, side.decision)) ||
                (fact.here && wasPending)
              )
          )
        })
        // A closed tab's decision the server refused is settled by deciding the row again (Benjamin, 2026-11-21: "until
        // the person decides the row again or dismisses the line").
        updateWorld(world, {
          facts: A.filter(
            world.current.facts,
            (fact) =>
              fact.row !== row ||
              fact.here ||
              !A.some(world.current.refused, (one) => one.row === row && sameDecision(one.value, fact.value))
          )
        })
        updateWorld(world, { facts: [...world.current.facts, { row, value, here: true }] })
        updateWorld(world, {
          refused: A.filter(world.current.refused, (one) => !(one.row === row && isPartOf(value, one.value)))
        })
        updateWorld(world, { confirmed: R.remove(world.current.confirmed, row) })
        updateWorld(world, { promised: R.remove(world.current.promised, row) })
        forget(world, row)
        // The decision it rests on counts as seen.
        presses(world, row, value, [showed])
        // What the screen knows is behind (an answer said so) makes it no live press.
        if (!wasPending)
          updateWorld(world, { waited: R.set(world.current.waited, row, O.isSome(world.current.draft.landed)) })
        // Decided again with no closed tab's decision standing on the line (a refused one is settled by this one, and one
        // not refused stays a side beside it): what goes of the row is this tab's own, as it was.
        const theirsStands = O.exists(R.get(world.current.draft.lines, row), (line) =>
          A.some(line.sides, (side) => !side.here && O.isNone(side.refused))
        )
        if (!theirsStands) updateWorld(world, { besideWaited: R.remove(world.current.besideWaited, row) })
        updateWorld(world, { region: O.some(after) })
        dispatchIn(world, DraftState.Message.cases.Decided.make({ changes: change(row, to) }))
        // Decided back to what the screen knew before anything of it was sent: an undo, not a decision of its own.
        const is = (fact: { readonly row: string; readonly value: Value }) =>
          fact.row === row && sameDecision(fact.value, value)
        if (!A.some(placed(world.current.draft), is) && Eq.equals(R.get(shownOfServer(world), row), value)) {
          updateWorld(world, { facts: A.filter(world.current.facts, (fact) => !(is(fact) && fact.here)) })
          updateWorld(world, { waited: R.set(world.current.waited, row, false) })
        }
      })
    },
    SomeoneElse: ({ row, to }) => {
      if (!world.current.server.open) return
      const decisions = over(world.current.server.decisions, change(row, to))
      if (Eq.equals(decisions, world.current.server.decisions)) return
      stores(world, row, valueOf(to), "SomebodyElse")
      moves(world, { decisions })
    },
    Match: () => {
      if (!world.current.server.open) return
      const rows = A.filter(R.keys(world.current.server.decisions), (row) =>
        hasAccept(R.get(world.current.server.decisions, row))
      )
      const decisions: Record<string, SavedDecisions[string]> = { ...world.current.server.decisions }
      for (const row of rows) {
        const was = R.get(world.current.server.decisions, row)
        const left = withoutAccept(was)
        updateWorld(world, {
          before: R.set(world.current.before, row, [
            ...O.match(R.get(world.current.before, row), { onNone: A.empty, onSome: identity }),
            was
          ])
        })
        updateWorld(world, {
          everHeld: R.set(world.current.everHeld, row, [
            ...O.match(R.get(world.current.everHeld, row), { onNone: A.empty, onSome: identity }),
            left
          ])
        })
        // What a match left of a decision is still its writer's.
        const by = O.match(A.last(O.match(R.get(world.current.writes, row), { onNone: A.empty, onSome: identity })), {
          onNone: writerAtStart,
          onSome: (one) => one.by
        })
        recordWrite(world, row, left, by)
        updateWorld(world, { confirmed: R.remove(world.current.confirmed, row) })
        O.map(left, (left) => {
          decisions[row] = left
        })
      }
      const revision = world.current.server.revision + 1
      moves(world, {
        decisions,
        matchedAt: revision,
        takenBack: A.isReadonlyArrayEmpty(rows)
          ? world.current.server.takenBack
          : [...world.current.server.takenBack, TakenBackAt.make({ revision, rows })]
      })
    },
    // Somebody else confirms the import as the server holds it: it is closed, one revision on.
    SomeoneConfirms: () => {
      if (!world.current.server.open) return
      moves(world, { open: false, confirms: world.current.server.confirms + 1 })
    },
    // Opened again to review again: the decisions are as they were.
    SomeoneReopens: () => {
      if (!world.current.server.open) moves(world, { open: true })
    },
    // The page is loaded again. What was on its way to the old page never arrives, and a request the server had not
    // taken is lost; what the browser kept is all the new page has of the person's.
    Reload: () => {
      for (const save of world.current.saves) lost(world, save)
      updateWorld(world, { saves: [] })
      updateWorld(world, { confirm: O.none() })
      updateWorld(world, { read: O.none() })
      updateWorld(world, { late: [] })
      updateWorld(world, { view: O.none() })
      updateWorld(world, { region: O.none() })
      updateWorld(world, { told: 0 })
      allWaited(world)
      for (const row of R.keys(world.current.draft.lines))
        updateWorld(world, { waited: R.set(world.current.waited, row, true) })
      // Written as the browser keeps it and read back: every side of every line, and what each may be written over.
      const back = keptForm(world.current.kept)
      expect(back, "what the browser keeps is not what comes back after a reload").toEqual(world.current.kept)
      updateWorld(world, { draft: DraftState.initial })
      dispatchIn(world, DraftState.Message.cases.Opened.make({ kept: back }))
      updateWorld(world, { read: O.some(O.none()) })
    },
    ServerTakesSave: ({ which }) =>
      void O.map(saveOf(world, which), (save) => {
        // A closed import takes no save: it refuses it (`SaveRefused`).
        O.match(save.answer, {
          onSome: () => {},
          onNone: () => {
            if (!world.current.server.open) return
            replaceSave(world, { ...save, answer: takes(world, save) })
          }
        })
      }),
    SaveAnswers: ({ which }) =>
      void O.map(saveOf(world, which), (save) => {
        O.map(save.answer, (received) => {
          const answer = received
          const current = isCurrent(world, save)
          dropSave(world, save)
          for (const row of R.keys(rowsOf(save.delta))) forget(world, row)
          updateWorld(world, { told: Math.max(world.current.told, current ? answer.revision : 0) })
          if (current) {
            const since = A.map(answer.decidedSince, (one) => one.rowId)
            // Somebody saved in between: what waits behind it is no live press any more.
            const keepWaiting = () => {
              if (!O.exists(world.current.draft.held, (held) => answer.revision <= held.revision)) allWaited(world)
            }
            O.match(world.current.draft.landed, {
              onSome: keepWaiting,
              onNone: () => {
                if (
                  !answer.changed ||
                  !O.exists(world.current.draft.held, (held) => held.revision + 1 === answer.revision)
                )
                  keepWaiting()
              }
            })
            for (const row of since) updateWorld(world, { waited: R.set(world.current.waited, row, true) })
            for (const [row, value] of R.toEntries(rowsOf(save.delta))) {
              const taken = A.some(answer.notApplied, (one) => one.rowId === row)
              const stored = taken ? withoutAccept(value) : value
              const now = R.get(world.current.server.decisions, row)
              // What the server took is the row as the answer's revision left it, and only while no revision since
              // has changed it: a row changed and changed back (a closed tab's accept landed, then somebody matched)
              // is not what this save stored, and the screen may hold the revision in between.
              const unmoved = A.every(A.range(answer.revision, world.current.server.revision), (revision) =>
                sameDecision(
                  O.flatMap(O.fromUndefinedOr(world.current.history[revision]), (one) => R.get(one.decisions, row)),
                  now
                )
              )
              const same = unmoved && sameDecision(now, stored)
              if (
                !A.contains(since, row) &&
                latestIs(world, row, value) &&
                same &&
                world.current.byElse[row] !== true
              ) {
                updateWorld(world, {
                  confirmed: R.set(world.current.confirmed, row, R.get(world.current.server.decisions, row))
                })
              }
            }
          }
          dispatchIn(world, DraftState.Message.cases.SaveAnswered.make({ id: save.id, ...answer }))
        })
      }),
    SaveFails: ({ which }) =>
      void O.map(saveOf(world, which), (save) => {
        if (isCurrent(world, save)) allWaited(world)
        dropSave(world, save)
        dispatchIn(world, DraftState.Message.cases.SaveFailed.make({ id: save.id }))
      }),
    SaveSignedOut: ({ which }) =>
      void O.map(saveOf(world, which), (save) => {
        O.match(save.answer, {
          onSome: () => {},
          onNone: () => {
            if (isCurrent(world, save)) allWaited(world)
            lost(world, save)
            dropSave(world, save)
            dispatchIn(world, DraftState.Message.cases.SaveSignedOut.make({ id: save.id }))
          }
        })
      }),
    SaveRefused: ({ which }) =>
      void O.map(saveOf(world, which), (save) => {
        O.match(save.answer, {
          onSome: () => {},
          onNone: () => {
            // Refused: what it carried is no unanswered send of this tab's any more.
            const carried = rowsOf(save.delta)
            for (const row of R.keys(carried)) forget(world, row)
            if (isCurrent(world, save)) {
              allWaited(world)
              for (const [row, value] of R.toEntries(carried)) {
                if (latestHere(world, row, value))
                  updateWorld(world, { refused: [...world.current.refused, { row, value }] })
              }
            }
            dropSave(world, save)
            dispatchIn(
              world,
              DraftState.Message.cases.SaveRefused.make({ id: save.id, reason: "The import was already imported." })
            )
          }
        })
      }),
    SaveAgain: () => dispatchIn(world, DraftState.Message.cases.SaveAgain.make({})),
    // The tab asks for the import again, and gives the view it holds again meanwhile, as waiting.
    ReturnToTab: () => {
      if (!world.current.draft.onScreen) return
      updateWorld(world, { read: O.some(O.none()) })
      O.map(world.current.view, (view) => arrive(world, view, true))
    },
    ServerTakesRead: () => {
      if (O.exists(world.current.read, O.isNone)) updateWorld(world, { read: O.some(O.some(world.current.server)) })
    },
    ReadArrives: () =>
      void O.map(O.flatten(world.current.read), (view) => {
        updateWorld(world, { read: O.none() })
        put(world, view)
      }),
    OtherAnswerSent: () => {
      updateWorld(world, { late: [...world.current.late, world.current.server] })
    },
    OtherAnswerArrives: () => {
      const first = A.head(world.current.late)
      updateWorld(world, { late: A.drop(world.current.late, 1) })
      O.map(first, (view) => put(world, view))
    },
    Leave: () => {
      if (world.current.draft.onScreen) dispatchIn(world, DraftState.Message.cases.Left.make({}))
    },
    ComeBack: () => {
      if (world.current.draft.onScreen) return
      // Back after the idle time: the region's own state was let go.
      updateWorld(world, { region: O.none() })
      comeBack(world)
    },
    // Back within the idle time: the region's own state is still there.
    ComeBackQuickly: () => {
      if (!world.current.draft.onScreen) comeBack(world)
    },
    TakeUp: ({ as, beside, row, to }) => {
      if (!world.current.draft.onScreen) return
      // The closed tab decided the row on a state the server was in, over what it held then.
      const madeOn = Math.max(1, world.current.server.revision - 1)
      const previous = O.fromUndefinedOr(world.current.history[madeOn])
      assertTrue(O.isSome(previous), "the take-up revision is already in server history")
      const then = previous.value
      const base = R.get(then.decisions, row)
      const value = valueOf(to)
      const side: {
        (parts: Partial<Side>): (decision: Value) => Side
        (decision: Value, parts: Partial<Side>): Side
      } = dual(2, (decision: Value, parts: Partial<Side>): Side =>
        Side.make({
          decision,
          madeOn,
          dates: {},
          seen: [base],
          live: false,
          here: true,
          overtaken: false,
          refused: O.none(),
          ...parts
        })
      )
      const refused = O.some("Your role was changed.")
      const other = valueOf(to === "Out" ? "Kept" : "Out")
      const add = (one: Value): void => {
        updateWorld(world, { facts: [...world.current.facts, { row, value: one, here: false }] })
        updateWorld(world, {
          made: R.set(world.current.made, row, [
            ...O.match(R.get(world.current.made, row), { onNone: A.empty, onSome: identity }),
            one
          ])
        })
        updateWorld(world, { pressedOver: [...world.current.pressedOver, { row, value: one, saw: [base, one] }] })
      }
      if (sameDecision(base, value)) return
      // A decision of the row newer than any save of this tab's whose answer was lost: that one is not what goes now.
      forget(world, row)
      const landed =
        as === "Landed" && world.current.server.open && Eq.equals(R.get(world.current.server.decisions, row), base)
      if (landed) {
        // Its last save reached the server, and its answer was lost with the tab.
        stores(world, row, value, "AnotherTab")
        updateWorld(world, {
          sentByHer: R.set(world.current.sentByHer, row, [
            ...O.match(R.get(world.current.sentByHer, row), { onNone: A.empty, onSome: identity }),
            value
          ])
        })
        updateWorld(world, { confirmed: R.remove(world.current.confirmed, row) })
        moves(world, { decisions: over(world.current.server.decisions, { [row]: value }) })
      }
      add(value)
      const own = side(value, {
        ...(landed ? { seen: [base, value] } : {}),
        ...(as === "Refused" ? { refused } : {})
      })
      const sides =
        beside === "No" || sameDecision(other, value)
          ? []
          : [side(other, { here: false, ...(beside === "Refused" ? { refused } : {}) })]
      for (const one of sides) add(one.decision)
      for (const one of [own, ...sides]) {
        // Made again in that tab and not refused there, it is no refused decision any more.
        updateWorld(world, {
          refused: O.match(one.refused, {
            onSome: () => [...world.current.refused, { row, value: one.decision }],
            onNone: () =>
              A.filter(world.current.refused, (was) => !(was.row === row && sameDecision(was.value, one.decision)))
          })
        })
      }
      const onLine = as === "Refused" ? [own, ...sides] : beside === "Another" ? [own, ...sides] : sides
      const entry = Waiting.make({
        rows: A.contains(onLine, own) ? {} : { [row]: own },
        lines: A.isReadonlyArrayEmpty(onLine) ? {} : { [row]: Line.make({ sides: onLine, theirs: O.none() }) },
        confirms: O.some(then.confirms),
        leftOver: O.none()
      })
      const before = world.current.draft
      // Decided the same in this tab, refused in the other: this tab's own stands, and may be sent. Only this tab's own
      // decision as it stands now: one on its way that she has decided again since is not what stands.
      const onItsWay = R.has(before.unsent, row)
        ? O.none()
        : O.flatMap(before.flight, (flight) => R.get(flight.rows, row))
      const isOwn = (one: { readonly row: string; readonly value: Value }): boolean =>
        one.row === row &&
        A.some(
          [
            ...A.fromOption(onItsWay),
            ...A.fromOption(R.get(before.unsent, row)),
            ...A.filter(
              O.match(O.fromUndefinedOr(before.lines[row]?.sides), { onNone: A.empty, onSome: identity }),
              (one) => one.here && O.isNone(one.refused)
            )
          ],
          (mine) => sameDecision(mine.decision, one.value)
        )
      updateWorld(world, { refused: A.filter(world.current.refused, (one) => !isOwn(one)) })
      const expectedSome1 = O.some(entry).pipe(keptForm)
      assertTrue(O.isSome(expectedSome1), "expected O.some(entry).pipe(keptForm)")
      dispatchIn(world, DraftState.Message.cases.TakenUp.make({ here: false, kept: expectedSome1.value }))
      // What it added to the row waited: it is sent over what it names, never as a live press.
      // (A refused one beside is a notice: this tab's own press is as it was.) Added only beside this tab's own, waiting
      // or on its way, as a side of the row's line, that press is as it was too: what waited is the side
      // (`besideWaited`). With no press of this tab's of the row, what goes of it later is what the take-up brought.
      const ownOf = (draft: DraftState.State) => [
        R.get(draft.unsent, row),
        O.flatMap(draft.flight, (flight) => R.get(flight.rows, row))
      ]
      const ofRow = (draft: DraftState.State) => [
        ...ownOf(draft),
        A.filter(O.match(O.fromUndefinedOr(draft.lines[row]?.sides), { onNone: A.empty, onSome: identity }), (side) =>
          O.isNone(side.refused)
        )
      ]
      if (!Eq.equals(ofRow(before), ofRow(world.current.draft))) {
        if (A.some(ownOf(before), O.isSome) && Eq.equals(ownOf(before), ownOf(world.current.draft))) {
          updateWorld(world, { besideWaited: R.set(world.current.besideWaited, row, true) })
        } else updateWorld(world, { waited: R.set(world.current.waited, row, true) })
        // The person decided the row again, in that tab: what the server took of it before is not what stands.
        updateWorld(world, { confirmed: R.remove(world.current.confirmed, row) })
        updateWorld(world, { promised: R.remove(world.current.promised, row) })
      }
    },
    Settle: ({ row, which }) => settles(world, pickOn(world, row, which)),
    SettleAll: ({ which }) => settles(world, pickOnAll(world, which)),
    Removed: () => {
      O.map(world.current.kept, (entry) => names(world, decisionsIn(entry)))
      updateWorld(world, { removed: true })
    }
  })
})

const latestSent: {
  (row: string, value: Value, isWaiting: (side: Side) => boolean): (world: World) => boolean
  (world: World, row: string, value: Value, isWaiting: (side: Side) => boolean): boolean
} = dual(
  4,
  (world: World, row: string, value: Value, isWaiting: (side: Side) => boolean): boolean =>
    !R.has(world.current.draft.unsent, row) &&
    !O.exists(O.fromUndefinedOr(world.current.draft.lines[row]?.sides), A.some(isWaiting)) &&
    O.exists(world.current.draft.flight, (flight) => R.has(flight.rows, row)) &&
    O.exists(R.get(world.current.made, row), (decisions) => A.some(decisions, (made) => isPartOf(made, value)))
)

/** True when the person's latest decision of a row is the one sent: nothing was decided of it since. */
const latestIs: {
  (row: string, value: Value): (world: World) => boolean
  (world: World, row: string, value: Value): boolean
} = dual(3, (world: World, row: string, value: Value): boolean =>
  latestSent(world, row, value, (side) => O.isNone(side.refused))
)

/**
 * True when the decision of a row this tab sent is the latest of this tab's: nothing was decided of it here since (a
 * closed tab's decision beside it on its line is not this tab's).
 */
const latestHere: {
  (row: string, value: Value): (world: World) => boolean
  (world: World, row: string, value: Value): boolean
} = dual(3, (world: World, row: string, value: Value): boolean =>
  latestSent(world, row, value, (side) => side.here && O.isNone(side.refused))
)
