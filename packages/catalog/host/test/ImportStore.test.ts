/**
 * The import store lists open drafts newest first by the time their uploads finished.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportListQuery } from "@inventory/catalog-domain/Import/values/ImportListQuery.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { ImportStoreD1 } from "../src/ImportStore.adapter.ts"

const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})
const database = D1Test.sqliteLayer(
  D1TestOptions.make({
    migrations: new URL("../../../../apps/inventory/migrations/", import.meta.url),
    seeds: [new URL("../../../../apps/inventory/seeds/organizations.sql", import.meta.url)]
  })
)
const Store = ImportStoreD1.pipe(Layer.provide([database, SecureRandom.layerWebCrypto]))

const finishDraft = Effect.fnUntraced(function* (
  fileName: string
): Effect.fn.Return<void, FileProblem | Cause.NoSuchElementError, ImportStore> {
  const store = yield* ImportStore
  const head = StagedHead.make({
    fileName,
    kind: "csv",
    sheet: O.none(),
    headerRowNumber: 1,
    columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })],
    notes: []
  })
  const id = yield* store
    .beginUpload(head, dana, UploadKey.make(fileName), { rowCount: 1, chunkCount: 1 })
    .pipe(Effect.flatMap(Effect.fromResult))
  const upload = yield* store.findUpload(id, dana).pipe(Effect.flatMap(Effect.fromOption))
  yield* store
    .putChunk(upload, dana, 0, [
      StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "SKU-1", shown: O.none() })] })
    ])
    .pipe(Effect.flatMap(Effect.fromResult))
  const finished = yield* store.finishUpload(upload, dana, 0)
  expect(finished).toBe(true)
})

layer(Store)("the import store adapter on SQLite", (it) => {
  it.effect(
    "lists the newer draft first with its own createdAt",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FileProblem | Cause.NoSuchElementError, ImportStore> {
      const earlier = Date.UTC(2026, 10, 29)
      yield* TestClock.setTime(earlier)
      yield* finishDraft("first.csv")
      yield* TestClock.adjust("1 second")
      yield* finishDraft("second.csv")
      // A clock correction leaves the last inserted draft with the oldest timestamp.
      yield* TestClock.setTime(earlier - 1)
      yield* finishDraft("third.csv")

      const store = yield* ImportStore
      const { drafts } = yield* store.listOpen(ImportListQuery.make({ organizationId: dana.organizationId, limit: 5 }))
      expect(A.map(drafts, ({ fileName, createdAt }) => [fileName, DateTime.toEpochMillis(createdAt)])).toEqual([
        ["second.csv", earlier + 1_000],
        ["first.csv", earlier],
        ["third.csv", earlier - 1]
      ])
    })
  )
})
