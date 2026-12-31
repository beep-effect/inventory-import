/**
 * Run one command in one Drizzle transaction. Moving the cursor, appending a press and changing how the press is
 * delivered cannot commit separately.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { eq } from "drizzle-orm"

import type { Builders } from "@beep/pglite/Database"
import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { chosen, isInImport, undone } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"

import type { KeptBecause, Request, Source } from "../Draft.schema.ts"
import { Change, Command, Compare, Draft, Intent, SharingCommand } from "../Draft.schema.ts"
import { DraftUnreadable } from "./draftUnreadable.ts"
import { privateDraft } from "./privateDraft.ts"
import { readDraft, rewrite, stage } from "./privateRows.ts"
import type { SharedRows } from "./sharedRows.ts"
import { readShared, saveShared } from "./sharedRows.ts"
import { decide } from "./sharingStore.ts"

const refused = () => DatabaseFailure.make({ during: "Transaction" })
const query = Effect.mapError(refused)

const allowed = ({ draft, change }: { readonly draft: Draft; readonly change: Change }) =>
  Change.match(change, {
    Match: ({ choice }) =>
      !draft.reviewing &&
      choice.at === draft.revision + 1 &&
      O.match(choice.column, {
        onNone: () => true,
        onSome: (index) => A.some(draft.source.start.head.columns, (column) => column.index === index)
      }),
    Edit: ({ row }) =>
      draft.reviewing &&
      A.some(draft.source.chunks, (chunk) =>
        A.some(chunk.rows, (entry) => rowId({ rowNumber: entry.rowNumber, part: O.none() }) === row)
      )
  })

type RevisionCommand = Exclude<Command, { readonly _tag: "Read" | "Stage" }>

const position = ({ draft, command }: { readonly draft: Draft; readonly command: RevisionCommand }) => {
  const cursor = draft.pending.length
  const { reviewing } = draft
  if (Command.guards.Undo(command))
    return O.map(A.last(draft.pending), ({ change }) => ({
      cursor: cursor - 1,
      reviewing: reviewing && !Change.guards.Match(change)
    }))
  if (Command.guards.Redo(command))
    return A.head(draft.redo).pipe(
      O.filter(({ change }) => Change.guards.Edit(change) === reviewing),
      O.map(() => ({ cursor: cursor + 1, reviewing }))
    )
  if (Command.guards.Continue(command))
    return reviewing || A.isReadonlyArrayNonEmpty(Draft.inputs(draft).missing)
      ? O.none()
      : O.some({ cursor, reviewing: true })
  return allowed({ draft, change: command.change }) ? O.some({ cursor: cursor + 1, reviewing }) : O.none()
}

/** How the draft and its record stand when a command reaches them. */
interface Pressed {
  readonly tx: Builders
  readonly draft: Draft
  readonly shared: O.Option<SharedRows>
  readonly request: Request
}

const newWithdrawal = () => FrozenCommand.fields.id.make(SecureRandom.uuidV4Unsafe())

const deliveryOf = ({ rows, id }: { readonly rows: SharedRows; readonly id: Uuid }): O.Option<ChoiceDelivery> =>
  O.map(
    A.findFirst(rows.draft.choices, (choice) => choice.id === id),
    ({ delivery }) => delivery
  )

/** Why the last press can no longer be undone here, once the import has it. */
const pastUndo = ({ draft, shared }: Pick<Pressed, "draft" | "shared">): O.Option<KeptBecause> =>
  A.last(draft.pending).pipe(
    O.flatMap(({ id }) => O.flatMap(shared, (rows) => deliveryOf({ rows, id }))),
    O.filter(isInImport),
    O.map((delivery) =>
      // The import recorded nothing for it, so the shared review has no step to undo either.
      ChoiceDelivery.guards.Accepted(delivery) && delivery.change === 0 ? "AlreadySo" : "AlreadyShared"
    )
  )

/** Changes the record of a shared draft with the press. A private draft has none, and nothing is written. */
const record = Effect.fnUntraced(function* (input: {
  readonly pressed: Pressed
  readonly intents: ReadonlyArray<Intent>
  readonly step: (draft: SharedDraft) => SharedDraft
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { pressed, intents, step } = input
  const { shared, tx } = pressed
  if (O.isSome(shared)) yield* saveShared({ tx, held: shared.value, draft: step(shared.value.draft), intents })
})

const append = Effect.fn("PrivateDraft.append")(function* (input: {
  readonly pressed: Pressed
  readonly change: Change
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { pressed, change } = input
  const { tx, draft, request } = pressed
  const { id, tab } = request
  const after = O.map(A.last(draft.pending), (press) => press.id)
  const intent = Intent.make({ id, tab, revision: draft.revision, after, change })
  yield* rewrite({ tx, id: draft.source.id, kept: draft.pending, rest: [intent] })
  yield* record({ pressed, intents: [intent], step: (held) => chosen({ draft: held, id }) })
})

const undo = Effect.fn("PrivateDraft.undo")(function* (
  pressed: Pressed
): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const withdrawalId = newWithdrawal()
  yield* Effect.forEach(
    A.last(pressed.draft.pending).pipe(O.toArray),
    ({ id }) => record({ pressed, intents: [], step: (draft) => undone({ draft, id, withdrawalId }) }),
    { concurrency: 1, discard: true }
  )
})

/**
 * A press whose Undo may still be on its way to the import comes back as a choice of its own, under a new id: the old
 * one can be withdrawn there for good.
 */
const redo = Effect.fn("PrivateDraft.redo")(function* (
  pressed: Pressed
): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, draft, shared, request } = pressed
  const press = A.head(draft.redo)
  if (O.isNone(shared) || O.isNone(press)) return
  const isRecorded = O.isSome(deliveryOf({ rows: shared.value, id: press.value.id }))
  const again = isRecorded ? Intent.make(Struct.assign(press.value, { id: request.id })) : press.value
  if (isRecorded)
    yield* rewrite({
      tx,
      id: draft.source.id,
      kept: draft.pending,
      rest: A.prepend(A.drop(draft.redo, 1), again)
    })
  yield* record({ pressed, intents: [again], step: (held) => chosen({ draft: held, id: again.id }) })
})

