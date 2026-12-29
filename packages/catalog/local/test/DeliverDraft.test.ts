/**
 * What the delivery does in the cases a person can meet: a reply lost at each request, a colleague who was there first,
 * a role that is too low, a session that ended and an import that is confirmed or gone.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import type { DatabaseFailure } from "@beep/pglite/Database"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { editBuild } from "@inventory/catalog-domain/Delivery/ChoiceCommand.rules"
import { confirmBlock, takeBackAnswered } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { paused as pausing } from "@inventory/catalog-domain/Delivery/DraftSharing.rules"
import type { CancelAnswer } from "@inventory/catalog-domain/Delivery/values/CancelAnswer.value"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { ChoiceCommand, FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { SendAnswer } from "@inventory/catalog-domain/Delivery/values/SendAnswer.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { ImportReviewRead } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import { columnRead } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { NotYourStep } from "@inventory/catalog-domain/Review/Review.rejection"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { Part } from "@inventory/catalog-domain/Review/values/Part.value"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { Source } from "@inventory/catalog-local/Draft"

import { DeliveryRun } from "../src/internal/deliverDraft.ts"
import type { DeliveryStopped, DraftDeliveryShape, FileNotTaken } from "../src/internal/draftDelivery.ts"
import { DraftDelivery } from "../src/internal/draftDelivery.ts"
import type { Fate } from "../src/internal/draftDeliveryMemory.ts"
import { DeliveryServer, landLate } from "../src/internal/draftDeliveryMemory.ts"
import type { World } from "./deliveredDraft.ts"
import {
  Kept,
  colleague,
  colleagueDecides,
  colleaguePicks,
  colleagueTypes,
  colleagueUndoes,
  decisionsIn,
  delivered,
  lostReply,
  newRequest,
  newWorld,
  onDraft,
  picks,
  resume,
  row,
  types,
  undoes,
  usesMine,
  usesTheirs
} from "./deliveredDraft.ts"

type Failure = DatabaseFailure | S.SchemaError

/** Runs one case in a world of its own. */
const alone = Effect.fnUntraced(function* (
  body: Effect.Effect<void, Failure, World>
): Effect.fn.Return<void, Failure, Scope.Scope> {
  const world = yield* newWorld
  yield* Effect.provideContext(body, world)
})

const reads = (expected: unknown) => (actual: unknown) => {
  expect(actual).toEqual(expected)
}

const settled = { kind: "Rested", why: "Settled" }

const choicesOfDraft = Effect.fnUntraced(function* (): Effect.fn.Return<SharedDraft["choices"], never, World> {
  const device = yield* Kept
  const { draft } = yield* device.kept
  return draft.choices
})

/** Runs the delivery and answers why it was held, or how else it ended. */
const heldFor = Effect.fnUntraced(function* (): Effect.fn.Return<unknown, Failure, World> {
  const run = yield* delivered([])
  if (!DeliveryRun.guards.Held(run)) return run
  const choices = yield* choicesOfDraft()
  const saved = A.flatMap(choices, ({ delivery }) =>
    ChoiceDelivery.isAnyOf(["Unsent", "TakeBackOwed"])(delivery) ? O.toArray(delivery.held) : []
  )
  expect(saved, "the reason is saved with the choice").toEqual([run.hold])
  return run.hold.why
})

/** What a row's decision is once these values were typed in it. */
const typed = (edits: RowDecision["edits"]) => O.some(RowDecision.make(Struct.assign(RowDecision.empty, { edits })))

const blocked = Effect.fnUntraced(function* (): Effect.fn.Return<unknown, never, World> {
  const device = yield* Kept
  const { draft } = yield* device.kept
  return confirmBlock(draft)
})

/** What a field reads in the import. */
const columnIn = Effect.fnUntraced(function* (field: Field): Effect.fn.Return<unknown, never, World> {
  const server = yield* DeliveryServer
  const { imports } = yield* server.state
  return imports.pipe(
    HashMap.values,
    A.fromIterable,
    A.map(({ columnsAt }) =>
      O.flatMap(A.last(columnsAt), ({ columns }) => columnRead(columns, { field, columnCount: 6 }))
    )
  )
})

