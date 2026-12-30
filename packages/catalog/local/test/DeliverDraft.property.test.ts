/**
 * A draft is brought to one shared import whatever becomes of each request: lost, answered into nothing, late, repeated
 * or turned away. Every choice lands at most once, in the order it was made, and is never believed settled before it is.
 *
 * Each case makes presses on a file (a column picked, a cell typed, an undo) and runs the delivery between them, each
 * run under its own list of fates. Then the server answers everything, and what it holds is compared with the record.
 * Half of the cases have a colleague in the same import, whose changes no choice may pass over without a word. They
 * type, match, decide in groups, take groups back, confirm and open the import again, and its history may be cut.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { DatabaseFailure } from "@beep/pglite/Database"

import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { confirmBlock } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { choicesAt } from "@inventory/catalog-domain/Draft/ReviewChoices.rules"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import * as RowState from "@inventory/catalog-domain/Row/Row.state"

import type { DeliveryRun } from "../src/internal/deliverDraft.ts"
import type { ServerImport } from "../src/internal/draftDeliveryMemory.ts"
import { DeliveryServer, Fate, landLate } from "../src/internal/draftDeliveryMemory.ts"
import type { World } from "./deliveredDraft.ts"
import {
  Kept,
  colleagueGroups,
  colleaguePicks,
  colleagueTypes,
  colleagueUndoes,
  colleagueUngroups,
  confirmedAndReopened,
  decisionsIn,
  delivered,
  historyCut,
  inputsOf,
  lostReply,
  newWorld,
  picks,
  resume,
  types,
  undoes,
  usesMine,
  usesTheirs
} from "./deliveredDraft.ts"

const Press = S.Union([
  S.TaggedStruct("Type", {
    // literal-case: These are field keys as the import reads them.
    field: S.Literals(["name", "quantityOnHand", "unitCost"]),
    // literal-case: These are texts a person types in a cell.
    value: S.Literals(["12", "40", "3845"])
  }),
  S.TaggedStruct("Pick", {
    // literal-case: These are field keys as the import reads them.
    field: S.Literals(["description", "name", "reorderPoint"]),
    column: S.OptionFromNullOr(S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })))
  }),
  S.TaggedStruct("Undo", {}),
  // The import records the value, the answer is lost, and then the person undoes it. Drawn fates seldom line up so.
  S.TaggedStruct("UndoAfterLostReply", {
    // literal-case: These are texts a person types in a cell.
    value: S.Literals(["12", "40", "3845"])
  }),
  S.TaggedStruct("KeepTheirs", {}),
  S.TaggedStruct("UseMine", {}),
  // The answered requests come first, so that the faults reach a choice and not only the read before it.
  S.TaggedStruct("Deliver", {
    answered: S.Int.check(S.isBetween({ minimum: 0, maximum: 4 })),
    fates: S.Array(Fate).check(S.isMinLength(1), S.isMaxLength(3))
  }),
  S.TaggedStruct("ColleagueTypes", {
    // literal-case: These are field keys as the import reads them.
    field: S.Literals(["name", "quantityOnHand", "unitCost"]),
    // literal-case: These are texts a person types in a cell.
    value: S.Literals(["7", "12", "40"])
  }),
  S.TaggedStruct("ColleaguePicks", {
    // literal-case: These are field keys as the import reads them.
    field: S.Literals(["description", "name", "reorderPoint"]),
    column: S.OptionFromNullOr(S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })))
  }),
  S.TaggedStruct("ColleagueLeavesOut", {}),
  S.TaggedStruct("ColleagueUngroups", {}),
  S.TaggedStruct("ColleagueUndoes", {}),
  S.TaggedStruct("ConfirmAndReopen", {}),
  S.TaggedStruct("CutHistory", {}),
  // A colleague changes the cell again before the person's own equal value is sent, which goes out on an old read.
  S.TaggedStruct("SameValueOnAnOldRead", {
    // literal-case: These are texts a person types in a cell.
    value: S.Literals(["12", "40"])
  }),
  // Two values on one row meet a colleague's decision that agrees with the first, and then a match elsewhere.
  S.TaggedStruct("EqualBeforeAnother", {
    // literal-case: These are texts a person types in a cell.
    value: S.Literals(["12", "40"]),
    column: S.OptionFromNullOr(S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })))
  }),
  // The person's value goes over a colleague's, is recorded with its answer lost, and is undone.
  S.TaggedStruct("UndoOverTheirs", {
    // literal-case: These are texts a person types in a cell.
    value: S.Literals(["12", "40"])
  })
]).pipe(S.toTaggedUnion("_tag"))
type Press = typeof Press.Type

/** What becomes of the file's own requests, whether it got through before the first press, and the presses. */
const Afternoon = {
  sharedFirst: Arbitrary.schema(S.Boolean),
  isAlone: Arbitrary.schema(S.Boolean),
  upload: Arbitrary.schema(S.Array(Fate).check(S.isMaxLength(6))),
  presses: Arbitrary.schema(S.Array(Press).check(S.isMinLength(5), S.isMaxLength(14)))
}
interface Afternoon {
  readonly sharedFirst: boolean
  readonly isAlone: boolean
  readonly upload: ReadonlyArray<Fate>
  readonly presses: ReadonlyArray<Press>
}

