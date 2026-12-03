/**
 * The draft's test world played (`draftWorld.ts`): one command run at a time, or orderings drawn from what is enabled
 * as each turn comes, and after every command the rules that a wrong result would break checked (`holds`): each
 * decision the person made is on the server, waiting, a side of a line, or named; and nothing somebody else decided
 * is ever overwritten unasked.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import { assertTrue, fail } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { over, sameDecision } from "@inventory/catalog-web/Draft/Draft.rules"
import type * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { shown } from "@inventory/catalog-web/Draft/DraftHolds.rules"

import type { Choices, Save, World } from "./draftWorld.ts"
import { Command, change, isRow, plain, regionShows, start, updateWorld } from "./draftWorld.ts"
import { runIn } from "./draftWorldCommands.ts"
import { dispatchIn, isPartOf, pending, placed, rows, saveOf } from "./draftWorldParts.ts"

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
    if (draft.confirm === "Out") return
    expect(
      [O.isNone(draft.held), O.isNone(draft.flight), draft.unsent, draft.lines, draft.confirm],
      "the import is closed, and the draft has not ended"
    ).toEqual([true, true, {}, {}, "Idle"])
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
      assertTrue(O.isNone(draft.landed), "a saved row still waits for a picture nobody asked for")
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
    then(Command.cases.SettleAll.make({ which: turn % 2 === 0 ? "First" : "Theirs" }))
    then(Command.cases.SaveAgain.make({}))
    then(Command.cases.ServerTakesSave.make({ which: "First" }))
    then(Command.cases.SaveAnswers.make({ which: "First" }))
    then(Command.cases.ServerTakesConfirm.make({}))
    then(Command.cases.ConfirmAnswers.make({}))
    // A closed import refuses what is still out.
    if (!world.current.server.open) {
      then(Command.cases.SaveRefused.make({ which: "First" }))
      then(Command.cases.ConfirmFails.make({}))
    }
    for (let left = world.current.late.length; left > 0; left -= 1) then(Command.cases.OtherAnswerArrives.make({}))
    then(Command.cases.ServerTakesRead.make({}))
    then(Command.cases.ReadArrives.make({}))
  }
}

const tos = Command.cases.Decide.fields.to.literals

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
const enabledIn: {
  (may: Play): (world: World) => ReadonlyArray<ReadonlyArray<Command>>
  (world: World, may: Play): ReadonlyArray<ReadonlyArray<Command>>
} = dual(2, (world: World, may: Play): ReadonlyArray<ReadonlyArray<Command>> => {
  const { draft } = world.current
  const reading = draft.onScreen && O.isSome(draft.held)
  const seen = regionShows(world)
  const pairs = A.flatMap(rows, (row) => A.map(tos, (to) => ({ row, to })))
  const when: {
    (commands: ReadonlyArray<Command>): (condition: boolean) => ReadonlyArray<Command>
    (condition: boolean, commands: ReadonlyArray<Command>): ReadonlyArray<Command>
  } = dual(2, (condition: boolean, commands: ReadonlyArray<Command>): ReadonlyArray<Command> =>
    condition ? commands : []
  )
  const decides = A.filter(pairs, ({ row, to }) => reading && !Eq.equals(over(seen, change(row, to)), seen))
  const others = A.filter(
    pairs,
    ({ row, to }) =>
      world.current.server.open &&
      !Eq.equals(over(world.current.server.decisions, change(row, to)), world.current.server.decisions)
  )
  const each: {
    (make: (which: "First" | "Last") => Command): (of: (save: Save) => boolean) => ReadonlyArray<Command>
    (of: (save: Save) => boolean, make: (which: "First" | "Last") => Command): ReadonlyArray<Command>
  } = dual(2, (of: (save: Save) => boolean, make: (which: "First" | "Last") => Command): ReadonlyArray<Command> =>
    A.flatMap(world.current.saves.length > 1 ? (["First", "Last"] as const) : (["Last"] as const), (which) =>
      O.exists(saveOf(world, which), of) ? [make(which)] : []
    )
  )
  const unanswered = (save: Save): boolean => O.isNone(save.answer)
  const C = Command.cases
  const kinds: ReadonlyArray<ReadonlyArray<Command>> = [
    A.map(decides, (pair): Command => C.Decide.make(pair)),
    A.map(others, (pair): Command => C.SomeoneElse.make(pair)),
    when(world.current.server.open, [C.Match.make({})]),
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
    when(!R.isEmptyReadonlyRecord(draft.unsent), [C.SaveAgain.make({})]),
    when(draft.onScreen, [C.ReturnToTab.make({})]),
    when(O.exists(world.current.read, O.isNone), [C.ServerTakesRead.make({})]),
    when(O.exists(world.current.read, O.isSome), [C.ReadArrives.make({})]),
    when(world.current.late.length < 2, [C.OtherAnswerSent.make({})]),
    when(A.isReadonlyArrayNonEmpty(world.current.late), [C.OtherAnswerArrives.make({})]),
    when(draft.onScreen, [C.Leave.make({})]),
    when(!draft.onScreen, [C.ComeBack.make({}), C.ComeBackQuickly.make({})]),
    A.flatMap(R.keys(draft.lines), (row) => {
      if (!isRow(row)) return []
      return A.map(["Theirs", "First", "Second"] as const, (which): Command => C.Settle.make({ row, which }))
    }),
    when(R.keys(draft.lines).length > 1, [C.SettleAll.make({ which: "Theirs" }), C.SettleAll.make({ which: "First" })]),
    when(may.tabs, [C.Reload.make({})]),
    may.tabs ? each(unanswered, (which) => C.SaveSignedOut.make({ which })) : [],
    may.tabs && draft.onScreen
      ? A.flatMap(pairs, (pair) =>
          A.flatMap(["No", "Refused", "Another"] as const, (beside) =>
            A.map(["Waiting", "Landed", "Refused"] as const, (as): Command => C.TakeUp.make({ ...pair, beside, as }))
          )
        )
      : [],
    when(may.tabs && O.isSome(world.current.kept) && pending(draft).length > 1, [C.Removed.make({})]),
    when(may.confirms && reading && draft.confirm === "Idle", [C.PressConfirm.make({})]),
    when(O.exists(world.current.confirm, (confirm) => O.isNone(confirm.answer)) && world.current.server.open, [
      C.ServerTakesConfirm.make({})
    ]),
    when(
      O.exists(world.current.confirm, (confirm) => O.isSome(confirm.answer)),
      [C.ConfirmAnswers.make({})]
    ),
    when(O.isSome(world.current.confirm), [C.ConfirmFails.make({})]),
    when(may.elsewhere && world.current.server.open, [C.SomeoneConfirms.make({})]),
    when(may.elsewhere && !world.current.server.open, [C.SomeoneReopens.make({})])
  ]
  return A.filter(kinds, A.isReadonlyArrayNonEmpty)
})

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
    ).toEqual([0, true, "Idle"])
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

/**
 * Draws each command from what is enabled when its turn comes, then checks the whole ordering. A failure is thrown
 * under its shortest ordering, as words, with what did not hold.
 */
const playIn: {
  (may: Play): (choices: Choices) => void
  (choices: Choices, may: Play): void
} = dual(2, (choices: Choices, may: Play): void => {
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
})

/** What one event does to the world: the draft steps, and the world does what it asks. */
export const dispatch: {
  (event: DraftState.Message): (world: World) => void
  (world: World, event: DraftState.Message): void
} = dual(2, dispatchIn)

/** One command played in the world, then everything that must hold checked. */
export const run: {
  (command: Command): (world: World) => void
  (world: World, command: Command): void
} = dual(2, runIn)

/** One generated ordering played and checked; a failure is thrown under its shortest ordering. */
export const play: {
  (may: Play): (choices: Choices) => void
  (choices: Choices, may: Play): void
} = dual(2, playIn)