const kinds = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>, never, World> {
  const choices = yield* choicesOfDraft()
  return A.map(choices, ({ delivery }) => delivery.kind)
})

const accepted = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<Uuid>, never, World> {
  const server = yield* DeliveryServer
  const state = yield* server.state
  return state.accepted
})

const edited = Effect.fnUntraced(function* (): Effect.fn.Return<unknown, never, World> {
  const server = yield* DeliveryServer
  const { imports } = yield* server.state
  return imports.pipe(
    HashMap.values,
    A.fromIterable,
    A.map((held) => R.map(decisionsIn(held), ({ edits }) => edits))
  )
})

describe("a run whose request goes wrong", () => {
  const faults: ReadonlyArray<Fate> = ["LostRequest", "LostReply", "Late", "Repeated", "SessionEnded", "NotPermitted"]
  const requests = ["begin", "piece", "finish", "first read", "first choice", "second read", "second choice"]
  const cases = A.flatMap(requests, (request, answered) => A.map(faults, (fate) => ({ request, answered, fate })))

  // Breaks when any one answer is needed for the next run to go on where this one ended.
  it.effect.each(cases)("$fate at the $request: the next run ends it", ({ answered, fate }) =>
    alone(
      Effect.gen(function* () {
        const first = yield* types({ field: "name", value: "Walnut" })
        const second = yield* types({ field: "unitCost", value: "40" })
        yield* delivered([...A.take(A.replicate("Answered" as const, 8), answered), fate])
        yield* resume
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        const server = yield* DeliveryServer
        yield* server.change(landLate)
        yield* accepted().pipe(Effect.map(reads([first, second])))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Walnut", unitCost: "40" } }])))
      })
    )
  )
})

describe("a run that has to stop", () => {
  // Breaks when a refused role settles a choice, or sharing starts again by itself.
  it.effect("pauses when the role is too low, until the person resumes", () =>
    alone(
      Effect.gen(function* () {
        yield* types({ field: "name", value: "Walnut" })
        const paused = { kind: "Rested", why: "Paused" }
        yield* delivered(["Answered", "Answered", "Answered", "Answered", "NotPermitted"]).pipe(
          Effect.map(reads(paused))
        )
        yield* kinds().pipe(Effect.map(reads(["Sent"])))
        yield* delivered([]).pipe(Effect.map(reads(paused)))
        yield* resume
        yield* delivered([]).pipe(Effect.map(reads(settled)))
      })
    )
  )

  // Breaks when an ended session pauses the sharing or loses the key.
  it.effect("keeps everything when the session ended, and goes on at the next run", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered(["LostReply"]).pipe(Effect.map(reads({ kind: "Stopped", why: "NoAnswer" })))
        yield* delivered(["SessionEnded"]).pipe(Effect.map(reads({ kind: "Stopped", why: "SessionEnded" })))
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        const server = yield* DeliveryServer
        const { attempts } = yield* server.state
        expect(HashMap.size(attempts)).toBe(1)
      })
    )
  )

  // Breaks when an import nobody finds is taken as proof that a choice was not recorded.
  it.effect("settles nothing when the import is not found", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        const server = yield* DeliveryServer
        yield* server.change((state) => ({ ...state, imports: HashMap.empty() }))
        yield* delivered([]).pipe(Effect.map(reads({ kind: "Stopped", why: "NotFound" })))
        yield* kinds().pipe(Effect.map(reads(["Unsent"])))
      })
    )
  )
})

describe("a second value in the same row", () => {
  // Breaks when the read does not have to hold the choice accepted before, or the command carries only its own cell.
  it.effect("builds on the first, even from a read as old as it may be", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* types({ field: "unitCost", value: "40" })
        yield* types({ field: "unitCost", value: "41" })
        const behind: ReadonlyArray<Fate> = ["Behind", "Answered"]
        yield* delivered([...behind, ...behind, ...behind]).pipe(Effect.map(reads(settled)))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Walnut", unitCost: "41" } }])))
      })
    )
  )
})

const theirs = O.some("colleague")