/** What the device showed so far: how each screen read the columns, and what the person was asked and answered. */
interface Shown {
  readonly screens: ReadonlyArray<Columns>
  readonly undone: ReadonlyArray<Uuid>
  /** The import's last change when the holds on the screen were worked out, and when one was last let pass. */
  readonly delivered: number
  readonly seen: number
  /** How often the person chose their own value on a hold. */
  readonly passes: number
}

type Case = World | Seen

interface SeenShape {
  readonly shown: Ref.Ref<Shown>
}

class Seen extends Context.Service<Seen, SeenShape>()(
  "@inventory/catalog-local/test/DeliverDraft.property.test/Seen"
) {}

/** The import's last change, 0 before the file is shared. */
const lastChange = Effect.fnUntraced(function* (): Effect.fn.Return<number, never, World> {
  const server = yield* DeliveryServer
  const { imports } = yield* server.state
  return HashMap.reduce(imports, 0, (newest, { changes }) => Math.max(newest, changes))
})

const delivers = Effect.fnUntraced(function* (
  fates: ReadonlyArray<Fate>
): Effect.fn.Return<DeliveryRun, DatabaseFailure | S.SchemaError, Case> {
  const run = yield* delivered(fates)
  const change = yield* lastChange()
  const { shown } = yield* Seen
  yield* Ref.update(shown, (before) => ({ ...before, delivered: change }))
  return run
})

/** The person chooses their own value over whatever the last run showed them. */
const letsPass = Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Case> {
  const { shown } = yield* Seen
  yield* Ref.update(shown, (before) => ({ ...before, seen: before.delivered, passes: before.passes + 1 }))
  yield* usesMine
})

const act = Press.match({
  Type: (typed) => Effect.asVoid(types(typed)),
  Pick: (picked) => Effect.asVoid(picks(picked)),
  Undo: () => undoes(),
  UndoAfterLostReply: Effect.fnUntraced(function* ({
    value
  }): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Case> {
    yield* resume
    yield* delivers([])
    yield* types({ field: "name", value })
    yield* delivers(lostReply)
    yield* undoes()
  }),
  KeepTheirs: () => usesTheirs,
  UseMine: () => letsPass(),
  ColleagueTypes: (typed) => Effect.orDie(colleagueTypes(typed)),
  ColleaguePicks: (picked) => colleaguePicks(picked),
  ColleagueLeavesOut: () => colleagueGroups(Patch.cases.LeaveOut.make({})),
  ColleagueUngroups: () => colleagueUngroups,
  ColleagueUndoes: () => colleagueUndoes,
  ConfirmAndReopen: () => confirmedAndReopened,
  CutHistory: () => historyCut,
  SameValueOnAnOldRead: Effect.fnUntraced(function* ({
    value
  }): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Case> {
    yield* resume
    yield* delivers([])
    yield* colleagueTypes({ field: "name", value }).pipe(Effect.orDie)
    yield* types({ field: "name", value })
    yield* colleagueTypes({ field: "name", value: "7" }).pipe(Effect.orDie)
    yield* delivers(["Behind"])
  }),
  EqualBeforeAnother: Effect.fnUntraced(function* ({
    value,
    column
  }): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Case> {
    yield* resume
    yield* delivers([])
    yield* types({ field: "quantityOnHand", value })
    yield* types({ field: "name", value })
    yield* colleagueTypes({ field: "name", value: "Oak" }).pipe(Effect.orDie)
    yield* colleagueTypes({ field: "quantityOnHand", value }).pipe(Effect.orDie)
    yield* colleaguePicks({ field: "description", column })
    yield* delivers([])
  }),
  UndoOverTheirs: Effect.fnUntraced(function* ({
    value
  }): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Case> {
    yield* resume
    yield* delivers([])
    yield* types({ field: "name", value })
    yield* colleagueTypes({ field: "name", value: "7" }).pipe(Effect.orDie)
    yield* delivers([])
    yield* letsPass()
    yield* delivers(lostReply)
    yield* undoes()
  }),
  // Only the person ends a pause, so each delivery starts with their Resume.
  Deliver: ({ answered, fates }) =>
    Effect.andThen(resume, Effect.asVoid(delivers(A.appendAll(A.replicate("Answered", answered), fates))))
})

