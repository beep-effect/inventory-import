/**
 * A browser's own database beside the server in memory, and what a person does to the one file it holds.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { boolean, pgTable } from "drizzle-orm/pg-core"

import type { DatabaseFailure } from "@beep/pglite/Database"
import { Database } from "@beep/pglite/Database"

import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { Change, Command, Draft, SharingCommand } from "@inventory/catalog-local/Draft"

import { DeliveryRun } from "../src/internal/deliverDraft.ts"
import type { DraftDelivery } from "../src/internal/draftDelivery.ts"
import type { Fate } from "../src/internal/draftDeliveryMemory.ts"
import { DeliveryServer, DraftDeliveryMemory } from "../src/internal/draftDeliveryMemory.ts"
import type { SenderInput } from "../src/internal/draftSender.ts"
import { sendOnce } from "../src/internal/draftSender.ts"
import type { Outcome } from "../src/internal/draftStore.ts"
import { migrations } from "../src/internal/migrations.ts"
import { decisionsIn, row } from "./deliveredDraft.ts"
import { draftId, draftSource, runDraft } from "./savedDraft.ts"

export type Device = Database | DraftDelivery | DeliveryServer
export type Failure = DatabaseFailure | S.SchemaError

/** While it holds a row, the database refuses every save of a delivery, as a full disk would. */
export const fullDisk = pgTable("fullDisk", { full: boolean().primaryKey() })

const refusesWhenFull = [
  `create table "fullDisk" ("full" boolean primary key)`,
  `create function "refuseWhenFull"() returns trigger language plpgsql as $$
    begin
      if exists (select 1 from "fullDisk") then raise exception 'full'; end if;
      return new;
    end $$`,
  ...A.map(
    ["sharedDraft", "sharedChoice"],
    (table) =>
      `create trigger "${table}_full" before insert or update on "${table}" for each row execute function "refuseWhenFull"()`
  )
]

const newDevice: Effect.Effect<Context.Context<Device>, DatabaseFailure, Scope.Scope> = Database.layer({
  dataDir: "memory://",
  migrations: [...migrations, refusesWhenFull],
  beforeOpen: Effect.void
}).pipe(Layer.merge(DraftDeliveryMemory), Layer.fresh, Layer.build)

/** Runs one case on a device and with a server of its own, also inside another case. */
export const onDevice = Effect.fnUntraced(function* (
  body: Effect.Effect<void, Failure, Device>
): Effect.fn.Return<void, Failure, Scope.Scope> {
  const device = yield* newDevice
  yield* Effect.provideContext(body, device)
})

/** The disk fills up, or has room again. */
export const fillsDisk = (full: boolean) =>
  Effect.flatMap(Database, (db) =>
    db.transaction((tx) => (full ? tx.insert(fullDisk).values({ full }) : tx.delete(fullDisk)))
  )

/** Compares what a step answered with what the test expects of it. */
export const reads = (expected: unknown) => (actual: unknown) => {
  expect(actual).toEqual(expected)
}

/** What the device holds now. */
export const device = Effect.suspend(() => runDraft(Command.cases.Read.make({})))

/** The draft on the device, which a test that calls this knows is there. */
export const draftNow: Effect.Effect<Draft, DatabaseFailure, Database> = device.pipe(
  Effect.flatMap(({ draft }) => Effect.fromOption(draft)),
  Effect.catchTag("NoSuchElementError", Effect.die)
)

/** How the draft is shared, which a test that calls this knows it is. */
export const sharingNow: Effect.Effect<SharedDraft, DatabaseFailure, Database> = device.pipe(
  Effect.flatMap(({ sharing }) => Effect.fromOption(sharing)),
  Effect.catchTag("NoSuchElementError", Effect.die)
)

