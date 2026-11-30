/**
 * `ImportResultStoreD1` over an import store that answers as today's tables do: the Result step's numbers are read
 * from the stored outcome rows once `importDraft` holds who confirmed and when, tallied as the import's view tallies
 * them today; an import still open, or reopened, has no result and no row; another organization's import is not read.
 * Said plainly: a test of the adapter's reading over the store's port, not of its SQL on D1.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import { decidedByNobody } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { outcomeOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import type { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import { ImportResultStoreD1 } from "@inventory/catalog-host/ImportResultStoreD1"
import type { OrganizationId } from "@inventory/kernel/Ids"

const org = "org_prairie"
const importId = ImportId.make("00000000-0000-4000-8000-000000000194")
const confirmedAt = DateTime.makeUnsafe("2026-11-30T12:00:00.000Z")

/** Row `rowNumber` of the file with `outcome`, as `findOutcomes` reads it back. */
const row = ({
  rowNumber,
  outcome
}: {
  readonly rowNumber: number
  readonly outcome: "created" | "updated" | "already" | "notImported"
}): RowOutcome =>
  outcomeOf({
    rowNumber,
    part: O.none(),
    sku: `AAA-000${rowNumber}`,
    name: "Crate",
    outcome,
    reason: "This SKU is already there. It is skipped, not changed.",
    decidedBy: decidedByNobody
  })
const stored = [
  row({ rowNumber: 2, outcome: "created" }),
  row({ rowNumber: 3, outcome: "updated" }),
  row({ rowNumber: 4, outcome: "already" }),
  row({ rowNumber: 5, outcome: "notImported" })
]

/** The import as `importDraft` holds it, at `status`. */
const draftAt = (status: DraftStatus) =>
  Draft.make({
    id: importId,
    fileName: "confirm.csv",
    headJson: "[]",
    rowCount: stored.length,
    status,
    actorName: "Ana",
    createdAt: confirmedAt,
    importedBy: status === "open" ? O.none() : O.some("Ana"),
    importedAt: status === "open" ? O.none() : O.some(confirmedAt),
    revision: 1,
    needsAtStart: 0,
    choicesJson: "[]",
    movesJson: "[]",
    takenBackJson: "[]",
    takenBackFrom: 0
  })

/** An import store holding the one import of `org` at `status`, its rows, and one value a rule changed. */
const storeAt = (status: DraftStatus): Layer.Layer<ImportStore> => {
  const ours = (asked: { readonly self: string; readonly organizationId: OrganizationId }) =>
    asked.self === importId && asked.organizationId === org
  const find: ImportStoreShape["find"] = dual(2, (self: string, organizationId: OrganizationId) =>
    Effect.succeed(ours({ self, organizationId }) ? O.some(draftAt(status)) : O.none())
  )
  const outcomes: ImportStoreShape["outcomes"] = dual(2, (self: string, organizationId: OrganizationId) =>
    Effect.succeed(ours({ self, organizationId }) ? stored : [])
  )
  const fixed: ImportStoreShape["fixed"] = dual(2, (self: string, organizationId: OrganizationId) =>
    Effect.succeed(ours({ self, organizationId }) ? { rows: 1, cells: 1 } : { rows: 0, cells: 0 })
  )
  return Layer.mock(ImportStore, { find, outcomes, fixed })
}

/** What the adapter reads of the import at `status`: its result, its first page, and the same import asked by another organization. */
const readAt = Effect.fnUntraced(function* (status: DraftStatus): Effect.fn.Return<
  {
    readonly latest: Effect.Success<ReturnType<ImportResultStoreShape["latest"]>>
    readonly first: Effect.Success<ReturnType<ImportResultStoreShape["outcomes"]>>
    readonly elsewhere: Effect.Success<ReturnType<ImportResultStoreShape["latest"]>>
  },
  never,
  Scope.Scope
> {
  const built = yield* Layer.build(ImportResultStoreD1.pipe(Layer.provide(storeAt(status))))
  const store = Context.get(built, ImportResultStore)
  const latest = yield* store.latest({ importId, organizationId: org })
  const first = yield* store.outcomes({ importId, organizationId: org, after: undefined, take: 3 })
  const elsewhere = yield* store.latest({ importId, organizationId: "org_northline" })
  return { latest, first, elsewhere }
})

describe("ImportResultStoreD1, over today's tables", () => {
  it.effect(
    "a confirmed import: who and when, its stored rows and what the rules changed, paged by row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { latest, first, elsewhere } = yield* readAt("imported")
      expect(latest).toEqual(
        O.some({
          importedBy: "Ana",
          importedAt: confirmedAt,
          stored: O.some({ outcomes: stored, fixed: { rows: 1, cells: 1 } })
        })
      )
      expect(first).toEqual({ entries: A.take(stored, 3), cursor: "3" })
      expect(elsewhere).toEqual(O.none())
    })
  )

  it.effect(
    "an import open again has no standing confirm: no result and no row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { latest, first } = yield* readAt("open")
      expect(latest).toEqual(O.none())
      expect(first).toEqual({ entries: [], cursor: null })
    })
  )
})
