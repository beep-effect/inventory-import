/**
 * The line a Review download leaves in Activity on D1: written once a press, and only where the numbers it names are the
 * open draft's own.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { readerTags } from "@beep/locale/LocaleTag"

import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { stores } from "./support/database.ts"
import { editor } from "./support/editor.ts"
import { audit, head, startDraft } from "./support/imports.ts"

layer(stores)("D1 download line", (it) => {
  it.effect(
    "records only a Review download for the open draft at the requested change",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const importId = yield* startDraft
      const draft = yield* imports.find(importId, editor.organizationId)
      assertSome(
        O.map(draft, ({ change, fileName }) => ({ change, fileName })),
        {
          change: 0,
          fileName: head.fileName
        }
      )
      const line = yield* audit("Downloaded")
      const stamp = stampFor(readerTags.english)
      const evidence = Struct.assign(stamp, {
        importId,
        change: O.some(0),
        revision: O.none(),
        fileName: head.fileName,
        rows: 0,
        csvHash: stamp.catalogHash
      })

      const issued = yield* imports.recordDownload({ audit: line, fact: ActivityFact.cases.Downloaded.make(evidence) })
      expect(issued).toBe(false)
      const fact = ActivityFact.cases.ReviewDownload.make(evidence)
      const wrote = yield* imports.recordDownload({ audit: line, fact })
      const retried = yield* imports.recordDownload({ audit: line, fact })
      const conflicting = yield* imports.recordDownload({
        audit: line,
        fact: ActivityFact.cases.ReviewDownload.make({ ...evidence, rows: 1 })
      })
      const stale = yield* imports.recordDownload({
        audit: line,
        fact: ActivityFact.cases.ReviewDownload.make({ ...evidence, change: O.some(1) })
      })
      expect([wrote, retried, conflicting, stale]).toEqual([true, true, false, false])
      // The change the fact names is compared, on a press of its own. A fact that names none proves nothing, and neither
      // does the revision a line stored before imports stopped having one still holds.
      const recordedAt = Effect.fnUntraced(function* (named: {
        readonly change: O.Option<number>
        readonly revision: O.Option<number>
      }): Effect.fn.Return<boolean, StorageUnavailable, SecureRandom.SecureRandom> {
        const press = yield* audit("Downloaded")
        const at = ActivityFact.cases.ReviewDownload.make({ ...evidence, ...named })
        return yield* imports.recordDownload({ audit: press, fact: at })
      })
      const behind = yield* recordedAt({ change: O.some(1), revision: O.none() })
      const revisionOnly = yield* recordedAt({ change: O.none(), revision: O.some(0) })
      const changeOnly = yield* recordedAt({ change: O.some(0), revision: O.none() })
      const neither = yield* recordedAt({ change: O.none(), revision: O.none() })
      expect([behind, revisionOnly, changeOnly, neither]).toEqual([false, false, true, false])
      const receipts = yield* sql`SELECT id, action FROM activity
        WHERE organizationId = ${line.organizationId} AND id = ${line.id}`
      expect(receipts).toEqual([{ id: line.id, action: "ReviewDownload" }])
    })
  )
})
