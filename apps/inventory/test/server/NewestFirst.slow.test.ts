/**
 * D1 lists audit lines and open drafts by their stored timestamps, newest first.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import * as TestClock from "effect/testing/TestClock"

import type { BetterAuth } from "@beep/better-auth/BetterAuth"
import { D1Binding } from "@beep/d1/D1"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { changeRole } from "@inventory/access-domain/People/People.handler"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { withActingHeaders } from "@inventory/access-host/AccessTest"
import { AuditTrailStoreD1 } from "@inventory/access-host/AuditTrailStoreD1"
import { PeopleStoreD1 } from "@inventory/access-host/PeopleStoreD1"
import { signIn } from "@inventory/access-host/SignIn"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportListQuery } from "@inventory/catalog-domain/Import/values/ImportListQuery.value"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { SeededAccounts, TestDatabase, settingsLayer, signInHeaders, testSettings } from "./support/app.ts"
import { dana } from "./support/members.ts"

const authLayer = Layer.unwrap(
  Effect.gen(function* () {
    const db = yield* D1Binding
    return signIn({
      database: db,
      production: false,
      backgroundTasks: O.none(),
      rateLimit: false,
      signInCodes: O.none(),
      configureReference: identity
    })
  })
)

const Audit = Layer.mergeAll(AuditTrailStoreD1, PeopleStoreD1, SecureRandom.layerWebCrypto).pipe(
  Layer.provideMerge(authLayer),
  Layer.provideMerge(SeededAccounts),
  Layer.provideMerge(TestDatabase),
  Layer.provide(settingsLayer(testSettings))
)
const Imports = ImportStoreD1.pipe(Layer.provideMerge(TestDatabase))

const finishDraft = Effect.fnUntraced(function* (
  fileName: string
): Effect.fn.Return<void, FileProblem | Cause.NoSuchElementError | StorageUnavailable, ImportStore> {
  const store = yield* ImportStore
  const head = StagedHead.make({
    fileName,
    kind: "Csv",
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

layer(Audit, { timeout: "60 seconds" })("the audit trail on D1", (it) => {
  it.effect(
    "lists the newer role change first with its own createdAt",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof changeRole>>,
      AuditTrailStore | BetterAuth | PeopleStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const danaHeaders = yield* signInHeaders("dana@example-works.test")
      const earlier = Date.UTC(2026, 10, 29)
      yield* TestClock.setTime(earlier)
      const member = MemberId.make("mem_marcus")
      const asDana = (
        effect: Effect.Effect<
          Effect.Success<ReturnType<typeof changeRole>>,
          Effect.Error<ReturnType<typeof changeRole>>,
          PeopleStore | SecureRandom.SecureRandom | CurrentActor
        >
      ) => effect.pipe(Effect.provideService(CurrentActor, dana), withActingHeaders(danaHeaders))
      yield* changeRole({ member, command: ChangeRole.make({ role: "viewer" }) }).pipe(asDana)
      yield* TestClock.adjust("1 second")
      yield* changeRole({ member, command: ChangeRole.make({ role: "editor" }) }).pipe(asDana)

      const sql = yield* SqlClient.SqlClient
      // Give an unordered scan an oldest-first index in this disposable database.
      yield* sql`DROP INDEX activity_org_createdAt`.pipe(Effect.orDie)
      yield* sql`CREATE INDEX activity_org_createdAt ON activity (organizationId, createdAt ASC)`.pipe(Effect.orDie)

      const store = yield* AuditTrailStore
      const lines = yield* store.recent(dana.organizationId)
      expect(A.map(lines, ({ detail, createdAt }) => [detail, DateTime.toEpochMillis(createdAt)])).toEqual([
        ["Marcus Oyelaran: viewer to editor", earlier + 1_000],
        ["Marcus Oyelaran: editor to viewer", earlier]
      ])
    })
  )
})

layer(Imports, { timeout: "60 seconds" })("the import store on D1", (it) => {
  it.effect(
    "lists the newer draft first with its own createdAt",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Cause.NoSuchElementError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient
    > {
      const earlier = Date.UTC(2026, 10, 29)
      yield* TestClock.setTime(earlier)
      yield* finishDraft("first.csv")
      yield* TestClock.adjust("1 second")
      yield* finishDraft("second.csv")
      // A clock correction leaves the last inserted draft with the oldest timestamp.
      yield* TestClock.setTime(earlier - 1)
      yield* finishDraft("third.csv")

      const sql = yield* SqlClient.SqlClient
      // Marked as the model's projection marks the drafts it holds: the list leaves out the others.
      yield* sql`UPDATE importDraft SET draftUploadJson = '{}'`.pipe(Effect.orDie)
      // The production index already visits open drafts newest first even without ORDER BY.
      yield* sql`DROP INDEX importDraft_standing`.pipe(Effect.orDie)
      yield* sql`CREATE INDEX importDraft_standing ON importDraft (organizationId, draftStanding, createdAt ASC)`.pipe(
        Effect.orDie
      )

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
