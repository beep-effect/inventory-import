/**
 * Run one command in one Drizzle transaction. The only unsent work is the prefix before the cursor.
 * Moving it and appending a press cannot commit separately.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { and, asc, eq, gte } from "drizzle-orm"

import type { Builders } from "@beep/pglite/Database"
import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { maxChunkChars } from "@inventory/catalog-domain/Staging/Upload.rules"

import type { Request } from "../Draft.schema.ts"
import { Change, Command, Draft, Intent, Source } from "../Draft.schema.ts"
import { privateDraft } from "./privateDraft.ts"
import { privatePiece } from "./privatePiece.ts"
import { privatePress } from "./privatePress.ts"

const refused = () => DatabaseFailure.make({ during: "Transaction" })
const query = Effect.mapError(refused)

const read = Effect.fn("PrivateDraft.read")(function* (
  tx: Builders
): Effect.fn.Return<O.Option<Draft>, DatabaseFailure | S.SchemaError> {
  const heads = yield* tx.select().from(privateDraft).pipe(query)
  const head = A.head(heads)
  if (O.isNone(head)) return O.none()
  const { id, cursor, revision, reviewing } = head.value
  const start = yield* Source.Head.decodeEffect(head.value.head)
  const pieces = yield* tx
    .select()
    .from(privatePiece)
    .where(eq(privatePiece.draft, id))
    .orderBy(asc(privatePiece.seq))
    .pipe(query)
  const chunks = yield* Effect.forEach(pieces, ({ body }) => Source.Piece.decodeEffect(body), { concurrency: 1 })
  const source = yield* Source.makeEffect({ id, start, chunks }).pipe(query)
  const rows = yield* tx
    .select()
    .from(privatePress)
    .where(eq(privatePress.draft, id))
    .orderBy(asc(privatePress.seq))
    .pipe(query)
  const history = yield* Effect.forEach(rows, ({ body }) => Intent.FromJson.decodeEffect(body), { concurrency: 1 })
  if (
    heads.length !== 1 ||
    cursor > rows.length ||
    !A.every(pieces, (piece, index) => piece.seq === index && piece.body.length <= maxChunkChars) ||
    !A.every(
      rows,
      (row, i) =>
        row.seq === i &&
        O.exists(
          A.get(history, i),
          (intent) =>
            row.id === intent.id &&
            intent.revision < revision &&
            (i === 0 || O.exists(A.get(history, i - 1), (before) => intent.revision > before.revision)) &&
            O.match(intent.after, {
              onNone: () => i === 0,
              onSome: (id) => O.exists(A.get(history, i - 1), (before) => id === before.id)
            })
        )
    )
  )
    return yield* refused()
  return yield* Draft.makeEffect({
    source,
    revision,
    reviewing,
    pending: A.take(history, cursor),
    redo: A.drop(history, cursor)
  }).pipe(query, Effect.asSome)
})

const stage = Effect.fn("PrivateDraft.stage")(function* (input: {
  readonly tx: Builders
  readonly source: Source
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, source } = input
  const head = yield* Source.Head.encodeEffect(source.start)
  const empty = Draft.make({ source, revision: 0, reviewing: false, pending: [], redo: [] })
  const reviewing = A.isReadonlyArrayEmpty(Draft.inputs(empty).missing)
  yield* tx.insert(privateDraft).values({ id: source.id, head, reviewing }).pipe(query)
  for (const piece of source.chunks) {
    const body = yield* Source.Piece.encodeEffect(piece)
    if (body.length > maxChunkChars) return yield* refused()
    yield* tx.insert(privatePiece).values({ draft: source.id, seq: piece.seq, body }).pipe(query)
  }
})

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

type RevisionCommand = Exclude<Command, { readonly _tag: "Read" | "Stage" | "Compare" }>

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

const append = Effect.fn("PrivateDraft.append")(function* (input: {
  readonly tx: Builders
  readonly draft: Draft
  readonly request: Request
  readonly change: Change
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, draft, request, change } = input
  const id = draft.source.id
  const size = draft.pending.length
  const intent = Intent.make({
    id: request.id,
    tab: request.tab,
    revision: draft.revision,
    after: O.map(A.last(draft.pending), (press) => press.id),
    change
  })
  const body = yield* Intent.FromJson.encodeEffect(intent)
  yield* tx
    .delete(privatePress)
    .where(and(eq(privatePress.draft, id), gte(privatePress.seq, size)))
    .pipe(query)
  yield* tx.insert(privatePress).values({ id: intent.id, draft: id, seq: size, body }).pipe(query)
})

const revise = Effect.fn("PrivateDraft.revise")(function* (input: {
  readonly tx: Builders
  readonly draft: Draft
  readonly command: RevisionCommand
  readonly request: Request
  readonly guard: Effect.Effect<void, DatabaseFailure>
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, draft, command, request, guard } = input
  const { id, revision } = command
  if (draft.source.id !== id || revision !== draft.revision) return yield* refused()
  const next = position({ draft, command })
  if (O.isNone(next)) return yield* refused()
  yield* tx
    .update(privateDraft)
    .set({ revision: revision + 1, ...next.value })
    .where(eq(privateDraft.id, id))
    .pipe(query)
  yield* guard
  if (Command.guards.Apply(command)) yield* append({ tx, draft, request, change: command.change })
})

/**
 * The permission fence runs inside the transaction as well as before dispatch. A failure rolls back the cursor.
 *
 * @category programs
 */
export const execute = Effect.fn("PrivateDraft.execute")(function* (input: {
  readonly request: Request
  readonly guard: Effect.Effect<void, DatabaseFailure>
}): Effect.fn.Return<O.Option<Draft>, DatabaseFailure, Database> {
  const db = yield* Database
  const { request, guard } = input
  const { command } = request
  // The copy of the inventory answers this one. A draft has nothing to say about it.
  if (Command.guards.Compare(command)) return yield* refused()
  return yield* db.transaction(
    Effect.fnUntraced(function* (tx): Effect.fn.Return<O.Option<Draft>, DatabaseFailure | S.SchemaError> {
      yield* guard
      const current = yield* read(tx)
      if (Command.guards.Read(command)) {
        yield* guard
        return current
      }
      if (Command.guards.Stage(command)) {
        if (O.isSome(current)) return yield* refused()
        yield* stage({ tx, source: command.source })
      } else {
        if (O.isNone(current)) return yield* refused()
        yield* revise({ tx, draft: current.value, command, request, guard })
      }
      const saved = yield* read(tx)
      yield* guard
      return saved
    })
  )
})