describe("a colleague who was there first", () => {
  // Breaks when a value typed on the device replaces a colleague's without a word.
  it.effect("holds a value whose cell reads otherwise now, and everything after it", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* types({ field: "unitCost", value: "40" })
        yield* colleagueTypes({ field: "name", value: "Birch" })
        const decision = typed({ name: "Birch" })
        yield* heldFor().pipe(
          Effect.map(reads({ kind: "RowDecided", mine: "Walnut", reads: O.some("Birch"), by: theirs, decision }))
        )
        yield* kinds().pipe(Effect.map(reads(["Unsent", "Unsent"])))
        yield* accepted().pipe(Effect.map(reads([])))
        yield* blocked().pipe(Effect.map(reads(O.some({ waiting: 1, held: 1, uncertain: 0, refused: 0 }))))
      })
    )
  )

  // Breaks when a row's whole decision is sent over a colleague's cell that the person never saw.
  it.effect("holds a value whose row has a colleague's value in another cell, and keeps both once it is seen", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* colleagueTypes({ field: "unitCost", value: "7" })
        const decision = typed({ unitCost: "7" })
        yield* heldFor().pipe(
          Effect.map(reads({ kind: "RowDecided", mine: "Walnut", reads: O.some("Oak"), by: theirs, decision }))
        )
        yield* edited().pipe(Effect.map(reads([{ [row]: { unitCost: "7" } }])))
        yield* usesMine
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Walnut", unitCost: "7" } }])))
      })
    )
  )

  // Breaks when "Use mine" lets a choice pass everything instead of only what was on the screen.
  it.effect("holds a value again when a colleague changes the row after Use mine", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* colleagueTypes({ field: "unitCost", value: "7" })
        yield* heldFor()
        yield* usesMine
        yield* colleagueTypes({ field: "quantityOnHand", value: "5" })
        const decision = typed({ unitCost: "7", quantityOnHand: "5" })
        yield* heldFor().pipe(
          Effect.map(reads({ kind: "RowDecided", mine: "Walnut", reads: O.some("Oak"), by: theirs, decision }))
        )
        yield* usesMine
        // The undo leaves the cell reading what it read, so only the row's history tells it.
        yield* colleagueUndoes
        yield* heldFor().pipe(
          Effect.map(
            reads({
              kind: "RowDecided",
              mine: "Walnut",
              reads: O.some("Oak"),
              by: O.none(),
              decision: typed({ unitCost: "7" })
            })
          )
        )
        yield* accepted().pipe(Effect.map(reads([])))
        yield* usesMine
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Walnut", unitCost: "7" } }])))
      })
    )
  )

  // Breaks when keeping the shared value sends the device's own, or leaves the choice in the way of the next one.
  it.effect("drops the choice when the person keeps the shared value", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* picks({ field: "description", column: O.some(2) })
        yield* colleagueTypes({ field: "name", value: "Birch" })
        yield* heldFor()
        yield* usesTheirs
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* kinds().pipe(Effect.map(reads(["Accepted"])))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Birch" } }])))
      })
    )
  )

  // Breaks when a match takes a colleague's columns along with it, for it names every field's column.
  it.effect("holds a column behind a colleague's match of another field, and keeps both once it is seen", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* picks({ field: "description", column: O.some(2) })
        yield* colleaguePicks({ field: "name", column: O.none() })
        const fields = [{ field: "name", device: O.some(1), shared: O.none() }]
        yield* heldFor().pipe(
          Effect.map(reads({ kind: "ColumnsChanged", field: "description", mine: O.some(2), fields, by: theirs }))
        )
        yield* usesMine
        yield* colleaguePicks({ field: "unitCost", column: O.none() })
        const both = [...fields, { field: "unitCost", device: O.some(4), shared: O.none() }]
        yield* heldFor().pipe(
          Effect.map(
            reads({
              kind: "ColumnsChanged",
              field: "description",
              mine: O.some(2),
              fields: expect.arrayContaining(both),
              by: theirs
            })
          )
        )
        yield* usesMine
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* columnIn("description").pipe(Effect.map(reads([O.some(2)])))
        yield* columnIn("name").pipe(Effect.map(reads([O.none()])))
        yield* columnIn("unitCost").pipe(Effect.map(reads([O.none()])))
      })
    )
  )

  // Breaks when a pick on the device replaces a colleague's match without a word.
  it.effect("holds a column whose field reads another one now", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* picks({ field: "name", column: O.some(2) })
        yield* colleaguePicks({ field: "name", column: O.none() })
        const fields = [{ field: "name", device: O.some(1), shared: O.none() }]
        yield* heldFor().pipe(
          Effect.map(reads({ kind: "ColumnsChanged", field: "name", mine: O.some(2), fields, by: theirs }))
        )
      })
    )
  )

  // Breaks when a match takes a colleague's decision back and nobody is told which row lost it.
  it.effect("holds a column whose match would take back a colleague's decision, and names the row", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* picks({ field: "name", column: O.some(2) })
        yield* colleagueDecides(Patch.cases.Accept.make({ column: "name", lift: false }))
        const rows = [{ row, field: "name", part: "Accept", by: theirs }]
        yield* heldFor().pipe(Effect.map(reads({ kind: "DecisionsLost", field: "name", mine: O.some(2), rows })))
        yield* usesMine
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* columnIn("name").pipe(Effect.map(reads([O.some(2)])))
      })
    )
  )

  // Breaks when something already true waits for the person, or is sent although it changes nothing.
  it.effect("settles a choice the import already reads, without a send", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* picks({ field: "description", column: O.some(2) })
        yield* colleagueTypes({ field: "name", value: "Walnut" })
        yield* colleaguePicks({ field: "description", column: O.some(2) })
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* kinds().pipe(Effect.map(reads(["Accepted", "Accepted"])))
        yield* accepted().pipe(Effect.map(reads([])))
        yield* blocked().pipe(Effect.map(reads(O.none())))
      })
    )
  )

  // Breaks when a group decision over the row passes unseen because the row's own decision is untouched.
  it.effect("holds a value whose row a group decision names", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        const choice = yield* types({ field: "name", value: "Walnut" })
        const device = yield* Kept
        const { draft, source } = yield* device.kept
        const server = yield* DeliveryServer
        const { imports } = yield* server.state
        const delivery = yield* DraftDelivery
        yield* Effect.forEach(
          HashMap.keys(imports),
          Effect.fnUntraced(function* (importId): Effect.fn.Return<void, Failure | DeliveryStopped> {
            const read = yield* delivery.read({ importId, after: O.none() })
            const patch = Patch.cases.Edit.make({ column: "name", value: "Walnut" })
            const buildOn = (groups: ImportReviewRead["groups"]) =>
              editBuild({
                draft,
                step: choice,
                read: ImportReviewRead.make(Struct.assign(read, { groups, namesByChange: { 4: "colleague" } })),
                importId,
                table: Source.table(source),
                row,
                patch,
                observed: "Oak"
              })
            const patchOn = (one: string) => [Part.make({ rows: [one], patch: Patch.cases.Keep.make({}) })]
            const group = { step: "hold", change: 4, madeOn: 0, by: "colleague", parts: patchOn(row) }
            const elsewhere = { ...group, parts: patchOn("row-9") }
            const behind = yield* buildOn([group])
            const why = { kind: "RowDecided", mine: "Walnut", reads: O.some("Oak"), by: theirs, decision: O.none() }
            expect(behind).toMatchObject({ kind: "Held", hold: { why } })
            const beside = yield* buildOn([elsewhere])
            expect(beside.kind).toBe("Ready")
          }),
          { concurrency: 1, discard: true }
        ).pipe(Effect.catchTag("DeliveryStopped", (stopped) => Effect.die(stopped)))
      })
    )
  )
})

