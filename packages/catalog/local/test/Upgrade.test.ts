/**
 * A browser that already holds a private file must reach the tables of the inventory's copy without losing it. The
 * file is written by the real commands on the earlier version, and every row it left is there before the newer steps
 * run.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { DatabaseFailure } from "@beep/pglite/Database"
import { Database } from "@beep/pglite/Database"

import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { Command, SharingCommand } from "@inventory/catalog-local/Draft"

import { InventoryReplica } from "../src/internal/inventoryReplica.ts"
import { migrations } from "../src/internal/migrations.ts"
import { privateDraft } from "../src/internal/privateDraft.ts"
import { privatePiece } from "../src/internal/privatePiece.ts"
import { privatePress } from "../src/internal/privatePress.ts"
import { ShapeMessage } from "../src/internal/shapeMessage.ts"
import { headAt, itemMessage, markerMessage, stored, upToDate } from "./feedServer.ts"
import { draftId, runDraft, stageDraft } from "./savedDraft.ts"

type Failure = DatabaseFailure | S.SchemaError | Cause.NoSuchElementError
type Row = R.ReadonlyRecord<string, string | number | boolean>

const openAt = (steps: ReadonlyArray<ReadonlyArray<string>>) =>
  Layer.build(
    InventoryReplica.layer.pipe(
      Layer.provideMerge(Digest.layerWebCrypto),
      Layer.provideMerge(Database.layer({ dataDir: "memory://", migrations: steps, beforeOpen: Effect.void }))
    )
  )

const literal = (value: Row[string]) => `'${Str.replaceAll("'", "''")(String(value))}'`

/** The statement that writes these rows again, as they were stored. */
const rewritten = (table: string) => (rows: ReadonlyArray<Row>) =>
  A.map(rows, (row) => {
    const columns = A.map(R.keys(row), (name) => `"${name}"`)
    return `insert into "${table}" (${A.join(columns, ", ")}) values (${A.join(A.map(R.values(row), literal), ", ")})`
  })

/** Every row the private file left in a database of an earlier version. */
const leftBehind = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>, DatabaseFailure, Database> {
  const db = yield* Database
  const [drafts, pieces, presses] = yield* db.transaction((tx) =>
    Effect.all([tx.select().from(privateDraft), tx.select().from(privatePiece), tx.select().from(privatePress)], {
      concurrency: 1
    })
  )
  expect([A.length(drafts), A.length(pieces), A.length(presses)]).toEqual([1, 1, 1])
  return A.flatten([
    rewritten("privateDraft")(drafts),
    rewritten("privatePiece")(pieces),
    rewritten("privatePress")(presses)
  ])
})

const verifies = Effect.fnUntraced(function* (): Effect.fn.Return<string, Failure, InventoryReplica | Digest.Digest> {
  const replica = yield* InventoryReplica
  const fields = stored(["SHH-9574", "12.5"])
  const marker = yield* markerMessage({ items: [fields], position: 1 })
  const messages = yield* ShapeMessage.decodeAnswer([itemMessage({ fields }), marker, upToDate])
  yield* replica.apply({ batch: { messages, handle: "first", offset: "1_0" }, guard: Effect.void })
  const head = yield* S.decodeEffect(ScopeHead)(headAt(1))
  const at = yield* DateTime.now
  return yield* replica.settle({ head, at, guard: Effect.void })
})

for (const version of [1, 2, 3])
  it.effect(
    `keeps the private file and its unsent edit from version ${version}`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const [before, after] = A.splitAt(migrations, version)
      const old = yield* openAt(before)
      expect(Context.get(old, Database).applied).toBe(version)
      const saved = yield* stageDraft().pipe(Effect.provideContext(old))
      const draft = yield* Effect.fromOption(saved)
      const rows = yield* leftBehind().pipe(Effect.provideContext(old))
      const upgraded = yield* openAt([
        ...A.dropRight(before, 1),
        [...A.flatten(A.takeRight(before, 1)), ...rows],
        ...after
      ])
      expect(Context.get(upgraded, Database).applied).toBe(4)
      const kept = yield* runDraft(Command.cases.Read.make({})).pipe(Effect.provideContext(upgraded))
      assertSome(kept.draft, draft)
      assertNone(kept.sharing)
      const shared = yield* runDraft(SharingCommand.cases.Share.make({ id: draftId })).pipe(
        Effect.provideContext(upgraded)
      )
      assertSome(shared.draft, draft)
      const choices = A.flatMap(O.toArray(shared.sharing), (sharing) => sharing.choices)
      expect(A.map(choices, ({ id }) => id)).toEqual(A.map(draft.pending, ({ id }) => id))
      const settled = yield* verifies().pipe(Effect.provideContext(upgraded))
      expect(settled).toBe("Verified")
    })
  )