const isKeepTheirs = Press.guards.KeepTheirs
const isColleagues = Press.isAnyOf([
  "ColleagueTypes",
  "ColleaguePicks",
  "ColleagueLeavesOut",
  "ColleagueUngroups",
  "ColleagueUndoes",
  "ConfirmAndReopen",
  "CutHistory",
  "SameValueOnAnOldRead",
  "EqualBeforeAnother",
  "UndoOverTheirs"
])
const sameCommand = S.toEquivalence(FrozenCommand)

type Columns = ReturnType<typeof matchColumns>

/** The columns a file reads after its first matchings, as a screen shows them. */
const columnsOf = ({
  held,
  table,
  first
}: {
  readonly held: ServerImport
  readonly table: ReturnType<typeof inputsOf>["table"]
  readonly first: number
}): Columns =>
  matchColumns({
    table,
    choices: choicesAt({ head: StagedHead.make(held.start.head), columnsAt: A.take(held.columnsAt, first) })
  })

const byChange = Order.mapInput(Order.Number, ({ change }: { readonly change: number }) => change)

/** One change of the import, with the decision it made of a row if it is one. */
interface Recorded {
  readonly change: number
  readonly flags: O.Option<string>
  /** Whether it holds a colleague's decision that the person was not shown. */
  readonly isNews: boolean
}

/** True for a decision that leaves the row as the one before it did. */
const isSame = ({ before, after }: { readonly before: Recorded; readonly after: Recorded }): boolean =>
  O.exists(before.flags, (flags) => O.contains(after.flags, flags))

/** The changes with their news carried on: a decision recorded again as it was is still nothing the person has seen. */
const stillNews = (changes: ReadonlyArray<Recorded>): ReadonlyArray<Recorded> =>
  A.reduce(changes, A.empty<Recorded>(), (told, after) => {
    const isAgain = O.exists(A.last(told), (before) => before.isNews && isSame({ before, after }))
    return A.append(told, { ...after, isNews: after.isNews || isAgain })
  })

/**
 * The changes this device recorded straight over one of a colleague's: a later match, or a later value of the row.
 * A colleague's match that left the columns as a screen of this device showed them was no news to the person, and
 * neither was anything up to the change they last let a choice pass over. A value that says the same takes nothing away.
 */
const passedOver =
  ({
    screens,
    seen,
    table
  }: {
    readonly screens: ReadonlyArray<Columns>
    readonly seen: number
    readonly table: ReturnType<typeof inputsOf>["table"]
  }) =>
  (held: ServerImport): ReadonlyArray<number> => {
    const { columnsAt, groups, rows, names } = held
    const isColleague = (change: number) => O.contains(R.get(names, String(change)), "colleague")
    const isUnseen = (change: number) => isColleague(change) && change > seen
    const matchings = A.map(columnsAt, ({ change }, index) => ({
      change,
      flags: O.none<string>(),
      isNews: isUnseen(change) && !A.contains(screens, columnsOf({ held, table, first: index + 1 }))
    }))
    const grouped = A.map(groups, ({ change }) => ({ change, flags: O.none<string>(), isNews: isUnseen(change) }))
    const decisions = A.map(R.values(rows), ({ state, under }) =>
      A.sort(
        A.appendAll(
          A.map(A.filter([...under, state], RowState.guards.Decided), ({ change, flags }) => ({
            change,
            flags: O.some(flags),
            isNews: isUnseen(change)
          })),
          grouped
        ),
        byChange
      )
    )
    return A.flatMap([matchings, ...A.map(decisions, stillNews)], (changes) =>
      A.map(
        A.filter(
          A.zip(changes, A.drop(changes, 1)),
          ([before, after]) => before.isNews && !isColleague(after.change) && !isSame({ before, after })
        ),
        ([, after]) => after.change
      )
    )
  }