/** Shares the file, records one choice whose answer nobody hears, and then presses Undo. */
const undoneAfterRecorded = Effect.fnUntraced(function* (
  choose: Effect.Effect<Uuid, never, World>
): Effect.fn.Return<Uuid, Failure, World> {
  yield* delivered([])
  const choice = yield* choose
  yield* delivered(lostReply)
  yield* undoes()
  return choice
})

const typesWalnut = types({ field: "name", value: "Walnut" })

describe("undoing a choice that was sent", () => {
  // Breaks when an Undo is forgotten because the import had recorded the choice before it was withdrawn.
  it.effect("takes a value back when the import had recorded it", () =>
    alone(
      Effect.gen(function* () {
        yield* undoneAfterRecorded(typesWalnut)
        const uncertain = O.some({ waiting: 0, held: 0, uncertain: 1, refused: 0 })
        yield* blocked().pipe(Effect.map(reads(uncertain)))
        yield* delivered(["LostReply"]).pipe(Effect.map(reads({ kind: "Stopped", why: "NoAnswer" })))
        yield* kinds().pipe(Effect.map(reads(["Cancelling"])))
        // The withdrawal and the resend are answered, and the read for the take-back is not.
        yield* delivered(["Answered", "Answered", "LostRequest"])
        yield* kinds().pipe(Effect.map(reads(["TakeBackOwed"])))
        yield* blocked().pipe(Effect.map(reads(O.some({ waiting: 1, held: 0, uncertain: 0, refused: 0 }))))
        yield* delivered(["Answered", "Answered", "LostReply"])
        yield* kinds().pipe(Effect.map(reads(["TakeBackSent"])))
        yield* blocked().pipe(Effect.map(reads(uncertain)))
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* kinds().pipe(Effect.map(reads(["TakenBack"])))
        yield* edited().pipe(Effect.map(reads([{}])))
        yield* blocked().pipe(Effect.map(reads(O.none())))
      })
    )
  )

  // Breaks when the take-back leaves the row on a decision older than the one before the choice.
  it.effect("puts the row back to the value accepted before", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "unitCost", value: "40" })
        yield* undoneAfterRecorded(typesWalnut)
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* edited().pipe(Effect.map(reads([{ [row]: { unitCost: "40" } }])))
        yield* types({ field: "name", value: "Birch" })
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* edited().pipe(Effect.map(reads([{ [row]: { unitCost: "40", name: "Birch" } }])))
      })
    )
  )

  // Breaks when a match that was taken back leaves another field without the column it had.
  it.effect("takes a column match back with every column it moved", () =>
    alone(
      Effect.gen(function* () {
        yield* undoneAfterRecorded(picks({ field: "name", column: O.some(2) }))
        yield* columnIn("name").pipe(Effect.map(reads([O.some(2)])))
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* kinds().pipe(Effect.map(reads(["TakenBack"])))
        yield* columnIn("name").pipe(Effect.map(reads([O.some(1)])))
        yield* columnIn("category").pipe(Effect.map(reads([O.some(2)])))
      })
    )
  )

  // Breaks when a take-back passes over what a colleague did to the row since.
  it.effect("holds the take-back of a value behind a colleague, and lays the old value over theirs", () =>
    alone(
      Effect.gen(function* () {
        yield* undoneAfterRecorded(typesWalnut)
        yield* colleagueTypes({ field: "unitCost", value: "7" })
        const decision = typed({ name: "Walnut", unitCost: "7" })
        yield* heldFor().pipe(
          Effect.map(reads({ kind: "RowDecided", mine: "Oak", reads: O.some("Walnut"), by: theirs, decision }))
        )
        yield* blocked().pipe(Effect.map(reads(O.some({ waiting: 0, held: 1, uncertain: 0, refused: 0 }))))
        yield* usesMine
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Oak", unitCost: "7" } }])))
      })
    )
  )

  // Breaks when keeping the shared value still takes the choice back, or keeps Confirm shut.
  it.effect("keeps the recorded value when the person picks the shared one", () =>
    alone(
      Effect.gen(function* () {
        yield* undoneAfterRecorded(typesWalnut)
        yield* colleagueTypes({ field: "unitCost", value: "7" })
        yield* heldFor()
        yield* usesTheirs
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* kinds().pipe(Effect.map(reads(["Accepted"])))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Walnut", unitCost: "7" } }])))
        yield* blocked().pipe(Effect.map(reads(O.none())))
      })
    )
  )

  // Breaks when the take-back of a match undoes a colleague's later match with it.
  it.effect("holds the take-back of a match behind a colleague's, and moves its own field alone", () =>
    alone(
      Effect.gen(function* () {
        yield* undoneAfterRecorded(picks({ field: "name", column: O.none() }))
        yield* colleaguePicks({ field: "unitCost", column: O.none() })
        const fields = [{ field: "unitCost", device: O.some(4), shared: O.none() }]
        yield* heldFor().pipe(
          Effect.map(reads({ kind: "ColumnsChanged", field: "name", mine: O.some(1), fields, by: theirs }))
        )
        yield* usesMine
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* columnIn("name").pipe(Effect.map(reads([O.some(1)])))
        yield* columnIn("unitCost").pipe(Effect.map(reads([O.none()])))
      })
    )
  )

  // Breaks when a refused take-back is forgotten, or sent again over the change that refused it.
  it.effect("holds a take-back the import refused, and shows what changed meanwhile", () =>
    alone(
      Effect.gen(function* () {
        yield* undoneAfterRecorded(typesWalnut)
        // Withdrawal, resend, read and history are answered. The take-back itself never arrives.
        yield* delivered(["Answered", "Answered", "Answered", "Answered", "LostRequest"])
        yield* kinds().pipe(Effect.map(reads(["TakeBackSent"])))
        yield* colleagueTypes({ field: "unitCost", value: "7" })
        const reason = NotYourStep.make({ otherAuthor: false })
        yield* heldFor().pipe(Effect.map(reads({ kind: "TakeBackRefused", reason })))
        const decision = typed({ name: "Walnut", unitCost: "7" })
        yield* heldFor().pipe(
          Effect.map(reads({ kind: "RowDecided", mine: "Oak", reads: O.some("Walnut"), by: theirs, decision }))
        )
        yield* usesMine
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Oak", unitCost: "7" } }])))
      })
    )
  )

  // Breaks when the step the import refused to undo is sent to be undone again, which it could refuse for good.
  it.effect("lays the earlier value over the row after a refused take-back", () =>
    alone(
      Effect.gen(function* () {
        const id = yield* undoneAfterRecorded(typesWalnut)
        yield* delivered(["Answered", "Answered", "Answered", "Answered", "LostRequest"])
        const device = yield* Kept
        const { draft } = yield* device.kept
        const answer = SendAnswer.cases.Refused.make({ reason: NotYourStep.make({ otherAuthor: false }) })
        const undos = A.map(
          A.filter(
            A.map(draft.choices, ({ delivery }) => delivery),
            ChoiceDelivery.guards.TakeBackSent
          ),
          ({ undo }) => undo.id
        )
        expect(undos).toHaveLength(1)
        yield* Effect.forEach(undos, (undo) => onDraft((held) => takeBackAnswered({ draft: held, id, undo, answer })), {
          concurrency: 1,
          discard: true
        })
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Oak" } }])))
        const server = yield* DeliveryServer
        const { heard } = yield* server.state
        const isDecision = O.map(A.last(heard), ({ sent }) => ChoiceCommand.guards.DecideRow(sent.command))
        expect(isDecision).toEqual(O.some(true))
      })
    )
  )

  // Breaks when a take-back is sent for something the import no longer holds.
  it.effect("sends nothing when a colleague took the value back first", () =>
    alone(
      Effect.gen(function* () {
        const choice = yield* undoneAfterRecorded(typesWalnut)
        yield* colleagueUndoes
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* kinds().pipe(Effect.map(reads(["TakenBack"])))
        yield* accepted().pipe(Effect.map(reads([choice])))
      })
    )
  )

  // Breaks when an Undo the confirmed import can no longer take reads as done.
  it.effect("keeps the take-back owed and shown when a colleague confirmed the import", () =>
    alone(
      Effect.gen(function* () {
        yield* undoneAfterRecorded(typesWalnut)
        yield* colleague((held) => ({ ...held, standing: "Imported", opening: 1 }))
        yield* heldFor().pipe(Effect.map(reads({ kind: "ImportClosed", standing: "Imported" })))
        yield* kinds().pipe(Effect.map(reads(["TakeBackOwed"])))
        yield* usesMine
        yield* blocked().pipe(Effect.map(reads(O.some({ waiting: 0, held: 1, uncertain: 0, refused: 0 }))))
      })
    )
  )

  // Breaks when the withdrawal does not stop a copy of the choice that is still on its way.
  it.effect("keeps a late copy of it out of the import", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* delivered(["Answered", "Late"])
        const server = yield* DeliveryServer
        const { late } = yield* server.state
        yield* server.change((state) => ({ ...state, late: [] }))
        yield* undoes()
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* server.change((state) => landLate({ ...state, late }))
        yield* kinds().pipe(Effect.map(reads(["Cancelled"])))
        yield* accepted().pipe(Effect.map(reads([])))
      })
    )
  )

  // Breaks when an import that takes no withdrawal leaves the choice uncertain for good.
  it.effect("is settled at once by an import that is confirmed", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* delivered(["Answered", "LostRequest"])
        yield* undoes()
        yield* colleague((held) => ({ ...held, standing: "Imported", opening: 1 }))
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* kinds().pipe(Effect.map(reads(["Cancelled"])))
      })
    )
  )
})

