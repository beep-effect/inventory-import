/**
 * A draft is brought to one shared import whatever becomes of each request: lost, answered into nothing, late, repeated
 * or turned away. Every choice lands at most once, in the order it was made, and is never believed settled before it is.
 *
 * Each case makes presses on a file (a column picked, a cell typed, an undo) and runs the delivery between them, each
 * run under its own list of fates. Then the server answers everything, and what it holds is compared with the record.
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
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { DatabaseFailure } from "@beep/pglite/Database"

import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { confirmBlock } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { choicesAt } from "@inventory/catalog-domain/Draft/ReviewChoices.rules"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"

import { DeliveryServer, Fate, landLate } from "../src/internal/draftDeliveryMemory.ts"
import type { World } from "./deliveredDraft.ts"
import { Kept, delivered, inputsOf, newWorld, picks, resume, types, undoes } from "./deliveredDraft.ts"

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
  // The answered requests come first, so that the faults reach a choice and not only the read before it.
  S.TaggedStruct("Deliver", {
    answered: S.Int.check(S.isBetween({ minimum: 0, maximum: 4 })),
    fates: S.Array(Fate).check(S.isMinLength(1), S.isMaxLength(3))
  })
]).pipe(S.toTaggedUnion("_tag"))
type Press = typeof Press.Type

/** What becomes of the file's own requests, whether it got through before the first press, and the presses. */
const Afternoon = {
  sharedFirst: Arbitrary.schema(S.Boolean),
  upload: Arbitrary.schema(S.Array(Fate).check(S.isMaxLength(6))),
  presses: Arbitrary.schema(S.Array(Press).check(S.isMinLength(5), S.isMaxLength(14)))
}
interface Afternoon {
  readonly sharedFirst: boolean
  readonly upload: ReadonlyArray<Fate>
  readonly presses: ReadonlyArray<Press>
}

const act = Press.match({
  Type: (typed) => Effect.asVoid(types(typed)),
  Pick: (picked) => Effect.asVoid(picks(picked)),
  Undo: () => undoes(),
  // Only the person ends a pause, so each delivery starts with their Resume.
  Deliver: ({ answered, fates }) =>
    Effect.andThen(resume, Effect.asVoid(delivered(A.appendAll(A.replicate("Answered", answered), fates))))
})

const sameCommand = S.toEquivalence(FrozenCommand)

/** Everything that must hold between any two requests, read from the server and from the record. */
const holds = Effect.fnUntraced(function* (): Effect.fn.Return<void, never, World> {
  const server = yield* DeliveryServer
  const { imports, accepted, heard } = yield* server.state
  const device = yield* Kept
  const { draft, intents } = yield* device.kept
  const made = A.map(intents, ({ id }) => id)
  const believed = (is: (delivery: ChoiceDelivery) => boolean) =>
    A.map(
      A.filter(draft.choices, ({ delivery }) => is(delivery)),
      ({ id }) => id
    )

  expect(HashMap.size(imports), "the file became one import at most").toBeLessThanOrEqual(1)
  const places = A.map(accepted, (id) => A.findFirstIndex(made, (other) => other === id))
  expect(places, "choices land once each, in the order they were made").toEqual(
    A.dedupe(A.sort(places, O.makeOrder(Order.Number)))
  )
  const strays = A.filter(heard, ({ step, sent }) =>
    A.some(heard, (other) => other.step === step && !sameCommand(other.sent, sent))
  )
  expect(strays, "every copy of a choice is the command first sent").toEqual([])
  expect(
    A.difference(believed(ChoiceDelivery.guards.Accepted), accepted),
    "a choice is accepted only when the import has it"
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
  const unresolved = A.filter(
    draft.choices,
    ({ delivery }) => !ChoiceDelivery.guards.Accepted(delivery) && !ChoiceDelivery.guards.Cancelled(delivery)
  )
  expect(O.isSome(confirmBlock(draft)), "Confirm waits for every choice").toBe(A.isReadonlyArrayNonEmpty(unresolved))
  expect(
    A.isReadonlyArrayNonEmpty(unresolved) ? accepted : believed(ChoiceDelivery.guards.Accepted),
    "an open Confirm counts what the import has"
  ).toEqual(accepted)
})

/** One person's afternoon, checked after every press and once more when every late request has landed. */
const afternoon = Effect.fnUntraced(function* ({
  presses,
  sharedFirst,
  upload
}: Afternoon): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, World> {
  yield* delivered(upload)
  yield* holds()
  yield* Effect.when(Effect.andThen(resume, delivered([])), Effect.succeed(sharedFirst))
  yield* Effect.forEach(presses, (press) => Effect.andThen(act(press), holds()), { concurrency: 1, discard: true })
  yield* resume
  const end = yield* delivered([])
  yield* holds()
  const server = yield* DeliveryServer
  yield* server.change(landLate)
  yield* holds()
  const { imports, accepted } = yield* server.state
  expect(HashMap.size(imports)).toBe(1)

  // A choice typed over one that was then undone may find the cell changed. Nothing else keeps one back.
  if (A.some(presses, Press.guards.Undo)) return
  const device = yield* Kept
  const kept = yield* device.kept
  expect(end).toEqual({ kind: "Rested", why: "Settled" })
  expect(accepted).toEqual(A.map(kept.intents, ({ id }) => id))
  const { table, matches, decisions } = inputsOf(kept)
  const shared = imports.pipe(
    HashMap.values,
    A.fromIterable,
    A.map(({ start, columnsAt, rows }) => ({
      columns: matchColumns({ table, choices: choicesAt({ head: StagedHead.make(start.head), columnsAt }) }),
      decisions: R.map(rows, ({ decision }) => decision)
    }))
  )
  expect(shared, "the import reads as the device did").toEqual([{ columns: matches, decisions }])
})

describe("a draft on its way to the shared import", () => {
  // Breaks when a step is sent before it is saved, a command is built again for a resend, a later choice passes an
  // earlier one, or an answer that proves nothing settles a choice. Also when the device reads a picked column otherwise than the import.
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