/** True for a choice the import is known to have accepted, whatever it recorded. */
const wasRecorded = (delivery: ChoiceDelivery): boolean =>
  ChoiceDelivery.guards.Dropped(delivery)
    ? O.isSome(delivery.recorded)
    : ChoiceDelivery.isAnyOf(["Accepted", "TakeBackOwed", "TakeBackSent", "TakenBack"])(delivery)

/** True for a choice the import never had and never will. */
const isKeptOut = (delivery: ChoiceDelivery): boolean =>
  ChoiceDelivery.guards.Cancelled(delivery) || (ChoiceDelivery.guards.Dropped(delivery) && O.isNone(delivery.recorded))

const isSettled = ChoiceDelivery.isAnyOf(["Accepted", "TakenBack", "Cancelled", "Dropped"])

/** The values a take-back of this device wrote over other ones, which is not how the import puts back what was there. */
const writtenBack =
  (made: ReadonlyArray<Uuid>) =>
  ({ rows, names }: ServerImport): ReadonlyArray<number> =>
    A.flatMap(R.values(rows), ({ state, under }) => {
      const decided = A.filter([...under, state], RowState.guards.Decided)
      return A.map(
        A.filter(
          A.zip(decided, A.drop(decided, 1)),
          ([before, after]) =>
            before.flags !== after.flags &&
            !O.contains(R.get(names, String(after.change)), "colleague") &&
            !A.some(made, (id) => id === after.step)
        ),
        ([, after]) => after.change
      )
    })

const isUndone = ChoiceDelivery.isAnyOf(["Cancelling", "Cancelled", "TakeBackOwed", "TakeBackSent", "TakenBack"])

/** Everything that must hold between any two requests, read from the server, the record and the screens so far. */
const holds = Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Case> {
  const { shown } = yield* Seen
  const server = yield* DeliveryServer
  const { imports, accepted: taken, heard } = yield* server.state
  const device = yield* Kept
  const kept = yield* device.kept
  const { draft, intents } = kept
  const { table, matches } = inputsOf(kept)
  const made = A.map(intents, ({ id }) => id)
  // A take-back is accepted under a step of its own.
  const accepted = A.intersection(taken, made)
  const believed = (is: (delivery: ChoiceDelivery) => boolean) =>
    A.map(
      A.filter(draft.choices, ({ delivery }) => is(delivery)),
      ({ id }) => id
    )

  const { passes, screens, seen } = yield* Ref.updateAndGet(shown, (before) => ({
    ...before,
    screens: A.append(before.screens, matches),
    undone: A.union(before.undone, believed(isUndone))
  }))

  expect(HashMap.size(imports), "the file became one import at most").toBeLessThanOrEqual(1)
  const places = A.map(accepted, (id) => A.findFirstIndex(made, (other) => other === id))
  expect(
    imports.pipe(HashMap.values, A.fromIterable, A.flatMap(passedOver({ screens, seen, table }))),
    "no choice passes over a colleague's change that nobody was shown"
  ).toEqual([])
  expect(
    imports.pipe(HashMap.values, A.fromIterable, A.flatMap(writtenBack(made)), A.length),
    "a take-back writes a value only once the person chose it"
  ).toBeLessThanOrEqual(passes)
  expect(places, "choices land once each, in the order they were made").toEqual(
    A.dedupe(A.sort(places, O.makeOrder(Order.Number)))
  )
  const strays = A.filter(heard, ({ step, sent }) =>
    A.some(heard, (other) => other.step === step && !sameCommand(other.sent, sent))
  )
  expect(strays, "every copy of a choice is the command first sent").toEqual([])
  expect(
    A.difference(believed(wasRecorded), accepted),
    "a choice that was sent is accepted, or taken back, only when the import had it"
  ).toEqual([])
  expect(
    A.intersection(believed(isKeptOut), accepted),
    "a cancelled choice, or one a confirm dropped, is not in the import"
  ).toEqual([])
  expect(
    A.intersection(
      believed(ChoiceDelivery.guards.Unsent),
      A.map(heard, ({ step }) => step)
    ),
    "an unsent choice never reached the server"
  ).toEqual([])
  const unresolved = A.filter(draft.choices, ({ delivery }) => !isSettled(delivery))
  expect(O.isSome(confirmBlock(draft)), "Confirm waits for every choice").toBe(A.isReadonlyArrayNonEmpty(unresolved))
  expect(
    A.isReadonlyArrayNonEmpty(unresolved) ? accepted : believed(wasRecorded),
    "an open Confirm counts what the import has"
  ).toEqual(accepted)
})

