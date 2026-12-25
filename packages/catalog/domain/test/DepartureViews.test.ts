/**
 * Forgetting an import clears its recipients and refolds the organization's count through ImportStatus.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ForgetImport } from "@inventory/catalog-domain/Import/ForgetImport.rewrite"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ImportNoticeRecipient } from "@inventory/catalog-domain/Import/ImportNoticeRecipient.view"
import { ImportStatus, ImportStatusLive } from "@inventory/catalog-domain/Import/ImportStatus.view"
import { ItemsSettled, ItemsSettledLive } from "@inventory/catalog-domain/Import/ItemsSettled.view"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"

import { columnsByHeading } from "./columnTexts.ts"
import { EveryoneStillIn } from "./session.ts"

class DepartureViews extends Domain.Model("DepartureViews", {
  aggregates: [Import],
  rewrites: [ForgetImport],
  views: [ImportStatus, ImportNoticeRecipient, ItemsSettled]
}) {}

const departing = "org_prairie"
const staying = "org_northline"
const first = ImportId.make("00000000-0000-4000-8000-000000000271")
const second = ImportId.make("00000000-0000-4000-8000-000000000272")
const neighbour = ImportId.make("00000000-0000-4000-8000-000000000273")

it.effect(
  "resumes an interrupted rewrite and subtracts only the departing organization's completions",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const memory = InMemory.make({ manual: true })
    const model = yield* Layer.build(
      DepartureViews.layer(Layer.merge(ImportStatusLive, ItemsSettledLive), { lazy: ["ImportStatus"] }).pipe(
        Layer.provide(memory.layer),
        Layer.provide(EveryoneStillIn)
      )
    ).pipe(Effect.orDie)
    const imports = Context.get(model, Import)
    const recipient = (id: ImportId) => Context.get(model, ImportNoticeRecipient).get(Import.ref(id)).pipe(Effect.orDie)
    const count = (organization: string) =>
      Context.get(model, ItemsSettled)
        .get(organization)
        .pipe(Effect.map(O.map((state) => state.settled)), Effect.orDie)
    for (const id of [first, second, neighbour]) {
      const organizationId = id === neighbour ? staying : departing
      const by = id === neighbour ? "bo" : "ana"
      const written = { plan: id, created: 2, updated: 0 }
      yield* imports
        .import(
          Import.ref(id),
          [
            ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 2, columns: columnsByHeading, by }),
            ImportConfirmed.Event.make({ ...written, change: 1, by, already: 0, notImported: 0, operator: "" }),
            ItemsWritten.Event.make({ ...written, skipped: [] })
          ],
          { commandId: `seed-${id}`, expectedVersion: 0 }
        )
        .pipe(Effect.orDie)
    }
    yield* memory.control.drain
    const before = yield* count(departing)
    const other = yield* recipient(neighbour)
    const otherCount = yield* count(staying)
    expect(before).toEqual(O.some(2))
    expect(otherCount).toEqual(O.some(1))
    expect(O.flatMap(other, (state) => state.organizationId)).toEqual(O.some(staying))
    const erase = (id: ImportId) =>
      imports.rewrite(id, ForgetImport.make({}), { rewriteId: `departure/${id}` }).pipe(Effect.orDie)
    for (const id of [first, second]) {
      const prior = yield* recipient(id)
      expect(O.flatMap(prior, (state) => state.organizationId)).toEqual(O.some(departing))
      expect(O.map(prior, (state) => state.standing.length)).toEqual(O.some(1))
      if (id === first) {
        const receipt = yield* erase(id)
        const waiting = yield* imports.rewritten(receipt).pipe(Effect.forkScoped({ startImmediately: true }))
        const progressed = yield* memory.control.step
        expect(progressed).toBe(true)
        yield* Fiber.interrupt(waiting)
      }
      const resumed = yield* erase(id)
      yield* memory.control.drain
      yield* imports.rewritten(resumed).pipe(Effect.orDie)
      const gone = yield* recipient(id)
      const remaining = yield* count(departing)
      const retained = yield* recipient(neighbour)
      const retainedCount = yield* count(staying)
      expect(gone).toEqual(O.none())
      expect(remaining).toEqual(id === first ? O.some(1) : O.none())
      expect(retained).toEqual(other)
      expect(retainedCount).toEqual(otherCount)
    }
  })
)
