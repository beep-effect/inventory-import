/**
 * `ImportListStore` on a fresh D1, the store `PastImports` reads: with one confirmed import more than the first screen
 * lists, the newest 50 are listed, last confirmed first, and the total counts the one left out; the other
 * organization's list holds none of them. Said plainly: a test of the store; what `PastImports` answers from it is
 * tested on the model in memory. The one thing not to break: a list holds the organization it names and no other.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import { pastImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { databaseServices, editor } from "./support/database.ts"
import { confirm, startDraft } from "./support/imports.ts"

/** The import store the fixtures confirm through, and the list store read back, on one database. */
const listed = Layer.merge(ImportStoreD1, ImportListStoreD1).pipe(Layer.provideMerge(databaseServices))

/** Stages an import of the editor's organization and confirms it a second after the last, leaving its one row out. */
const confirmedOne = Effect.fnUntraced(function* (
  n: number
): Effect.fn.Return<ImportId, StorageUnavailable, ImportStore | SecureRandom.SecureRandom> {
  yield* TestClock.adjust("1 second")
  const draft = yield* startDraft
  yield* confirm({
    draft,
    itemIds: [],
    rows: [
      PlannedRow.cases.NotImported.make({
        rowNumber: 2,
        part: 0,
        sku: `LST-${n}`,
        name: "Listed",
        reason: "Left out",
        decidedBy: DecidedBy.cases.Nobody.make({})
      })
    ]
  })
  return draft
})

layer(listed)("D1 lists of confirmed imports", (it) => {
  it.effect(
    "lists the newest 50, last confirmed first, counts the one left out, and holds none for another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      ImportStore | ImportListStore | SecureRandom.SecureRandom
    > {
      const lists = yield* ImportListStore
      const confirmed = yield* Effect.forEach(A.range(1, pastImportsShown + 1), confirmedOne, { concurrency: 1 })
      const shown = yield* lists.past(
        PastImportListQuery.make({ organizationId: editor.organizationId, limit: O.some(pastImportsShown) })
      )
      expect(A.map(shown.imports, (line) => line.id)).toEqual(A.take(A.reverse(confirmed), pastImportsShown))
      expect(shown.total - shown.imports.length).toBe(1)
      const other = yield* lists.past(
        PastImportListQuery.make({
          organizationId: OrganizationId.make("org_northline"),
          limit: O.some(pastImportsShown)
        })
      )
      expect([other.imports, other.total]).toEqual([[], 0])
    })
  )
})