const hasRefused = Effect.fnUntraced(function* (): Effect.fn.Return<boolean, never, World> {
  const device = yield* Kept
  const { draft } = yield* device.kept
  return A.some(draft.choices, ({ delivery }) => ChoiceDelivery.guards.Refused(delivery))
})

/** The person answers every hold with their own value, and undoes what the import refused, until nothing waits. */
const settlesAll = Effect.fnUntraced(function* (
  presses: number
): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Case> {
  // Each choice may be shown, refused, undone and shown again before it is settled.
  yield* Effect.forEach(
    A.range(0, 4 * presses + 4),
    () =>
      letsPass().pipe(
        Effect.andThen(Effect.when(undoes(), hasRefused())),
        Effect.andThen(resume),
        Effect.andThen(delivers([]))
      ),
    { concurrency: 1, discard: true }
  )
  const device = yield* Kept
  const { draft } = yield* device.kept
  expect(confirmBlock(draft), "Confirm opens once the person has answered everything").toEqual(O.none())
})

/** One person's afternoon, checked after every press and once more when every late request has landed. */
const afternoon = Effect.fnUntraced(function* ({
  isAlone,
  presses: drawn,
  sharedFirst,
  upload
}: Afternoon): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Case> {
  const presses = A.filter(drawn, (press) => !isAlone || !isColleagues(press))
  const { shown } = yield* Seen
  yield* delivers(upload)
  yield* holds()
  yield* Effect.when(Effect.andThen(resume, delivers([])), Effect.succeed(sharedFirst))
  yield* Effect.forEach(presses, (press) => Effect.andThen(act(press), holds()), { concurrency: 1, discard: true })
  yield* resume
  const end = yield* delivers([])
  yield* holds()
  const server = yield* DeliveryServer
  yield* server.change(landLate)
  yield* holds()
  const { imports } = yield* server.state
  expect(HashMap.size(imports)).toBe(1)
  const device = yield* Kept
  const kept = yield* device.kept

  // Only the person's own pick, on a hold behind a colleague's change, leaves a recorded choice in after its Undo.
  const { undone } = yield* Ref.get(shown)
  const stays = A.filter(kept.draft.choices, ({ delivery }) => ChoiceDelivery.guards.Accepted(delivery))
  const mayKeep = A.some(presses, isColleagues) && A.some(presses, isKeepTheirs)
  const dropped = mayKeep
    ? []
    : A.intersection(
        undone,
        A.map(stays, ({ id }) => id)
      )
  expect(dropped, "an Undo is never forgotten").toEqual([])

  // A colleague's change may hold a choice, or stand beside the device's own. Nothing else keeps one back.
  if (A.some(presses, isColleagues)) {
    yield* settlesAll(A.length(presses))
    return yield* holds()
  }
  expect(end).toEqual({ kind: "Rested", why: "Settled" })
  const { table, matches, decisions } = inputsOf(kept)
  const shared = imports.pipe(
    HashMap.values,
    A.fromIterable,
    A.map((held) => ({
      columns: columnsOf({ held, table, first: A.length(held.columnsAt) }),
      decisions: decisionsIn(held)
    }))
  )
  expect(shared, "the import reads as the device did").toEqual([{ columns: matches, decisions }])
})

describe("a draft on its way to the shared import", () => {
  // Breaks when a step is sent before it is saved, a command is built again for a resend, a later choice passes an
  // earlier one, or an answer that proves nothing settles a choice. Also when an Undo is lost because the choice had
  // been recorded, when a colleague's change is passed over in silence, or when the device reads a picked column
  // otherwise than the import.
  it.effect.prop(
    "becomes one import with each choice at most once and in order, whatever becomes of the requests",
    Afternoon,
    Effect.fnUntraced(function* (made): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Scope.Scope> {
      const world = yield* newWorld
      const shown = yield* Ref.make<Shown>({ screens: [], undone: [], delivered: 0, seen: 0, passes: 0 })
      yield* Effect.provideContext(afternoon(made), Context.add(world, Seen, Seen.of({ shown })))
    }),
    { arbitrary: { runs: 300 } }
  )
})