export const shares = Effect.suspend(() => runDraft(SharingCommand.cases.Share.make({ id: draftId })))
export const pauses = Effect.suspend(() => runDraft(SharingCommand.cases.Pause.make({ id: draftId })))
export const resumes = Effect.suspend(() => runDraft(SharingCommand.cases.Resume.make({ id: draftId })))
/** Lets the draft go as it is now, or once more after it went. */
export const letsGo = device.pipe(
  Effect.map(({ draft }) => O.match(draft, { onNone: () => 0, onSome: ({ revision }) => revision })),
  Effect.flatMap((revision) => runDraft(SharingCommand.cases.LetGo.make({ id: draftId, revision })))
)

export const stages = Effect.fnUntraced(function* (): Effect.fn.Return<Outcome, Failure, Database> {
  const source = yield* draftSource
  return yield* runDraft(Command.cases.Stage.make({ source }))
})

const written = { name: "Oak", unitCost: "12.33", quantityOnHand: "3845" }

/** Types a value into a cell of the one row. Answers the id of the press. */
export const types = Effect.fnUntraced(function* (input: {
  readonly field: keyof typeof written
  readonly value: string
}): Effect.fn.Return<Uuid, DatabaseFailure, Database> {
  const { field, value } = input
  const draft = yield* draftNow
  const typed = R.get(Draft.inputs(draft).decisions, row).pipe(
    O.toArray,
    A.map(({ edits }) => edits)
  )
  const { [field]: observed } = A.reduce(typed, written, (cells, edits) => ({ ...cells, ...edits }))
  const patch = Patch.cases.Edit.make({ column: field, value })
  const change = Change.cases.Edit.make({ row, patch, observed })
  yield* runDraft(Command.cases.Apply.make({ id: draftId, revision: draft.revision, change }))
  const after = yield* draftNow
  return yield* A.last(after.pending).pipe(
    O.map(({ id }) => id),
    Effect.fromOption,
    Effect.orDie
  )
})

/** Presses Undo, and answers what the device then holds. */
export const undoes = Effect.fnUntraced(function* (): Effect.fn.Return<Outcome, DatabaseFailure, Database> {
  const { revision } = yield* draftNow
  return yield* runDraft(Command.cases.Undo.make({ id: draftId, revision }))
})

/** Presses Redo, and answers what the device then holds. */
export const redoes = Effect.fnUntraced(function* (): Effect.fn.Return<Outcome, DatabaseFailure, Database> {
  const { revision } = yield* draftNow
  return yield* runDraft(Command.cases.Redo.make({ id: draftId, revision }))
})

/** A worker whose page still owns the draft, and that has nobody to tell what it saved. */
export const allowed: Omit<SenderInput, "wake"> = { check: () => Effect.void, saved: () => Effect.void }

/** Runs a new worker's delivery with what becomes of each request, and then every request answered. */
export const sends = Effect.fnUntraced(function* (
  fates: ReadonlyArray<Fate>
): Effect.fn.Return<DeliveryRun, Failure, Device> {
  const server = yield* DeliveryServer
  yield* server.change((state) => ({ ...state, fates }))
  return yield* sendOnce(allowed)
})

/** Runs the delivery up to the choice that needs the person, which a test that calls this knows is there. */
export const holds = Effect.fnUntraced(function* (): Effect.fn.Return<
  Extract<DeliveryRun, { readonly kind: "Held" }>,
  Failure,
  Device
> {
  const run = yield* sends([])
  return DeliveryRun.guards.Held(run) ? run : yield* Effect.die(run)
})

/** Each choice of the record with how far it has come, oldest first. */
export const choicesNow = Effect.map(device, ({ sharing }) =>
  A.flatMap(O.toArray(sharing), ({ choices }) => A.map(choices, ({ id, delivery }) => [id, delivery.kind]))
)

/** The values the person gave the row, as each import on the server has them. */
export const inImport = Effect.gen(function* () {
  const server = yield* DeliveryServer
  const { imports } = yield* server.state
  return imports.pipe(
    HashMap.values,
    A.fromIterable,
    A.map((held) => R.map(decisionsIn(held), ({ edits }) => edits))
  )
})