describe("a pause pressed while a request is on its way", () => {
  const paused = { kind: "Rested", why: "Paused" }

  // Breaks when the file is shared with everyone after the person has paused it.
  it.effect("stops before the finish", () =>
    alone(
      Effect.gen(function* () {
        const delivery = yield* DraftDelivery
        const device = yield* Kept
        const pause = Effect.provideService(onDraft(pausing), Kept, device)
        const put: DraftDeliveryShape["put"] = Effect.fnUntraced(function* (piece): Effect.fn.Return<
          void,
          DeliveryStopped | FileNotTaken
        > {
          yield* delivery.put(piece)
          yield* pause
        })
        const slow = DraftDelivery.of({ ...delivery, put })
        yield* Effect.provideService(delivered([]), DraftDelivery, slow).pipe(Effect.map(reads(paused)))
        const server = yield* DeliveryServer
        const { imports } = yield* server.state
        expect(HashMap.isEmpty(imports)).toBe(true)
        yield* resume
        yield* delivered([]).pipe(Effect.map(reads(settled)))
      })
    )
  )

  // Breaks when the choice is sent again after a pause because a confirmed import took no withdrawal.
  it.effect("stops before the send that follows a closed withdrawal", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* typesWalnut
        yield* delivered(["Answered", "LostRequest"])
        yield* undoes()
        yield* colleague((held) => ({ ...held, standing: "Imported", opening: 1 }))
        const delivery = yield* DraftDelivery
        const device = yield* Kept
        const pause = Effect.provideService(onDraft(pausing), Kept, device)
        const cancel: DraftDeliveryShape["cancel"] = Effect.fnUntraced(function* (asked): Effect.fn.Return<
          CancelAnswer,
          DeliveryStopped
        > {
          const answer = yield* delivery.cancel(asked)
          yield* pause
          return answer
        })
        const slow = DraftDelivery.of({ ...delivery, cancel })
        yield* Effect.provideService(delivered([]), DraftDelivery, slow).pipe(Effect.map(reads(paused)))
        const server = yield* DeliveryServer
        const { heard } = yield* server.state
        expect(heard).toEqual([])
        yield* resume
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* kinds().pipe(Effect.map(reads(["Cancelled"])))
      })
    )
  )
})

