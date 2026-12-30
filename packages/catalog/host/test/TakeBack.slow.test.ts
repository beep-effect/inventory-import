/**
 * The line Activity keeps of a confirm or a take-back that failed on our side, on D1: written only while the model
 * holds nothing of that press.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { failedAction } from "@inventory/catalog-domain/Import/values/FailedKind.value"
import { FailedWrite } from "@inventory/catalog-domain/Import/values/FailedWrite.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogFixtures } from "./support/catalogTables.ts"
import { stores } from "./support/database.ts"
import { editor } from "./support/editor.ts"
import { audit, head, startDraft } from "./support/imports.ts"

layer(stores)("the line of a failed press on D1", (it) => {
  it.effect(
    "says in Activity that a confirm or a take-back failed only while the model holds no confirm of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const random = yield* SecureRandom.SecureRandom
      const sql = yield* SqlClient.SqlClient
      const draft = yield* startDraft
      // The confirm it would have taken back is stored and unmarked: only this take-back's own id may stop the line.
      const standing = Struct.assign(catalogFixtures.importBatchRow, {
        id: yield* random.uuidV4(),
        importId: draft
      })
      yield* sql`INSERT INTO importBatchRow ${sql.insert(standing)}`
      const takeBack = yield* random.uuidV4()
      const line = yield* audit(failedAction.TakeBack)
      const wrote = yield* store.failed(FailedWrite.cases.TakeBack.make({ draft, takeBack, line }))
      expect(wrote).toBe(true)
      const stored = yield* sql`SELECT action, actorName, json_extract(fact, '$.fileName') AS fileName FROM activity
        WHERE organizationId = ${editor.organizationId} AND id = ${line.id}`
      expect(stored).toEqual([{ action: "TakeBackFailed", actorName: editor.name, fileName: head.fileName }])

      const pressId = yield* random.uuidV4()
      const press = ConfirmId.make(pressId)
      const landed = Struct.assign(catalogFixtures.importBatchRow, {
        id: press,
        importId: draft,
        ...{ created: 1, updated: 0, already: 0, notImported: 0 },
        ...{ takeBackId: takeBack, takeBackChange: 2, takenBackById: editor.id, takenBackByName: editor.name },
        takenBackAt: "2026-11-30T12:00:00.000Z"
      })
      yield* sql`INSERT INTO importBatchRow ${sql.insert(landed)}`
      const againLine = yield* audit(failedAction.TakeBack)
      const again = yield* store.failed(FailedWrite.cases.TakeBack.make({ draft, takeBack, line: againLine }))
      const confirmLine = yield* audit(failedAction.Confirm)
      const confirmed = yield* store.failed(
        FailedWrite.cases.Confirm.make({ draft, confirms: [press], line: confirmLine })
      )
      const otherId = yield* random.uuidV4()
      const other = ConfirmId.make(otherId)
      const otherLine = yield* audit(failedAction.Confirm)
      const unsent = yield* store.failed(FailedWrite.cases.Confirm.make({ draft, confirms: [other], line: otherLine }))
      expect([again, confirmed, unsent]).toEqual([false, false, true])
    })
  )
})