/** Makes the press, or answers why the draft stays as it is. */
const revise = Effect.fn("PrivateDraft.revise")(function* (input: {
  readonly pressed: Pressed
  readonly command: RevisionCommand
  readonly guard: Effect.Effect<void, DatabaseFailure>
}): Effect.fn.Return<O.Option<KeptBecause>, DatabaseFailure | S.SchemaError> {
  const { pressed, command, guard } = input
  const { tx, draft } = pressed
  const { id, revision } = command
  if (draft.source.id !== id || revision !== draft.revision) return yield* refused()
  const past = Command.guards.Undo(command) ? pastUndo(pressed) : O.none<KeptBecause>()
  if (O.isSome(past)) return past
  const next = position({ draft, command })
  if (O.isNone(next)) return yield* refused()
  yield* tx
    .update(privateDraft)
    .set({ revision: revision + 1, ...next.value })
    .where(eq(privateDraft.id, id))
    .pipe(query)
  yield* guard
  yield* Command.match(command, {
    Read: () => Effect.void,
    Stage: () => Effect.void,
    Continue: () => Effect.void,
    Apply: ({ change }) => append({ pressed, change }),
    Undo: () => undo(pressed),
    Redo: () => redo(pressed)
  })
  return O.none()
})

/**
 * The draft after a command, how it is shared, and why the command left it as it was.
 *
 * @category models
 */
export interface Outcome {
  readonly draft: O.Option<Draft>
  readonly sharing: O.Option<SharedDraft>
  readonly kept: O.Option<KeptBecause>
}

/** The draft with its record, as one transaction reads them. */
interface Kept {
  readonly draft: O.Option<Draft>
  readonly shared: O.Option<SharedRows>
}

const readKept = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly known: O.Option<Source>
}): Effect.fn.Return<Kept, DatabaseFailure | DraftUnreadable> {
  const { tx } = input
  const draft = yield* readDraft(input)
  const shared = O.isSome(draft) ? yield* readShared({ tx, draftId: draft.value.source.id }) : O.none()
  return { draft, shared }
})

const isSharing = S.is(SharingCommand)

type ChangeCommand = Exclude<Request["command"], Compare | { readonly _tag: "Read" }>

/** The file as this transaction stored it, or as it found it. No command changes one. */
const fileOf = ({ before, command }: { readonly before: Kept; readonly command: Request["command"] }) =>
  Command.guards.Stage(command) ? O.some(command.source) : O.map(before.draft, (draft) => draft.source)

/** Carries out a command that may change what is stored. */
const change = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly request: Request
  readonly command: ChangeCommand
  readonly before: Kept
  readonly guard: Effect.Effect<void, DatabaseFailure>
}): Effect.fn.Return<O.Option<KeptBecause>, DatabaseFailure | S.SchemaError> {
  const { tx, request, command, before, guard } = input
  const { draft, shared } = before
  if (Command.guards.Stage(command)) {
    if (O.isSome(draft)) return yield* refused()
    yield* stage({ tx, source: command.source })
    return O.none()
  }
  if (isSharing(command)) return yield* decide({ tx, draft, shared, command })
  if (O.isNone(draft)) return yield* refused()
  return yield* revise({ pressed: { tx, draft: draft.value, shared, request }, command, guard })
})

/**
 * The permission fence runs inside the transaction as well as before dispatch. A failure rolls back the cursor. A
 * damaged draft fails as `DraftUnreadable`, whatever the command was.
 *
 * @category programs
 */
export const execute = Effect.fn("PrivateDraft.execute")(function* (input: {
  readonly request: Request
  readonly guard: Effect.Effect<void, DatabaseFailure>
}): Effect.fn.Return<Outcome, DatabaseFailure | DraftUnreadable, Database> {
  const db = yield* Database
  const { request, guard } = input
  const { command } = request
  // The copy of the inventory answers this one. A draft has nothing to say about it.
  if (Compare.is(command)) return yield* refused()
  // The transaction answers one kind of failure, so what the first read found is carried past it.
  const isDamaged = MutableRef.make(false)
  const changed = db.transaction(
    Effect.fnUntraced(function* (tx): Effect.fn.Return<Outcome, DatabaseFailure | DraftUnreadable | S.SchemaError> {
      yield* guard
      const before = yield* readKept({ tx, known: O.none() }).pipe(
        Effect.tapErrorTag("DraftUnreadable", () => Effect.sync(() => MutableRef.set(isDamaged, true)))
      )
      const isRead = Command.guards.Read(command)
      const kept = isRead ? O.none() : yield* change({ tx, request, command, before, guard })
      const { draft, shared } = isRead ? before : yield* readKept({ tx, known: fileOf({ command, before }) })
      yield* guard
      return { draft, sharing: O.map(shared, (rows) => rows.draft), kept }
    })
  )
  return yield* changed.pipe(
    Effect.mapError((failure) => (MutableRef.get(isDamaged) ? DraftUnreadable.make({}) : failure))
  )
})
