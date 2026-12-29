/**
 * A draft is brought to one shared import whatever becomes of each request: lost, answered into nothing, late, repeated
 * or turned away. Every choice lands at most once, in the order it was made, and is never believed settled before it is.
 *
 * Each case makes presses on a file (a column picked, a cell typed, an undo) and runs the delivery between them, each
 * run under its own list of fates. Then the server answers everything, and what it holds is compared with the record.
 * Half of the cases have a colleague in the same import, whose changes no choice may pass over without a word.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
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
import * as RowState from "@inventory/catalog-domain/Row/Row.state"

import type { ServerImport } from "../src/internal/draftDeliveryMemory.ts"
import { DeliveryServer, Fate, landLate } from "../src/internal/draftDeliveryMemory.ts"
import type { World } from "./deliveredDraft.ts"
import {
  Kept,
  colleaguePicks,
  colleagueTypes,
  decisionsIn,
  delivered,
  inputsOf,
  lostReply,
  newWorld,
  picks,
  resume,
  types,
  undoes,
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

const act = Press.match({
  Type: (typed) => Effect.asVoid(types(typed)),
  Pick: (picked) => Effect.asVoid(picks(picked)),
  Undo: () => undoes(),
  UndoAfterLostReply: Effect.fnUntraced(function* ({
    value
  }): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, World> {
    yield* resume
    yield* delivered([])
    yield* types({ field: "name", value })
    yield* delivered(lostReply)
    yield* undoes()
  }),
  KeepTheirs: () => usesTheirs,
  ColleagueTypes: (typed) => Effect.orDie(colleagueTypes(typed)),
  ColleaguePicks: (picked) => colleaguePicks(picked),
  // Only the person ends a pause, so each delivery starts with their Resume.
  Deliver: ({ answered, fates }) =>
    Effect.andThen(resume, Effect.asVoid(delivered(A.appendAll(A.replicate("Answered", answered), fates))))
})

const isKeepTheirs = Press.guards.KeepTheirs
const isColleagues = Press.isAnyOf(["ColleagueTypes", "ColleaguePicks"])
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

/**
 * The changes this device recorded straight over one of a colleague's: a later match, or a later value of the row.
 * A colleague's match that left the columns as a screen of this device showed them was no news to the person.
 */
const passedOver =
  ({
    screens,
    table
  }: {
    readonly screens: ReadonlyArray<Columns>
    readonly table: ReturnType<typeof inputsOf>["table"]
  }) =>
  (held: ServerImport): ReadonlyArray<number> => {
    const { columnsAt, rows, names } = held
    const isColleague = (change: number) => O.contains(R.get(names, String(change)), "colleague")
    const matchings = A.map(columnsAt, ({ change }, index) => ({
      change,
      isNews: isColleague(change) && !A.contains(screens, columnsOf({ held, table, first: index + 1 }))
    }))
    const decisions = A.map(R.values(rows), ({ state, under }) =>
      A.map(A.filter([...under, state], RowState.guards.Decided), ({ change }) => ({
        change,
        isNews: isColleague(change)
      }))
    )
    return A.flatMap([matchings, ...decisions], (changes) =>
      A.map(
        A.filter(A.zip(changes, A.drop(changes, 1)), ([before, after]) => before.isNews && !isColleague(after.change)),
        ([, after]) => after.change
      )
    )
  }

/** True for a choice whose command the import is known to have recorded. */
const wasRecorded = (delivery: ChoiceDelivery): boolean =>
  ChoiceDelivery.guards.Accepted(delivery)
    ? O.isSome(delivery.sent)
    : ChoiceDelivery.isAnyOf(["TakeBackOwed", "TakeBackSent", "TakenBack"])(delivery)

const isSettled = ChoiceDelivery.isAnyOf(["Accepted", "TakenBack", "Cancelled"])

/** What the device showed so far: how each screen read the columns, and the choices an Undo was asked for. */
interface Shown {
  readonly screens: ReadonlyArray<Columns>
  readonly undone: ReadonlyArray<Uuid>
}

const isUndone = ChoiceDelivery.isAnyOf(["Cancelling", "Cancelled", "TakeBackOwed", "TakeBackSent", "TakenBack"])

/** Everything that must hold between any two requests, read from the server, the record and the screens so far. */
const holds = Effect.fnUntraced(function* (shown: Ref.Ref<Shown>): Effect.fn.Return<void, never, World> {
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

  const { screens } = yield* Ref.updateAndGet(shown, (before) => ({
    screens: A.append(before.screens, matches),
    undone: A.union(before.undone, believed(isUndone))
  }))

  expect(HashMap.size(imports), "the file became one import at most").toBeLessThanOrEqual(1)
  const places = A.map(accepted, (id) => A.findFirstIndex(made, (other) => other === id))
  expect(
    imports.pipe(HashMap.values, A.fromIterable, A.flatMap(passedOver({ screens, table }))),
    "no choice passes over a colleague's change that nobody was shown"
  ).toEqual([])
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
    A.intersection(believed(ChoiceDelivery.guards.Cancelled), accepted),
    "a cancelled choice is not in the import"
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

/** One person's afternoon, checked after every press and once more when every late request has landed. */
const afternoon = Effect.fnUntraced(function* ({
  isAlone,
  presses: drawn,
  sharedFirst,
  upload
}: Afternoon): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, World> {
  const presses = A.filter(drawn, (press) => !isAlone || !isColleagues(press))
  const shown = yield* Ref.make<Shown>({ screens: [], undone: [] })
  yield* delivered(upload)
  yield* holds(shown)
  yield* Effect.when(Effect.andThen(resume, delivered([])), Effect.succeed(sharedFirst))
  yield* Effect.forEach(presses, (press) => Effect.andThen(act(press), holds(shown)), { concurrency: 1, discard: true })
  yield* resume
  const end = yield* delivered([])
  yield* holds(shown)
  const server = yield* DeliveryServer
  yield* server.change(landLate)
  yield* holds(shown)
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
  if (A.some(presses, isColleagues)) return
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
      yield* Effect.provideContext(afternoon(made), world)
    }),
    { arbitrary: { runs: 300 } }
  )
})
