import { assertTrue } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import * as English from "@beep/locale/English"

import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import type { ItemsAsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import type { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { editor } from "./database.ts"

export const head = StagedHead.make({
  fileName: "fixture.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: [StagedColumn.make({ index: 0, letter: "A", label: "SKU" })],
  notes: []
})

export const startDraft = Effect.gen(function* () {
  const imports = yield* ImportStore
  const random = yield* SecureRandom.SecureRandom
  const key = yield* random.uuidV4()
  const begun = yield* imports.beginUpload(head, editor, UploadKey.make(key), { rowCount: 0, chunkCount: 0 })
  assertTrue(Result.isSuccess(begun), "the fixture upload must start")
  const upload = yield* imports.findUpload(begun.success, editor)
  assertTrue(O.isSome(upload), "the fixture upload must exist")
  const finished = yield* imports.finishUpload(upload.value, editor, 0)
  assertTrue(finished, "the fixture must stage")
  return begun.success
})

/**
 * Marks the editor's drafts as the model's projection does the drafts of the uploads it holds: an unmarked one is in no
 * list.
 */
export const markHeld = Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`UPDATE importDraft SET draftUploadJson = '{}' WHERE organizationId = ${editor.organizationId}`
})

export const audit = Effect.fnUntraced(function* (
  action: string
): Effect.fn.Return<Activity, never, SecureRandom.SecureRandom> {
  const random = yield* SecureRandom.SecureRandom
  const id = yield* random.uuidV4()
  const createdAt = yield* DateTime.now
  return Activity.make({
    id: ActivityId.make(id),
    organizationId: editor.organizationId,
    actorId: editor.id,
    actorName: editor.name,
    action,
    detail: "",
    agent: O.none(),
    createdAt
  })
})

/** A confirm of `rows` as the store is handed it, under the press and at the revision given. */
export const confirmWrite = Effect.fnUntraced(function* (input: {
  readonly draft: ImportId
  readonly rows: ReadonlyArray<PlannedRow>
  readonly itemIds: ReadonlyArray<ItemId>
  readonly confirm: ConfirmId
  readonly expected: number
  readonly read: ItemsAsRead
}): Effect.fn.Return<ConfirmWrite, never, SecureRandom.SecureRandom> {
  const line = yield* audit("Imported items")
  return ConfirmWrite.make({
    line: "WithTheWrite",
    finishedLate: O.none(),
    stamp: O.some(stampFor(English.words.tag)),
    draft: input.draft,
    fileName: head.fileName,
    confirm: input.confirm,
    expected: input.expected,
    read: input.read,
    plan: ConfirmPlan.make({ draft: input.draft, rows: input.rows }),
    itemIds: input.itemIds,
    audit: line
  })
})

export const confirm = Effect.fnUntraced(function* (input: {
  readonly draft: ImportId
  readonly rows: ReadonlyArray<PlannedRow>
  readonly itemIds: ReadonlyArray<ItemId>
}): Effect.fn.Return<ConfirmId, StorageUnavailable, ImportStore | SecureRandom.SecureRandom> {
  const imports = yield* ImportStore
  const random = yield* SecureRandom.SecureRandom
  const found = yield* imports.find(input.draft, editor.organizationId)
  assertTrue(O.isSome(found), "the fixture draft must exist")
  const uuid = yield* random.uuidV4()
  const id = ConfirmId.make(uuid)
  const write = yield* confirmWrite({
    draft: input.draft,
    rows: input.rows,
    itemIds: input.itemIds,
    confirm: id,
    expected: found.value.revision,
    read: noItemsRead
  })
  const result = yield* imports.commit(write)
  assertTrue(Confirmed.guards.Confirmed(result), "the fixture must confirm")
  return id
})
