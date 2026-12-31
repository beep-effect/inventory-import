/**
 * The rows of the one private draft: its file, its cursor and the presses before and after it. Every function runs in
 * a transaction that another module opened.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { and, asc, eq, gte } from "drizzle-orm"

import type { Builders } from "@beep/pglite/Database"
import { DatabaseFailure } from "@beep/pglite/Database"

import { maxStoredRows } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { maxChunkChars } from "@inventory/catalog-domain/Staging/Upload.rules"
import { FileKind } from "@inventory/catalog-domain/values/SpreadsheetTable.value"

import { Draft, Intent, Source } from "../Draft.schema.ts"
import { DraftUnreadable } from "./draftUnreadable.ts"
import { privateDraft } from "./privateDraft.ts"
import { privatePiece } from "./privatePiece.ts"
import { privatePress } from "./privatePress.ts"

const refused = () => DatabaseFailure.make({ during: "Transaction" })
const query = Effect.mapError(refused)
const unreadable = () => DraftUnreadable.make({})
const stored = Effect.mapError(unreadable)

/** Which reader made the rows. An earlier version refuses a number it does not know, before it reads the draft. */
const readerOf = FileKind.match({ Csv: () => 1, Xlsx: () => 2 })

// A piece is stored here with its place around its rows. The rows alone may be as long as `maxChunkChars`.
const maxBodyChars = maxChunkChars + `{"seq":${maxStoredRows},"rows":}`.length

const sourceFrom = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly id: Uuid
  readonly head: string
}): Effect.fn.Return<Source, DatabaseFailure | DraftUnreadable> {
  const { tx, id, head } = input
  const start = yield* Source.Head.decodeEffect(head).pipe(stored)
  const pieces = yield* tx
    .select()
    .from(privatePiece)
    .where(eq(privatePiece.draft, id))
    .orderBy(asc(privatePiece.seq))
    .pipe(query)
  if (!A.every(pieces, (piece, index) => piece.seq === index && piece.body.length <= maxBodyChars))
    return yield* unreadable()
  const chunks = yield* Effect.forEach(pieces, ({ body }) => Source.Piece.decodeEffect(body), {
    concurrency: 1
  }).pipe(stored)
  return yield* Source.makeEffect({ id, start, chunks }).pipe(stored)
})

/**
 * The file of the draft alone, without its presses, or none when the device does not have that draft.
 *
 * @category getters
 */
export const readSource = Effect.fn("PrivateDraft.readSource")(function* (input: {
  readonly tx: Builders
  readonly id: Uuid
}): Effect.fn.Return<O.Option<Source>, DatabaseFailure | DraftUnreadable> {
  const { tx, id } = input
  const heads = yield* tx.select().from(privateDraft).where(eq(privateDraft.id, id)).pipe(query)
  const head = A.head(heads)
  if (O.isNone(head)) return O.none()
  return yield* sourceFrom({ tx, id, head: head.value.head }).pipe(Effect.asSome)
})

/** A required field can lose its column after Match: to a newer rule, or to a pick the person gave up for theirs. */
const opensOnMatch = (draft: Draft): boolean =>
  draft.reviewing && A.isReadonlyArrayNonEmpty(Draft.inputs(draft).missing)

/**
 * The whole draft as it is stored, or none when there is none. A history that does not follow cannot be read.
 *
 * **Details**
 *
 * The rows of a file never change once they are stored, and reading them is most of the work. `known` is the file this
 * transaction has already read or stored, and is not read again.
 *
 * @category getters
 */
export const readDraft = Effect.fn("PrivateDraft.read")(function* (input: {
  readonly tx: Builders
  readonly known: O.Option<Source>
}): Effect.fn.Return<O.Option<Draft>, DatabaseFailure | DraftUnreadable> {
  const { known, tx } = input
  const heads = yield* tx.select().from(privateDraft).pipe(query)
  const head = A.head(heads)
  if (O.isNone(head)) return O.none()
  const { id, cursor, revision, reviewing } = head.value
  const source = yield* known.pipe(
    O.filter((file) => file.id === id),
    O.match({ onNone: () => sourceFrom({ tx, id, head: head.value.head }), onSome: Effect.succeed })
  )
  const rows = yield* tx
    .select()
    .from(privatePress)
    .where(eq(privatePress.draft, id))
    .orderBy(asc(privatePress.seq))
    .pipe(query)
  const history = yield* Effect.forEach(rows, ({ body }) => Intent.FromJson.decodeEffect(body), {
    concurrency: 1
  }).pipe(stored)
  if (
    heads.length !== 1 ||
    cursor > rows.length ||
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
    return yield* unreadable()
  const draft = yield* Draft.makeEffect({
    source,
    revision,
    reviewing,
    pending: A.take(history, cursor),
    redo: A.drop(history, cursor)
  }).pipe(stored)
  return O.some(opensOnMatch(draft) ? Draft.make(Struct.assign(draft, { reviewing: false })) : draft)
})

/**
 * Stores a file nobody has edited yet.
 *
 * @category constructors
 */
export const stage = Effect.fn("PrivateDraft.stage")(function* (input: {
  readonly tx: Builders
  readonly source: Source
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, source } = input
  const head = yield* Source.Head.encodeEffect(source.start)
  const empty = Draft.make({ source, revision: 0, reviewing: false, pending: [], redo: [] })
  const reviewing = A.isReadonlyArrayEmpty(Draft.inputs(empty).missing)
  yield* tx
    .insert(privateDraft)
    .values({ id: source.id, head, reviewing, reader: readerOf(source.start.head.kind) })
    .pipe(query)
  for (const piece of source.chunks) {
    const body = yield* Source.Piece.encodeEffect(piece)
    if (body.length > maxBodyChars) return yield* refused()
    yield* tx.insert(privatePiece).values({ draft: source.id, seq: piece.seq, body }).pipe(query)
  }
})

/**
 * Keeps the presses in `kept` and puts `rest` after them in place of whatever followed. Each press names the one
 * before it afresh, so one can be left out of the middle or take another id.
 *
 * @category programs
 */
export const rewrite = Effect.fn("PrivateDraft.rewrite")(function* (input: {
  readonly tx: Builders
  readonly id: Uuid
  readonly kept: ReadonlyArray<Intent>
  readonly rest: ReadonlyArray<Intent>
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, id, kept, rest } = input
  const size = kept.length
  yield* tx
    .delete(privatePress)
    .where(and(eq(privatePress.draft, id), gte(privatePress.seq, size)))
    .pipe(query)
  const before = A.prependAll(A.map(rest, O.some), A.of(A.last(kept)))
  yield* Effect.forEach(
    A.zip(rest, before),
    Effect.fnUntraced(function* ([press, previous], index): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
      const intent = Intent.make(Struct.assign(press, { after: O.map(previous, (made) => made.id) }))
      const body = yield* Intent.FromJson.encodeEffect(intent)
      yield* tx
        .insert(privatePress)
        .values({ id: intent.id, draft: id, seq: size + index, body })
        .pipe(query)
    }),
    { concurrency: 1, discard: true }
  )
})
