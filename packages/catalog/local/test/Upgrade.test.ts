/**
 * A browser that already holds a private file must reach the tables of the inventory's copy and of sharing without
 * losing it. The real commands write the file, and its rows go into a database of the earlier version before the newer
 * steps run. No step changes the tables of the file, so an earlier release left the same rows.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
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

import { Command, SharingCommand } from "@inventory/catalog-local/Draft"

import { InventoryReplica } from "../src/internal/inventoryReplica.ts"
import { migrations } from "../src/internal/migrations.ts"
import { privateDraft } from "../src/internal/privateDraft.ts"
import { privatePiece } from "../src/internal/privatePiece.ts"
import { privatePress } from "../src/internal/privatePress.ts"
import { copies } from "./copiedInventory.ts"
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

/** Every row the private file left. */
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

for (const version of [1, 2, 3])
  it.effect(
    `keeps the private file and its unsent edit from version ${version}`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const [before, after] = A.splitAt(migrations, version)
      const old = yield* openAt(migrations)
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
      const settled = yield* copies().pipe(Effect.provideContext(upgraded))
      expect(settled).toBe("Verified")
    })
  )
