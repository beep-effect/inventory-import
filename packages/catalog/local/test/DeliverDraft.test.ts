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
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { confirmBlock } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { NotMatched } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { applyPatch } from "@inventory/catalog-domain/Review/ReviewFold.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"

import type { Fate, ServerImport } from "../src/internal/draftDeliveryMemory.ts"
import { DeliveryServer, landLate } from "../src/internal/draftDeliveryMemory.ts"
import type { World } from "./deliveredDraft.ts"
import { Kept, delivered, newWorld, picks, resume, row, types, undoes } from "./deliveredDraft.ts"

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

/** Changes the one import as a colleague would. */
const colleague = Effect.fnUntraced(function* (
  step: (held: ServerImport) => ServerImport
): Effect.fn.Return<void, never, World> {
  const server = yield* DeliveryServer
  yield* server.change((state) => ({ ...state, imports: HashMap.map(state.imports, step) }))
})

/** A colleague types a value into the row. */
const colleagueTypes = (patch: { readonly column: string; readonly value: string }) =>
  colleague((held) => ({
    ...held,
    changes: held.changes + 1,
    rows: R.set(held.rows, row, {
      row,
      change: held.changes + 1,
      madeOn: 0,
      by: "colleague",
      flags: "",
      decision: applyPatch(O.some(RowDecision.empty), Patch.cases.Edit.make(patch))
    })
  }))

const kinds = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>, never, World> {
  const device = yield* Kept
  const { draft } = yield* device.kept
  return A.map(draft.choices, ({ delivery }) => delivery.kind)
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
    A.map(({ rows }) => R.map(rows, ({ decision }) => decision.edits))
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

describe("a colleague who was there first", () => {
  // Breaks when a value typed on the device replaces a colleague's without a word.
  it.effect("holds a value whose cell reads otherwise now, and everything after it", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        const choice = yield* types({ field: "name", value: "Walnut" })
        yield* types({ field: "unitCost", value: "40" })
        yield* colleagueTypes({ column: "name", value: "Birch" })
        yield* delivered([]).pipe(
          Effect.map(
            reads({
              kind: "Held",
              choice,
              build: { kind: "CellChanged", reads: O.some("Birch") }
            })
          )
        )
        yield* kinds().pipe(Effect.map(reads(["Unsent", "Unsent"])))
        yield* accepted().pipe(Effect.map(reads([])))
      })
    )
  )

  // Breaks when a command is made from the device's copy of the row, which lacks the colleague's cell.
  it.effect("keeps the colleague's value in another cell of the row", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        yield* types({ field: "name", value: "Walnut" })
        yield* colleagueTypes({ column: "unitCost", value: "7" })
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* edited().pipe(Effect.map(reads([{ [row]: { name: "Walnut", unitCost: "7" } }])))
      })
    )
  )

  // Breaks when a pick on the device replaces a colleague's match without a word.
  it.effect("holds a column whose field reads another one now", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        const choice = yield* picks({ field: "name", column: O.some(2) })
        yield* colleague((held) => ({
          ...held,
          columnsAt: A.map(held.columnsAt, (at) =>
            MatchingColumns.make(
              Struct.assign(at, { matching: 1, columns: Struct.assign(at.columns, { name: NotMatched.make({}) }) })
            )
          )
        }))
        yield* delivered([]).pipe(
          Effect.map(
            reads({
              kind: "Held",
              choice,
              build: { kind: "ColumnChanged", column: O.none() }
            })
          )
        )
      })
    )
  )
})

describe("undoing a choice that was sent", () => {
  const lost: ReadonlyArray<Fate> = ["Answered", "LostReply"]

  // Breaks when a withdrawal alone is taken as proof that the choice was not recorded.
  it.effect("reads accepted when the import had recorded it", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        const choice = yield* types({ field: "name", value: "Walnut" })
        yield* delivered(lost)
        yield* undoes()
        const device = yield* Kept
        const { draft } = yield* device.kept
        expect(confirmBlock(draft)).toEqual(O.some({ waiting: 0, uncertain: 1, refused: 0 }))
        yield* delivered(["LostReply"]).pipe(Effect.map(reads({ kind: "Stopped", why: "NoAnswer" })))
        yield* kinds().pipe(Effect.map(reads(["Cancelling"])))
        yield* delivered([]).pipe(Effect.map(reads(settled)))
        yield* kinds().pipe(Effect.map(reads(["Accepted"])))
        yield* accepted().pipe(Effect.map(reads([choice])))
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

describe("an import confirmed by a colleague", () => {
  // Breaks when a choice made for an open import is sent to a confirmed one.
  it.effect("holds an unsent choice and says the import is closed", () =>
    alone(
      Effect.gen(function* () {
        yield* delivered([])
        const choice = yield* types({ field: "name", value: "Walnut" })
        yield* colleague((held) => ({ ...held, standing: "Imported", opening: 1 }))
        const build = { kind: "ImportClosed", standing: "Imported" }
        yield* delivered([]).pipe(Effect.map(reads({ kind: "Held", choice, build })))
      })
    )
  )
})