describe("the server in memory", () => {
  // Breaks when it answers "nothing changed" where the import would record a change.
  it.effect("records the same decision again once the columns were matched anew", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        const step = yield* typesWalnut
        yield* delivered([])
        const delivery = yield* DraftDelivery
        const server = yield* DeliveryServer
        const { heard } = yield* server.state
        const again = (madeOn: number) =>
          Effect.forEach(
            A.filter(
              A.map(heard, ({ sent }) => sent.command),
              ChoiceCommand.guards.DecideRow
            ),
            (first) => {
              const command = DecideRow.Command.make(Struct.assign(first, { saw: 2, madeOn }))
              return delivery.send({ step, sent: FrozenCommand.make({ id: newRequest(), command }) })
            },
            { concurrency: 1 }
          ).pipe(Effect.orDie)
        yield* again(0).pipe(Effect.map(reads([{ kind: "Recorded", change: 0 }])))
        yield* colleaguePicks({ field: "description", column: O.some(2) })
        yield* again(1).pipe(Effect.map(reads([{ kind: "Recorded", change: 4 }])))
      })
    )
  )
})

describe("an import confirmed by a colleague", () => {
  // Breaks when a choice made for an open import is sent to a confirmed one.
  it.effect("holds an unsent choice and says the import is closed", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* colleague((held) => ({ ...held, standing: "Imported", opening: 1 }))
        yield* heldFor().pipe(Effect.map(reads({ kind: "ImportClosed", standing: "Imported" })))
        yield* accepted().pipe(Effect.map(reads([])))
      })
    )
  )
})
